export type ProfessionalRole = "ORG_ADMIN" | "OPERATIONS" | "STAFF";
export type ProfessionalStatus = "ACTIVE" | "INACTIVE";
export type ProfessionalStatusFilter = ProfessionalStatus | "ALL";
export type Profession = "CPA" | "ATTORNEY" | "OTHER";
export type ProfessionalSortField = "firstName" | "lastName" | "createdAt" | "status";

export type Professional = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  department: string | null;
  profession: Profession | null;
  employeeId: string | null;
  status: ProfessionalStatus;
  createdAt: string;
  updatedAt: string;
};

export type ProfessionalInput = {
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  jobTitle?: string;
  department?: string;
  employeeId?: string;
  profession?: Profession | null;
};

export type ProfessionalListResponse = {
  professionals: Professional[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};
