/**
 * Feature 8 — Vehicle Request Management
 * Spec: features/feature-8-vehicle-requests.md
 *
 * Feature 24 — Demo Feedback (US-24.4): the requester or a driver on the trip marks a started trip returned.
 * Spec: features/feature-24-demo.md
 */
import { jest } from "@jest/globals";
import request from "supertest";
import app from "../server.js";
import db from "../app/models/index.js";
import { syncTestDatabase, registerUser, createUserWithRoles } from "./helpers.js";

// Mileage falls back to saved distances unless a test stubs the Google Routes API (tests/setup.js clears the real key).

/** Stub the Routes API with `distanceMeters`, keeping the request bodies sent to it. */
const stubRoutes = (distanceMeters) => {
  const sent = [];
  process.env.GOOGLE_MAPS_API_KEY = "test-key";
  global.fetch = jest.fn(async (_url, { body }) => {
    sent.push(JSON.parse(body));
    return { ok: true, json: async () => ({ routes: [{ distanceMeters }] }) };
  });
  return sent;
};

const realFetch = global.fetch;
afterEach(() => {
  delete process.env.GOOGLE_MAPS_API_KEY;
  global.fetch = realFetch;
});

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

let fx;

/** Areas, drivers, destinations, and vehicles for each test. */
const seed = async () => {
  const athletics = await db.area.create({ name: "Athletics" });
  const music = await db.area.create({ name: "Music" });
  let phone = 100;
  const driver = (firstName, lastName, overrides = {}) =>
    db.driver.create({
      firstName,
      lastName,
      email: `${firstName}.${lastName}@example.com`.toLowerCase(),
      phoneNumber: `405-555-0${phone++}`, // Feature 7: unique, xxx-xxx-xxxx
      licenseState: "OK",
      licenseExpirationDate: "2035-01-01",
      status: "approved",
      ...overrides,
    });
  const destination = (name, city, milesFromCampus, overrides = {}) =>
    db.destination.create({ name, addressLine1: `1 ${name} Way`, city, state: "OK", isSaved: true, milesFromCampus, ...overrides });
  const van = await db.vehicleType.create({ name: "Van", identifier: "VIN" });
  const bus = await db.vehicleType.create({ name: "Bus", identifier: "VIN" });
  const vehicle = (universityId, overrides = {}) =>
    db.vehicle.create({
      areaId: athletics.id,
      vehicleTypeId: van.id,
      universityId,
      make: "Ford",
      model: "Transit",
      year: 2022,
      identifier: universityId.padEnd(17, "0"),
      purchasedAt: "2022-01-15",
      color: "White",
      passengerCapacity: 12,
      status: "active",
      ...overrides,
    });

  return {
    athletics,
    music,
    driver,
    destination,
    dana: await driver("Dana", "Driver"),
    sam: await driver("Sam", "Wheel"),
    okc: await destination("OKC Arena", "Oklahoma City", 15),
    tulsa: await destination("Tulsa Center", "Tulsa", 100),
    van1: await vehicle("V-1"),
    van2: await vehicle("V-2"),
    bus1: await vehicle("B-1", { vehicleTypeId: bus.id, passengerCapacity: 40 }),
    musicVan: await vehicle("M-1", { areaId: music.id }),
  };
};

const body = (overrides = {}) => ({
  areaId: fx.athletics.id,
  purpose: "Away game",
  startAt: "2030-12-18",
  endAt: "2030-12-21",
  allDay: true,
  numberOfPeople: 9,
  drivers: [fx.dana.id],
  destinations: [{ id: fx.tulsa.id }],
  ...overrides,
});

const signIn = async (email = "jane@example.com") => {
  const { body: user } = await registerUser({ email });
  return { headers: bearer(user.token), userId: user.userId };
};

const signInWithRoles = async (roles, email) => {
  const { body: user } = await createUserWithRoles(roles, { email });
  return { headers: bearer(user.token), userId: user.userId };
};

const create = (headers, overrides) => request(app).post("/api/requests").set(headers).send(body(overrides));
const update = (headers, id, payload) => request(app).put(`/api/requests/${id}`).set(headers).send(payload);

beforeEach(async () => {
  await syncTestDatabase();
  fx = await seed();
});

afterAll(async () => {
  await db.sequelize.close();
});

