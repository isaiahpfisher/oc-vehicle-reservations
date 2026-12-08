/**
 * Feature 23: email tomorrow's drivers the vehicle type instructions.
 * The server cron decides when this runs. See docs/cron-job.md.
 * An area's own instructions win. The default is used only when that area has none for the type.
 */
import { Op } from "sequelize";
import db from "../models/index.js";
import { appendRequestEmail } from "./requestEmails.js";

const CHICAGO = "America/Chicago";
const APPROVED = ["awaiting_vehicle", "reserved"];

const chicagoParts = (date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: CHICAGO,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );

/** `YYYY-MM-DD` in America/Chicago. */
export const chicagoDate = (date) => {
  const parts = chicagoParts(date);
  return `${parts.year}-${parts.month}-${parts.day}`;
};

const addCalendarDays = (isoDate, days) => {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};

/** The trip's calendar day: an all-day trip keeps its stored date; a timed trip uses Chicago. */
const tripDay = (request) =>
  request.allDay ? new Date(request.startAt).toISOString().slice(0, 10) : chicagoDate(new Date(request.startAt));

const joinList = (items) => {
  if (items.length <= 1) {
    return items[0] ?? "";
  }
  if (items.length === 2) {
    return `${items[0]} and ${items[1]}`;
  }
  return `${items.slice(0, -1).join(", ")}, and ${items.at(-1)}`;
};

const vehicleLabel = (vehicle) => {
  const name = [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ");
  return [vehicle.universityId, name].filter(Boolean).join(" · ");
};

const formatWhen = (value, allDay) => {
  const zone = allDay ? "UTC" : CHICAGO;
  const date = allDay ? new Date(`${new Date(value).toISOString().slice(0, 10)}T12:00:00.000Z`) : new Date(value);
  const datePart = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(date);
  if (allDay) {
    return datePart;
  }
  const timePart = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  return `${datePart} at ${timePart}`;
};

const fillInstruction = (content, values) =>
  String(content).replace(/\{\{([^{}]*)\}\}/g, (match, name) => {
    const key = name.trim();
    return Object.hasOwn(values, key) ? values[key] : match;
  });

const tripName = (request) => {
  const names = [...(request.stops ?? [])]
    .sort((a, b) => a.stopOrder - b.stopOrder)
    .map((stop) => stop.destination?.name)
    .filter(Boolean);
  if (!names.length) {
    return "Trip with no destinations";
  }
  return `Trip to ${names[0]}${names.length > 1 ? ` +${names.length - 1} more` : ""}`;
};

const instructionFor = (rows, vehicleTypeId, areaId) => {
  const matches = rows.filter((row) => row.vehicleTypeId === vehicleTypeId);
  return matches.find((row) => row.areaId === areaId) ?? matches.find((row) => row.areaId == null) ?? null;
};

const requestInclude = [
  { model: db.vehicleRequestDriver, as: "requestDrivers", include: [{ model: db.driver, as: "driver" }] },
  {
    model: db.vehicleRequestVehicle,
    as: "requestVehicles",
    include: [{ model: db.vehicle, as: "vehicle", include: [{ model: db.vehicleType, as: "vehicleType" }] }],
  },
  { model: db.vehicleRequestDestination, as: "stops", include: [{ model: db.destination, as: "destination" }] },
];

/**
 * Email drivers on trips that start the next America/Chicago calendar day after `now`.
 * Returns `{ sent }`.
 */
export const sendTomorrowInstructionEmails = async (now = new Date()) => {
  const tomorrow = addCalendarDays(chicagoDate(now), 1);
  const requests = await db.vehicleRequest.findAll({
    where: { status: { [Op.in]: APPROVED } },
    include: requestInclude,
  });
  const due = requests.filter((request) => tripDay(request) === tomorrow);
  if (!due.length) {
    return { sent: 0 };
  }

  const typeIds = [
    ...new Set(due.flatMap((request) => (request.requestVehicles ?? []).map((link) => link.vehicle?.vehicleTypeId).filter(Boolean))),
  ];
  const instructions = typeIds.length
    ? await db.vehicleTypeInstruction.findAll({ where: { vehicleTypeId: { [Op.in]: typeIds } } })
    : [];

  const areaIds = [...new Set(due.map((request) => request.areaId))];
  const adminRoles = await db.role.findAll({
    where: { role: "area_admin", areaId: { [Op.in]: areaIds } },
    include: [{ model: db.user, as: "user" }],
  });
  const adminsByArea = new Map();
  const adminEmailsByArea = new Map();
  for (const role of adminRoles) {
    if (!role.user) {
      continue;
    }
    const line = `${role.user.firstName} ${role.user.lastName} (${role.user.email})`;
    adminsByArea.set(role.areaId, [...(adminsByArea.get(role.areaId) ?? []), line].sort((a, b) => a.localeCompare(b)));
    const emails = new Set(adminEmailsByArea.get(role.areaId) ?? []);
    emails.add(role.user.email);
    adminEmailsByArea.set(role.areaId, [...emails].sort((a, b) => a.localeCompare(b)));
  }

  const existing = await db.requestEmail.findAll({
    where: { vehicleRequestId: { [Op.in]: due.map((request) => request.id) }, kind: "reservation", assignmentId: null },
    attributes: ["vehicleRequestId", "body"],
  });
  const alreadySent = new Set(existing.map((row) => `${row.vehicleRequestId}\0${row.body}`));

  let sent = 0;
  for (const request of due) {
    const groups = new Map();
    for (const link of request.requestVehicles ?? []) {
      const vehicle = link.vehicle;
      if (!vehicle?.vehicleType) {
        continue;
      }
      groups.set(vehicle.vehicleTypeId, [...(groups.get(vehicle.vehicleTypeId) ?? []), vehicle]);
    }

    const sections = [...groups.entries()]
      .map(([typeId, vehicles]) => {
        const chosen = instructionFor(instructions, typeId, request.areaId);
        if (!chosen) {
          return null;
        }
        return {
          name: vehicles[0].vehicleType.name,
          vehicles: vehicles.map(vehicleLabel).sort((a, b) => a.localeCompare(b)),
          content: chosen.content,
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name));

    if (!sections.length) {
      continue;
    }

    const shared = {
      trip: tripName(request),
      pickup_time: formatWhen(request.startAt, request.allDay),
      return_time: formatWhen(request.endAt, request.allDay),
      area_admins: joinList(adminsByArea.get(request.areaId) ?? []),
    };
    const subject = `Reservation ${request.id} instructions: ${shared.trip}`;
    const replyTo = (adminEmailsByArea.get(request.areaId) ?? []).join(", ") || null;

    for (const link of request.requestDrivers ?? []) {
      const driver = link.driver;
      if (!driver?.email) {
        continue;
      }

      const blocks = sections.map((section) =>
        fillInstruction(section.content, {
          ...shared,
          vehicle: joinList(section.vehicles),
          driver_first_name: driver.firstName,
        }),
      );
      const body = blocks.length === 1 ? blocks[0] : sections.map((section, index) => `${section.name}\n${blocks[index]}`).join("\n\n");
      const key = `${request.id}\0${body}`;
      if (alreadySent.has(key)) {
        continue;
      }

      await appendRequestEmail({
        request,
        kind: "reservation",
        subject,
        body,
        senderUserId: null,
        tracksRead: false,
        recipientIds: driver.userId ? [driver.userId] : [],
        addresses: [driver.email],
        replyTo,
      });
      alreadySent.add(key);
      sent += 1;
    }
  }

  return { sent };
};
