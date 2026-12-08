/**
 * Feature 24 — Demo Feedback (demo seed data)
 * Spec: features/feature-24-demo.md (US-24.11)
 */
import request from "supertest";
import app from "../server.js";
import db from "../app/models/index.js";
import { requestInclude } from "../app/helpers/vehicleRequests.js";
import { DEMO_ACCOUNTS, DEMO_DATA } from "../scripts/demoData.mjs";
import { seed } from "../scripts/seed.mjs";
import { createUserWithRoles, syncTestDatabase } from "./helpers.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const tripEnd = ({ endAt, allDay }) => new Date(new Date(endAt).getTime() + (allDay ? DAY_MS : 0));

beforeEach(async () => {
  await syncTestDatabase();
});

afterAll(async () => {
  await db.sequelize.close();
});

const findUser = (email) =>
  db.user.findOne({
    where: { email },
    include: [
      { model: db.role, as: "roles", include: [{ model: db.area, as: "area" }] },
      { model: db.area, as: "defaultArea" },
    ],
  });

const rolesOf = async (email) => {
  const user = await findUser(email);
  return user.roles.map(({ role, area }) => (area ? `${role}:${area.name}` : role)).sort();
};

const signInAdmin = async () => {
  const { body } = await createUserWithRoles(["admin"], { email: "checker@eagles.oc.edu" });
  return { Authorization: `Bearer ${body.token}` };
};