describe("Feature 8 — Vehicle Request Management", () => {
  describe("US-8.1 — Create vehicle request", () => {
    it("Unauthenticated user cannot create a request", async () => {
      const response = await request(app).post("/api/requests").send(body());

      expect(response.status).toBe(401);
      expect(response.body.message).toMatch(/Unauthorized/);
      expect(await db.vehicleRequest.count()).toBe(0);
    });

    it("Authenticated user creates a request", async () => {
      const { headers, userId } = await signIn();

      const response = await create(headers);

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({
        id: expect.any(Number),
        userId: userId,
        areaId: fx.athletics.id,
        purpose: "Away game",
        startAt: "2030-12-18",
        endAt: "2030-12-21",
        allDay: true,
        numberOfPeople: 9,
        estimatedMiles: 200,
        status: "pending",
        approverId: null,
        vehicles: [],
      });
      expect(response.body.drivers.map(({ id }) => id)).toEqual([fx.dana.id]);
      expect(response.body.destinations.map(({ id }) => id)).toEqual([fx.tulsa.id]);
      expect(response.body.createdAt).toEqual(expect.any(String));

      const mine = await request(app).get("/api/me/requests").set(headers);
      expect(mine.status).toBe(200);
      expect(mine.body.map(({ id }) => id)).toEqual([response.body.id]);
    });

    it("User adds drivers to a new request", async () => {
      const { headers } = await signIn();

      const response = await create(headers, { drivers: [fx.dana.id, fx.sam.id] });

      expect(response.status).toBe(201);
      expect(response.body.drivers.map(({ id }) => id).sort()).toEqual([fx.dana.id, fx.sam.id].sort());
      expect(await db.vehicleRequestDriver.count({ where: { vehicleRequestId: response.body.id } })).toBe(2);
    });

    it("User adds destinations to a new request", async () => {
      const { headers } = await signIn();
      const custom = { name: "Grandma's House", addressLine1: "1 Main St", city: "Guthrie", state: "OK" };

      const response = await create(headers, { destinations: [{ id: fx.okc.id }, custom, { id: fx.tulsa.id }] });

      expect(response.status).toBe(201);
      expect(response.body.destinations.map(({ name }) => name)).toEqual(["OKC Arena", "Grandma's House", "Tulsa Center"]);
      const created = await db.destination.findOne({ where: { name: "Grandma's House" } });
      expect(created.isSaved).toBe(false);
    });

    it("User reorders destinations on a new request", async () => {
      const { headers } = await signIn();

      const response = await create(headers, { destinations: [{ id: fx.tulsa.id }, { id: fx.okc.id }] });

      expect(response.status).toBe(201);
      expect(response.body.destinations.map(({ id }) => id)).toEqual([fx.tulsa.id, fx.okc.id]);
      const stops = await db.vehicleRequestDestination.findAll({
        where: { vehicleRequestId: response.body.id },
        order: [["stopOrder", "ASC"]],
      });
      expect(stops.map(({ destinationId }) => destinationId)).toEqual([fx.tulsa.id, fx.okc.id]);
    });

    it("User submits a request with missing required fields", async () => {
      const { headers } = await signIn();

      // UI/UX backlog #29: messages name the field as the form does ("start date"), not its API key ("startAt").
      const labels = { areaId: "area", purpose: "purpose", startAt: "start date", endAt: "end date", numberOfPeople: "number of people" };
      for (const field of ["areaId", "purpose", "startAt", "endAt", "numberOfPeople"]) {
        const response = await create(headers, { [field]: undefined });
        expect(response.status).toBe(400);
        expect(response.body).toEqual({ message: `Missing ${labels[field]}.` });
      }

      expect((await create(headers, { purpose: "   " })).body).toEqual({ message: "Missing purpose." });
      expect((await create(headers, { drivers: [] })).body).toEqual({ message: "Missing drivers." });
      expect((await create(headers, { destinations: [] })).body).toEqual({ message: "Missing destinations." });
      expect(await db.vehicleRequest.count()).toBe(0);
    });

    // UI/UX backlog #64: the count includes the drivers, so 0 is no longer allowed.
    it("rejects a number of people that is not a whole number of 1 or more", async () => {
      const { headers } = await signIn();

      for (const value of [-1, 0, 2.5, "nine"]) {
        const response = await create(headers, { numberOfPeople: value });
        expect(response.status).toBe(400);
        expect(response.body).toEqual({ message: "Number of people must be a whole number of 1 or more." });
      }

      expect((await create(headers, { numberOfPeople: 1 })).status).toBe(201);
    });

    it("User adds more than ten destinations", async () => {
      const { headers } = await signIn();
      const stops = (count) => Array.from({ length: count }, (_, i) => ({ id: (i % 2 ? fx.okc : fx.tulsa).id }));

      expect((await create(headers, { destinations: stops(10) })).status).toBe(201);

      const response = await create(headers, { destinations: stops(11) });
      expect(response.status).toBe(400);
      expect(response.body).toEqual({ message: "A trip can have at most 10 destinations." });
    });

    it("rejects an end date before the start date", async () => {
      const { headers } = await signIn();

      const response = await create(headers, { startAt: "2030-12-21", endAt: "2030-12-18" });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ message: "The trip can't end before it starts." });
    });

    it("rejects invalid dates and unknown areas", async () => {
      const { headers } = await signIn();

      expect((await create(headers, { startAt: "not a date" })).body).toEqual({ message: "Enter a real start date." });
      expect((await create(headers, { areaId: 999 })).body).toEqual({ message: "Choose an area that exists." });
      expect((await create(headers, { allDay: "yes" })).body).toEqual({ message: "Invalid allDay." });
    });

    it("rejects a destination listed twice in a row but allows it later in the trip", async () => {
      const { headers } = await signIn();

      const twice = await create(headers, { destinations: [{ id: fx.okc.id }, { id: fx.okc.id }] });
      expect(twice.status).toBe(400);
      expect(twice.body).toEqual({ message: "A destination is listed twice in a row." });

      const revisit = await create(headers, { destinations: [{ id: fx.okc.id }, { id: fx.tulsa.id }, { id: fx.okc.id }] });
      expect(revisit.status).toBe(201);
    });

    it("rejects a new destination missing its city", async () => {
      const { headers } = await signIn();

      const response = await create(headers, { destinations: [{ name: "Somewhere", state: "OK" }] });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ message: "Destination 1 is missing address line 1." });

      const noCity = await create(headers, { destinations: [{ name: "Somewhere", addressLine1: "1 Main St", state: "OK" }] });
      expect(noCity.body).toEqual({ message: "Destination 1 is missing city." });

      const tooLong = await create(headers, {
        destinations: [{ name: "Somewhere", addressLine1: "a".repeat(256), city: "Guthrie", state: "OK" }],
      });
      expect(tooLong.status).toBe(400);
      expect(await db.destination.count()).toBe(2);
    });

    it("rejects drivers who are not approved or whose license expires", async () => {
      const { headers } = await signIn();
      const pending = await fx.driver("Pat", "Pending", { status: "pending" });
      const expired = await fx.driver("Ex", "Pired", { licenseExpirationDate: "2020-01-01" });
      const midTrip = await fx.driver("Mid", "Trip", { licenseExpirationDate: "2030-12-19" });

      expect((await create(headers, { drivers: [pending.id] })).body).toEqual({ message: "Pat Pending is not an approved driver." });
      expect((await create(headers, { drivers: [expired.id] })).body).toEqual({ message: "Ex Pired's license has expired." });
      expect((await create(headers, { drivers: [midTrip.id] })).body).toEqual({
        message: "Mid Trip's license expires before the trip ends.",
      });
      expect((await create(headers, { drivers: [fx.dana.id, fx.dana.id] })).body).toEqual({
        message: "A driver is listed more than once.",
      });
      expect(await db.vehicleRequest.count()).toBe(0);
    });

    it("stores timed trips with their times", async () => {
      const { headers } = await signIn();

      const response = await create(headers, {
        allDay: false,
        startAt: "2030-12-18T14:00:00.000Z",
        endAt: "2030-12-18T22:30:00.000Z",
      });

      expect(response.status).toBe(201);
      expect(response.body).toMatchObject({ startAt: "2030-12-18T14:00:00.000Z", endAt: "2030-12-18T22:30:00.000Z" });
    });

    it("Request form offers only official destinations", async () => {
      const { headers } = await signIn();
      await fx.destination("Hidden Stop", "Guthrie", null, { isSaved: false });

      const response = await request(app).get("/api/destinations/selectable").set(headers);

      expect(response.status).toBe(200);
      expect(response.body.map(({ name }) => name)).toEqual(["OKC Arena", "Tulsa Center"]);
      expect(response.body[0]).toMatchObject({ addressLine1: "1 OKC Arena Way", city: "Oklahoma City", milesFromCampus: 15 });
      expect(response.body[0]).not.toHaveProperty("isSaved");

      expect((await request(app).get("/api/destinations/selectable")).status).toBe(401);
      // Feature 6's own list stays limited to admins and area admins.
      expect((await request(app).get("/api/destinations").set(headers)).status).toBe(403);
    });

    it("Request form offers only approved drivers with current licenses", async () => {
      const { headers } = await signIn();
      await fx.driver("Pat", "Pending", { status: "pending" });
      await fx.driver("Fay", "Former", { status: "former" });
      await fx.driver("Ex", "Pired", { licenseExpirationDate: "2020-01-01" });

      const response = await request(app).get("/api/drivers/selectable").set(headers);

      expect(response.status).toBe(200);
      // Feature 22 (US-22.3): selectable drivers include hasCDL.
      expect(response.body).toEqual([
        { id: fx.dana.id, firstName: "Dana", lastName: "Driver", hasCDL: false },
        { id: fx.sam.id, firstName: "Sam", lastName: "Wheel", hasCDL: false },
      ]);
      expect((await request(app).get("/api/drivers/selectable")).status).toBe(401);
    });

    it("User cannot choose an unofficial destination", async () => {
      const { headers } = await signIn();
      const custom = { name: "Grandma's House", addressLine1: "1 Main St", city: "Guthrie", state: "OK" };
      const hidden = await fx.destination("Hidden Stop", "Guthrie", null, { isSaved: false });

      const rejected = await create(headers, { destinations: [{ id: hidden.id }] });
      expect(rejected.status).toBe(400);
      expect(rejected.body).toEqual({ message: "Hidden Stop isn't available as a destination." });

      // A custom stop is saved unofficial, and stays usable on its own request after an edit.
      const created = await create(headers, { destinations: [custom] });
      expect(created.status).toBe(201);
      const stop = created.body.destinations[0];
      expect(stop).toMatchObject({ isSaved: false, addressLine2: null, zipCode: null });

      const edited = await update(headers, created.body.id, {
        destinations: [{ id: stop.id }, { id: fx.okc.id }],
      });
      expect(edited.status).toBe(200);
      expect(edited.body.destinations.map(({ id }) => id)).toEqual([stop.id, fx.okc.id]);
    });
  });

  describe("US-8.2 — View list of my vehicle requests", () => {
    it("Unauthenticated user cannot view requests", async () => {
      for (const path of ["/api/me/requests", "/api/requests"]) {
        const response = await request(app).get(path);
        expect(response.status).toBe(401);
        expect(response.body.message).toMatch(/Unauthorized/);
      }
    });

    it("Regular user only sees their own requests", async () => {
      const jane = await signIn("jane@example.com");
      const other = await signIn("other@example.com");
      const mine = await create(jane.headers);
      await create(other.headers, { purpose: "Someone else's trip" });

      const response = await request(app).get("/api/me/requests").set(jane.headers);

      expect(response.status).toBe(200);
      expect(response.body.map(({ id }) => id)).toEqual([mine.body.id]);

      const adminList = await request(app).get("/api/requests").set(jane.headers);
      expect(adminList.status).toBe(403);
    });
  });

  describe("US-8.3 — View my single vehicle request", () => {
    it("User views the details of their own request", async () => {
      const { headers } = await signIn();
      const created = await create(headers, { drivers: [fx.dana.id, fx.sam.id] });

      const response = await request(app).get(`/api/requests/${created.body.id}`).set(headers);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ id: created.body.id, purpose: "Away game", area: { name: "Athletics" } });
      expect(response.body.drivers).toHaveLength(2);
      expect(response.body.destinations).toHaveLength(1);
    });

    it("User cannot view another user's request", async () => {
      const owner = await signIn("owner@example.com");
      const stranger = await signIn("stranger@example.com");
      const created = await create(owner.headers);

      const response = await request(app).get(`/api/requests/${created.body.id}`).set(stranger.headers);

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ message: `Vehicle request with id=${created.body.id} not found.` });
    });

    it("returns 404 for a missing request and 400 for a bad id", async () => {
      const { headers } = await signIn();

      expect((await request(app).get("/api/requests/999").set(headers)).status).toBe(404);
      expect((await request(app).get("/api/requests/abc").set(headers)).body).toEqual({ message: "Invalid request id." });
    });

    it("Requester sees drivers and vehicles without their private details", async () => {
      const requester = await signIn();
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      const created = await create(requester.headers);
      await update(admin.headers, created.body.id, { vehicles: [fx.van1.id] });

      const { body: seen } = await request(app).get(`/api/requests/${created.body.id}`).set(requester.headers);

      // Feature 22 (US-22.3): request drivers include hasCDL, and still omit license and phone.
      expect(seen.drivers).toEqual([{ id: fx.dana.id, firstName: "Dana", lastName: "Driver", hasCDL: false }]);
      expect(seen.vehicles[0]).toMatchObject({ universityId: "V-1", passengerCapacity: 12, vehicleType: { name: "Van" } });
      expect(seen.vehicles[0]).not.toHaveProperty("identifier");
    });
  });

  describe("US-8.4 — List vehicle requests for admins", () => {
    it("Admin sees all requests", async () => {
      const requester = await signIn();
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      await create(requester.headers);
      await create(requester.headers, { areaId: fx.music.id });

      const response = await request(app).get("/api/requests").set(admin.headers);

      expect(response.status).toBe(200);
      expect(response.body.map(({ area }) => area.name).sort()).toEqual(["Athletics", "Music"]);
    });

    it("Area admin sees requests from the areas they manage", async () => {
      const requester = await signIn();
      const areaAdmin = await signInWithRoles([{ role: "area_admin", areaId: fx.athletics.id }], "aa@example.com");
      const athletics = await create(requester.headers);
      const music = await create(requester.headers, { areaId: fx.music.id });

      const response = await request(app).get("/api/requests").set(areaAdmin.headers);

      expect(response.status).toBe(200);
      expect(response.body.map(({ id }) => id)).toEqual([athletics.body.id]);
      expect((await request(app).get(`/api/requests/${music.body.id}`).set(areaAdmin.headers)).status).toBe(404);
    });
  });

  describe("US-8.6 — Admin views single vehicle request", () => {
    it("Admin views the details of a request", async () => {
      const requester = await signIn();
      const areaAdmin = await signInWithRoles([{ role: "area_admin", areaId: fx.athletics.id }], "aa@example.com");
      const created = await create(requester.headers);

      const response = await request(app).get(`/api/requests/${created.body.id}`).set(areaAdmin.headers);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ id: created.body.id, user: { email: "jane@example.com" } });
    });
  });

  describe("US-8.7 — Admin edits vehicle request", () => {
    it("Admin changes a request's status", async () => {
      const requester = await signIn();
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      const created = await create(requester.headers);

      const response = await update(admin.headers, created.body.id, { status: "awaiting_vehicle" });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ status: "awaiting_vehicle", approverId: admin.userId });
      expect(response.body.approvedAt).toEqual(expect.any(String));

      const denied = await update(admin.headers, created.body.id, { status: "denied" });
      expect(denied.body.status).toBe("denied");
    });

    it("Changing an approval-affecting field resets status", async () => {
      const requester = await signIn();
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      const created = await create(requester.headers);
      await update(admin.headers, created.body.id, { status: "awaiting_vehicle" });

      const response = await update(admin.headers, created.body.id, { numberOfPeople: 14 });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ status: "pending", numberOfPeople: 14, approverId: null, approvedAt: null });
    });

    // UI/UX backlog #5 (FR-006): a request that kept its vehicles through re-approval goes straight back to reserved.
    it("Re-approving an edited request that still has its vehicles reserves it", async () => {
      const requester = await signIn();
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      const created = await create(requester.headers);
      await update(admin.headers, created.body.id, { status: "awaiting_vehicle" });
      await update(admin.headers, created.body.id, { vehicles: [fx.van1.id] });
      const edited = await update(admin.headers, created.body.id, { numberOfPeople: 4 });
      expect(edited.body).toMatchObject({ status: "pending", vehicles: [expect.objectContaining({ id: fx.van1.id })] });

      const approved = await update(admin.headers, created.body.id, { status: "awaiting_vehicle" });
      const resaved = await update(admin.headers, created.body.id, { vehicles: [fx.van1.id] });

      expect(approved.status).toBe(200);
      expect(approved.body).toMatchObject({ status: "reserved", approverId: admin.userId });
      expect(resaved.body.status).toBe("reserved");
    });

    it("Updating a request with missing required fields", async () => {
      const { headers } = await signIn();
      const created = await create(headers);

      const response = await update(headers, created.body.id, { purpose: "" });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ message: "Missing purpose." });
      expect((await db.vehicleRequest.findByPk(created.body.id)).purpose).toBe("Away game");
    });

    it("lets a requester edit their pending request but not change its status", async () => {
      const { headers } = await signIn();
      const created = await create(headers);

      const edited = await update(headers, created.body.id, { purpose: "Conference" });
      expect(edited.status).toBe(200);
      expect(edited.body.purpose).toBe("Conference");

      const approve = await update(headers, created.body.id, { status: "awaiting_vehicle" });
      expect(approve.status).toBe(403);
      expect(approve.body).toEqual({ message: "Only admins can change a request's status." });
    });

    it("stops a requester from editing an approved request but lets them cancel it", async () => {
      const requester = await signIn();
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      const created = await create(requester.headers);
      await update(admin.headers, created.body.id, { status: "awaiting_vehicle" });

      const edit = await update(requester.headers, created.body.id, { purpose: "Changed" });
      expect(edit.status).toBe(403);
      expect(edit.body).toEqual({ message: "This request can no longer be edited." });

      const cancel = await update(requester.headers, created.body.id, { status: "cancelled" });
      expect(cancel.status).toBe(200);
      expect(cancel.body.status).toBe("cancelled");
    });

    it("hides requests outside an area admin's areas and rejects unknown statuses", async () => {
      const requester = await signIn();
      const musicAdmin = await signInWithRoles([{ role: "area_admin", areaId: fx.music.id }], "music@example.com");
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      const created = await create(requester.headers);

      expect((await update(musicAdmin.headers, created.body.id, { status: "denied" })).status).toBe(404);
      expect((await update(admin.headers, created.body.id, { status: "lost" })).body).toEqual({ message: "Invalid status." });
    });
  });

  describe("US-8.8 — Assign vehicles to requests", () => {
    it("Admin assigns vehicles to a request", async () => {
      const requester = await signIn();
      const areaAdmin = await signInWithRoles([{ role: "area_admin", areaId: fx.athletics.id }], "aa@example.com");
      const created = await create(requester.headers);

      const response = await update(areaAdmin.headers, created.body.id, { vehicles: [fx.van1.id, fx.van2.id] });

      expect(response.status).toBe(200);
      expect(response.body.vehicles.map(({ universityId }) => universityId).sort()).toEqual(["V-1", "V-2"]);
      expect(response.body).toMatchObject({ status: "reserved", approverId: areaAdmin.userId });

      const fetched = await request(app).get(`/api/requests/${created.body.id}`).set(requester.headers);
      expect(fetched.body.vehicles).toHaveLength(2);
    });

    it("sets the request back to awaiting vehicle when all vehicles are removed", async () => {
      const requester = await signIn();
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      const created = await create(requester.headers);
      await update(admin.headers, created.body.id, { vehicles: [fx.van1.id] });

      const response = await update(admin.headers, created.body.id, { vehicles: [] });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ status: "awaiting_vehicle", vehicles: [] });
    });

    it("does not let requesters assign vehicles or see vehicle options", async () => {
      const { headers } = await signIn();
      const created = await create(headers);

      const assign = await update(headers, created.body.id, { vehicles: [fx.van1.id] });
      expect(assign.status).toBe(403);
      expect(await db.vehicleRequestVehicle.count()).toBe(0);

      expect((await request(app).get(`/api/requests/${created.body.id}/vehicle-options`).set(headers)).status).toBe(403);
    });

    it("rejects vehicles from another area", async () => {
      const requester = await signIn();
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      const created = await create(requester.headers);

      const response = await update(admin.headers, created.body.id, { vehicles: [fx.musicVan.id] });

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ message: "Vehicles must belong to the request's area." });
    });

    it("flags conflicting reservations on vehicle options", async () => {
      const requester = await signIn();
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      const first = await create(requester.headers);
      const overlapping = await create(requester.headers, { startAt: "2030-12-21", endAt: "2030-12-22" });
      const later = await create(requester.headers, { startAt: "2030-12-22", endAt: "2030-12-23" });
      await update(admin.headers, first.body.id, { vehicles: [fx.van1.id] });

      const options = async (id) => (await request(app).get(`/api/requests/${id}/vehicle-options`).set(admin.headers)).body;
      const byId = (list) => Object.fromEntries(list.map((option) => [option.vehicle.universityId, option]));

      const forOverlapping = byId(await options(overlapping.body.id));
      expect(Object.keys(forOverlapping).sort()).toEqual(["B-1", "V-1", "V-2"]);
      expect(forOverlapping["V-1"].conflictingRequestIds).toEqual([first.body.id]);
      expect(forOverlapping["V-2"].conflictingRequestIds).toEqual([]);
      // Feature 18 (US-18.6, US-18.7): options report status, problems, and the next service instead of the INTERIM stub.
      expect(forOverlapping["B-1"]).toMatchObject({
        status: "available",
        problems: [],
        nextService: { milesLeft: null, dueDate: null },
      });
      expect(forOverlapping["V-1"].problems.map(({ type }) => type)).toEqual(["booked"]);
      expect(forOverlapping["V-1"].vehicle.passengerCapacity).toBe(12);

      expect(byId(await options(later.body.id))["V-1"].conflictingRequestIds).toEqual([]);
    });
  });

  describe("US-8.9 — View estimated mileage of trip", () => {
    it("Estimated mileage is added when a request is created", async () => {
      const { headers } = await signIn();
      const custom = { name: "Grandma's House", addressLine1: "1 Main St", city: "Guthrie", state: "OK", zipCode: "73044" };
      const sent = stubRoutes(321869); // 200 miles

      const response = await create(headers, { destinations: [{ id: fx.okc.id }, custom, { id: fx.tulsa.id }] });

      expect(response.status).toBe(201);
      expect(response.body.estimatedMiles).toBe(200);
      // Round trip from campus through every stop in order, custom addresses included.
      expect(sent).toHaveLength(1);
      expect(sent[0].origin).toEqual(sent[0].destination);
      expect(sent[0].intermediates).toEqual([
        { address: "1 OKC Arena Way, Oklahoma City, OK" },
        { address: "1 Main St, Guthrie, OK, 73044" },
        { address: "1 Tulsa Center Way, Tulsa, OK" },
      ]);
    });

    it("Estimated mileage updates when destinations change", async () => {
      const { headers } = await signIn();
      const created = await create(headers);
      const sent = stubRoutes(48280); // 30 miles

      const response = await update(headers, created.body.id, { destinations: [{ id: fx.okc.id }] });

      expect(response.status).toBe(200);
      expect(response.body.estimatedMiles).toBe(30);
      expect(response.body.destinations.map(({ id }) => id)).toEqual([fx.okc.id]);
      expect(sent[0].intermediates).toEqual([{ address: "1 OKC Arena Way, Oklahoma City, OK" }]);
    });

    it("falls back to the saved distance for a single saved stop without Google", async () => {
      const { headers } = await signIn();

      const response = await create(headers, { destinations: [{ id: fx.tulsa.id }] });

      expect(response.body.estimatedMiles).toBe(200);
    });

    it("leaves mileage unknown without Google when saved distances can't give the route", async () => {
      const { headers } = await signIn();
      const custom = { name: "Grandma's House", addressLine1: "1 Main St", city: "Guthrie", state: "OK" };

      // Custom stops have no saved distance, and distances from campus don't give the legs between stops.
      for (const destinations of [[custom], [{ id: fx.okc.id }, { id: fx.tulsa.id }]]) {
        const response = await create(headers, { destinations });
        expect(response.status).toBe(201);
        expect(response.body.estimatedMiles).toBeNull();
      }
    });

    it("leaves mileage unknown when the Google request fails", async () => {
      const { headers } = await signIn();
      process.env.GOOGLE_MAPS_API_KEY = "test-key";
      global.fetch = jest.fn(async () => ({
        ok: false,
        status: 403,
        json: async () => ({ error: { message: "Routes API has not been used in project" } }),
      }));

      const response = await create(headers, { destinations: [{ id: fx.okc.id }, { id: fx.tulsa.id }] });

      expect(response.status).toBe(201);
      expect(response.body.estimatedMiles).toBeNull();
    });

    it("retries an unknown estimate when the request is next edited", async () => {
      const { headers } = await signIn();
      const created = await create(headers, { destinations: [{ id: fx.okc.id }, { id: fx.tulsa.id }] });
      expect(created.body.estimatedMiles).toBeNull();
      stubRoutes(321869);

      const response = await update(headers, created.body.id, { purpose: "Away game (rescheduled)" });

      expect(response.body.estimatedMiles).toBe(200);
    });
  });

  describe("Deletion guards", () => {
    it("Cannot delete driver with requests", async () => {
      const requester = await signIn();
      const areaAdmin = await signInWithRoles([{ role: "area_admin", areaId: fx.athletics.id }], "aa@example.com");
      await create(requester.headers, { drivers: [fx.dana.id] });
      const remove = (id) => request(app).delete(`/api/drivers/${id}`).set(areaAdmin.headers);

      const response = await remove(fx.dana.id);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        message: "Driver is on vehicle requests and can't be deleted. Change their status to former instead.",
      });
      expect(await db.driver.findByPk(fx.dana.id)).not.toBeNull();

      // A driver on no request can still be deleted, and a former driver stays on old requests.
      expect((await remove(fx.sam.id)).status).toBe(200);
      const former = await request(app).put(`/api/drivers/${fx.dana.id}`).set(areaAdmin.headers).send({ status: "former" });
      expect(former.status).toBe(200);
      const { body: mine } = await request(app).get("/api/me/requests").set(requester.headers);
      expect(mine[0].drivers.map(({ id }) => id)).toEqual([fx.dana.id]);
    });

    it("keeps requests when something they point at would be deleted", async () => {
      const requester = await signIn();
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      const created = await create(requester.headers);
      await update(admin.headers, created.body.id, { vehicles: [fx.van1.id] });
      const remove = (path) => request(app).delete(`/api/${path}`).set(admin.headers);

      const destination = await remove(`destinations/${fx.tulsa.id}`);
      expect(destination.status).toBe(400);
      expect(destination.body.message).toMatch(/Mark it Unofficial/);

      const vehicle = await remove(`vehicles/${fx.van1.id}`);
      expect(vehicle.status).toBe(400);
      expect(vehicle.body.message).toMatch(/retired/);

      // Athletics also has vehicles, so use an area with only a request to reach this guard.
      const emptyArea = await db.area.create({ name: "Debate" });
      const debateTrip = await create(requester.headers, { areaId: emptyArea.id, purpose: "Debate meet" });
      expect(debateTrip.status).toBe(201);
      const area = await remove(`areas/${emptyArea.id}`);
      expect(area.status).toBe(400);
      expect(area.body).toEqual({ message: "Area has vehicle requests and can't be deleted." });

      const user = await remove(`users/${requester.userId}`);
      expect(user.status).toBe(400);
      expect(user.body).toEqual({ message: "User has vehicle requests and can't be deleted." });

      // Nothing was removed, and rows no request uses can still go.
      expect(await db.vehicleRequest.count()).toBe(2);
      expect(await db.vehicleRequestDestination.count()).toBe(2);
      expect((await remove(`destinations/${fx.okc.id}`)).status).toBe(200);
      expect((await remove(`vehicles/${fx.van2.id}`)).status).toBe(200);
    });

    it("clears the approver, not the request, when an approver is deleted", async () => {
      const requester = await signIn();
      const approver = await signInWithRoles(["admin"], "approver@example.com");
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      const created = await create(requester.headers);
      await update(approver.headers, created.body.id, { status: "awaiting_vehicle" });

      const response = await request(app).delete(`/api/users/${approver.userId}`).set(admin.headers);

      expect(response.status).toBe(204);
      const row = await db.vehicleRequest.findByPk(created.body.id);
      expect(row.approverId).toBeNull();
      expect(row.status).toBe("awaiting_vehicle");
    });
  });
});

