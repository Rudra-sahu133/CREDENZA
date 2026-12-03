import { randomBytes } from "node:crypto";
import { AppError } from "../../../utils/app-error.js";

const LOCK_TTL_MS = 60_000;
const LOCK_WAIT_MS = 5_000;
const RETRY_MS = 50;
const HEARTBEAT_MS = 15_000;

const sleep = (duration) => new Promise((resolve) => setTimeout(resolve, duration));

export async function withOrganizationMutationLock(organizationModel, organizationId, callback, { now = () => new Date() } = {}) {
  const token = randomBytes(24).toString("hex");
  const deadline = Date.now() + LOCK_WAIT_MS;
  let acquired = false;

  while (!acquired && Date.now() < deadline) {
    const currentTime = now();
    const lock = await organizationModel.findOneAndUpdate(
      {
        _id: organizationId,
        status: "ACTIVE",
        $or: [
          { "membershipMutationLock.token": null },
          { "membershipMutationLock.token": { $exists: false } },
          { "membershipMutationLock.expiresAt": { $lte: currentTime } },
        ],
      },
      { $set: { membershipMutationLock: { token, expiresAt: new Date(currentTime.getTime() + LOCK_TTL_MS) } } },
      { new: true, projection: { _id: 1 } },
    );
    acquired = Boolean(lock);
    if (!acquired) await sleep(RETRY_MS);
  }

  if (!acquired) throw new AppError(409, "Organization membership updates are busy. Please retry.", "ORGANIZATION_LOCKED");

  let leaseLost = false;
  let heartbeat = Promise.resolve();
  const heartbeatTimer = setInterval(() => {
    heartbeat = heartbeat.then(async () => {
      if (leaseLost) return;
      const currentTime = now();
      const renewed = await organizationModel.updateOne(
        {
          _id: organizationId,
          "membershipMutationLock.token": token,
          "membershipMutationLock.expiresAt": { $gt: currentTime },
        },
        { $set: { "membershipMutationLock.expiresAt": new Date(currentTime.getTime() + LOCK_TTL_MS) } },
      );
      if (renewed.matchedCount !== 1) leaseLost = true;
    }).catch(() => { leaseLost = true; });
  }, HEARTBEAT_MS);
  heartbeatTimer.unref?.();

  try {
    return await callback({ token, assertOwned: async () => {
      await heartbeat;
      if (leaseLost) throw new AppError(409, "Organization membership update lock expired. Please retry.", "ORGANIZATION_LOCK_EXPIRED");
      const current = await organizationModel.exists({
        _id: organizationId,
        status: "ACTIVE",
        "membershipMutationLock.token": token,
        "membershipMutationLock.expiresAt": { $gt: now() },
      });
      if (!current) throw new AppError(409, "Organization membership update lock expired. Please retry.", "ORGANIZATION_LOCK_EXPIRED");
    } });
  } finally {
    clearInterval(heartbeatTimer);
    await heartbeat;
    await organizationModel.updateOne(
      { _id: organizationId, "membershipMutationLock.token": token },
      { $set: { "membershipMutationLock.token": null, "membershipMutationLock.expiresAt": null } },
    ).catch(() => {
      // A lease expires automatically; cleanup failure does not hide the operation result.
    });
  }
}
