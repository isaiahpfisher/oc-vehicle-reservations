import { Op } from "sequelize";
import db from "../models/index.js";
import logger from "../config/logger.js";
import { parseId, requiredInt, requiredText } from "../helpers/fields.js";
import { MAX_STOPS, estimateMiles, formatAddress } from "../helpers/mileage.js";
import {
  driverProblemsFor,
  findBookings,
  loadConditions,
  localDay,
  tripProblems,
  unavailableMessage,
  vehicleProblemsFor,
} from "../helpers/vehicleStatus.js";
import { requestInclude, toRequestResponse } from "../helpers/vehicleRequests.js";
import { REQUEST_STATUSES } from "../models/vehicleRequest.model.js";
import { canManageRequest, canViewRequest, isTripDriver, managedRequestsWhere } from "../authorization/vehicleRequestScope.js";
import { noteCountsFor } from "../helpers/noteCounts.js";
import { existingDestinationAt, sameAddress } from "../helpers/destinations.js";
import { markStaffEmailsRead, recordStatusEmail } from "../services/requestEmails.js";

const exports = {};

const APPROVED_STATUSES = ["awaiting_vehicle", "reserved"];
/** Statuses a requester may still cancel from. */
const OPEN_STATUSES = ["pending", "awaiting_vehicle", "reserved"];
/** Fields a requester fills in. Changing any of them on an approved request resets it to pending. */
const EDITABLE_FIELDS = ["areaId", "purpose", "startAt", "endAt", "allDay", "numberOfPeople", "drivers", "destinations"];
const NEW_DESTINATION_FIELDS = ["name", "addressLine1", "addressLine2", "city", "state", "zipCode"];
/** The same required fields and 255-character limit as Feature 6's destinations API. */
const NEW_DESTINATION_REQUIRED = { name: "name", addressLine1: "address line 1", city: "city", state: "state" };
const DESTINATION_FIELD_LIMIT = 255;

const httpError = (status, message) => Object.assign(new Error(message), { status });

const sendError = (res, err, fallback) => {
  if (err.status) {
    return res.status(err.status).send({ message: err.message });
  }

  logger.error(`${fallback} ${err.message}`);
  return res.status(500).send({ message: fallback });
};

const notFound = (res, requestId) => res.status(404).send({ message: `Vehicle request with id=${requestId} not found.` });

const dateOnly = (value) => new Date(value).toISOString().slice(0, 10);

/** Feature 24: a timed trip has started at its start time; an all-day trip on its start date (server's local day). */
const tripStarted = ({ startAt, allDay }, now = new Date()) =>
  allDay ? dateOnly(startAt) <= localDay(now) : new Date(startAt) <= now;

const isBlank = (value) => value === undefined || value === null || (typeof value === "string" && !value.trim());

/** All-day dates are stored as UTC midnight so the calendar day never shifts. */
const parseDate = (value, allDay) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return allDay ? new Date(`${dateOnly(date)}T00:00:00.000Z`) : date;
};

const listOrder = [
  ["startAt", "DESC"],
  ["id", "DESC"],
];

const loadRequest = (id) => db.vehicleRequest.findByPk(id, { include: requestInclude() });

/** Feature 18, US-18.9: managers also see problems with the request's vehicles and drivers; requesters don't. */
const respond = async (request, user) => {
  // Feature 24: tells the page whether the caller drives this trip, so a driver gets the Mark returned card.
  const response = { ...toRequestResponse(request), isDriver: isTripDriver(user, request) };
  if (!canManageRequest(user, request)) {
    return response;
  }

  const [vehicleProblems, driverProblems] = await Promise.all([vehicleProblemsFor([request]), driverProblemsFor(request)]);
  return { ...response, vehicleProblems: vehicleProblems.get(request.id), driverProblems };
};

const sortedStops = (request) => [...request.stops].sort((a, b) => a.stopOrder - b.stopOrder);

/** Request values in body shape, so a PUT can merge the body over them. */
const currentValues = (request) => ({
  areaId: request.areaId,
  purpose: request.purpose,
  startAt: request.startAt,
  endAt: request.endAt,
  allDay: request.allDay,
  numberOfPeople: request.numberOfPeople,
  drivers: request.requestDrivers.map(({ driverId }) => driverId),
  destinations: sortedStops(request).map(({ destinationId }) => ({ id: destinationId })),
});

const uniqueIds = (value, label) => {
  const ids = value.map(requiredInt);
  if (ids.includes(null)) {
    throw httpError(400, `Invalid ${label}s.`);
  }

  if (new Set(ids).size !== ids.length) {
    throw httpError(400, `A ${label} is listed more than once.`);
  }

  return ids;
};

