/**
 * Feature 23 — cron job
 * Spec: features/feature-23-cron-job.md
 */
import request from "supertest";
import app from "../server.js";
import db from "../app/models/index.js";
import { createUserWithRoles, registerUser, syncTestDatabase } from "./helpers.js";
import { clearDelivered, deliveredEmails, plainTextToHtml } from "../app/services/mailer.js";
import { sendTomorrowInstructionEmails } from "../app/services/tripInstructions.js";
import { sendTripInstructions } from "../scripts/send-trip-instructions.mjs";

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

// 4:00 AM America/Chicago on 1 Jun 2026 (CDT, UTC-5). Tomorrow is 2 Jun 2026.
const FOUR_AM = new Date("2026-06-01T09:00:00.000Z");
const TOMORROW_START = new Date("2026-06-02T15:00:00.000Z");
const TOMORROW_END = new Date("2026-06-02T22:00:00.000Z");
const LATER_START = new Date("2026-06-03T15:00:00.000Z");

const makeDriver = (overrides = {}) =>
  db.driver.create({
    firstName: "Riley",
    lastName: "Driver",
    email: "riley@oc.edu",
    phoneNumber: "405-555-0199",
    licenseState: "OK",
    licenseExpirationDate: "2999-09-01",
    status: "approved",
    ...overrides,
  });

const makeVehicle = (areaId, typeId) =>
  db.vehicle.create({
    areaId,
    vehicleTypeId: typeId,
    universityId: "ATH-V02",
    make: "Ford",
    model: "Transit",
    year: 2022,
    identifier: "VIN-ATH-V02",
    purchasedAt: "2022-01-01",
    color: "White",
    passengerCapacity: 12,
    status: "active",
  });

/** An approved trip with one driver and one van. `startAt` defaults to tomorrow morning. */
const makeTrip = async ({ area, type, requester, driver, startAt = TOMORROW_START, endAt = TOMORROW_END, status = "reserved" }) => {
  const vehicle = await makeVehicle(area.id, type.id);
  const destination = await db.destination.create({
    name: "Pops",
    addressLine1: "1 Route 66",
    city: "Arcadia",
    state: "OK",
    isSaved: true,
  });
  const trip = await db.vehicleRequest.create({
    userId: requester.userId,
    areaId: area.id,
    purpose: "Game",
    startAt,
    endAt,
    numberOfPeople: 4,
    status,
  });
  await db.vehicleRequestVehicle.create({ vehicleRequestId: trip.id, vehicleId: vehicle.id });
  await db.vehicleRequestDriver.create({ vehicleRequestId: trip.id, driverId: driver.id });
  await db.vehicleRequestDestination.create({ vehicleRequestId: trip.id, destinationId: destination.id, stopOrder: 1 });
  return trip;
};

beforeEach(async () => {
  await syncTestDatabase();
  clearDelivered();
});

afterAll(async () => {
  await db.sequelize.close();
});

