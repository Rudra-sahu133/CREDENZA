import { resolveTenantFromRequest } from "../../workspaces/services/workspace-scope.js";
import { validateAssignmentId } from "../validators/course-assignment.validators.js";

const actorId = (req) => String(req.authenticatedUser._id ?? req.authenticatedUser.id);
export function createCourseAssignmentController(service) {
  return {
    async create(req, res, next) { try { return res.status(201).json(await service.create({ tenant: resolveTenantFromRequest(req), actorId: actorId(req), body: req.body })); } catch (error) { return next(error); } },
    async list(req, res, next) { try { return res.status(200).json(await service.list({ tenant: resolveTenantFromRequest(req), query: req.query })); } catch (error) { return next(error); } },
    async get(req, res, next) { try { return res.status(200).json(await service.get({ tenant: resolveTenantFromRequest(req), assignmentId: validateAssignmentId(req.params.assignmentId) })); } catch (error) { return next(error); } },
    async update(req, res, next) { try { return res.status(200).json(await service.update({ tenant: resolveTenantFromRequest(req), actorId: actorId(req), assignmentId: validateAssignmentId(req.params.assignmentId), body: req.body })); } catch (error) { return next(error); } },
    async cancel(req, res, next) { try { return res.status(200).json(await service.cancel({ tenant: resolveTenantFromRequest(req), actorId: actorId(req), assignmentId: validateAssignmentId(req.params.assignmentId) })); } catch (error) { return next(error); } },
  };
}
