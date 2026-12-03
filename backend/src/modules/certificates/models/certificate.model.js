import mongoose from "mongoose";

function utcDateOnly(value) {
  if (value == null || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

const certificateSchema = new mongoose.Schema({
  organization: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", required: true, immutable: true },
  professional: { type: mongoose.Schema.Types.ObjectId, ref: "Professional", required: true, immutable: true },
  certificateName: { type: String, required: true, trim: true, maxlength: 160 },
  certificateNumber: { type: String, trim: true, uppercase: true, default: null, maxlength: 120 },
  issuingOrganization: { type: String, required: true, trim: true, maxlength: 160 },
  issueDate: { type: Date, required: true, set: utcDateOnly },
  expiryDate: { type: Date, default: null, set: utcDateOnly },
  description: { type: String, trim: true, default: null, maxlength: 1000 },
  status: { type: String, enum: ["ACTIVE", "INACTIVE"], required: true, default: "ACTIVE" },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

certificateSchema.index({ organization: 1, status: 1, expiryDate: 1 }, { name: "idx_certificate_organization_status_expiry" });
certificateSchema.index({ organization: 1, professional: 1 }, { name: "idx_certificate_organization_professional" });
certificateSchema.index(
  { organization: 1, professional: 1, certificateNumber: 1 },
  { unique: true, name: "uniq_certificate_org_professional_number", partialFilterExpression: { certificateNumber: { $type: "string" } } },
);

const Certificate = mongoose.models.Certificate || mongoose.model("Certificate", certificateSchema);
export default Certificate;
