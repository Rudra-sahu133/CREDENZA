import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import nodemailer from "nodemailer";
import { AppError } from "../../../utils/app-error.js";

export function createInvitationEmailService(config, { outboxDirectory = resolve(process.cwd(), ".local-mail"), transport } = {}) {
  const smtpTransport = transport ?? (config.invitationEmailMode === "smtp" && config.smtp
    ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: { user: config.smtp.user, pass: config.smtp.password },
    })
    : null);
  const subjectFor = (organizationName) => ["Invitation to join", organizationName, "on CREDENZA"].join(" ");

  function assertAvailable() {
    if (config.invitationEmailMode === "smtp" && smtpTransport) return;
    if (config.invitationEmailMode !== "local-outbox" || config.nodeEnv !== "development") {
      throw new AppError(503, "Invitation email delivery is not configured. Contact your administrator.", "EMAIL_TRANSPORT_UNAVAILABLE");
    }
  }

  return {
    assertAvailable,
    async sendInvitation({ invitationId, email, organizationName, role, invitationUrl, expiresAt }) {
      assertAvailable();
      const subject = subjectFor(organizationName);
      const text = [
        ["You have been invited to join", organizationName, "on CREDENZA as", role + "."].join(" "),
        "",
        "Accept your invitation: " + invitationUrl,
        "",
        "This invitation expires at " + expiresAt.toISOString() + ".",
      ].join("\n");
      if (smtpTransport) {
        await smtpTransport.sendMail({ from: config.invitationEmailFrom, to: email, subject, text });
        return { delivery: "smtp" };
      }

      await mkdir(outboxDirectory, { recursive: true, mode: 0o700 });
      const fileName = `${String(invitationId).replace(/[^a-zA-Z0-9_-]/g, "_")}-${Date.now()}.json`;
      const message = {
        from: config.invitationEmailFrom,
        to: email,
        subject,
        text,
        role,
        invitationUrl,
        expiresAt,
      };
      await writeFile(resolve(outboxDirectory, fileName), `${JSON.stringify(message, null, 2)}\n`, { encoding: "utf8", flag: "wx", mode: 0o600 });
      // The token-bearing URL is available only in this development-only outbox, never application logs.
      return { delivery: "development-outbox" };
    },
  };
}
