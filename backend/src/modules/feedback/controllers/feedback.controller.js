import { validateCreateFeedbackBody } from "../validators/feedback.validators.js";

export function createFeedbackController(service) {
  return {
    async create(req, res, next) {
      try {
        const input = validateCreateFeedbackBody(req.body);
        const userId = String(req.authenticatedUser._id ?? req.authenticatedUser.id);
        const result = await service.submitFeedback({
          userId,
          workspaceContext: req.workspaceContext,
          input,
        });
        return res.status(201).json(result);
      } catch (error) {
        return next(error);
      }
    },
  };
}