describe("Feature 24 — Demo Feedback demo seed", () => {
  describe("US-24.11 — Demo with realistic data", () => {
    it("Demo seed gives each team member a demo role", async () => {
      const result = await seed({ demo: true });

      expect(result.exitCode).toBe(0);
      expect(result.message).toContain("Seeded the demo data.");
      expect(await db.user.count()).toBe(DEMO_DATA.users.length);
      // No developer test accounts in a demo.
      expect(await db.user.findOne({ where: { email: "admin@oc.edu" } })).toBeNull();

      expect(await rolesOf(DEMO_ACCOUNTS.admin)).toEqual(["admin"]);
      expect(await rolesOf(DEMO_ACCOUNTS.areaAdmin)).toEqual(["area_admin:Athletics"]);
      expect(await rolesOf(DEMO_ACCOUNTS.maintenance)).toEqual(["maintenance"]);
      expect(await rolesOf(DEMO_ACCOUNTS.requesterDriver)).toEqual([]);
      expect(await rolesOf(DEMO_ACCOUNTS.requester)).toEqual([]);

      // Connor is an approved driver linked to Connor's account; both requesters start new requests in their usual area.
      const connor = await findUser(DEMO_ACCOUNTS.requesterDriver);
      const connorDriver = await db.driver.findOne({ where: { userId: connor.id } });
      expect(connorDriver).toMatchObject({ status: "approved", email: DEMO_ACCOUNTS.requesterDriver });
      expect(connor.defaultArea.name).toBe("Student Life");
      expect((await findUser(DEMO_ACCOUNTS.requester)).defaultArea.name).toBe("Spiritual Life");

      // Running it again gives the same result.
      expect((await seed({ demo: true })).exitCode).toBe(0);
      expect(await db.user.count()).toBe(DEMO_DATA.users.length);
    }, 20000);

    it("Demo seed has work waiting for each role", async () => {
      await seed({ demo: true });
      const requests = await db.vehicleRequest.findAll({ include: requestInclude() });
      const now = new Date();

      // J: Athletics requests to approve and one waiting for vehicles.
      const athletics = requests.filter(({ area }) => area.name === "Athletics");
      expect(athletics.filter(({ status }) => status === "pending").length).toBeGreaterThan(0);
      expect(athletics.filter(({ status }) => status === "awaiting_vehicle").length).toBeGreaterThan(0);

      // Lana: open needs, some assigned to Lana.
      const lana = await findUser(DEMO_ACCOUNTS.maintenance);
      const openNeeds = await db.maintenanceNeed.findAll({ where: { status: ["Open", "In Progress"] } });
      expect(openNeeds.length).toBeGreaterThan(1);
      expect(openNeeds.some(({ assigneeId }) => assigneeId === lana.id)).toBe(true);

      // Connor: a started trip to mark returned. Kathryn: one request in each status a requester sees most.
      const mine = (email) => requests.filter(({ user }) => user.email === email);
      expect(mine(DEMO_ACCOUNTS.requesterDriver).some(({ status, startAt }) => status === "reserved" && startAt <= now)).toBe(true);
      expect(new Set(mine(DEMO_ACCOUNTS.requester).map(({ status }) => status))).toEqual(
        new Set(["returned", "reserved", "pending", "awaiting_vehicle"]),
      );

      // Every trip follows the same rules as the API.
      const drivers = new Map((await db.driver.findAll()).map((row) => [row.id, row]));
      const vehicles = new Map((await db.vehicle.findAll({ include: ["vehicleType"] })).map((row) => [row.id, row]));
      for (const row of requests) {
        const label = row.purpose;
        const lastDay = new Date(row.endAt).toISOString().slice(0, 10);
        const tripDrivers = row.requestDrivers.map(({ driverId }) => drivers.get(driverId));
        expect([label, row.endAt >= row.startAt, row.stops.length > 0, tripDrivers.length > 0]).toEqual([label, true, true, true]);
        for (const driver of tripDrivers) {
          expect([label, driver.status, driver.licenseExpirationDate >= lastDay]).toEqual([label, "approved", true]);
        }

        const approved = ["awaiting_vehicle", "reserved", "returned"].includes(row.status);
        expect([label, row.approverId !== null]).toEqual([label, approved]);
        expect([label, row.requestVehicles.length > 0]).toEqual([label, ["reserved", "returned"].includes(row.status)]);
        const tripVehicles = row.requestVehicles.map(({ vehicleId }) => vehicles.get(vehicleId));
        for (const vehicle of tripVehicles) {
          expect([label, vehicle.areaId]).toEqual([label, row.areaId]);
          // Feature 22: a bus goes with a CDL driver.
          if (vehicle.vehicleType.requiresCDL) {
            expect([label, tripDrivers.some(({ hasCDL }) => hasCDL)]).toEqual([label, true]);
          }
        }
        // Everyone fits.
        if (tripVehicles.length) {
          const seats = tripVehicles.reduce((sum, { passengerCapacity }) => sum + passengerCapacity, 0);
          expect([label, seats >= row.numberOfPeople]).toEqual([label, true]);
        }
      }

      // No vehicle is on two overlapping trips.
      const holding = requests.filter((row) => !["cancelled", "denied"].includes(row.status));
      for (const a of holding) {
        for (const b of holding) {
          if (a.id >= b.id || a.startAt >= tripEnd(b) || b.startAt >= tripEnd(a)) continue;
          const shared = a.requestVehicles.filter(({ vehicleId }) => b.requestVehicles.some((other) => other.vehicleId === vehicleId));
          expect([a.purpose, b.purpose, shared.length]).toEqual([a.purpose, b.purpose, 0]);
        }
      }
    }, 20000);

    it("Demo fleet has few problems", async () => {
      await seed({ demo: true });
      const headers = await signInAdmin();

      const { body: vehicles } = await request(app).get("/api/vehicles").set(headers);
      const problems = Object.fromEntries(
        vehicles.filter(({ condition }) => condition.status !== "available").map(({ universityId, condition }) => [universityId, condition.status]),
      );
      expect(problems).toEqual({ "ATH-V02": "out_of_service", "FAC-T01": "service_due_soon", "ATH-V03": "retired" });

      const { body: requests } = await request(app).get("/api/requests").set(headers);
      const flagged = requests
        .filter(({ status }) => ["pending", "awaiting_vehicle", "reserved"].includes(status))
        .filter(({ vehicleProblems }) => Object.values(vehicleProblems).flat().length > 0)
        .map(({ purpose, vehicleProblems }) => [purpose, Object.values(vehicleProblems).flat().map(({ type }) => type)]);
      expect(flagged).toEqual([["Women's basketball at Cameron", ["out_of_service"]]]);
    }, 20000);
  });
});
