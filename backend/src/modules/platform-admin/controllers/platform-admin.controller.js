import {
  validateAcquisitionQuery,
  validateActivityQuery,
  validateOrganizationListQuery,
  validatePlatformId,
  validateUserListQuery,
} from "../validators/platform-admin.validators.js";

export function createPlatformAdminController(service) {
  return {
    async overview(_req, res, next) {
      try { return res.status(200).json(await service.getOverview()); }
      catch (error) { return next(error); }
    },
    async reports(_req, res, next) {
      try { return res.status(200).json(await service.getReports()); }
      catch (error) { return next(error); }
    },
    async acquisition(req, res, next) {
      try { return res.status(200).json(await service.getDailyAcquisition(validateAcquisitionQuery(req.query))); }
      catch (error) { return next(error); }
    },
    async listOrganizations(req, res, next) {
      try { return res.status(200).json(await service.listOrganizations(validateOrganizationListQuery(req.query))); }
      catch (error) { return next(error); }
    },
    async getOrganization(req, res, next) {
      try { return res.status(200).json(await service.getOrganizationDetail(validatePlatformId(req.params.organizationId, "organization"))); }
      catch (error) { return next(error); }
    },
    async listUsers(req, res, next) {
      try { return res.status(200).json(await service.listUsers(validateUserListQuery(req.query))); }
      catch (error) { return next(error); }
    },
    async getUser(req, res, next) {
      try { return res.status(200).json(await service.getUserDetail(validatePlatformId(req.params.userId, "user"))); }
      catch (error) { return next(error); }
    },
    async activity(req, res, next) {
      try { return res.status(200).json(await service.getRecentActivity(validateActivityQuery(req.query))); }
      catch (error) { return next(error); }
    },
  };
}
