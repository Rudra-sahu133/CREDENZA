import mongoose from "mongoose";

const membershipSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    immutable: true,
  },
  organization: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Organization",
    required: true,
    immutable: true,
  },
  role: {
    type: String,
    enum: ["ORG_ADMIN"],
    required: true,
    immutable: true,
  },
  status: {
    type: String,
    enum: ["PROVISIONING", "ACTIVE", "INACTIVE"],
    required: true,
    default: "PROVISIONING",
  },
  joinedAt: {
    type: Date,
    default: Date.now,
  },
}, { timestamps: true });

membershipSchema.index(
  { user: 1, organization: 1 },
  { unique: true, name: "uniq_membership_user_organization" },
);

const Membership = mongoose.models.Membership || mongoose.model("Membership", membershipSchema);

export default Membership;
