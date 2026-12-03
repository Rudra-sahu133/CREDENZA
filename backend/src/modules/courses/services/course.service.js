import { AppError } from "../../../utils/app-error.js";
import { validateCourseListQuery, validateCreateCourseBody, validateUpdateCourseBody } from "../validators/course.validators.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
function view(record) { return { id: String(record._id ?? record.id), name: record.name, code: record.code ?? null, provider: record.provider ?? null, description: record.description ?? null, category: record.category ?? null, creditsAvailable: record.creditsAvailable, duration: record.duration ?? null, durationUnit: record.durationUnit ?? null, status: record.status, createdAt: record.createdAt, updatedAt: record.updatedAt }; }
function duplicateCourse(error) { if (error?.code === 11000 && (error.keyPattern?.code || String(error.message).includes("uniq_course_organization_code"))) return new AppError(409, "A course with this code already exists in this organization.", "COURSE_CODE_TAKEN"); return null; }

export function createCourseService({ courseModel, assignmentModel }) {
  async function getRecord(organizationId, courseId) { const record = await courseModel.findOne({ _id: courseId, organization: organizationId }); if (!record) throw new AppError(404, "Course not found.", "COURSE_NOT_FOUND"); return record; }
  return {
    async create({ organizationId, actorId, body }) {
      const fields = validateCreateCourseBody(body);
      try { const record = await courseModel.create({ ...fields, organization: organizationId, createdBy: actorId, updatedBy: actorId, status: "ACTIVE" }); return { course: view(record) }; }
      catch (error) { throw duplicateCourse(error) ?? error; }
    },
    async list({ organizationId, query }) {
      const input = validateCourseListQuery(query); const filter = { organization: organizationId };
      if (input.status !== "ALL") filter.status = input.status;
      if (input.category) filter.category = input.category;
      if (input.search) { const regex = new RegExp(escapeRegex(input.search), "iu"); filter.$or = ["name", "code", "provider", "description", "category"].map((field) => ({ [field]: regex })); }
      const direction = input.sortOrder === "asc" ? 1 : -1;
      const [records, total] = await Promise.all([courseModel.find(filter).sort({ [input.sortBy]: direction, _id: 1 }).skip((input.page - 1) * input.limit).limit(input.limit), courseModel.countDocuments(filter)]);
      return { courses: records.map(view), pagination: { page: input.page, limit: input.limit, total, totalPages: Math.ceil(total / input.limit) } };
    },
    async get({ organizationId, courseId }) { return { course: view(await getRecord(organizationId, courseId)) }; },
    async update({ organizationId, actorId, courseId, body }) {
      await getRecord(organizationId, courseId); const fields = validateUpdateCourseBody(body);
      if (Object.hasOwn(fields, "creditsAvailable") && assignmentModel) {
        const overLimit = await assignmentModel.findOne({ organization: organizationId, course: courseId, creditsEarned: { $gt: fields.creditsAvailable } });
        if (overLimit) throw new AppError(409, "Available credits cannot be reduced below credits already earned.", "COURSE_CREDITS_IN_USE");
      }
      try { const record = await courseModel.findOneAndUpdate({ _id: courseId, organization: organizationId, status: "ACTIVE" }, { $set: { ...fields, updatedBy: actorId } }, { new: true, runValidators: true });
        if (!record) { const existing = await getRecord(organizationId, courseId); if (existing.status === "INACTIVE") throw new AppError(409, "Archived courses are read-only.", "COURSE_INACTIVE"); throw new AppError(409, "Course changed while you were editing it.", "COURSE_CHANGED"); }
        return { course: view(record) };
      } catch (error) { throw duplicateCourse(error) ?? error; }
    },
    async archive({ organizationId, actorId, courseId }) {
      const updated = await courseModel.findOneAndUpdate({ _id: courseId, organization: organizationId, status: "ACTIVE" }, { $set: { status: "INACTIVE", updatedBy: actorId } }, { new: true, runValidators: true });
      const record = updated ?? await getRecord(organizationId, courseId); return { course: view(record) };
    },
  };
}
