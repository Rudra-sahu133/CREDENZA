import { AppError } from "../../../utils/app-error.js";
import { getExpiryDateRange, getLicenseExpiry } from "./license-expiry.js";
import { validateCreateLicenseBody, validateLicenseListQuery, validateUpdateLicenseBody, validateRenewLicenseBody } from "../validators/license.validators.js";

function safeView(license, professional, now) {
  const expiry = getLicenseExpiry(license.expiryDate, now);
  return {
    id: String(license._id ?? license.id),
    professional: professional ? { id: String(professional._id ?? professional.id), firstName: professional.firstName, lastName: professional.lastName } : null,
    licenseType: license.licenseType,
    licenseNumber: license.licenseNumber,
    issuingAuthority: license.issuingAuthority,
    jurisdiction: license.jurisdiction,
    issueDate: license.issueDate,
    expiryDate: license.expiryDate,
    status: license.status,
    ...expiry,
    renewals: (license.renewals ?? []).map((entry) => ({
      previousExpiryDate: entry.previousExpiryDate,
      newExpiryDate: entry.newExpiryDate,
      renewedAt: entry.renewedAt,
      renewedBy: String(entry.renewedBy?._id ?? entry.renewedBy),
      notes: entry.notes ?? null,
    })),
    createdAt: license.createdAt,
    updatedAt: license.updatedAt,
  };
}

function duplicateLicense(error) {
  if (error?.code !== 11000) return null;
  const fields = Object.keys(error.keyPattern ?? {});
  const message = String(error.message ?? "");
  if (["jurisdiction", "licenseType", "licenseNumber"].every((field) => fields.includes(field)) || message.includes("uniq_license_org_jurisdiction_type_number")) {
    return new AppError(409, "A license with this number, type, and jurisdiction already exists in this organization.", "LICENSE_ALREADY_EXISTS");
  }
  return null;
}

