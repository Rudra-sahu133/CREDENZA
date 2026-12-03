import { validateObjectId } from "../../invitations/validators/invitation.validators.js";
import { AppError } from "../../../utils/app-error.js";

export function createMembershipController(service) {
  return {
    async list(req, res, next) {
      try { return res.status(200).json(await service.listForOrganization(String(req.organization._id))); }
      catch (error) { return next(error); }
    },
    async updateRole(req, res, next) {
      try {
        const membershipId = validateObjectId(req.params.membershipId, "membership");
        const { role } = req.body ?? {};
        if (!req.body || typeof req.body !== "object" || Array.isArray(req.body) || Object.keys(req.body).some((key) => key !== "role")) throw new AppError(400, "Only role may be provided.");
        return res.status(200).json(await service.updateRole({ organizationId: String(req.organization._id), membershipId, role: typeof role === "string" ? role.trim().toUpperCase() : role }));
      } catch (error) { return next(error); }
    },
    async updateStatus(req, res, next) {
      try {
        const membershipId = validateObjectId(req.params.membershipId, "membership");
        const { status } = req.body ?? {};
        if (!req.body || typeof req.body !== "object" || Array.isArray(req.body) || Object.keys(req.body).some((key) => key !== "status")) throw new AppError(400, "Only status may be provided.");
        return res.status(200).json(await service.updateStatus({ organizationId: String(req.organization._id), membershipId, status: typeof status === "string" ? status.trim().toUpperCase() : status }));
      } catch (error) { return next(error); }
    },
  };
}
