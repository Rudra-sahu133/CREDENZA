import mongoose from "mongoose";

const professionalSchema = new mongoose.Schema({
  workspace: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Workspace",
    default: null,
    immutable: true,
  },
  organization: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Organization",
    default: null,
    immutable: true,
  },
  firstName: {
    type: String,
    required: true,
    trim: true,
  },
  lastName: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    trim: true,
    lowercase: true,
    maxlength: 320,
    default: null,
  },
  phone: {
    type: String,
    trim: true,
    default: null,
  },
  jobTitle: {
    type: String,
    trim: true,
    default: null,
  },
  department: {
    type: String,
    trim: true,
    default: null,
  },
  profession: {
    type: String,
    enum: ["CPA", "ATTORNEY", "OTHER"],
    default: null,
  },
  employeeId: {
    type: String,
    trim: true,
    uppercase: true,
    default: null,
  },
  status: {
    type: String,
    enum: ["ACTIVE", "INACTIVE"],
    required: true,
    default: "ACTIVE",
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    immutable: true,
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
}, { timestamps: true });

professionalSchema.pre("validate", function validateTenantOwnership() {
  if (!this.organization && !this.workspace) {
    this.invalidate("organization", "An organization or workspace is required.");
  }
});

professionalSchema.index(
  { organization: 1, status: 1 },
  { name: "idx_professional_organization_status" },
);
professionalSchema.index(
  { workspace: 1, status: 1 },
  { name: "idx_professional_workspace_status" },
);
professionalSchema.index(
  { organization: 1, employeeId: 1 },
  {
    unique: true,
    name: "uniq_professional_organization_employee_id",
    partialFilterExpression: { organization: { $type: "objectId" }, employeeId: { $type: "string" } },
  },
);
professionalSchema.index(
  { workspace: 1, employeeId: 1 },
  {
    unique: true,
    name: "uniq_professional_workspace_employee_id",
    partialFilterExpression: { workspace: { $type: "objectId" }, employeeId: { $type: "string" } },
  },
);

const Professional = mongoose.models.Professional || mongoose.model("Professional", professionalSchema);

export default Professional;
