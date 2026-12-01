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
  role: "ORG_ADMIN";
  status: "ACTIVE";
  joinedAt: string;
};

export type CurrentOrganization = {
  organization: Organization | null;
  membership: OrganizationMembership | null;
};
