import db from "../models/index.js";
import logger from "../config/logger.js";
import {
  ensureReservationEmail,
  reservationEmailValues,
  toReservationEmail,
} from "../services/requestEmails.js";

const exports = {};

const parseVehicleId = (value) => (/^\d+$/.test(String(value)) ? Number(value) : null);

const isSystemAdmin = (user) => user.roles.some(({ role }) => role === "admin");

const isAreaAdminOf = (user, areaId) =>
  user.roles.some(({ role, areaId: roleAreaId }) => role === "area_admin" && roleAreaId === areaId);

const canReadVehicle = (user, areaId) => isSystemAdmin(user) || isAreaAdminOf(user, areaId);

exports.findOne = async (req, res) => {
  try {
    const vehicleId = parseVehicleId(req.params.vehicleId);
    if (vehicleId === null) {
      return res.status(400).send({ message: "Invalid vehicle id." });
    }

    if (!req.user.roles.some(({ role }) => role === "admin" || role === "area_admin")) {
      return res.status(403).send({ message: "Admin or area admin role required." });
    }

    const vehicle = await db.vehicle.findByPk(vehicleId);
    if (!vehicle) {
      return res.status(404).send({ message: `Vehicle with id=${vehicleId} not found.` });
    }

    if (!canReadVehicle(req.user, vehicle.areaId)) {
      return res.status(403).send({ message: "Not authorized for the specified area." });
    }

    const row = await ensureReservationEmail(vehicle.id);
    return res.send(toReservationEmail(row));
  } catch (err) {
    logger.error(`reservation email fetch failed: ${err.message}`);
    return res.status(500).send({ message: "Failed to fetch reservation email." });
  }
};

exports.update = async (req, res) => {
  try {
    const vehicleId = parseVehicleId(req.params.vehicleId);
    if (vehicleId === null) {
      return res.status(400).send({ message: "Invalid vehicle id." });
    }

    const vehicle = await db.vehicle.findByPk(vehicleId);
    if (!vehicle) {
      return res.status(404).send({ message: `Vehicle with id=${vehicleId} not found.` });
    }

    if (!isAreaAdminOf(req.user, vehicle.areaId)) {
      return res.status(403).send({ message: "Area admin of this vehicle's area required." });
    }

    const row = await ensureReservationEmail(vehicle.id);
    await row.update(reservationEmailValues(req.body));
    return res.send(toReservationEmail(row));
  } catch (err) {
    logger.error(`reservation email save failed: ${err.message}`);
    return res.status(500).send({ message: "Failed to save reservation email." });
  }
};

export default exports;
