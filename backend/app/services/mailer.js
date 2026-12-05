/**
 * Feature 16: outbound mail.
 * Tests record each message. The server sends through SMTP to the user's Google email.
 */
import nodemailer from "nodemailer";
import logger from "../config/logger.js";

const delivered = [];

const record = async (message) => {
  delivered.push(message);
};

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

  transport = async (message) => {
    try {
      await transporter.sendMail({
        from: process.env.MAIL_FROM,
        to: message.to,
        subject: message.subject,
        text: message.body,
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
