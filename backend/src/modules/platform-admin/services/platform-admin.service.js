import { AppError } from "../../../utils/app-error.js";

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function idText(value) {
  return value == null ? "" : String(value._id ?? value.id ?? value);
}

function safeUser(user) {
  if (!user) return null;
  return {
    id: idText(user),
    name: user.name,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    createdAt: user.createdAt ?? null,
  };
}

export function createPlatformAdminService({
  userModel,
  organizationModel,
  membershipModel,
  workspaceModel,
  invitationModel,
  professionalModel,
  licenseModel,
  certificateModel,
  now = () => new Date(),
}) {
  return {
    async getOverview() {
      const currentTime = now();
      const [
        totalUsers,
        usersWithPersonalWorkspace,
        totalActiveOrganizations,
        totalActiveMemberships,
        pendingInvitations,
        acceptedInvitations,
        rejectedInvitations,
        expiredInvitations,
        revokedInvitations,
        professionalsCount,
        licensesCount,
        certificatesCount,
      ] = await Promise.all([
        userModel.countDocuments({}),
        workspaceModel.countDocuments({ type: "PERSONAL", status: "ACTIVE" }),
        organizationModel.countDocuments({ status: "ACTIVE" }),
        membershipModel.countDocuments({ status: "ACTIVE" }),
        invitationModel.countDocuments({ status: "PENDING", expiresAt: { $gt: currentTime } }),
        invitationModel.countDocuments({ status: "ACCEPTED" }),
        invitationModel.countDocuments({ status: "REJECTED" }),
        invitationModel.countDocuments({ status: "EXPIRED" }),
        invitationModel.countDocuments({ status: "REVOKED" }),
        professionalModel ? professionalModel.countDocuments({}) : Promise.resolve(0),
        licenseModel ? licenseModel.countDocuments({}) : Promise.resolve(0),
        certificateModel ? certificateModel.countDocuments({}) : Promise.resolve(0),
      ]);

      return {
        metrics: {
          totalUsers,
          usersWithPersonalWorkspace,
          totalActiveOrganizations,
          totalActiveMemberships,
          totalPendingInvitations: pendingInvitations,
          aggregates: {
            professionals: professionalsCount,
            licenses: licensesCount,
            certificates: certificatesCount,
          },
        },
        invitationStats: {
          pending: pendingInvitations,
          accepted: acceptedInvitations,
          rejected: rejectedInvitations,
          expired: expiredInvitations,
          revoked: revokedInvitations,
        },
      };
    },

    async listOrganizations({ page, limit, q, status }) {
      const filter = {};
      if (status !== "ALL") filter.status = status;
      if (q) {
        const pattern = new RegExp(escapeRegex(q), "iu");
        filter.$or = ["name", "slug", "industry"].map((field) => ({ [field]: pattern }));
      }

      const [organizations, total] = await Promise.all([
        organizationModel.find(filter).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit),
        organizationModel.countDocuments(filter),
      ]);

      const orgIds = organizations.map((org) => org._id ?? org.id);
      const creatorIds = [...new Set(organizations.map((org) => idText(org.createdBy)).filter(Boolean))];
      const [creators, memberships] = await Promise.all([
        creatorIds.length ? userModel.find({ _id: { $in: creatorIds } }) : Promise.resolve([]),
        orgIds.length ? membershipModel.find({ organization: { $in: orgIds } }) : Promise.resolve([]),
      ]);

      const creatorMap = new Map(creators.map((u) => [idText(u), safeUser(u)]));
      const memberStats = new Map();
      for (const m of memberships) {
        const orgId = idText(m.organization);
        const current = memberStats.get(orgId) ?? { active: 0, total: 0 };
        current.total += 1;
        if (m.status === "ACTIVE") current.active += 1;
        memberStats.set(orgId, current);
      }

      return {
        organizations: organizations.map((org) => {
          const id = idText(org);
          const counts = memberStats.get(id) ?? { active: 0, total: 0 };
          return {
            id,
            name: org.name,
            slug: org.slug,
            industry: org.industry ?? null,
            status: org.status,
            createdAt: org.createdAt ?? null,
            creator: creatorMap.get(idText(org.createdBy)) ?? null,
            activeMemberCount: counts.active,
            totalMemberCount: counts.total,
          };
        }),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      };
    },

    async getOrganizationDetail(organizationId) {
      const organization = await organizationModel.findOne({ _id: organizationId });
      if (!organization) throw new AppError(404, "Organization not found.", "ORGANIZATION_NOT_FOUND");

      const [creator, workspace, memberships, professionalsCount, licensesCount, certificatesCount] = await Promise.all([
        userModel.findOne({ _id: organization.createdBy }),
        workspaceModel.findOne({ _id: organization._id, type: "ORGANIZATION" }),
        membershipModel.find({ organization: organization._id }),
        professionalModel ? professionalModel.countDocuments({ organization: organization._id }) : Promise.resolve(0),
        licenseModel ? licenseModel.countDocuments({ organization: organization._id }) : Promise.resolve(0),
        certificateModel ? certificateModel.countDocuments({ organization: organization._id }) : Promise.resolve(0),
      ]);

      const userIds = [...new Set(memberships.map((m) => idText(m.user)).filter(Boolean))];
      const users = userIds.length ? await userModel.find({ _id: { $in: userIds } }) : [];
      const userMap = new Map(users.map((u) => [idText(u), safeUser(u)]));

      const membersByRole = { ORG_ADMIN: [], OPERATIONS: [], STAFF: [] };
      const uniqueActiveUserIds = new Set();
      let activeCount = 0;

      for (const m of memberships) {
        const uid = idText(m.user);
        if (m.status === "ACTIVE") {
          activeCount += 1;
          uniqueActiveUserIds.add(uid);
        }
        const entry = {
          membershipId: idText(m),
          role: m.role,
          status: m.status,
          joinedAt: m.joinedAt ?? null,
          user: userMap.get(uid) ?? null,
        };
        if (Object.hasOwn(membersByRole, m.role)) {
          membersByRole[m.role].push(entry);
        }
      }

      return {
        organization: {
          id: idText(organization),
          name: organization.name,
          slug: organization.slug,
          industry: organization.industry ?? null,
          status: organization.status,
          createdAt: organization.createdAt ?? null,
          creator: safeUser(creator),
          workspace: workspace ? { id: idText(workspace), status: workspace.status } : null,
        },
        memberCounts: {
          total: memberships.length,
          active: activeCount,
          uniqueActiveUsers: uniqueActiveUserIds.size,
        },
        membersByRole,
        aggregates: {
          professionals: professionalsCount,
          licenses: licensesCount,
          certificates: certificatesCount,
        },
      };
    },

    async listUsers({ page, limit, q }) {
      const filter = {};
      if (q) {
        const pattern = new RegExp(escapeRegex(q), "iu");
        filter.$or = ["name", "email"].map((field) => ({ [field]: pattern }));
      }

      const [users, total] = await Promise.all([
        userModel.find(filter).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit),
        userModel.countDocuments(filter),
      ]);

      const userIds = users.map((u) => u._id ?? u.id);
      const [personalWorkspaces, memberships] = await Promise.all([
        userIds.length ? workspaceModel.find({ type: "PERSONAL", ownerUserId: { $in: userIds } }) : Promise.resolve([]),
        userIds.length ? membershipModel.find({ user: { $in: userIds } }) : Promise.resolve([]),
      ]);

      const personalMap = new Map(personalWorkspaces.map((ws) => [idText(ws.ownerUserId), ws]));
      const membershipCounts = new Map();
      for (const m of memberships) {
        const uid = idText(m.user);
        const current = membershipCounts.get(uid) ?? { active: 0, total: 0 };
        current.total += 1;
        if (m.status === "ACTIVE") current.active += 1;
        membershipCounts.set(uid, current);
      }

      return {
        users: users.map((u) => {
          const id = idText(u);
          const ws = personalMap.get(id) ?? null;
          const counts = membershipCounts.get(id) ?? { active: 0, total: 0 };
          return {
            ...safeUser(u),
            hasPersonalWorkspace: Boolean(ws),
            personalWorkspaceStatus: ws?.status ?? null,
            activeMembershipCount: counts.active,
            totalMembershipCount: counts.total,
          };
        }),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      };
    },

    async getUserDetail(userId) {
      const user = await userModel.findOne({ _id: userId });
      if (!user) throw new AppError(404, "User not found.", "USER_NOT_FOUND");

      const [personalWorkspace, memberships] = await Promise.all([
        workspaceModel.findOne({ type: "PERSONAL", ownerUserId: user._id }),
        membershipModel.find({ user: user._id }),
      ]);

      const orgIds = [...new Set(memberships.map((m) => m.organization).filter(Boolean))];
      const organizations = orgIds.length ? await organizationModel.find({ _id: { $in: orgIds } }) : [];
      const orgMap = new Map(organizations.map((org) => [idText(org), org]));

      return {
        user: safeUser(user),
        personalWorkspace: personalWorkspace
          ? { id: idText(personalWorkspace), status: personalWorkspace.status, createdAt: personalWorkspace.createdAt ?? null }
          : null,
        organizations: memberships.map((m) => {
          const org = orgMap.get(idText(m.organization)) ?? null;
          return {
            membershipId: idText(m),
            role: m.role,
            status: m.status,
            joinedAt: m.joinedAt ?? null,
            organization: org ? { id: idText(org), name: org.name, slug: org.slug, status: org.status } : null,
          };
        }),
      };
    },

    async getRecentActivity({ limit }) {
      const [recentUsers, recentOrganizations, recentInvitations] = await Promise.all([
        userModel.find({}).sort({ createdAt: -1 }).limit(limit),
        organizationModel.find({}).sort({ createdAt: -1 }).limit(limit),
        invitationModel.find({}).sort({ createdAt: -1 }).limit(limit),
      ]);

      const orgIds = [...new Set(recentInvitations.map((inv) => inv.organization).filter(Boolean))];
      const inviteOrgs = orgIds.length ? await organizationModel.find({ _id: { $in: orgIds } }) : [];
      const orgNameMap = new Map(inviteOrgs.map((org) => [idText(org), org.name]));

      const events = [
        ...recentUsers.map((u) => ({
          id: `user-${idText(u)}`,
          type: "USER_REGISTERED",
          summary: `User registered: ${u.name}`,
          status: u.emailVerified ? "VERIFIED" : "UNVERIFIED",
          occurredAt: u.createdAt ?? null,
        })),
        ...recentOrganizations.map((org) => ({
          id: `org-${idText(org)}`,
          type: "ORGANIZATION_CREATED",
          summary: `Organization created: ${org.name}`,
          status: org.status,
          occurredAt: org.createdAt ?? null,
        })),
        ...recentInvitations.map((inv) => ({
          id: `inv-${idText(inv)}`,
          type: `INVITATION_${inv.status}`,
          summary: `Invitation (${inv.role}) for ${orgNameMap.get(idText(inv.organization)) ?? "organization"}`,
          status: inv.status,
          occurredAt: inv.acceptedAt ?? inv.rejectedAt ?? inv.createdAt ?? null,
        })),
      ];

      events.sort((a, b) => new Date(b.occurredAt ?? 0).getTime() - new Date(a.occurredAt ?? 0).getTime());
      return { events: events.slice(0, limit) };
    },
  };
}
