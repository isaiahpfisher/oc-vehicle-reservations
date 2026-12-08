/**
 * Feature 16: outbound mail.
 * Tests record each message. The server sends through SMTP to the user's Google email.
 */
import nodemailer from "nodemailer";
import logger from "../config/logger.js";

const delivered = [];

const record = async (message) => {
  const stored = { to: message.to, subject: message.subject, body: message.body };
  if (message.replyTo) {
    stored.replyTo = message.replyTo;
  }
  delivered.push(stored);
};

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** The address inside `Name <a@b.c>` or a bare address. */
const mailboxAddress = (value) => {
  const raw = String(value ?? "").trim();
  const wrapped = raw.match(/<([^>]+)>\s*$/);
  return (wrapped ? wrapped[1] : raw).trim();
};

const mailboxName = (value) => {
  const raw = String(value ?? "").trim();
  const wrapped = raw.match(/^(.*)<[^>]+>\s*$/);
  if (!wrapped) return "";
  return wrapped[1].trim().replace(/^"|"$/g, "");
};

/**
 * The visible From address. A From that is not the authenticated mailbox fails SPF alignment
 * and is a common reason Gmail files the message as spam, so the authenticated user wins.
 */
export const formatFrom = (fromValue, authUser) => {
  const configured = mailboxAddress(fromValue);
  const auth = String(authUser ?? "").trim();
  const address = auth && configured.toLowerCase() !== auth.toLowerCase() ? auth : configured;
  const name = mailboxName(fromValue) || "OC Vehicle Reservations";
  return `${name} <${address}>`;
};

const linkEmails = (escapedLine) =>
  escapedLine.replace(
    /([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi,
    (email) => `<a href="mailto:${email}" style="color:#801328;text-decoration:underline;">${email}</a>`,
  );

/** The same words as the plain-text body, set as a short letter. No images, no hidden text. */
export const plainTextToHtml = (text) => {
  const source = String(text ?? "");
  const hasLetterhead = source.startsWith(LETTERHEAD);
  const paragraphs = (hasLetterhead ? source.slice(LETTERHEAD.length) : source)
    .split(/\n{2,}/)
    .map((block) => block.split("\n").map((line) => linkEmails(escapeHtml(line))).join("<br>"))
    .filter((block) => block.length > 0)
    .map(
      (html) =>
        `<p style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.5;color:#1c1b1f;">${html}</p>`,
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f7f4f4;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f4f4;">
    <tr><td align="center" style="padding:24px 12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px;">
        <tr><td style="padding:8px 28px 12px;">${hasLetterhead ? letterheadHtml : ""}${paragraphs}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
};

const LETTERHEAD = "Oklahoma Christian University\nVehicle reservations\n\n";

const letter = (body) => `${LETTERHEAD}${body}`;

const letterheadHtml = `<p style="margin:20px 0 0;font-family:Georgia,'Times New Roman',serif;font-size:18px;line-height:1.3;color:#801328;">Oklahoma Christian University</p>
<p style="margin:2px 0 20px;font-family:Georgia,'Times New Roman',serif;font-size:14px;line-height:1.3;color:#5c4033;">Vehicle reservations</p>`;

let transport = record;

const smtpConfigured = () => Boolean(process.env.MAIL_HOST && process.env.MAIL_FROM);

export const enableSmtp = () => {
  if (!smtpConfigured()) {
    logger.warn("Mail is not configured. Set MAIL_HOST and MAIL_FROM to send email.");
    transport = async (message) => {
      logger.error(`Email to ${message.to} was not sent. Set MAIL_HOST and MAIL_FROM.`);
    };
    return;
  }

  const port = Number(process.env.MAIL_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port,
    secure: port === 465,
    auth: process.env.MAIL_USER
      ? { user: process.env.MAIL_USER, pass: process.env.MAIL_PASSWORD ?? "" }
      : undefined,
  });

  const from = formatFrom(process.env.MAIL_FROM, process.env.MAIL_USER);
  if (
    process.env.MAIL_USER &&
    mailboxAddress(process.env.MAIL_FROM).toLowerCase() !== process.env.MAIL_USER.trim().toLowerCase()
  ) {
    logger.warn("MAIL_FROM does not match MAIL_USER. Sending as the authenticated mailbox so the message is less likely to be marked spam.");
  }

  transport = async (message) => {
    const text = letter(message.body);
    try {
      await transporter.sendMail({
        from,
        to: message.to,
        replyTo: message.replyTo || undefined,
        subject: message.subject,
        text,
        html: plainTextToHtml(text),
        headers: {
          "Auto-Submitted": "auto-generated",
          "X-Auto-Response-Suppress": "All",
        },
      });
      logger.info(`Sent "${message.subject}" to ${message.to}`);
    } catch (err) {
      logger.error(`Failed to send "${message.subject}" to ${message.to}: ${err.message}`);
      throw err;
    }
  };
};

export const deliver = (message) => transport(message);

export const deliveredEmails = () => delivered;

export const clearDelivered = () => {
  delivered.length = 0;
};
