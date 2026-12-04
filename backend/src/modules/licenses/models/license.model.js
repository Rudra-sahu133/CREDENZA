import mongoose from "mongoose";

function utcDateOnly(value) {
  if (value == null) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

const renewalSchema = new mongoose.Schema({
  previousExpiryDate: { type: Date, required: true, set: utcDateOnly },
  newExpiryDate: { type: Date, required: true, set: utcDateOnly },
  renewedAt: { type: Date, required: true },
  renewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  notes: { type: String, trim: true, maxlength: 500, default: null },
}, { _id: false });

const licenseSchema = new mongoose.Schema({
  workspace: { type: mongoose.Schema.Types.ObjectId, ref: "Workspace", default: null, immutable: true },
  organization: { type: mongoose.Schema.Types.ObjectId, ref: "Organization", default: null, immutable: true },
  professional: { type: mongoose.Schema.Types.ObjectId, ref: "Professional", required: true, immutable: true },
  licenseType: { type: String, required: true, trim: true, maxlength: 120 },
  licenseNumber: { type: String, required: true, trim: true, uppercase: true, maxlength: 100 },
  issuingAuthority: { type: String, required: true, trim: true, maxlength: 160 },
  jurisdiction: { type: String, required: true, trim: true, uppercase: true, maxlength: 100 },
  issueDate: { type: Date, required: true, set: utcDateOnly },
  expiryDate: {
    type: Date,
    required: true,
    set: utcDateOnly,
    validate: {
      validator(value) { return !this.issueDate || value >= this.issueDate; },
      message: "Expiry date must be on or after issue date.",
    },
  },
  status: { type: String, enum: ["ACTIVE", "PENDING_RENEWAL", "INACTIVE"], required: true, default: "ACTIVE" },
  renewals: { type: [renewalSchema], default: [], validate: { validator: (entries) => entries.length <= 100, message: "A license can have at most 100 renewal records." } },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
}, { timestamps: true });

licenseSchema.pre("validate", function validateTenantOwnership() {
  if (!this.organization && !this.workspace) {
    this.invalidate("organization", "An organization or workspace is required.");
  }
});

licenseSchema.index({ organization: 1, professional: 1 }, { name: "idx_license_organization_professional" });
licenseSchema.index({ organization: 1, status: 1, expiryDate: 1 }, { name: "idx_license_organization_status_expiry" });
licenseSchema.index({ workspace: 1, professional: 1 }, { name: "idx_license_workspace_professional" });
licenseSchema.index({ workspace: 1, status: 1, expiryDate: 1 }, { name: "idx_license_workspace_status_expiry" });
licenseSchema.index(
  { organization: 1, jurisdiction: 1, licenseType: 1, licenseNumber: 1 },
  {
    unique: true,
    name: "uniq_license_org_jurisdiction_type_number",
    partialFilterExpression: { organization: { $type: "objectId" }, licenseNumber: { $type: "string" } },
    collation: { locale: "en", strength: 2 },
  },
);
licenseSchema.index(
  { workspace: 1, jurisdiction: 1, licenseType: 1, licenseNumber: 1 },
  {
    unique: true,
    name: "uniq_license_workspace_jurisdiction_type_number",
    partialFilterExpression: { workspace: { $type: "objectId" }, licenseNumber: { $type: "string" } },
    collation: { locale: "en", strength: 2 },
  },
);

const License = mongoose.models.License || mongoose.model("License", licenseSchema);

export default License;