describe("Feature 23 — cron job", () => {
  describe("US-23.1 — Drivers recieve emails the day before a trip.", () => {
    it("Driver revieves instructions", async () => {
      const area = await db.area.create({ name: "Athletics" });
      const type = await db.vehicleType.create({ name: "Van", identifier: "VIN" });
      await db.vehicleTypeInstruction.create({
        vehicleTypeId: type.id,
        areaId: null,
        content: "Pick up from the default lot, {{driver_first_name}}.",
      });
      await db.vehicleTypeInstruction.create({
        vehicleTypeId: type.id,
        areaId: area.id,
        content: "Pick up from the Athletics lot, {{driver_first_name}}.",
      });
      const requester = (await registerUser({ email: "requester@oc.edu", firstName: "Pat", lastName: "Lee" })).body;
      await createUserWithRoles([{ role: "area_admin", areaId: area.id }], { email: "area@oc.edu", firstName: "Taylor", lastName: "Athletics" });
      const driver = await makeDriver();
      const trip = await makeTrip({ area, type, requester, driver });

      const first = await sendTripInstructions(FOUR_AM);
      expect(first).toEqual({ exitCode: 0, message: "Sent 1 instruction email." });
      expect(deliveredEmails()).toEqual([
        {
          to: "riley@oc.edu",
          subject: `Reservation ${trip.id} instructions: Trip to Pops`,
          body: "Pick up from the Athletics lot, Riley.",
          replyTo: "area@oc.edu",
        },
      ]);
      const letter = plainTextToHtml(`Oklahoma Christian University\nVehicle reservations\n\n${deliveredEmails()[0].body}`);
      expect(letter).toContain("Pick up from the Athletics lot, Riley.");
      expect(letter).toContain("color:#801328");

      const again = await sendTomorrowInstructionEmails(FOUR_AM);
      expect(again.sent).toBe(0);
      expect(deliveredEmails()).toHaveLength(1);

      const stored = await db.requestEmail.findAll({ where: { vehicleRequestId: trip.id } });
      expect(stored).toHaveLength(1);
      expect(stored[0].kind).toBe("reservation");
      expect(stored[0].subject).toBe(`Reservation ${trip.id} instructions: Trip to Pops`);
    });

    it("Default instructions are used when the area has none", async () => {
      const area = await db.area.create({ name: "Music" });
      const type = await db.vehicleType.create({ name: "Van", identifier: "VIN" });
      await db.vehicleTypeInstruction.create({
        vehicleTypeId: type.id,
        areaId: null,
        content: "Pick up from the default lot, {{driver_first_name}}.",
      });
      const requester = (await registerUser({ email: "requester@oc.edu" })).body;
      const driver = await makeDriver({ email: "casey@oc.edu", firstName: "Casey", phoneNumber: "405-555-0188" });
      await makeTrip({ area, type, requester, driver });

      await sendTomorrowInstructionEmails(FOUR_AM);

      expect(deliveredEmails()).toHaveLength(1);
      expect(deliveredEmails()[0].to).toBe("casey@oc.edu");
      expect(deliveredEmails()[0].body).toBe("Pick up from the default lot, Casey.");
    });

    it("A trip on another day is skipped", async () => {
      const area = await db.area.create({ name: "Athletics" });
      const type = await db.vehicleType.create({ name: "Van", identifier: "VIN" });
      await db.vehicleTypeInstruction.create({ vehicleTypeId: type.id, areaId: area.id, content: "Athletics keys." });
      const requester = (await registerUser({ email: "requester@oc.edu" })).body;
      const driver = await makeDriver();
      await makeTrip({
        area,
        type,
        requester,
        driver,
        startAt: LATER_START,
        endAt: new Date("2026-06-03T22:00:00.000Z"),
      });

      const result = await sendTomorrowInstructionEmails(FOUR_AM);

      expect(result.sent).toBe(0);
      expect(deliveredEmails()).toEqual([]);
    });
  });

  describe("US-23.2 — Send emails for non staff notes", () => {
    it("A note is added to a request", async () => {
      const area = await db.area.create({ name: "Athletics" });
      const type = await db.vehicleType.create({ name: "Van", identifier: "VIN" });
      const requester = (await registerUser({ email: "requester@oc.edu", firstName: "Pat", lastName: "Lee" })).body;
      const areaAdmin = (
        await createUserWithRoles([{ role: "area_admin", areaId: area.id }], {
          email: "area@oc.edu",
          firstName: "Taylor",
          lastName: "Athletics",
        })
      ).body;
      const driver = await makeDriver();
      const trip = await makeTrip({ area, type, requester, driver });

      const posted = await request(app)
        .post("/api/notes")
        .set(bearer(areaAdmin.token))
        .send({ vehicleRequestId: trip.id, content: "Bring cones." });

      expect(posted.status).toBe(201);
      expect(deliveredEmails().map(({ to }) => to).sort()).toEqual(["requester@oc.edu", "riley@oc.edu"]);
      expect(deliveredEmails().every((message) => message.subject === "Trip to Pops" && message.body === "Bring cones.\n\nTaylor Athletics\narea@oc.edu")).toBe(true);
    });

    it("A staff-only note is not emailed", async () => {
      const area = await db.area.create({ name: "Athletics" });
      const type = await db.vehicleType.create({ name: "Van", identifier: "VIN" });
      const requester = (await registerUser({ email: "requester@oc.edu" })).body;
      const areaAdmin = (await createUserWithRoles([{ role: "area_admin", areaId: area.id }], { email: "area@oc.edu" })).body;
      const driver = await makeDriver();
      const trip = await makeTrip({ area, type, requester, driver });

      const posted = await request(app)
        .post("/api/notes")
        .set(bearer(areaAdmin.token))
        .send({ vehicleRequestId: trip.id, content: "Staff only.", isVisible: false });

      expect(posted.status).toBe(201);
      expect(deliveredEmails()).toEqual([]);
    });
  });
});
