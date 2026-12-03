export type CertificateStatus = "ACTIVE" | "INACTIVE";
export type CertificateExpiryState = "VALID" | "DUE_SOON" | "EXPIRED" | "NO_EXPIRY";
export type CertificateSortField = "certificateName" | "certificateNumber" | "issueDate" | "expiryDate" | "createdAt" | "status";

export type Certificate = {
  id: string;
  professional: { id: string; firstName: string; lastName: string } | null;
  certificateName: string;
  certificateNumber: string | null;
  issuingOrganization: string;
  issueDate: string;
  expiryDate: string | null;
  description: string | null;
  status: CertificateStatus;
  expiryState: CertificateExpiryState;
  daysUntilExpiry: number | null;
  createdAt: string;
  updatedAt: string;
};

export type CertificateInput = {
  professionalId?: string;
  certificateName: string;
  certificateNumber?: string;
  issuingOrganization: string;
  issueDate: string;
  expiryDate?: string;
  description?: string;
};

export type CertificateListResponse = {
  certificates: Certificate[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export type CertificateProfessionalOption = { id: string; firstName: string; lastName: string };
