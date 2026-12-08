import db from "../models/index.js";

const dateOnly = (value) => new Date(value).toISOString().slice(0, 10);

/** Sequelize `include` that loads everything a vehicle request response shows. */
export const requestInclude = () => [
  // UI/UX backlog #66: the logo, so the trip page can show whose trip it is.
  { model: db.area, as: "area", attributes: ["id", "name", "logo"] },
  { model: db.user, as: "user", attributes: ["id", "firstName", "lastName", "email"] },
  { model: db.user, as: "approver", attributes: ["id", "firstName", "lastName"] },
  {
    model: db.vehicleRequestDriver,
    as: "requestDrivers",
    // Feature 7, FR-015: license and phone stay on the admin screens. Feature 22 adds hasCDL. userId is only read by
    // the access check (Feature 24) and left out of responses.
    include: [{ model: db.driver, as: "driver", attributes: ["id", "firstName", "lastName", "hasCDL", "userId"] }],
  },
  { model: db.vehicleRequestDestination, as: "stops", include: [{ model: db.destination, as: "destination" }] },
  {
    model: db.vehicleRequestVehicle,
    as: "requestVehicles",
    include: [
      {
        model: db.vehicle,
        as: "vehicle",
        attributes: ["id", "universityId", "make", "model", "year", "color", "passengerCapacity", "licensePlate"],
        include: [{ model: db.vehicleType, as: "vehicleType", attributes: ["id", "name"] }],
      },
    ],
  },
];

/** Flatten the pivot rows into `drivers`, ordered `destinations`, and `vehicles`. */
export const toRequestResponse = (request) => {
  const { requestDrivers, stops, requestVehicles, ...fields } = request.toJSON();
  const shown = (value) => (fields.allDay ? dateOnly(value) : value);

  return {
    ...fields,
    startAt: shown(fields.startAt),
    endAt: shown(fields.endAt),
    drivers: requestDrivers.map(({ driver: { userId, ...driver } }) => driver),
    destinations: [...stops].sort((a, b) => a.stopOrder - b.stopOrder).map(({ destination }) => destination),
    vehicles: requestVehicles.map(({ vehicle }) => vehicle),
  };
};
