import { resolveTenantFromRequest } from "../../workspaces/services/workspace-scope.js";
import { validateProfessionalId, validateProfessionalListQuery } from "../validators/professional.validators.js";

function userId(req) {
  return String(req.authenticatedUser._id ?? req.authenticatedUser.id);
}

export function createProfessionalController(service) {
  return {
    async create(req, res, next) {
      try {
        const result = await service.create({
          tenant: resolveTenantFromRequest(req),
          actorId: userId(req),
          body: req.body,
        });
        return res.status(201).json(result);
      } catch (error) { return next(error); }
    },

    async list(req, res, next) {
      try {
        const result = await service.list({
          tenant: resolveTenantFromRequest(req),
          query: validateProfessionalListQuery(req.query),
        });
        return res.status(200).json(result);
      } catch (error) { return next(error); }
    },

    async get(req, res, next) {
      try {
        const result = await service.get({
          tenant: resolveTenantFromRequest(req),
          professionalId: validateProfessionalId(req.params.professionalId),
        });
        return res.status(200).json(result);
      } catch (error) { return next(error); }
    },

    async update(req, res, next) {
      try {
        const result = await service.update({
          tenant: resolveTenantFromRequest(req),
          actorId: userId(req),
          professionalId: validateProfessionalId(req.params.professionalId),
          body: req.body,
        });
        return res.status(200).json(result);
      } catch (error) { return next(error); }
    },

    async archive(req, res, next) {
      try {
        const result = await service.archive({
          tenant: resolveTenantFromRequest(req),
          actorId: userId(req),
          professionalId: validateProfessionalId(req.params.professionalId),
        });
        return res.status(200).json(result);
      } catch (error) { return next(error); }
    },

    async restore(req, res, next) {
      try {
        const result = await service.restore({
          tenant: resolveTenantFromRequest(req),
          actorId: userId(req),
          professionalId: validateProfessionalId(req.params.professionalId),
        });
        return res.status(200).json(result);
      } catch (error) { return next(error); }
    },
  };
}
