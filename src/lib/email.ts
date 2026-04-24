import { prisma } from "@/lib/prisma";
import nodemailer from "nodemailer";

interface SendMailOptions {
  companyId: string;
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Sends an e-mail using the company's SMTP/Gmail OAuth configuration.
 * Errors are propagated — the caller should swallow them if the send is
 * non-critical (e.g., invite notifications).
 */
export async function sendCompanyEmail(opts: SendMailOptions): Promise<void> {
  const config = await prisma.emailConfig.findUnique({
    where: { companyId: opts.companyId },
  });
  if (!config || !config.fromEmail) {
    throw new Error("E-mail não configurado para este escritório");
  }

  let transporter: nodemailer.Transporter;

  if (config.provider === "GMAIL_OAUTH" && config.gmailClientId && config.gmailClientSecret) {
    transporter = nodemailer.createTransport({
      service: "gmail",
      auth: {
        type: "OAuth2",
        user: config.fromEmail,
        clientId: config.gmailClientId,
        clientSecret: config.gmailClientSecret,
        refreshToken: config.gmailRefreshToken ?? undefined,
      },
    });
  } else if (
    config.provider === "SMTP" &&
    config.smtpHost &&
    config.smtpPort &&
    config.smtpUser
  ) {
    transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpSecure,
      auth: {
        user: config.smtpUser,
        pass: config.smtpPassword ?? undefined,
      },
    });
  } else {
    throw new Error("Configuração de e-mail incompleta para este escritório");
  }

  await transporter.sendMail({
    from: config.fromEmail,
    to: opts.to,
    subject: opts.subject,
    text: opts.text,
    html: opts.html,
  });
}
