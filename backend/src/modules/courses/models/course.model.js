import mongoose from "mongoose";

const courseSchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null, immutable: true },
  organization: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", default: null, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  code: { type: String, trim: true, uppercase: true, default: null, maxlength: 80 },
  provider: { type: String, trim: true, default: null, maxlength: 160 },
  description: { type: String, trim: true, default: null, maxlength: 2000 },
  category: { type: String, trim: true, default: null, maxlength: 100 },
  creditsAvailable: { type: Number, min: 0, max: 10000, required: true, default: 0 },
  duration: { type: Number, min: 0, max: 100000, default: null },
  durationUnit: { type: String, enum: ["HOURS", "DAYS", "WEEKS", "MONTHS"], default: null },
  status: { type: String, enum: ["ACTIVE", "INACTIVE"], required: true, default: "ACTIVE" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

courseSchema.pre("validate", function validateDuration() {
  if (!this.organization && !this.workspace) this.invalidate("organization", "An organization or workspace is required.");
  const hasDuration = this.duration !== null && this.duration !== undefined;
  const hasUnit = this.durationUnit !== null && this.durationUnit !== undefined;
  if (hasDuration !== hasUnit) this.invalidate("durationUnit", "Duration and duration unit must be provided together.");
});

courseSchema.index({ organization: 1, status: 1, name: 1 }, { name: "idx_course_organization_status_name" });
courseSchema.index({ organization: 1, category: 1 }, { name: "idx_course_organization_category" });
courseSchema.index({ workspace: 1, status: 1, name: 1 }, { name: "idx_course_workspace_status_name" });
courseSchema.index({ workspace: 1, category: 1 }, { name: "idx_course_workspace_category" });
courseSchema.index({ organization: 1, code: 1 }, { unique: true, name: "uniq_course_organization_code", partialFilterExpression: { organization: { $type: "objectId" }, code: { $type: "string" } } });
courseSchema.index({ workspace: 1, code: 1 }, { unique: true, name: "uniq_course_workspace_code", partialFilterExpression: { workspace: { $type: "objectId" }, code: { $type: "string" } } });

const Course = mongoose.models.Course || mongoose.model("Course", courseSchema);
export default Course;
