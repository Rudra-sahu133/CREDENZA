import mongoose from "mongoose";

const invitationSchema = new mongoose.Schema({
  organization: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, immutable: true },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 320, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/ },
  role: { type: String, enum: ["ORG_ADMIN", "OPERATIONS", "STAFF"], required: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  status: { type: String, enum: ["PENDING", "ACCEPTED", "REJECTED", "EXPIRED", "REVOKED"], required: true, default: "PENDING" },
  expiresAt: { type: Date, required: true },
  acceptedAt: { type: Date, default: null },
  rejectedAt: { type: Date, default: null },
}, { timestamps: true });

invitationSchema.index(
  { organization: 1, email: 1 },
  { unique: true, partialFilterExpression: { status: "PENDING" }, name: "uniq_pending_invitation_org_email" },
);
invitationSchema.index({ organization: 1, status: 1, createdAt: -1 }, { name: "idx_invitation_org_status_created" });
invitationSchema.index({ email: 1, status: 1, createdAt: -1 }, { name: "idx_invitation_email_status_created" });

const Invitation = mongoose.models.Invitation || mongoose.model("Invitation", invitationSchema);

export default Invitation;
