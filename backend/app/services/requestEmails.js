import db from "../models/index.js";
import { deliver } from "./mailer.js";

const TEXT_FIELDS = [
  ["pickup_instructions", "pickupInstructions", "Instructions for Pickup"],
  ["parking_space", "parkingSpace", "Parking space"],
  ["key_pickup", "keyPickup", "Where to get keys"],
  ["return_instructions", "returnInstructions", "Return instructions"],
  ["gas_instructions", "gasInstructions", "Gas"],
  ["cleaning_instructions", "cleaningInstructions", "Cleaning"],
  ["key_return", "keyReturn", "Where to put keys"],
  ["point_of_contact", "pointOfContact", "Point of Contact during reservation"],
];

const blankToNull = (value) => {
  if (value === undefined || value === null) {
    return null;
  }

  const trimmed = String(value).trim();
  return trimmed === "" ? null : trimmed;
};

const isStaff = (user) => user.roles.some(({ role }) => role === "admin" || role === "area_admin");

export const toReservationEmail = (row) => {
  const json = {};
  for (const [key, attribute] of TEXT_FIELDS) {
    json[key] = row[attribute] ?? null;
  }
  return json;
};

export const reservationEmailValues = (body) => {
  const values = {};
  for (const [key, attribute] of TEXT_FIELDS) {
    values[attribute] = blankToNull(body?.[key]);
  }
  return values;
};

export const ensureReservationEmail = async (vehicleId, transaction) => {
  const [row] = await db.vehicleReservationEmail.findOrCreate({
    where: { vehicleId },
    defaults: { vehicleId },
    transaction,
  });
  return row;
};

const loadEmail = (id) =>
  db.requestEmail.findByPk(id, {
    include: [{ model: db.requestEmailRecipient, as: "recipients" }],
  });

export const toStreamEmail = (row, { hideRead = false } = {}) => ({
  id: row.id,
  vehicle_request_id: row.vehicleRequestId,
  kind: row.kind,
  subject: row.subject,
  body: row.body,
  sender_user_id: row.senderUserId,
  recipient_user_ids: row.recipients.map(({ userId }) => userId).sort((a, b) => a - b),
  read: hideRead || !row.tracksRead ? null : row.readAt ? "read" : "unread",
  sent_at: row.sentAt,
});

const storeEmail = async ({ request, kind, subject, body, senderUserId, tracksRead, vehicleId, assignmentId, recipientIds }) => {
  const email = await db.requestEmail.create({
    vehicleRequestId: request.id,
    vehicleId: vehicleId ?? null,
    assignmentId: assignmentId ?? null,
    kind,
    subject,
    body,
    senderUserId: senderUserId ?? null,
    tracksRead,
    sentAt: new Date(),
  });

  if (recipientIds.length) {
    await db.requestEmailRecipient.bulkCreate(recipientIds.map((userId) => ({ requestEmailId: email.id, userId })));
    const users = await db.user.findAll({ where: { id: recipientIds } });
    for (const user of users) {
      await deliver({ to: user.email, subject, body });
    }
  }

  return loadEmail(email.id);
};

export const listRequestEmails = async (requestId) => {
  const rows = await db.requestEmail.findAll({
    where: { vehicleRequestId: requestId },
    include: [{ model: db.requestEmailRecipient, as: "recipients" }],
    order: [["sentAt", "ASC"], ["id", "ASC"]],
  });
  return rows;
};

export const markStaffEmailsRead = (requestId) =>
  db.requestEmail.update(
    { readAt: new Date() },
    { where: { vehicleRequestId: requestId, tracksRead: true, readAt: null } },
  );

export const recordStatusEmail = async ({ requestId, status, sender }) => {
  const request = await db.vehicleRequest.findByPk(requestId);
  const text = `Reservation ${request.id} has been set to ${status}`;
  const tracksRead = sender.id !== request.userId && isStaff(sender);

  return storeEmail({
    request,
    kind: "status",
    subject: text,
    body: text,
    senderUserId: sender.id,
    tracksRead,
    recipientIds: [request.userId],
  });
};

const reservationBody = (request, vehicle, template) => {
  const lines = [`Reservation ${request.id}`, `${vehicle.make} ${vehicle.model}`];
  for (const [, attribute, heading] of TEXT_FIELDS) {
    const value = template[attribute];
    if (value) {
      lines.push("", `${heading}:`, value);
    }
  }
  return lines.join("\n");
};

/**
 * Send one vehicle's reservation email for its current assignment.
 * The later cron feature calls this when the email is due (Feature 16, FR-008):
 * 24 hours before start_at in America/Chicago, or 8:00am America/Chicago the
 * day before an all-day trip, or immediately when that time has already passed.
 * Skips a request that is not reserved, a vehicle that is not assigned, and an
 * assignment that was already sent.
 */
export const sendReservationEmail = async ({ requestId, vehicleId, senderUserId = null }) => {
  const request = await db.vehicleRequest.findByPk(requestId);
  if (!request || request.status !== "reserved") {
    return { sent: false };
  }

  const assignment = await db.vehicleRequestVehicle.findOne({
    where: { vehicleRequestId: request.id, vehicleId },
  });
  if (!assignment) {
    return { sent: false };
  }

  const alreadySent = await db.requestEmail.findOne({
    where: { assignmentId: assignment.id, kind: "reservation" },
  });
  if (alreadySent) {
    return { sent: false };
  }

  const vehicle = await db.vehicle.findByPk(vehicleId);
  const template = await ensureReservationEmail(vehicleId);
  const subject = `Reservation ${request.id} Pick Up Instructions`;
  const body = reservationBody(request, vehicle, template);

  const email = await storeEmail({
    request,
    kind: "reservation",
    subject,
    body,
    senderUserId,
    tracksRead: true,
    vehicleId: vehicle.id,
    assignmentId: assignment.id,
    recipientIds: [request.userId],
  });

  return { sent: true, email };
};

const areaAdminIds = async (areaId) => {
  const roles = await db.role.findAll({ where: { role: "area_admin", areaId } });
  return roles.map(({ userId }) => userId);
};

export const sendCustomEmail = async ({ request, sender, body }) => {
  const subject = `Reservation ${request.id}`;
  const recipientIds = new Set([request.userId, ...(await areaAdminIds(request.areaId))]);
  recipientIds.delete(sender.id);
  const tracksRead = sender.id !== request.userId && isStaff(sender);

  return storeEmail({
    request,
    kind: "custom",
    subject,
    body,
    senderUserId: sender.id,
    tracksRead,
    recipientIds: [...recipientIds],
  });
};