/** Every driver must be approved with a license that lasts the whole trip. */
const resolveDrivers = async (value, endAt) => {
  if (!Array.isArray(value) || !value.length) {
    throw httpError(400, "Missing drivers.");
  }

  const ids = uniqueIds(value, "driver");
  const drivers = await db.driver.findAll({ where: { id: ids } });
  if (drivers.length !== ids.length) {
    throw httpError(400, "Invalid drivers.");
  }

  const today = dateOnly(new Date());
  const lastDay = dateOnly(endAt);

  for (const driver of drivers) {
    const name = `${driver.firstName} ${driver.lastName}`;

    if (driver.status !== "approved") {
      throw httpError(400, `${name} is not an approved driver.`);
    }

    if (driver.licenseExpirationDate < lastDay) {
      throw httpError(
        400,
        driver.licenseExpirationDate < today
          ? `${name}'s license has expired.`
          : `${name}'s license expires before the trip ends.`,
      );
    }
  }

  return ids;
};

/**
 * Each stop is `{ id }` for an existing destination or address fields for a new one.
 * New destinations are built here and saved with the request as unofficial (`isSaved: false`), for an admin to review.
 * Feature 6, FR-017: an unofficial destination isn't available, unless this request already had it (`currentStops`).
 */
const resolveStops = async (value, currentStops = []) => {
  if (!Array.isArray(value) || !value.length) {
    throw httpError(400, "Missing destinations.");
  }

  if (value.some((stop) => stop === null || typeof stop !== "object")) {
    throw httpError(400, "Invalid destinations.");
  }

  if (value.length > MAX_STOPS) {
    throw httpError(400, `A trip can have at most ${MAX_STOPS} destinations.`);
  }

  const ids = value.filter((stop) => stop.id !== undefined).map((stop) => requiredInt(stop.id));
  if (ids.includes(null)) {
    throw httpError(400, "Invalid destinations.");
  }

  const saved = new Map((await db.destination.findAll({ where: { id: ids } })).map((row) => [row.id, row]));

  const stops = await Promise.all(value.map(async (stop, i) => {
    if (stop.id !== undefined) {
      const destination = saved.get(requiredInt(stop.id));
      if (!destination) {
        throw httpError(400, `Destination with id=${stop.id} not found.`);
      }

      if (!destination.isSaved && !currentStops.some(({ id }) => id === destination.id)) {
        throw httpError(400, `${destination.name} isn't available as a destination.`);
      }

      return destination;
    }

    const fields = Object.fromEntries(NEW_DESTINATION_FIELDS.map((key) => [key, String(stop[key] ?? "").trim()]));
    const missing = Object.keys(NEW_DESTINATION_REQUIRED).find((key) => !fields[key]);
    if (missing) {
      throw httpError(400, `Destination ${i + 1} is missing ${NEW_DESTINATION_REQUIRED[missing]}.`);
    }

    if (Object.values(fields).some((text) => text.length > DESTINATION_FIELD_LIMIT)) {
      throw httpError(400, `Destination ${i + 1} has a value longer than ${DESTINATION_FIELD_LIMIT} characters.`);
    }

    // UI/UX backlog #6: an address that's already stored reuses that destination instead of adding a duplicate.
    const existing = await existingDestinationAt(fields);
    if (existing) {
      return existing;
    }

    return db.destination.build({
      ...fields,
      addressLine2: fields.addressLine2 || null,
      zipCode: fields.zipCode || null,
      isSaved: false,
    });
  }));

  // The same new address twice in one trip (A → B → A) is one new destination, not two.
  const unique = stops.map((stop, i) =>
    stop.isNewRecord ? (stops.slice(0, i).find((other) => other.isNewRecord && sameAddress(other, stop)) ?? stop) : stop,
  );

  const key = (stop) => formatAddress(stop).toLowerCase();
  if (unique.some((stop, i) => i > 0 && key(stop) === key(unique[i - 1]))) {
    throw httpError(400, "A destination is listed twice in a row.");
  }

  return unique;
};

