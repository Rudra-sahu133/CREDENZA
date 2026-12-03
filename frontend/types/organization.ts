export type Organization = {
  id: string;
  name: string;
  slug: string;
  industry: string | null;
  status: "ACTIVE";
  createdAt: string;
};

export type OrganizationMembership = {
  id: string;
  role: "ORG_ADMIN" | "OPERATIONS" | "STAFF";
  status: "ACTIVE";
  joinedAt: string;
};

export type CurrentOrganization = {
  organization: Organization | null;
  membership: OrganizationMembership | null;
};

export type OrganizationChoice = {
  organization: Organization;
  membership: OrganizationMembership;
};

export type OrganizationChoices = {
  choices: OrganizationChoice[];
  hasMembership: boolean;
};
