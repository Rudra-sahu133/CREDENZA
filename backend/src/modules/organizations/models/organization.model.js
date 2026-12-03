import mongoose from "mongoose";

const organizationSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  slug: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 100,
    match: /^[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*$/u,
  },
  industry: {
    type: String,
    trim: true,
    maxlength: 100,
    default: null,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    immutable: true,
  },
  status: {
    type: String,
    enum: ["PROVISIONING", "ACTIVE", "INACTIVE"],
    required: true,
    default: "PROVISIONING",
  },
  membershipMutationLock: {
    token: { type: String, default: null, select: false },
    expiresAt: { type: Date, default: null, select: false },
  },
}, { timestamps: true });

organizationSchema.index({ slug: 1 }, { unique: true, name: "uniq_organization_slug" });
// A user may participate in other organizations later, but can only create one
// organization through the initial onboarding flow.
organizationSchema.index({ createdBy: 1 }, { unique: true, name: "uniq_organization_creator" });

const Organization = mongoose.models.Organization || mongoose.model("Organization", organizationSchema);

export default Organization;
