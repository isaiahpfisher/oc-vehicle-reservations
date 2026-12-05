/**
 * Builders shared by the development seed (seed.mjs) and the demo seed (demoData.mjs, Feature 24 US-24.11).
 * Dates are offsets from the day the seed runs, so the data always looks current.
 */

/* ------------------------------------------------------------------------------------------------------------------ */
/* Dates                                                                                                               */
/* ------------------------------------------------------------------------------------------------------------------ */

export const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const pad = (value, length = 2) => String(value).padStart(length, "0");

/** `YYYY-MM-DD` for `offset` days from today (local time). */
export const isoDay = (offset = 0) => {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  return `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
};

/** Midnight `offset` days from today, or `hour` o'clock that day. All-day trips are stored at UTC midnight (Feature 8). */
export const tripDate = (offset, hour) => {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  if (hour !== undefined) {
    day.setHours(hour, 0, 0, 0);
    return day;
  }
  return new Date(`${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}T00:00:00.000Z`);
};

/** `days` days and `hours` hours ago. */
export const ago = (days, hours = 0) => new Date(Date.now() - days * DAY_MS + hours * HOUR_MS);

/* ------------------------------------------------------------------------------------------------------------------ */
/* People, vehicles, and drivers                                                                                       */
/* ------------------------------------------------------------------------------------------------------------------ */

export const areaAdmin = (...areas) => areas.map((area) => ({ role: "area_admin", area }));

/** A seeded staff member or student with an `@oc.edu` email. */
export const person = (firstName, lastName, roles = [], extra = {}) => ({
  firstName,
  lastName,
  email: `${firstName}.${lastName}@oc.edu`.toLowerCase(),
  roles,
  ...extra,
});

const VIN_CHARACTERS = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789";

/** A made-up 17-character VIN, the same every run. */
const vinFor = (universityId) => {
  let hash = [...universityId].reduce((sum, char) => (Math.imul(sum, 31) + char.charCodeAt(0)) >>> 0, 7);
  const rest = Array.from({ length: 16 }, () => {
    hash = (Math.imul(hash, 1103515245) + 12345) >>> 0;
    return VIN_CHARACTERS[(hash >>> 16) % VIN_CHARACTERS.length];
  });
  return `1${rest.join("")}`;
};

/**
 * `[make, model, seats]`, the year, and the rest of the vehicle. Golf carts have a serial number and no plate.
 * Plates run through next year unless a scenario says otherwise.
 */
export const vehicle = (universityId, area, type, [make, model, passengerCapacity], year, color, extra = {}) => {
  const golfCart = type === "Golf Cart";
  return {
    universityId,
    area,
    type,
    make,
    model,
    year,
    passengerCapacity,
    color,
    identifier: golfCart ? `SN-${universityId.replace("-", "")}-${(year * 7) % 100000}` : vinFor(universityId),
    purchasedAt: `${year}-0${(year % 9) + 1}-15`,
    licensePlateExpirationDate: golfCart ? null : isoDay(240 + (year % 5) * 30),
    status: "active",
    ...extra,
  };
};

/** Plates in order (OC1037, OC1074, …), so no two match. Golf carts have none. */
export const withPlates = (fleet) =>
  fleet.map((row, i) => ({ ...row, licensePlate: row.type === "Golf Cart" ? null : `OC${1000 + (i + 1) * 37}` }));

/** `account` is the seeded user the driver is linked to; without one, the driver has a personal email. */
export const driver = (firstName, lastName, account, phoneNumber, licenseExpirationDate, status, licenseState = "OK", extra = {}) => ({
  firstName,
  lastName,
  account,
  email: account ?? `${firstName}.${lastName}@example.com`.toLowerCase(),
  phoneNumber,
  licenseState,
  licenseExpirationDate,
  status,
  ...extra,
});

/* ------------------------------------------------------------------------------------------------------------------ */
/* Places and trip miles                                                                                               */
/* ------------------------------------------------------------------------------------------------------------------ */

/** Oklahoma Christian University, where every trip starts and ends. */
const CAMPUS = { lat: 35.6411, lng: -97.4515 };
/** Roads aren't straight: driving miles ≈ straight-line miles × this. */
const ROAD_FACTOR = 1.25;

const straightMiles = (a, b) => {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(h));
};

const legMiles = (a, b) => Math.round(straightMiles(a, b) * ROAD_FACTOR);

export const place = (name, addressLine1, city, state, zipCode, lat, lng, isSaved = true) => ({
  name,
  addressLine1,
  city,
  state,
  zipCode,
  isSaved,
  // A custom stop typed on a request has no distance until an admin fills one in.
  milesFromCampus: isSaved ? legMiles(CAMPUS, { lat, lng }) : null,
  coordinates: { lat, lng },
});

/** Destination rows, without the coordinates only the seed uses. */
export const destinationsOf = (places) => places.map(({ coordinates, ...fields }) => fields);

/** Estimated round-trip miles from campus through the named stops, in order (seed data only; the app uses Google). */
export const tripMilesFor = (places) => {
  const byName = Object.fromEntries(places.map((destination) => [destination.name, destination]));
  return (names) => {
    const points = [CAMPUS, ...names.map((name) => byName[name].coordinates), CAMPUS];
    return points.slice(1).reduce((total, point, i) => total + legMiles(points[i], point), 0);
  };
};

/* ------------------------------------------------------------------------------------------------------------------ */
/* History and notes                                                                                                   */
/* ------------------------------------------------------------------------------------------------------------------ */

/**
 * Mileage and service logs from each vehicle's visits `[daysAgo, odometer, services, need]` and readings
 * `[daysAgo, odometer]`. A visit's service logs share one mileage log (Feature 13). `techs` (maintenance users) do the
 * visits and `readers` write down the readings, taking turns.
 */
export const buildHistory = (plan, techs, readers) => {
  const mileageLogs = [];
  const serviceLogs = [];
  let turn = 0;

  for (const [universityId, { visits, readings }] of Object.entries(plan)) {
    const entries = [
      ...visits.map(([daysAgo, odometerReading, services, need = null]) => ({ daysAgo, odometerReading, services, need })),
      ...readings.map(([daysAgo, odometerReading]) => ({ daysAgo, odometerReading, services: [] })),
    ].sort((a, b) => b.daysAgo - a.daysAgo);

    for (const { daysAgo, odometerReading, services, need } of entries) {
      turn += 1;
      const visit = services.length > 0;
      const user = visit ? techs[turn % techs.length] : readers[turn % readers.length];
      const key = `${universityId}@${daysAgo}`;
      mileageLogs.push({ key, vehicle: universityId, user, odometerReading, recordedAt: isoDay(-daysAgo) });
      services.forEach((serviceType) =>
        serviceLogs.push({
          vehicle: universityId,
          serviceType,
          mileageKey: key,
          user,
          servicedAt: isoDay(-daysAgo),
          maintenanceNeedIndex: need,
        }),
      );
    }
  }

  return { mileageLogs, serviceLogs };
};

/**
 * Note rows from threads, oldest first. `request` is a request purpose; `report`/`need` is an index. Each note is
 * `[author, content, isVisible = true]`, three hours after the one before.
 */
export const notesFrom = (threads) =>
  threads.flatMap(({ request, report, need, daysAgo, notes }) =>
    notes.map(([author, content, isVisible = true], position) => ({
      ...(request !== undefined && { parentKey: "vehicleRequestId", parent: request }),
      ...(report !== undefined && { parentKey: "issueReportId", parent: report }),
      ...(need !== undefined && { parentKey: "maintenanceNeedId", parent: need }),
      author,
      content,
      isVisible,
      daysAgo,
      hoursLater: position * 3,
    })),
  );