// UI/UX backlog #6 (option A, no schema change): a custom stop at an address that's already stored reuses that
// destination instead of adding a duplicate.
describe("UI/UX backlog #6 — Custom stops reuse existing destinations", () => {
  it("uses the saved destination at the same address, ignoring case and punctuation", async () => {
    const { headers } = await signIn();
    const before = await db.destination.count();

    const created = await create(headers, {
      destinations: [{ name: "The Tulsa place", addressLine1: "1 tulsa center way.", city: "TULSA", state: "ok" }],
    });

    expect(created.status).toBe(201);
    expect(created.body.destinations[0].id).toBe(fx.tulsa.id);
    expect(await db.destination.count()).toBe(before);
  });

  it("reuses an earlier custom stop at that address, and adds one new destination for a repeated new address", async () => {
    const { headers } = await signIn();
    const custom = { name: "Grandma's House", addressLine1: "1 Main St", city: "Guthrie", state: "OK", zipCode: "73044" };
    const first = await create(headers, { destinations: [custom] });
    const before = await db.destination.count();

    // Same place, no ZIP this time: still a match.
    const second = await create(headers, { destinations: [{ ...custom, name: "Grandma", zipCode: "" }] });
    expect(second.body.destinations[0].id).toBe(first.body.destinations[0].id);
    expect(await db.destination.count()).toBe(before);

    // A different ZIP is a different place.
    const elsewhere = await create(headers, { destinations: [{ ...custom, zipCode: "73099" }] });
    expect(elsewhere.body.destinations[0].id).not.toBe(first.body.destinations[0].id);

    const cabin = { name: "Cabin", addressLine1: "9 Lake Rd", city: "Guthrie", state: "OK" };
    const roundTrip = await create(headers, { destinations: [cabin, { id: fx.tulsa.id }, cabin] });
    expect(roundTrip.status).toBe(201);
    const [out, , back] = roundTrip.body.destinations;
    expect(back.id).toBe(out.id);
    expect(await db.destination.count({ where: { addressLine1: "9 Lake Rd" } })).toBe(1);
  });
});

