export function createOrganizationController(organizationService) {
  return {
    async getCurrent(req, res, next) {
      try {
        const result = await organizationService.getCurrentForUser(String(req.authenticatedUser._id));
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
        return res.status(201).json(result);
      } catch (error) {
        return next(error);
      }
    },
  };
}
