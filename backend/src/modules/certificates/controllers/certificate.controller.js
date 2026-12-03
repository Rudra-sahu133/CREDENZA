import { validateCertificateId } from "../validators/certificate.validators.js";

function actorId(req) { return String(req.authenticatedUser._id ?? req.authenticatedUser.id); }

export function createCertificateController(service) {
  return {
    async create(req, res, next) {
      try { return res.status(201).json(await service.create({ organizationId: String(req.organization._id ?? req.organization.id), actorId: actorId(req), body: req.body })); }
      catch (error) { return next(error); }
    },
    async list(req, res, next) {
      try { return res.status(200).json(await service.list({ organizationId: String(req.organization._id ?? req.organization.id), query: req.query })); }
      catch (error) { return next(error); }
    },
    async get(req, res, next) {
      try { return res.status(200).json(await service.get({ organizationId: String(req.organization._id ?? req.organization.id), certificateId: validateCertificateId(req.params.certificateId) })); }
      catch (error) { return next(error); }
    },
    async update(req, res, next) {
      try { return res.status(200).json(await service.update({ organizationId: String(req.organization._id ?? req.organization.id), actorId: actorId(req), certificateId: validateCertificateId(req.params.certificateId), body: req.body })); }
      catch (error) { return next(error); }
    },
    async archive(req, res, next) {
      try { return res.status(200).json(await service.archive({ organizationId: String(req.organization._id ?? req.organization.id), actorId: actorId(req), certificateId: validateCertificateId(req.params.certificateId) })); }
      catch (error) { return next(error); }
    },
  };
}