describe("Feature 22 — CDLs", () => {
  describe("US-22.5 — List vehicles that the selected drivers are permitted to drive on vehicle request", () => {
    it("Admin or area admin user requests to update a request to have a vehicle with type that requires a CDL when no driver has a CDL", async () => {
      const requester = await signIn();
      const admin = await signInWithRoles(["admin"], "admin@example.com");
      const busType = await db.vehicleType.findOne({ where: { name: "Bus" } });
      await busType.update({ requiresCDL: true });
      await fx.dana.update({ hasCDL: false });
      const created = await create(requester.headers);

      const response = await update(admin.headers, created.body.id, {
        drivers: [fx.dana.id],
        vehicles: [fx.bus1.id],
        purpose: "Away game",
        numberOfPeople: 9,
      });

      expect(response.status).toBe(200);
      expect(response.body.drivers.map(({ id, hasCDL }) => ({ id, hasCDL }))).toEqual([{ id: fx.dana.id, hasCDL: false }]);
      expect(response.body.vehicles.map(({ id }) => id)).toEqual([fx.bus1.id]);
    });
  });
});

describe("Feature 24 — Demo Feedback", () => {
  describe("US-24.4 — Mark my trip returned", () => {
    const HOUR = 60 * 60 * 1000;
    const hoursFromNow = (hours) => new Date(Date.now() + hours * HOUR);

    /** A trip saved directly, with Dana driving and van 1 assigned, so the test controls its start and status. */
    const trip = async (userId, { startAt, status = "reserved", allDay = false } = {}) => {
      const saved = await db.vehicleRequest.create({
        areaId: fx.athletics.id,
        userId,
        purpose: "Away game",
        startAt,
        endAt: new Date(startAt.getTime() + 48 * HOUR),
        allDay,
        numberOfPeople: 5,
        status,
        approvedAt: status === "pending" ? null : new Date(),
      });
      await db.vehicleRequestDriver.create({ vehicleRequestId: saved.id, driverId: fx.dana.id });
      if (status === "reserved") {
        await db.vehicleRequestVehicle.create({ vehicleRequestId: saved.id, vehicleId: fx.van1.id });
      }
      return saved;
    };

    /** Sign in a user linked to Dana, the trip's driver. */
    const signInDana = async () => {
      const dana = await signIn("dana.driver@example.com");
      await fx.dana.update({ userId: dana.userId });
      return dana;
    };

    const markReturned = (headers, id) => update(headers, id, { status: "returned" });

    it("Requester marks a started trip returned", async () => {
      const requester = await signIn();
      const yesterday = await trip(requester.userId, { startAt: hoursFromNow(-24) });

      const response = await markReturned(requester.headers, yesterday.id);

      expect(response.status).toBe(200);
      expect(response.body.status).toBe("returned");
      expect(response.body.isDriver).toBe(false);
      expect((await yesterday.reload()).status).toBe("returned");

      // An all-day trip counts as started on its start date (the server's local day; stored as UTC midnight).
      const now = new Date();
      const localToday = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
      const today = new Date(`${localToday}T00:00:00.000Z`);
      const allDay = await trip(requester.userId, { startAt: today, allDay: true });
      const allDayResponse = await markReturned(requester.headers, allDay.id);
      expect(allDayResponse.status).toBe(200);
      expect(allDayResponse.body.status).toBe("returned");
    });

    it("Driver-user marks a started trip returned", async () => {
      const requester = await signIn();
      const dana = await signInDana();
      const started = await trip(requester.userId, { startAt: hoursFromNow(-1) });

      // The driver can open the trip, its notes, and is told they drive it; their user id isn't sent back.
      const read = await request(app).get(`/api/requests/${started.id}`).set(dana.headers);
      expect(read.status).toBe(200);
      expect(read.body.isDriver).toBe(true);
      expect(read.body.drivers[0]).not.toHaveProperty("userId");
      expect((await request(app).get(`/api/requests/${started.id}/notes`).set(dana.headers)).status).toBe(200);

      const response = await markReturned(dana.headers, started.id);

      expect(response.status).toBe(200);
      expect(response.body.status).toBe("returned");
      expect((await started.reload()).status).toBe("returned");

      // Someone who neither made nor drives the trip still can't see it.
      const stranger = await signIn("stranger@example.com");
      const other = await trip(requester.userId, { startAt: hoursFromNow(-1) });
      expect((await markReturned(stranger.headers, other.id)).status).toBe(404);
      expect((await other.reload()).status).toBe("reserved");
    });

    it("Can't mark returned before the trip starts", async () => {
      const requester = await signIn();
      const dana = await signInDana();
      const tomorrow = await trip(requester.userId, { startAt: hoursFromNow(24) });

      for (const headers of [requester.headers, dana.headers]) {
        const response = await markReturned(headers, tomorrow.id);
        expect(response.status).toBe(400);
        expect(response.body).toEqual({ message: "You can mark the trip returned once it starts." });
      }
      expect((await tomorrow.reload()).status).toBe("reserved");
    });

    it("Can't mark a non-reserved trip returned", async () => {
      const requester = await signIn();
      for (const status of ["pending", "awaiting_vehicle", "cancelled", "denied"]) {
        const started = await trip(requester.userId, { startAt: hoursFromNow(-24), status });

        const response = await markReturned(requester.headers, started.id);

        expect(response.status).toBe(400);
        expect(response.body).toEqual({ message: "Only a reserved trip can be marked returned." });
        expect((await started.reload()).status).toBe(status);
      }
    });

    it("Driver-user can't change other statuses or edit", async () => {
      const requester = await signIn();
      const dana = await signInDana();
      const started = await trip(requester.userId, { startAt: hoursFromNow(-1) });

      const cancel = await update(dana.headers, started.id, { status: "cancelled" });
      expect(cancel.status).toBe(403);
      expect(cancel.body).toEqual({ message: "Only admins can change a request's status." });

      const edit = await update(dana.headers, started.id, { purpose: "Changed" });
      expect(edit.status).toBe(403);
      expect(edit.body).toEqual({ message: "Only the requester can edit this request." });

      const assign = await update(dana.headers, started.id, { vehicles: [fx.van2.id] });
      expect(assign.status).toBe(403);

      expect(await started.reload()).toMatchObject({ status: "reserved", purpose: "Away game" });
    });

    it("API lists trips I drive with my own", async () => {
      const requester = await signIn();
      const dana = await signInDana();
      /** A trip Sam drives instead of Dana. */
      const samDrives = async (userId) => {
        const saved = await trip(userId, { startAt: hoursFromNow(24) });
        await db.vehicleRequestDriver.destroy({ where: { vehicleRequestId: saved.id } });
        await db.vehicleRequestDriver.create({ vehicleRequestId: saved.id, driverId: fx.sam.id });
        return saved;
      };
      const made = await samDrives(dana.userId);
      const driven = await trip(requester.userId, { startAt: hoursFromNow(48) });
      const other = await samDrives(requester.userId);
      // Made and driven by Dana: listed once.
      const both = await trip(dana.userId, { startAt: hoursFromNow(72) });

      const response = await request(app).get("/api/me/requests").set(dana.headers);

      expect(response.status).toBe(200);
      const rows = Object.fromEntries(response.body.map((row) => [row.id, row]));
      expect(response.body.map(({ id }) => id).sort()).toEqual([made.id, driven.id, both.id].sort());
      expect(rows[other.id]).toBeUndefined();
      expect(rows[made.id].isDriver).toBe(false);
      expect(rows[driven.id].isDriver).toBe(true);
      expect(rows[both.id].isDriver).toBe(true);
      expect(rows[driven.id].drivers[0]).not.toHaveProperty("userId");

      // The requester doesn't get Dana's own trips.
      const requesterRows = await request(app).get("/api/me/requests").set(requester.headers);
      expect(requesterRows.body.map(({ id }) => id).sort()).toEqual([driven.id, other.id].sort());
      expect(requesterRows.body.every(({ isDriver }) => isDriver === false)).toBe(true);
    });
  });
});
