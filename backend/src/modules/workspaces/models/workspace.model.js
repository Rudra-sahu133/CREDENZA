import mongoose from "mongoose";

const workspaceSchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ["PERSONAL", "ORGANIZATION"],
    required: true,
    immutable: true,
  },
  status: {
    type: String,
    enum: ["PROVISIONING", "ACTIVE", "INACTIVE"],
    required: true,
    default: "PROVISIONING",
  },
  ownerUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
    immutable: true,
  },
  organizationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Organization",
    default: null,
    immutable: true,
  },
}, { timestamps: true, autoIndex: false });

workspaceSchema.pre("validate", function validateWorkspaceOwnership() {
  const hasOwner = this.ownerUserId !== null && this.ownerUserId !== undefined;
  const hasOrganization = this.organizationId !== null && this.organizationId !== undefined;

  if (this.type === "PERSONAL") {
    if (!hasOwner) this.invalidate("ownerUserId", "Personal workspaces require an owner.");
    if (hasOrganization) this.invalidate("organizationId", "Personal workspaces cannot reference an organization.");
  } else if (this.type === "ORGANIZATION") {
    if (!hasOrganization) this.invalidate("organizationId", "Organization workspaces require an organization.");
    if (hasOwner) this.invalidate("ownerUserId", "Organization workspaces cannot have a personal owner.");
  }
});

workspaceSchema.index(
  { ownerUserId: 1 },
  {
    unique: true,
    name: "uniq_workspace_personal_owner",
    partialFilterExpression: {
      type: "PERSONAL",
      ownerUserId: { $type: "objectId" },
    },
  },
);
workspaceSchema.index(
  { organizationId: 1 },
  {
    unique: true,
    name: "uniq_workspace_organization",
    partialFilterExpression: {
      type: "ORGANIZATION",
      organizationId: { $type: "objectId" },
    },
  },
);
workspaceSchema.index({ type: 1, status: 1 }, { name: "idx_workspace_type_status" });

const Workspace = mongoose.models.Workspace || mongoose.model("Workspace", workspaceSchema);

export default Workspace;