function escapeRegex(value) { return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"); }

export function createLicenseService({ licenseModel, professionalModel, now = () => new Date() }) {
  async function findLicense(organizationId, licenseId) {
    const license = await licenseModel.findOne({ _id: licenseId, organization: organizationId });
    if (!license) throw new AppError(404, "License not found.", "LICENSE_NOT_FOUND");
    return license;
  }

  async function getProfessional(organizationId, professionalId) {
    const professional = await professionalModel.findOne({ _id: professionalId, organization: organizationId });
    if (!professional) throw new AppError(404, "Professional not found.", "PROFESSIONAL_NOT_FOUND");
    return professional;
  }

  return {
    async create({ organizationId, actorId, body }) {
      const input = validateCreateLicenseBody(body);
      const professional = await getProfessional(organizationId, input.professionalId);
      if (professional.status !== "ACTIVE") throw new AppError(409, "Licenses cannot be added to an inactive professional.", "PROFESSIONAL_INACTIVE");
      const { professionalId, ...fields } = input;
      try {
        const license = await licenseModel.create({ ...fields, professional: professionalId, organization: organizationId, createdBy: actorId, updatedBy: actorId, status: "ACTIVE", renewals: [] });
        return { license: safeView(license, professional, now()) };
      } catch (error) { throw duplicateLicense(error) ?? error; }
    },

    async list({ organizationId, query }) {
      const input = validateLicenseListQuery(query);
      const filter = { organization: organizationId };
      if (input.professionalId) filter.professional = input.professionalId;
      if (input.status === "ACTIVE_AND_PENDING") filter.status = { $ne: "INACTIVE" };
      else if (input.status !== "ALL") filter.status = input.status;
      if (input.expiryState) filter.expiryDate = getExpiryDateRange(input.expiryState, now());
      if (input.search) {
        const pattern = new RegExp(escapeRegex(input.search), "iu");
        filter.$or = ["licenseNumber", "licenseType", "issuingAuthority", "jurisdiction"].map((field) => ({ [field]: pattern }));
      }
      const direction = input.sortOrder === "asc" ? 1 : -1;
      const [licenses, total] = await Promise.all([
        licenseModel.find(filter).sort({ [input.sortBy]: direction, _id: 1 }).skip((input.page - 1) * input.limit).limit(input.limit),
        licenseModel.countDocuments(filter),
      ]);
      const professionalIds = [...new Set(licenses.map((license) => String(license.professional)))];
      const professionals = professionalIds.length
        ? await professionalModel.find({ organization: organizationId, _id: { $in: professionalIds } })
        : [];
      const professionalById = new Map(professionals.map((professional) => [String(professional._id ?? professional.id), professional]));
      return {
        licenses: licenses.map((license) => safeView(license, professionalById.get(String(license.professional)), now())),
        pagination: { page: input.page, limit: input.limit, total, totalPages: Math.ceil(total / input.limit) },
      };
    },

    async get({ organizationId, licenseId }) {
      const license = await findLicense(organizationId, licenseId);
      const professional = await getProfessional(organizationId, String(license.professional));
      return { license: safeView(license, professional, now()) };
    },

    async update({ organizationId, actorId, licenseId, body }) {
      const current = await findLicense(organizationId, licenseId);
      if (current.status === "INACTIVE") throw new AppError(409, "An archived license cannot be edited.", "LICENSE_INACTIVE");
      const fields = validateUpdateLicenseBody(body, current);
      try {
        const license = await licenseModel.findOneAndUpdate(
          { _id: licenseId, organization: organizationId, issueDate: current.issueDate, expiryDate: current.expiryDate, status: { $ne: "INACTIVE" } },
          { $set: { ...fields, updatedBy: actorId } },
          { new: true, runValidators: true },
        );
        if (!license) throw new AppError(409, "License changed during this request. Please retry.", "LICENSE_CHANGED");
        const professional = await getProfessional(organizationId, String(license.professional));
        return { license: safeView(license, professional, now()) };
      } catch (error) { throw duplicateLicense(error) ?? error; }
    },

    async renew({ organizationId, actorId, licenseId, body }) {
      const { newExpiryDate, notes } = validateRenewLicenseBody(body);
      const current = await findLicense(organizationId, licenseId);
      if (current.status === "INACTIVE") throw new AppError(409, "An archived license cannot be renewed.", "LICENSE_INACTIVE");
      if (newExpiryDate <= current.expiryDate) throw new AppError(400, "New expiry date must be after the current expiry date.", "INVALID_RENEWAL_DATE");
      if ((current.renewals ?? []).length >= 100) throw new AppError(409, "This license has reached its renewal history limit.", "RENEWAL_LIMIT_REACHED");
      const renewedAt = now();
      const license = await licenseModel.findOneAndUpdate(
        { _id: licenseId, organization: organizationId, expiryDate: current.expiryDate, status: { $ne: "INACTIVE" }, "renewals.99": { $exists: false } },
        {
          $set: { expiryDate: newExpiryDate, status: "ACTIVE", updatedBy: actorId },
          $push: { renewals: { previousExpiryDate: current.expiryDate, newExpiryDate, renewedAt, renewedBy: actorId, notes } },
        },
        { new: true, runValidators: true },
      );
      if (!license) throw new AppError(409, "License is inactive, changed, or could not be renewed concurrently. Please reload and retry.", "LICENSE_CHANGED");
      const professional = await getProfessional(organizationId, String(license.professional));
      return { license: safeView(license, professional, now()) };
    },

    async archive({ organizationId, actorId, licenseId }) {
      let license = await licenseModel.findOneAndUpdate(
        { _id: licenseId, organization: organizationId, status: { $ne: "INACTIVE" } },
        { $set: { status: "INACTIVE", updatedBy: actorId } },
        { new: true, runValidators: true },
      );
      if (!license) {
        license = await findLicense(organizationId, licenseId);
      }
      const professional = await getProfessional(organizationId, String(license.professional));
      return { license: safeView(license, professional, now()) };
    },
  };
}
