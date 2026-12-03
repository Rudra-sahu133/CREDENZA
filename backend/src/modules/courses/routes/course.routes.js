import { Router } from "express";
import { requireAuthenticatedUser } from "../../../middleware/require-authenticated-user.js";
import { requireFrontendOrigin } from "../../../middleware/require-frontend-origin.js";
import { requireOrganizationMembership } from "../../../middleware/require-organization-membership.js";
import { AppError } from "../../../utils/app-error.js";
import { createCourseController } from "../controllers/course.controller.js";
import { createCourseService } from "../services/course.service.js";

function requireCourseWrite(req, _res, next) { if (!["ORG_ADMIN", "OPERATIONS"].includes(req.organizationMembership?.role)) return next(new AppError(403, "You do not have permission to manage courses.", "COURSE_WRITE_FORBIDDEN")); return next(); }
function requireCourseArchive(req, _res, next) { if (req.organizationMembership?.role !== "ORG_ADMIN") return next(new AppError(403, "Organization Admin access is required to archive courses.", "ORG_ADMIN_REQUIRED")); return next(); }
export function createCourseRouter({ config, userModel, organizationModel, membershipModel, courseModel, assignmentModel }) {
  const router = Router(); const controller = createCourseController(createCourseService({ courseModel, assignmentModel }));
  router.use(requireAuthenticatedUser(userModel), requireFrontendOrigin(config.frontendUrl), requireOrganizationMembership({ membershipModel, organizationModel }));
  router.get("/", controller.list); router.post("/", requireCourseWrite, controller.create); router.get("/:courseId", controller.get); router.patch("/:courseId", requireCourseWrite, controller.update); router.delete("/:courseId", requireCourseArchive, controller.archive);
  return router;
}
