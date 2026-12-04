import { AppError } from "../../../utils/app-error.js";
import { scopeCreateFields, scopeFilter } from "../../workspaces/services/workspace-scope.js";
import { getCertificateExpiry, getCertificateExpiryRange } from "./certificate-expiry.js";
import { validateCertificateListQuery, validateCreateCertificateBody, validateUpdateCertificateBody } from "../validators/certificate.validators.js";

function view(record, professional, now) {
  return {
    id: String(record._id ?? record.id),
    professional: professional ? { id: String(professional._id ?? professional.id), firstName: professional.firstName, lastName: professional.lastName } : null,
    certificateName: record.certificateName,
    certificateNumber: record.certificateNumber ?? null,
    issuingOrganization: record.issuingOrganization,
    issueDate: record.issueDate,
    expiryDate: record.expiryDate ?? null,
    description: record.description ?? null,
    status: record.status,
    ...getCertificateExpiry(record.expiryDate, now()),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function duplicateCertificate(error) {
  if (error?.code !== 11000) return null;
  const fields = Object.keys(error.keyPattern ?? {});
  const message = String(error.message ?? "");
  if (fields.includes("certificateNumber")
    || message.includes("uniq_certificate_org_professional_number")
    || message.includes("uniq_certificate_workspace_professional_number")) {
    return new AppError(409, "This professional already has a certificate with that number.", "CERTIFICATE_ALREADY_EXISTS");
  }
  return null;
}

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

export function createCertificateService({ certificateModel, professionalModel, now = () => new Date() }) {
  async function getRecord(tenant, certificateId) {
    const record = await certificateModel.findOne({ _id: certificateId, ...scopeFilter(tenant) });
    if (!record) throw new AppError(404, "Certificate not found.", "CERTIFICATE_NOT_FOUND");
    return record;
  }
  async function getProfessional(tenant, professionalId) {
    const record = await professionalModel.findOne({ _id: professionalId, ...scopeFilter(tenant) });
    if (!record) throw new AppError(404, "Professional not found.", "PROFESSIONAL_NOT_FOUND");
    return record;
  }
  async function serialize(record, tenant) {
    const professional = await professionalModel.findOne({ _id: record.professional, ...scopeFilter(tenant) });
    return view(record, professional, now);
  }

  return {
    async create({ tenant, organizationId, actorId, body }) {
      const scope = tenant ?? organizationId;
      const input = validateCreateCertificateBody(body);
      const professional = await getProfessional(scope, input.professionalId);
      const { professionalId, ...fields } = input;
      try {
        const record = await certificateModel.create({ ...fields, professional: professionalId, ...scopeCreateFields(scope), createdBy: actorId, updatedBy: actorId, status: "ACTIVE" });
        return { certificate: view(record, professional, now) };
      } catch (error) { throw duplicateCertificate(error) ?? error; }
    },

    async list({ tenant, organizationId, query }) {
      const scope = tenant ?? organizationId;
      const input = validateCertificateListQuery(query);
      const filter = scopeFilter(scope);
      if (input.status !== "ALL") filter.status = input.status;
      if (input.professionalId) filter.professional = input.professionalId;
      if (input.expiryState === "NO_EXPIRY") filter.expiryDate = null;
      else if (input.expiryState) filter.expiryDate = getCertificateExpiryRange(input.expiryState, now());
      if (input.search) {
        const pattern = new RegExp(escapeRegex(input.search), "iu");
        filter.$or = ["certificateName", "certificateNumber", "issuingOrganization", "description"].map((field) => ({ [field]: pattern }));
      }
      const direction = input.sortOrder === "asc" ? 1 : -1;
      const [records, total] = await Promise.all([
        certificateModel.find(filter).sort({ [input.sortBy]: direction, _id: 1 }).skip((input.page - 1) * input.limit).limit(input.limit),
        certificateModel.countDocuments(filter),
      ]);
      const professionalIds = [...new Set(records.map((record) => String(record.professional)))];
      const professionals = professionalIds.length ? await professionalModel.find({ ...scopeFilter(scope), _id: { $in: professionalIds } }) : [];
      const byId = new Map(professionals.map((person) => [String(person._id ?? person.id), person]));
      return { certificates: records.map((record) => view(record, byId.get(String(record.professional)), now)), pagination: { page: input.page, limit: input.limit, total, totalPages: Math.ceil(total / input.limit) } };
    },

    async get({ tenant, organizationId, certificateId }) {
      const scope = tenant ?? organizationId;
      const record = await getRecord(scope, certificateId);
      return { certificate: await serialize(record, scope) };
    },

    async update({ tenant, organizationId, actorId, certificateId, body }) {
      const scope = tenant ?? organizationId;
      const current = await getRecord(scope, certificateId);
      if (current.status === "INACTIVE") throw new AppError(409, "Archived certificates cannot be edited.", "CERTIFICATE_INACTIVE");
      const fields = validateUpdateCertificateBody(body, current);
      try {
        const record = await certificateModel.findOneAndUpdate(
          { _id: certificateId, ...scopeFilter(scope), status: { $ne: "INACTIVE" } },
          { $set: { ...fields, updatedBy: actorId } },
          { new: true, runValidators: true },
        );
        if (!record) {
          const exists = await certificateModel.findOne({ _id: certificateId, ...scopeFilter(scope) });
          if (!exists) throw new AppError(404, "Certificate not found.", "CERTIFICATE_NOT_FOUND");
          throw new AppError(409, "Archived certificates cannot be edited.", "CERTIFICATE_INACTIVE");
        }
        return { certificate: await serialize(record, scope) };
      } catch (error) { throw duplicateCertificate(error) ?? error; }
    },

    async archive({ tenant, organizationId, actorId, certificateId }) {
      const scope = tenant ?? organizationId;
      const updated = await certificateModel.findOneAndUpdate(
        { _id: certificateId, ...scopeFilter(scope), status: { $ne: "INACTIVE" } },
        { $set: { status: "INACTIVE", updatedBy: actorId } },
        { new: true, runValidators: true },
      );
      const record = updated ?? await getRecord(scope, certificateId);
      return { certificate: await serialize(record, scope) };
    },
  };
}
