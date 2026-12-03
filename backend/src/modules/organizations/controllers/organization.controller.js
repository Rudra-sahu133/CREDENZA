import { validateActiveOrganizationBody } from "../validators/organization-context.validators.js";

function saveSession(session) {
  return new Promise((resolve, reject) => session.save((error) => error ? reject(error) : resolve()));
}

export function createOrganizationController(organizationService) {
  return {
    async getCurrent(req, res, next) {
      try {
        const result = await organizationService.getCurrentForUser(String(req.authenticatedUser._id), req.session.activeOrganizationId);
        if (result.organization && !req.session.activeOrganizationId) req.session.activeOrganizationId = result.organization.id;
        return res.status(200).json(result);
      } catch (error) {
        return next(error);
      }
    },

    async create(req, res, next) {
      try {
        const result = await organizationService.createForUser(
          String(req.authenticatedUser._id),
          req.body,
        );
        req.session.activeOrganizationId = result.organization.id;
        return res.status(201).json(result);
      } catch (error) {
        return next(error);
      }
    },

    async listAvailable(req, res, next) {
      try {
        const result = await organizationService.listAvailableForUser(String(req.authenticatedUser._id));
        return res.status(200).json(result);
      } catch (error) {
        return next(error);
      }
    },

    async selectActive(req, res, next) {
      try {
        const organizationId = validateActiveOrganizationBody(req.body);
        const result = await organizationService.selectActiveForUser(String(req.authenticatedUser._id), organizationId);
        req.session.activeOrganizationId = result.organization.id;
        await saveSession(req.session);
        return res.status(200).json(result);
      } catch (error) {
        return next(error);
      }
    },
  };
}
