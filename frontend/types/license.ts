export type LicenseStatus = "ACTIVE" | "PENDING_RENEWAL" | "INACTIVE";
export type LicenseStatusFilter = LicenseStatus | "ALL" | "ACTIVE_AND_PENDING";
export type LicenseExpiryState = "VALID" | "DUE_SOON" | "EXPIRED";
export type LicenseSortField = "expiryDate" | "issueDate" | "licenseType" | "createdAt" | "status";

export type LicenseRenewal = {
  previousExpiryDate: string;
  newExpiryDate: string;
  renewedAt: string;
  renewedBy: string;
  notes: string | null;
};

export type License = {
  id: string;
  professional: { id: string; firstName: string; lastName: string } | null;
  licenseType: string;
  licenseNumber: string;
  issuingAuthority: string;
  jurisdiction: string;
  issueDate: string;
  expiryDate: string;
  status: LicenseStatus;
  expiryState: LicenseExpiryState;
  daysUntilExpiry: number;
  renewals: LicenseRenewal[];
  createdAt: string;
  updatedAt: string;
};

export type LicenseInput = {
  professionalId?: string;
  licenseType: string;
  licenseNumber: string;
  issuingAuthority: string;
  jurisdiction: string;
  issueDate: string;
  expiryDate: string;
  status?: "ACTIVE" | "PENDING_RENEWAL";
};

export type LicenseListResponse = {
  licenses: License[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export type ActiveProfessionalOption = { id: string; firstName: string; lastName: string };