/** Merge `body` over `current` (omitted keys keep their stored values) and validate the result. */
const resolveFields = async (body, current = {}) => {
  const value = (key) => (Object.hasOwn(body, key) ? body[key] : current[key]);

  // UI/UX backlog #29: name the field the way the form does, not by its API key.
  const LABELS = { areaId: "area", purpose: "purpose", startAt: "start date", endAt: "end date", numberOfPeople: "number of people" };
  for (const key of ["areaId", "purpose", "startAt", "endAt", "numberOfPeople"]) {
    if (isBlank(value(key))) {
      throw httpError(400, `Missing ${LABELS[key]}.`);
    }
  }

  const areaId = requiredInt(value("areaId"));
  if (areaId === null || !(await db.area.findByPk(areaId))) {
    throw httpError(400, "Choose an area that exists.");
  }

  const allDay = value("allDay") ?? false;
  if (typeof allDay !== "boolean") {
    throw httpError(400, "Invalid allDay.");
  }

  const startAt = parseDate(value("startAt"), allDay);
  if (!startAt) {
    throw httpError(400, "Enter a real start date.");
  }

  const endAt = parseDate(value("endAt"), allDay);
  if (!endAt) {
    throw httpError(400, "Enter a real end date.");
  }

  if (endAt < startAt) {
    throw httpError(400, "The trip can't end before it starts.");
  }

  const numberOfPeople = requiredInt(value("numberOfPeople"));
  // UI/UX backlog #64: it counts the drivers, so a trip has at least 1 person.
  if (numberOfPeople === null || numberOfPeople < 1) {
    throw httpError(400, "Number of people must be a whole number of 1 or more.");
  }

  return {
    fields: {
      areaId: areaId,
      purpose: requiredText(value("purpose")),
      startAt: startAt,
      endAt: endAt,
      allDay: allDay,
      numberOfPeople: numberOfPeople,
    },
    driverIds: await resolveDrivers(value("drivers"), endAt),
    stops: await resolveStops(value("destinations"), current.destinations),
  };
};

const resolveVehicles = async (value, areaId) => {
  if (!Array.isArray(value)) {
    throw httpError(400, "Invalid vehicles.");
  }

  const ids = uniqueIds(value, "vehicle");
  if ((await db.vehicle.count({ where: { id: ids, areaId } })) !== ids.length) {
    throw httpError(400, "Vehicles must belong to the request's area.");
  }

  return ids;
};

const sameIds = (a, b) => [...a].sort().join() === [...b].sort().join();
const sameStops = (current, stops) =>
  current.length === stops.length && current.every(({ id }, i) => stops[i].id === id);

const approvalFieldsChanged = (current, next) =>
  ["areaId", "purpose", "allDay", "numberOfPeople"].some((key) => current[key] !== next.fields[key]) ||
  ["startAt", "endAt"].some((key) => new Date(current[key]).getTime() !== next.fields[key].getTime()) ||
  !sameIds(current.drivers, next.driverIds) ||
  !sameStops(current.destinations, next.stops);

const saveDrivers = async (requestId, driverIds, transaction) => {
  await db.vehicleRequestDriver.destroy({ where: { vehicleRequestId: requestId }, transaction });
  await db.vehicleRequestDriver.bulkCreate(
    driverIds.map((driverId) => ({ driverId, vehicleRequestId: requestId })),
    { transaction },
  );
};

const saveStops = async (requestId, stops, transaction) => {
  for (const stop of stops.filter((row) => row.isNewRecord)) {
    await stop.save({ transaction });
  }

  await db.vehicleRequestDestination.destroy({ where: { vehicleRequestId: requestId }, transaction });
  await db.vehicleRequestDestination.bulkCreate(
    stops.map((stop, i) => ({ destinationId: stop.id, vehicleRequestId: requestId, stopOrder: i + 1 })),
    { transaction },
  );
};

const saveVehicles = async (requestId, vehicleIds, transaction) => {
  await db.vehicleRequestVehicle.destroy({ where: { vehicleRequestId: requestId }, transaction });
  await db.vehicleRequestVehicle.bulkCreate(
    vehicleIds.map((vehicleId) => ({ vehicleId, vehicleRequestId: requestId })),
    { transaction },
  );
};

exports.findAll = async (req, res) => {
  try {
    const requests = await db.vehicleRequest.findAll({
      where: managedRequestsWhere(req.user),
      include: requestInclude(),
      order: listOrder,
    });

    // US-18.10: `GET /requests` is for managers, so every row carries its vehicle problems.
    const problems = await vehicleProblemsFor(requests);
    // UI/UX backlog #73: each row says how many notes it has.
    const notes = await noteCountsFor(req.user, "vehicleRequestId", requests.map(({ id }) => id));
    return res.send(
      requests.map((request) => ({
        ...toRequestResponse(request),
        vehicleProblems: problems.get(request.id),
        ...notes(request.id),
      })),
    );
  } catch (err) {
    return sendError(res, err, "Failed to fetch vehicle requests.");
  }
};

