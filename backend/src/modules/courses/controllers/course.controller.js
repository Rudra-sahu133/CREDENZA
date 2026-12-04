import { resolveTenantFromRequest } from "../../workspaces/services/workspace-scope.js";
import { validateCourseId } from "../validators/course.validators.js";

const actorId = (req) => String(req.authenticatedUser._id ?? req.authenticatedUser.id);
export function createCourseController(service) {
  return {
    async create(req, res, next) { try { return res.status(201).json(await service.create({ tenant: resolveTenantFromRequest(req), actorId: actorId(req), body: req.body })); } catch (error) { return next(error); } },
    async list(req, res, next) { try { return res.status(200).json(await service.list({ tenant: resolveTenantFromRequest(req), query: req.query })); } catch (error) { return next(error); } },
    async get(req, res, next) { try { return res.status(200).json(await service.get({ tenant: resolveTenantFromRequest(req), courseId: validateCourseId(req.params.courseId) })); } catch (error) { return next(error); } },
    async update(req, res, next) { try { return res.status(200).json(await service.update({ tenant: resolveTenantFromRequest(req), actorId: actorId(req), courseId: validateCourseId(req.params.courseId), body: req.body })); } catch (error) { return next(error); } },
    async archive(req, res, next) { try { return res.status(200).json(await service.archive({ tenant: resolveTenantFromRequest(req), actorId: actorId(req), courseId: validateCourseId(req.params.courseId) })); } catch (error) { return next(error); } },
  };
}
