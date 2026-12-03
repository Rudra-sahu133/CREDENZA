import { validateLicenseId } from "../validators/license.validators.js";

const organizationId = (req) => String(req.organization._id ?? req.organization.id);
const actorId = (req) => String(req.authenticatedUser._id ?? req.authenticatedUser.id);

export function createLicenseController(service) {
  return {
    async create(req, res, next) {
      try { return res.status(201).json(await service.create({ organizationId: organizationId(req), actorId: actorId(req), body: req.body })); }
      catch (error) { return next(error); }
    },
    async list(req, res, next) {
      try { return res.status(200).json(await service.list({ organizationId: organizationId(req), query: req.query })); }
      catch (error) { return next(error); }
    },
    async get(req, res, next) {
      try { return res.status(200).json(await service.get({ organizationId: organizationId(req), licenseId: validateLicenseId(req.params.licenseId) })); }
      catch (error) { return next(error); }
    },
    async update(req, res, next) {
      try { return res.status(200).json(await service.update({ organizationId: organizationId(req), actorId: actorId(req), licenseId: validateLicenseId(req.params.licenseId), body: req.body })); }
      catch (error) { return next(error); }
    },
    async renew(req, res, next) {
      try { return res.status(200).json(await service.renew({ organizationId: organizationId(req), actorId: actorId(req), licenseId: validateLicenseId(req.params.licenseId), body: req.body })); }
      catch (error) { return next(error); }
    },
    async archive(req, res, next) {
      try { return res.status(200).json(await service.archive({ organizationId: organizationId(req), actorId: actorId(req), licenseId: validateLicenseId(req.params.licenseId) })); }
      catch (error) { return next(error); }
    },
  };
}
