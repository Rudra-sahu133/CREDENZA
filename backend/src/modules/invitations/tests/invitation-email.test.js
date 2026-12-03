import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInvitationEmailService } from "../services/invitation-email.service.js";

test("development email transport writes links to a private local outbox without logging", async () => {
  const directory = await mkdtemp(join(tmpdir(), "credenza-outbox-"));
  const originalLog = console.info;
  let logged = "";
  console.info = (value) => { logged += String(value); };
  try {
    const emailService = createInvitationEmailService(
      { nodeEnv: "development", invitationEmailMode: "local-outbox", invitationEmailFrom: "CREDENZA <dev@localhost>" },
      { outboxDirectory: directory },
    );
    await emailService.sendInvitation({
      invitationId: "invite-1",
      email: "person@example.com",
      organizationName: "Northstar",
      role: "STAFF",
      invitationUrl: "http://localhost:3000/invitations/accept?token=private-token",
      expiresAt: new Date("2026-12-08T00:00:00Z"),
    });
    const files = await (await import("node:fs/promises")).readdir(directory);
    const output = await readFile(join(directory, files[0]), "utf8");
    assert.match(output, /private-token/);
    assert.equal(logged.includes("private-token"), false);
  } finally {
    console.info = originalLog;
    await rm(directory, { recursive: true, force: true });
  }
});

test("local outbox is rejected outside development and unconfigured transport fails closed", async () => {
  const productionOutbox = createInvitationEmailService({ nodeEnv: "production", invitationEmailMode: "local-outbox" });
  assert.throws(() => productionOutbox.assertAvailable(), { status: 503, code: "EMAIL_TRANSPORT_UNAVAILABLE" });
  const noTransport = createInvitationEmailService({ nodeEnv: "production", invitationEmailMode: "unconfigured" });
  assert.throws(() => noTransport.assertAvailable(), { status: 503, code: "EMAIL_TRANSPORT_UNAVAILABLE" });
});

test("SMTP transport reports delivery only after its transport accepts the message", async () => {
  let sent;
  const service = createInvitationEmailService({
    nodeEnv: "production",
    invitationEmailMode: "smtp",
    invitationEmailFrom: "CREDENZA <noreply@example.com>",
    smtp: { host: "smtp.example.com", port: 587, secure: false, user: "smtp-user", password: "private" },
  }, { transport: { async sendMail(message) { sent = message; return { messageId: "mail-1" }; } } });
  const delivery = await service.sendInvitation({
    invitationId: "invite-1",
    email: "person@example.com",
    organizationName: "Northstar",
    role: "STAFF",
    invitationUrl: "https://app.example.com/invitations/accept?token=private-token",
    expiresAt: new Date("2026-12-08T00:00:00Z"),
  });
  assert.equal(delivery.delivery, "smtp");
  assert.equal(sent.to, "person@example.com");
  assert.match(sent.text, /private-token/);
});