exports.findMine = async (req, res) => {
  try {
    // Feature 24 (FR-007): the trips I drive are listed with the ones I made.
    const driven = await db.vehicleRequestDriver.findAll({
      attributes: ["vehicleRequestId"],
      include: [{ model: db.driver, as: "driver", attributes: [], where: { userId: req.user.id } }],
    });
    const requests = await db.vehicleRequest.findAll({
      where: { [Op.or]: [{ userId: req.user.id }, { id: driven.map(({ vehicleRequestId }) => vehicleRequestId) }] },
      include: requestInclude(),
      order: listOrder,
    });

    const notes = await noteCountsFor(req.user, "vehicleRequestId", requests.map(({ id }) => id));
    return res.send(
      requests.map((request) => ({ ...toRequestResponse(request), isDriver: isTripDriver(req.user, request), ...notes(request.id) })),
    );
  } catch (err) {
    return sendError(res, err, "Failed to fetch vehicle requests.");
  }
};

exports.findOne = async (req, res) => {
  try {
    const requestId = parseId(req.params.requestId);
    if (requestId === null) {
      return res.status(400).send({ message: "Invalid request id." });
    }

    const request = await loadRequest(requestId);
    if (!request || !canViewRequest(req.user, request)) {
      return notFound(res, requestId);
    }

    if (request.userId === req.user.id) {
      await markStaffEmailsRead(request.id);
    }

    return res.send(await respond(request, req.user));
  } catch (err) {
    return sendError(res, err, "Failed to fetch vehicle request.");
  }
};

exports.create = async (req, res) => {
  try {
    const { fields, driverIds, stops } = await resolveFields(req.body);
    const estimatedMiles = await estimateMiles(stops);

    const requestId = await db.sequelize.transaction(async (transaction) => {
      const request = await db.vehicleRequest.create(
        { ...fields, userId: req.user.id, estimatedMiles: estimatedMiles, status: "pending" },
        { transaction },
      );
      await saveDrivers(request.id, driverIds, transaction);
      await saveStops(request.id, stops, transaction);
      return request.id;
    });

    return res.status(201).send(await respond(await loadRequest(requestId), req.user));
  } catch (err) {
    return sendError(res, err, "Failed to create vehicle request.");
  }
};

