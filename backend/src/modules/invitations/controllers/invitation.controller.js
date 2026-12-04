import { AppError } from "../../../utils/app-error.js";
import { validateObjectId, validateInvitationToken } from "../validators/invitation.validators.js";

function saveSession(session) {
  return new Promise((resolve, reject) => session.save((error) => error ? reject(error) : resolve()));
}

export function createInvitationController(service) {
  return {
    async create(req, res, next) {
      try {
        const result = await service.create({ organization: req.organization, inviter: req.authenticatedUser, body: req.body });
        return res.status(201).json(result);
      } catch (error) { return next(error); }
    },
    async list(req, res, next) {
      try { return res.status(200).json(await service.list(String(req.organization._id))); }
      catch (error) { return next(error); }
    },
    async resend(req, res, next) {
      try {
        const invitationId = validateObjectId(req.params.invitationId);
        return res.status(200).json(await service.resend({ organization: req.organization, invitationId }));
      } catch (error) { return next(error); }
    },
    async revoke(req, res, next) {
      try {
        const invitationId = validateObjectId(req.params.invitationId);
        return res.status(200).json(await service.revoke({ organizationId: String(req.organization._id), invitationId }));
      } catch (error) { return next(error); }
    },
    async accept(req, res, next) {
      try {
        if (Object.keys(req.body ?? {}).some((key) => key !== "token")) throw new AppError(400, "Only the invitation token may be provided.");
        const token = validateInvitationToken(req.body?.token);
        const result = await service.accept({ user: req.authenticatedUser, token, session: req.session });
        await saveSession(req.session);
        return res.status(200).json(result);
      } catch (error) { return next(error); }
    },
    async listInbox(req, res, next) {
      try { return res.status(200).json(await service.listInbox({ user: req.authenticatedUser })); }
      catch (error) { return next(error); }
    },
    async acceptInbox(req, res, next) {
      try {
        const invitationId = validateObjectId(req.params.invitationId);
        return res.status(200).json(await service.acceptFromInbox({ user: req.authenticatedUser, invitationId }));
      } catch (error) { return next(error); }
    },
    async rejectInbox(req, res, next) {
      try {
        const invitationId = validateObjectId(req.params.invitationId);
        return res.status(200).json(await service.rejectFromInbox({ user: req.authenticatedUser, invitationId }));
      } catch (error) { return next(error); }
    },
  };
}
