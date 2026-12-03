import { validateProfessionalId, validateProfessionalListQuery } from "../validators/professional.validators.js";

function userId(req) {
  return String(req.authenticatedUser._id ?? req.authenticatedUser.id);
}

export function createProfessionalController(service) {
  return {
    async create(req, res, next) {
      try {
        const result = await service.create({
          organizationId: String(req.organization._id ?? req.organization.id),
          actorId: userId(req),
          body: req.body,
        });
        return res.status(201).json(result);
      } catch (error) { return next(error); }
    },

    async list(req, res, next) {
      try {
        const result = await service.list({
          organizationId: String(req.organization._id ?? req.organization.id),
          query: validateProfessionalListQuery(req.query),
        });
        return res.status(200).json(result);
      } catch (error) { return next(error); }
    },

    async get(req, res, next) {
      try {
        const result = await service.get({
          organizationId: String(req.organization._id ?? req.organization.id),
          professionalId: validateProfessionalId(req.params.professionalId),
        });
        return res.status(200).json(result);
      } catch (error) { return next(error); }
    },

    async update(req, res, next) {
      try {
        const result = await service.update({
          organizationId: String(req.organization._id ?? req.organization.id),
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
          organizationId: String(req.organization._id ?? req.organization.id),
          actorId: userId(req),
          professionalId: validateProfessionalId(req.params.professionalId),
        });
        return res.status(200).json(result);
      } catch (error) { return next(error); }
    },

    async restore(req, res, next) {
      try {
        const result = await service.restore({
          organizationId: String(req.organization._id ?? req.organization.id),
          actorId: userId(req),
          professionalId: validateProfessionalId(req.params.professionalId),
        });
        return res.status(200).json(result);
      } catch (error) { return next(error); }
    },
  };
}
