import mongoose from "mongoose";

function idText(value) {
  return value == null ? "" : String(value);
}

function isObjectId(value) {
  return /^[a-f\d]{24}$/iu.test(idText(value));
}

export async function runWorkspaceMigration({
  userModel,
  organizationModel,
  membershipModel,
  workspaceModel,
  businessModels = {},
  dryRun = true,
  confirmApply = false,
} = {}) {
  if (!userModel || !organizationModel || !membershipModel || !workspaceModel) {
    throw new TypeError("userModel, organizationModel, membershipModel, and workspaceModel are required.");
  }
  if (!dryRun && !confirmApply) {
    throw new Error("Non-dry-run migration requires confirmApply: true.");
  }

  const [users, organizations, memberships, workspaces] = await Promise.all([
    userModel.find({}),
    organizationModel.find({}),
    membershipModel.find({}),
    workspaceModel.find({}),
  ]);

  const blockers = [];
  const warnings = [];
  const plan = {
    createPersonalWorkspaces: [],
    createOrganizationWorkspaces: [],
    activateProvisioningWorkspaces: [],
    backfillBusinessRecords: {},
  };

  const userIds = new Set(users.map((user) => idText(user._id)));
  const organizationById = new Map(organizations.map((org) => [idText(org._id), org]));

  // 1. Check Personal Workspaces and ID collisions with Organization IDs.
  const personalByOwner = new Map();
  const workspaceById = new Map();
  for (const workspace of workspaces) {
    const wsId = idText(workspace._id);
    if (workspaceById.has(wsId)) {
      blockers.push({ kind: "DUPLICATE_WORKSPACE_ID", workspaceId: wsId });
    }
    workspaceById.set(wsId, workspace);

    if (workspace.type === "PERSONAL") {
      if (organizationById.has(wsId)) {
        blockers.push({ kind: "PERSONAL_ID_COLLIDES_WITH_ORGANIZATION", workspaceId: wsId });
      }
      const ownerId = idText(workspace.ownerUserId);
      if (!isObjectId(ownerId) || workspace.organizationId != null) {
        blockers.push({ kind: "MALFORMED_PERSONAL_WORKSPACE", workspaceId: wsId, ownerUserId: ownerId || null });
      } else {
        const list = personalByOwner.get(ownerId) ?? [];
        list.push(workspace);
        personalByOwner.set(ownerId, list);
      }
    }
  }

  for (const [ownerId, list] of personalByOwner) {
    if (list.length > 1) {
      blockers.push({ kind: "DUPLICATE_PERSONAL_WORKSPACES", ownerUserId: ownerId, count: list.length });
    } else if (list[0].status === "INACTIVE") {
      warnings.push({ kind: "INACTIVE_PERSONAL_WORKSPACE", workspaceId: idText(list[0]._id), ownerUserId: ownerId });
    } else if (list[0].status === "PROVISIONING") {
      plan.activateProvisioningWorkspaces.push({ workspaceId: idText(list[0]._id), type: "PERSONAL" });
    }
  }

  for (const user of users) {
    const ownerId = idText(user._id);
    if (!isObjectId(ownerId)) {
      blockers.push({ kind: "INVALID_USER_ID", userId: ownerId });
      continue;
    }
    if (!personalByOwner.has(ownerId)) {
      plan.createPersonalWorkspaces.push({ ownerUserId: ownerId });
    }
  }

  // 2. Check Organization -> Workspace deterministic mapping.
  for (const org of organizations) {
    const orgId = idText(org._id);
    if (!isObjectId(orgId)) {
      blockers.push({ kind: "INVALID_ORGANIZATION_ID", organizationId: orgId });
      continue;
    }

    const byId = workspaceById.get(orgId) ?? null;
    const byOrgRef = workspaces.filter((ws) => idText(ws.organizationId) === orgId);

    if (byOrgRef.length > 1) {
      blockers.push({ kind: "DUPLICATE_ORGANIZATION_WORKSPACES", organizationId: orgId, count: byOrgRef.length });
      continue;
    }

    const existing = byId ?? byOrgRef[0] ?? null;
    if (existing) {
      if (existing.type !== "ORGANIZATION"
        || idText(existing._id) !== orgId
        || idText(existing.organizationId) !== orgId
        || existing.ownerUserId != null) {
        blockers.push({ kind: "ORGANIZATION_WORKSPACE_MAPPING_CONFLICT", organizationId: orgId, workspaceId: idText(existing._id) });
        continue;
      }
      if (existing.status === "PROVISIONING" && org.status === "ACTIVE") {
        plan.activateProvisioningWorkspaces.push({ workspaceId: orgId, type: "ORGANIZATION" });
      } else if (existing.status === "INACTIVE") {
        warnings.push({ kind: "INACTIVE_ORGANIZATION_WORKSPACE", workspaceId: orgId });
      }
    } else if (org.status === "ACTIVE") {
      plan.createOrganizationWorkspaces.push({ organizationId: orgId, targetWorkspaceId: orgId });
    } else {
      warnings.push({ kind: "NON_ACTIVE_ORGANIZATION_SKIPPED", organizationId: orgId, status: org.status });
    }
  }

  // 3. Check Memberships for orphans or stuck PROVISIONING state.
  for (const membership of memberships) {
    const membershipId = idText(membership._id);
    if (!userIds.has(idText(membership.user)) || !organizationById.has(idText(membership.organization))) {
      blockers.push({
        kind: "ORPHANED_MEMBERSHIP",
        membershipId,
        userId: idText(membership.user),
        organizationId: idText(membership.organization),
      });
    } else if (membership.status === "PROVISIONING") {
      warnings.push({ kind: "STUCK_PROVISIONING_MEMBERSHIP", membershipId });
    }
  }

  // 4. Check business collections for pre-migration organization-only records and invalid states.
  for (const [name, model] of Object.entries(businessModels)) {
    if (!model) continue;
    const records = await model.find({});
    let pendingBackfill = 0;
    for (const record of records) {
      const recordId = idText(record._id);
      const orgId = idText(record.organization);
      const wsId = idText(record.workspace);
      if (!orgId && !wsId) {
        blockers.push({ kind: "ORPHANED_BUSINESS_RECORD", collection: name, recordId });
      } else if (orgId && !organizationById.has(orgId)) {
        blockers.push({ kind: "BUSINESS_RECORD_UNKNOWN_ORGANIZATION", collection: name, recordId, organizationId: orgId });
      } else if (orgId && wsId && orgId !== wsId) {
        blockers.push({ kind: "BUSINESS_RECORD_TENANT_MISMATCH", collection: name, recordId, organizationId: orgId, workspaceId: wsId });
      } else if (orgId && !wsId) {
        pendingBackfill += 1;
      }
    }
    plan.backfillBusinessRecords[name] = pendingBackfill;
  }

  const applied = {
    createdPersonalWorkspaces: 0,
    createdOrganizationWorkspaces: 0,
    activatedWorkspaces: 0,
    backfilledBusinessRecords: {},
  };

  if (!dryRun) {
    if (blockers.length > 0) {
      throw new Error(`Cannot apply Workspace migration while ${blockers.length} blocker(s) exist.`);
    }

    for (const item of plan.createOrganizationWorkspaces) {
      await workspaceModel.create({
        _id: new mongoose.Types.ObjectId(item.targetWorkspaceId),
        type: "ORGANIZATION",
        status: "ACTIVE",
        ownerUserId: null,
        organizationId: new mongoose.Types.ObjectId(item.organizationId),
      });
      applied.createdOrganizationWorkspaces += 1;
    }

    for (const item of plan.createPersonalWorkspaces) {
      let candidateId = new mongoose.Types.ObjectId();
      while (organizationById.has(idText(candidateId))) {
        candidateId = new mongoose.Types.ObjectId();
      }
      await workspaceModel.create({
        _id: candidateId,
        type: "PERSONAL",
        status: "ACTIVE",
        ownerUserId: new mongoose.Types.ObjectId(item.ownerUserId),
        organizationId: null,
      });
      applied.createdPersonalWorkspaces += 1;
    }

    for (const item of plan.activateProvisioningWorkspaces) {
      const res = await workspaceModel.updateOne(
        { _id: new mongoose.Types.ObjectId(item.workspaceId), status: "PROVISIONING" },
        { $set: { status: "ACTIVE" } },
      );
      applied.activatedWorkspaces += res?.modifiedCount ?? res?.matchedCount ?? 0;
    }

    for (const [name, model] of Object.entries(businessModels)) {
      if (!model || !plan.backfillBusinessRecords[name]) {
        applied.backfilledBusinessRecords[name] = 0;
        continue;
      }
      let updatedCount = 0;
      const records = await model.find({ organization: { $ne: null }, workspace: null });
      for (const record of records) {
        const res = await model.updateOne(
          { _id: record._id, workspace: null, organization: record.organization },
          { $set: { workspace: record.organization } },
        );
        updatedCount += res?.modifiedCount ?? res?.matchedCount ?? 0;
      }
      applied.backfilledBusinessRecords[name] = updatedCount;
    }
  }

  return {
    dryRun,
    readyToApply: blockers.length === 0,
    summary: {
      usersScanned: users.length,
      organizationsScanned: organizations.length,
      membershipsScanned: memberships.length,
      workspacesScanned: workspaces.length,
      blockersCount: blockers.length,
      warningsCount: warnings.length,
    },
    blockers,
    warnings,
    plan,
    applied,
  };
}
