import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireFrontendOrigin } from "../../../middleware/require-frontend-origin.js";
import { requireOrganizationMembership } from "../../../middleware/require-organization-membership.js";
import { AppError } from "../../../utils/app-error.js";
import { createCourseAssignmentController } from "../controllers/course-assignment.controller.js";
import { createCourseAssignmentService } from "../services/course-assignment.service.js";

function requireAssignmentWrite(req, _res, next) { if (!["ORG_ADMIN", "OPERATIONS"].includes(req.organizationMembership?.role)) return next(new AppError(403, "You do not have permission to manage course assignments.", "COURSE_ASSIGNMENT_WRITE_FORBIDDEN")); return next(); }
export function createCourseAssignmentRouter({ config, userModel, organizationModel, membershipModel, assignmentModel, courseModel, professionalModel }) {
  const router = Router(); const controller = createCourseAssignmentController(createCourseAssignmentService({ assignmentModel, courseModel, professionalModel }));
  router.use(requireAuthenticatedUser(userModel), requireFrontendOrigin(config.frontendUrl), requireOrganizationMembership({ membershipModel, organizationModel }));
  router.get("/", controller.list); router.post("/", requireAssignmentWrite, controller.create); router.get("/:assignmentId", controller.get); router.patch("/:assignmentId", requireAssignmentWrite, controller.update); router.delete("/:assignmentId", requireAssignmentWrite, controller.cancel);
  return router;
}
