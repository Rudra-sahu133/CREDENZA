import { AppError } from "../../../utils/app-error.js";
import { scopeCreateFields, scopeFilter } from "../../workspaces/services/workspace-scope.js";
import { validateAssignmentListQuery, validateCreateAssignmentBody, validateUpdateAssignmentBody } from "../validators/course-assignment.validators.js";

function view(record, course, professional) {
  return { id: String(record._id ?? record.id), course: course ? { id: String(course._id ?? course.id), name: course.name, code: course.code ?? null, creditsAvailable: course.creditsAvailable } : null, professional: professional ? { id: String(professional._id ?? professional.id), firstName: professional.firstName, lastName: professional.lastName, employeeId: professional.employeeId ?? null } : null, status: record.status, assignedAt: record.assignedAt, startDate: record.startDate ?? null, completionDate: record.completionDate ?? null, creditsEarned: record.creditsEarned, notes: record.notes ?? null, cancelledAt: record.cancelledAt ?? null, createdAt: record.createdAt, updatedAt: record.updatedAt };
}
function duplicateAssignment(error) { if (error?.code === 11000) return new AppError(409, "This professional already has an active assignment for this course.", "COURSE_ASSIGNMENT_EXISTS"); return null; }

export function createCourseAssignmentService({ assignmentModel, courseModel, professionalModel, now = () => new Date() }) {
  async function getRecord(tenant, assignmentId) { const record = await assignmentModel.findOne({ _id: assignmentId, ...scopeFilter(tenant) }); if (!record) throw new AppError(404, "Course assignment not found.", "COURSE_ASSIGNMENT_NOT_FOUND"); return record; }
  async function related(tenant, record) {
    const scope = scopeFilter(tenant);
    const [course, professional] = await Promise.all([courseModel.findOne({ _id: record.course, ...scope }), professionalModel.findOne({ _id: record.professional, ...scope })]);
    return { course, professional };
  }
  async function serialize(tenant, record) { const { course, professional } = await related(tenant, record); return view(record, course, professional); }
  async function assertCredits(courseId, tenant, creditsEarned) {
    const course = await courseModel.findOne({ _id: courseId, ...scopeFilter(tenant) });
    if (!course) throw new AppError(404, "Course not found.", "COURSE_NOT_FOUND");
    if (creditsEarned > course.creditsAvailable) throw new AppError(400, "Credits earned cannot exceed course credits available.", "CREDITS_EXCEED_COURSE");
    return course;
  }
  return {
    async create({ tenant, organizationId, actorId, body }) {
      const scope = tenant ?? organizationId;
      const filter = scopeFilter(scope);
      const input = validateCreateAssignmentBody(body, now());
      const [course, professional] = await Promise.all([courseModel.findOne({ _id: input.courseId, ...filter }), professionalModel.findOne({ _id: input.professionalId, ...filter })]);
      if (!course) throw new AppError(404, "Course not found.", "COURSE_NOT_FOUND");
      if (course.status !== "ACTIVE") throw new AppError(409, "Archived courses cannot receive new assignments.", "COURSE_INACTIVE");
      if (!professional) throw new AppError(404, "Professional not found.", "PROFESSIONAL_NOT_FOUND");
      if (input.creditsEarned > course.creditsAvailable) throw new AppError(400, "Credits earned cannot exceed course credits available.", "CREDITS_EXCEED_COURSE");
      const { courseId, professionalId, ...fields } = input;
      try { const record = await assignmentModel.create({ ...fields, course: courseId, professional: professionalId, ...scopeCreateFields(scope), createdBy: actorId, updatedBy: actorId, isOpen: ["NOT_STARTED", "IN_PROGRESS"].includes(fields.status) }); return { assignment: view(record, course, professional) }; }
      catch (error) { throw duplicateAssignment(error) ?? error; }
    },
    async list({ tenant, organizationId, query }) {
      const scope = tenant ?? organizationId;
      const input = validateAssignmentListQuery(query); const filter = scopeFilter(scope);
      if (input.courseId) filter.course = input.courseId;
      if (input.professionalId) filter.professional = input.professionalId;
      if (input.status === "OPEN") filter.status = { $ne: "CANCELLED" };
      else if (input.status !== "ALL") filter.status = input.status;
      const direction = input.sortOrder === "asc" ? 1 : -1;
      const [records, total] = await Promise.all([assignmentModel.find(filter).sort({ [input.sortBy]: direction, _id: 1 }).skip((input.page - 1) * input.limit).limit(input.limit), assignmentModel.countDocuments(filter)]);
      const courseIds = [...new Set(records.map((record) => String(record.course)))]; const professionalIds = [...new Set(records.map((record) => String(record.professional)))];
      const baseScope = scopeFilter(scope);
      const [courses, professionals] = await Promise.all([
        courseIds.length ? courseModel.find({ ...baseScope, _id: { $in: courseIds } }) : [],
        professionalIds.length ? professionalModel.find({ ...baseScope, _id: { $in: professionalIds } }) : [],
      ]);
      const courseMap = new Map(courses.map((item) => [String(item._id ?? item.id), item])); const professionalMap = new Map(professionals.map((item) => [String(item._id ?? item.id), item]));
      return { assignments: records.map((record) => view(record, courseMap.get(String(record.course)), professionalMap.get(String(record.professional)))), pagination: { page: input.page, limit: input.limit, total, totalPages: Math.ceil(total / input.limit) } };
    },
    async get({ tenant, organizationId, assignmentId }) {
      const scope = tenant ?? organizationId;
      return { assignment: await serialize(scope, await getRecord(scope, assignmentId)) };
    },
    async update({ tenant, organizationId, actorId, assignmentId, body }) {
      const scope = tenant ?? organizationId;
      const current = await getRecord(scope, assignmentId);
      if (["COMPLETED", "CANCELLED"].includes(current.status)) throw new AppError(409, "Completed and cancelled assignments are preserved as read-only history.", "ASSIGNMENT_HISTORY_READ_ONLY");
      const fields = validateUpdateAssignmentBody(body, current);
      const creditsEarned = fields.creditsEarned ?? current.creditsEarned;
      await assertCredits(current.course, scope, creditsEarned);
      const set = { ...fields, updatedBy: actorId };
      if (fields.status === "CANCELLED") { set.cancelledAt = now(); set.isOpen = false; }
      else if (fields.status === "COMPLETED") set.isOpen = false;
      const allowedCurrent = current.status === "NOT_STARTED" ? "NOT_STARTED" : "IN_PROGRESS";
      try {
        const record = await assignmentModel.findOneAndUpdate({ _id: assignmentId, ...scopeFilter(scope), status: allowedCurrent, isOpen: true }, { $set: set }, { new: true, runValidators: true });
        if (!record) throw new AppError(409, "Assignment changed while you were editing it.", "ASSIGNMENT_CHANGED");
        return { assignment: await serialize(scope, record) };
      } catch (error) { throw duplicateAssignment(error) ?? error; }
    },
    async cancel({ tenant, organizationId, actorId, assignmentId }) {
      const scope = tenant ?? organizationId;
      const record = await assignmentModel.findOneAndUpdate({ _id: assignmentId, ...scopeFilter(scope), status: { $in: ["NOT_STARTED", "IN_PROGRESS"] }, isOpen: true }, { $set: { status: "CANCELLED", isOpen: false, cancelledAt: now(), updatedBy: actorId } }, { new: true, runValidators: true });
      if (record) return { assignment: await serialize(scope, record) };
      const current = await getRecord(scope, assignmentId);
      if (current.status === "CANCELLED") return { assignment: await serialize(scope, current) };
      throw new AppError(409, "Completed assignments cannot be cancelled; their history is preserved.", "ASSIGNMENT_HISTORY_READ_ONLY");
    },
  };
}
