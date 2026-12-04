import mongoose from "mongoose";

function utcDateOnly(value) {
  if (value == null || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

const assignmentSchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null, immutable: true },
  organization: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", default: null, immutable: true },
  course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true, immutable: true },
  professional: { type: mongoose.Schema.Types.ObjectId, ref: "Professional", required: true, immutable: true },
  status: { type: String, enum: ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"], required: true, default: "NOT_STARTED" },
  isOpen: { type: Boolean, required: true, default: true },
  assignedAt: { type: Date, required: true, set: utcDateOnly },
  startDate: { type: Date, default: null, set: utcDateOnly },
  completionDate: { type: Date, default: null, set: utcDateOnly },
  creditsEarned: { type: Number, min: 0, max: 10000, required: true, default: 0 },
  notes: { type: String, trim: true, default: null, maxlength: 1000 },
  cancelledAt: { type: Date, default: undefined },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

assignmentSchema.pre("validate", function validateOpenState() {
  if (!this.organization && !this.workspace) this.invalidate("organization", "An organization or workspace is required.");
  const expectedOpen = ["NOT_STARTED", "IN_PROGRESS"].includes(this.status);
  if (this.isOpen !== expectedOpen) this.invalidate("isOpen", "Only not-started and in-progress assignments can remain open.");
});

assignmentSchema.index({ organization: 1, professional: 1, status: 1, assignedAt: -1 }, { name: "idx_course_assignment_org_professional_status_date" });
assignmentSchema.index({ organization: 1, course: 1, status: 1, assignedAt: -1 }, { name: "idx_course_assignment_org_course_status_date" });
assignmentSchema.index({ workspace: 1, professional: 1, status: 1, assignedAt: -1 }, { name: "idx_course_assignment_workspace_professional_status_date" });
assignmentSchema.index({ workspace: 1, course: 1, status: 1, assignedAt: -1 }, { name: "idx_course_assignment_workspace_course_status_date" });
assignmentSchema.index({ organization: 1, course: 1, professional: 1 }, { unique: true, name: "uniq_open_course_assignment", partialFilterExpression: { organization: { $type: "objectId" }, isOpen: true } });
assignmentSchema.index({ workspace: 1, course: 1, professional: 1 }, { unique: true, name: "uniq_open_workspace_course_assignment", partialFilterExpression: { workspace: { $type: "objectId" }, isOpen: true } });

const CourseAssignment = mongoose.models.CourseAssignment || mongoose.model("CourseAssignment", assignmentSchema);
export default CourseAssignment;