exports.update = async (req, res) => {
  try {
    const requestId = parseId(req.params.requestId);
    if (requestId === null) {
      return res.status(400).send({ message: "Invalid request id." });
    }

    const request = await loadRequest(requestId);
    if (!request || !canViewRequest(req.user, request)) {
      return notFound(res, requestId);
    }

    const body = req.body;
    const editing = EDITABLE_FIELDS.some((key) => Object.hasOwn(body, key));
    const assigning = Object.hasOwn(body, "vehicles");
    const statusChanging = Object.hasOwn(body, "status") && body.status !== request.status;

    if (!canManageRequest(req.user, request)) {
      const isRequester = request.userId === req.user.id;
      // Feature 24 (FR-002): the requester or a driver on the trip may mark it returned; everything else stays an admin's.
      const returning = statusChanging && body.status === "returned";

      if (assigning) {
        return res.status(403).send({ message: "Only admins can assign vehicles." });
      }

      if (editing && !isRequester) {
        return res.status(403).send({ message: "Only the requester can edit this request." });
      }

      const cancelling = isRequester && body.status === "cancelled" && OPEN_STATUSES.includes(request.status);
      if (statusChanging && !returning && !cancelling) {
        return res.status(403).send({ message: "Only admins can change a request's status." });
      }

      if (editing && request.status !== "pending") {
        return res.status(403).send({ message: "This request can no longer be edited." });
      }

      if (returning) {
        if (request.status !== "reserved") {
          return res.status(400).send({ message: "Only a reserved trip can be marked returned." });
        }
        if (!tripStarted(request)) {
          return res.status(400).send({ message: "You can mark the trip returned once it starts." });
        }
      }
    }

    if (statusChanging && !REQUEST_STATUSES.includes(body.status)) {
      return res.status(400).send({ message: "Invalid status." });
    }

    const current = currentValues(request);
    const next = editing ? await resolveFields(body, current) : null;
    const areaId = next?.fields.areaId ?? request.areaId;
    const currentVehicleIds = request.requestVehicles.map(({ vehicleId }) => vehicleId);

    // Vehicles belong to an area, so moving the request to another area unassigns them.
    let vehicleIds = areaId === request.areaId ? currentVehicleIds : [];
    if (assigning) {
      vehicleIds = await resolveVehicles(body.vehicles, areaId);

      // FR-005: newly added vehicles must be usable for the trip as it will be saved; ones already on it stay.
      const added = vehicleIds.filter((id) => !currentVehicleIds.includes(id));
      const unavailable = await unavailableMessage(added, { ...request.toJSON(), ...next?.fields });
      if (unavailable) {
        return res.status(400).send({ message: unavailable });
      }
    }

    const previousStatus = request.status;
    let status = request.status;
    if (statusChanging) {
      status = body.status;
    } else if (assigning && !sameIds(vehicleIds, currentVehicleIds)) {
      // FR-006
      status = vehicleIds.length ? "reserved" : request.status === "reserved" ? "awaiting_vehicle" : request.status;
    } else if (next && request.approvedAt && approvalFieldsChanged(current, next)) {
      status = "pending";
    }

    // UI/UX backlog #5 (FR-006): a request with vehicles is reserved. Approving one that kept its vehicles while it went
    // back to pending (or re-saving the same vehicles) must not leave it "awaiting" a vehicle it already has.
    if (status === "awaiting_vehicle" && vehicleIds.length) {
      status = "reserved";
    }

    let approval = {};
    if (status === "pending") {
      approval = { approverId: null, approvedAt: null };
    } else if (APPROVED_STATUSES.includes(status) && !request.approvedAt) {
      approval = { approverId: req.user.id, approvedAt: new Date() };
    }

    // Also retry an estimate that failed before (e.g. the Google key was added since).
    const estimatedMiles =
      next && (!sameStops(current.destinations, next.stops) || request.estimatedMiles === null)
        ? await estimateMiles(next.stops)
        : request.estimatedMiles;

    await db.sequelize.transaction(async (transaction) => {
      await request.update({ ...next?.fields, estimatedMiles: estimatedMiles, status, ...approval }, { transaction });

      if (next) {
        await saveDrivers(request.id, next.driverIds, transaction);
        await saveStops(request.id, next.stops, transaction);
      }

      if (!sameIds(vehicleIds, currentVehicleIds)) {
        await saveVehicles(request.id, vehicleIds, transaction);
      }
    });

    if (status !== previousStatus) {
      await recordStatusEmail({ requestId: request.id, status, sender: req.user });
    }

    return res.send(await respond(await loadRequest(request.id), req.user));
  } catch (err) {
    return sendError(res, err, "Failed to update vehicle request.");
  }
};

/**
 * The request area's vehicles with the facts an admin needs to pick suitable ones (US-8.8).
 * Feature 18: retired, out-of-service, and booked vehicles are listed with `blocking` problems (FR-005), and service or
 * plate problems as warnings (FR-006). `nextService` is the soonest due date and fewest miles left across service types.
 */
exports.vehicleOptions = async (req, res) => {
  try {
    const requestId = parseId(req.params.requestId);
    if (requestId === null) {
      return res.status(400).send({ message: "Invalid request id." });
    }

    const request = await loadRequest(requestId);
    if (!request || !canManageRequest(req.user, request)) {
      return notFound(res, requestId);
    }

    const vehicles = await db.vehicle.findAll({
      where: { areaId: request.areaId },
      include: [{ model: db.vehicleType, as: "vehicleType" }],
      order: [["universityId", "ASC"]],
    });

    const trip = { ...request.toJSON(), vehicleIds: vehicles.map(({ id }) => id) };
    const [conditions, bookings] = await Promise.all([loadConditions(vehicles), findBookings([trip])]);
    const booked = bookings.get(request.id);

    const soonest = (values) => (values.length ? values.reduce((a, b) => (b < a ? b : a)) : null);

    return res.send(
      vehicles.map((vehicle) => {
        const condition = conditions.get(vehicle.id);
        const conflictingRequestIds = booked.get(vehicle.id) ?? [];
        const services = condition.services;

        return {
          vehicle,
          conflictingRequestIds,
          status: condition.status,
          problems: tripProblems(vehicle, condition, request, conflictingRequestIds),
          nextService: {
            milesLeft: soonest(services.map(({ milesLeft }) => milesLeft).filter((miles) => miles !== null)),
            dueDate: soonest(services.map(({ dueDate }) => dueDate).filter(Boolean)),
          },
        };
      }),
    );
  } catch (err) {
    return sendError(res, err, "Failed to fetch vehicle options.");
  }
};

export default exports;
