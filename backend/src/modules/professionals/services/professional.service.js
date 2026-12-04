import { AppError } from "../../../utils/app-error.js";
import { scopeCreateFields, scopeFilter } from "../../workspaces/services/workspace-scope.js";
import { validateCreateProfessionalBody, validateUpdateProfessionalBody } from "../validators/professional.validators.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function professionalView(professional) {
  return {
    id: String(professional._id ?? professional.id),
    firstName: professional.firstName,
    lastName: professional.lastName,
    email: professional.email ?? null,
    phone: professional.phone ?? null,
    jobTitle: professional.jobTitle ?? null,
    department: professional.department ?? null,
    profession: professional.profession ?? null,
    employeeId: professional.employeeId ?? null,
    status: professional.status,
    createdAt: professional.createdAt,
    updatedAt: professional.updatedAt,
  };
}

function mapDuplicateEmployeeId(error) {
  if (error?.code !== 11000) return null;
  const fields = Object.keys(error.keyPattern ?? {});
  const index = String(error.message ?? "");
  if (fields.includes("employeeId")
    || index.includes("uniq_professional_organization_employee_id")
    || index.includes("uniq_professional_workspace_employee_id")) {
    return new AppError(409, "A professional with this employee ID already exists in this workspace.", "EMPLOYEE_ID_TAKEN");
  }
  return null;
}

function makeFilter(tenant, { q, status, profession }) {
  const filter = scopeFilter(tenant);
  if (status !== "ALL") filter.status = status;
  if (profession) filter.profession = profession;
  if (q) {
    const expression = new RegExp(escapeRegex(q), "iu");
    filter.$or = ["firstName", "lastName", "email", "phone", "jobTitle", "department", "employeeId"]
      .map((field) => ({ [field]: expression }));
  }
  return filter;
}

export function createProfessionalService({ professionalModel }) {
  return {
    async create({ tenant, organizationId, actorId, body }) {
      const input = validateCreateProfessionalBody(body);
      try {
        const professional = await professionalModel.create({
          ...input,
          ...scopeCreateFields(tenant ?? organizationId),
          createdBy: actorId,
          updatedBy: actorId,
          status: "ACTIVE",
        });
        return { professional: professionalView(professional) };
      } catch (error) {
        throw mapDuplicateEmployeeId(error) ?? error;
      }
    },

    async list({ tenant, organizationId, query }) {
      const filter = makeFilter(tenant ?? organizationId, query);
      const direction = query.sortOrder === "asc" ? 1 : -1;
      const [records, total] = await Promise.all([
        professionalModel.find(filter)
          .sort({ [query.sortBy]: direction, _id: 1 })
          .skip((query.page - 1) * query.limit)
          .limit(query.limit),
        professionalModel.countDocuments(filter),
      ]);
      return {
        professionals: records.map(professionalView),
        pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
      };
    },

    async get({ tenant, organizationId, professionalId }) {
      const professional = await professionalModel.findOne({ _id: professionalId, ...scopeFilter(tenant ?? organizationId) });
      if (!professional) throw new AppError(404, "Professional not found.", "PROFESSIONAL_NOT_FOUND");
      return { professional: professionalView(professional) };
    },

    async update({ tenant, organizationId, actorId, professionalId, body }) {
      const input = validateUpdateProfessionalBody(body);
      try {
        const professional = await professionalModel.findOneAndUpdate(
          { _id: professionalId, ...scopeFilter(tenant ?? organizationId) },
          { $set: { ...input, updatedBy: actorId } },
          { new: true, runValidators: true },
        );
        if (!professional) throw new AppError(404, "Professional not found.", "PROFESSIONAL_NOT_FOUND");
        return { professional: professionalView(professional) };
      } catch (error) {
        throw mapDuplicateEmployeeId(error) ?? error;
      }
    },

    async archive({ tenant, organizationId, actorId, professionalId }) {
      const scope = scopeFilter(tenant ?? organizationId);
      const updated = await professionalModel.findOneAndUpdate(
        { _id: professionalId, ...scope, status: "ACTIVE" },
        { $set: { status: "INACTIVE", updatedBy: actorId } },
        { new: true, runValidators: true },
      );
      const professional = updated ?? await professionalModel.findOne({ _id: professionalId, ...scope });
      if (!professional) throw new AppError(404, "Professional not found.", "PROFESSIONAL_NOT_FOUND");
      if (professional.status !== "INACTIVE") throw new AppError(404, "Professional not found.", "PROFESSIONAL_NOT_FOUND");
      return { professional: professionalView(professional) };
    },

    async restore({ tenant, organizationId, actorId, professionalId }) {
      const scope = scopeFilter(tenant ?? organizationId);
      try {
        const updated = await professionalModel.findOneAndUpdate(
          { _id: professionalId, ...scope, status: "INACTIVE" },
          { $set: { status: "ACTIVE", updatedBy: actorId } },
          { new: true, runValidators: true },
        );
        const professional = updated ?? await professionalModel.findOne({ _id: professionalId, ...scope });
        if (!professional) throw new AppError(404, "Professional not found.", "PROFESSIONAL_NOT_FOUND");
        if (professional.status !== "ACTIVE") throw new AppError(404, "Professional not found.", "PROFESSIONAL_NOT_FOUND");
        return { professional: professionalView(professional) };
      } catch (error) {
        throw mapDuplicateEmployeeId(error) ?? error;
      }
    },
  };
}
