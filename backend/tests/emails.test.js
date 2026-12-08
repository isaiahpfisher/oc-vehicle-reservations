/**
 * Feature 16 — Emails
 * Spec: features/feature-16-emails.md
 */
import request from "supertest";
import app from "../server.js";
import db from "../app/models/index.js";
import { syncTestDatabase, createUserWithRoles } from "./helpers.js";
import { clearDelivered, deliveredEmails, formatFrom, plainTextToHtml } from "../app/services/mailer.js";
import { sendReservationEmail } from "../app/services/requestEmails.js";

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

const signIn = async (roles = ["admin"], overrides = {}) => {
  const { body } = await createUserWithRoles(roles, overrides);
  return { headers: bearer(body.token), user: body };
};

const vehicleFields = (areaId, typeId, suffix, make, model) => ({
  areaId,
  vehicleTypeId: typeId,
  universityId: `UNI-${suffix}`,
  make,
  model,
  year: 2015,
  identifier: `ID-${suffix}`,
  purchasedAt: "2018-01-01",
  color: "gray",
  passengerCapacity: 8,
  status: "active",
});

const seedAreaAndType = async () => {
  const area = await db.area.create({ name: "Athletics" });
  const other = await db.area.create({ name: "Music" });
  const type = await db.vehicleType.create({ name: "Van", identifier: "VIN" });
  return { area, other, type };
};

const makeVehicle = (areaId, typeId, suffix, make = "Toyota", model = "Sienna") =>
  db.vehicle.create(vehicleFields(areaId, typeId, suffix, make, model));

const makeRequest = async ({ userId, areaId, status = "reserved", id = 12 }) =>
  db.vehicleRequest.create({
    id,
    userId,
    areaId,
    purpose: "Game",
    startAt: new Date("2026-06-02T20:00:00Z"),
    endAt: new Date("2026-06-02T23:00:00Z"),
    numberOfPeople: 4,
    status,
  });

const assign = (requestId, vehicleId) => db.vehicleRequestVehicle.create({ vehicleRequestId: requestId, vehicleId });

beforeEach(async () => {
  await syncTestDatabase();
  clearDelivered();
});

describe("Feature 16 — Emails", () => {
  describe("US-16.1 — Edit a vehicle's reservation email", () => {
    it("Area admin saves a reservation email", async () => {
      const { area, type } = await seedAreaAndType();
      const admin = await signIn(["admin"]);
      const created = await request(app)
        .post("/api/vehicles")
        .set(admin.headers)
        .send({
          area_id: area.id,
          vehicle_type_id: type.id,
          university_id: "ABCD12345EFG",
          make: "Toyota",
          model: "Sienna",
          year: 2015,
          identifier: "1HGCM82633A004352",
          purchased_at: "2018-01-01",
          color: "gray",
          passenger_capacity: 8,
          status: "active",
        });
      expect(created.status).toBe(201);

      const areaAdmin = await signIn([{ role: "area_admin", areaId: area.id }], { email: "area@oc.edu" });
      const saved = await request(app)
        .put(`/api/vehicles/${created.body.id}/reservation-email`)
        .set(areaAdmin.headers)
        .send({ pickup_instructions: " Meet at the west door. ", parking_space: "Lot C, space 12" });

      expect(saved.status).toBe(200);
      expect(saved.body.pickup_instructions).toBe("Meet at the west door.");
      expect(saved.body.parking_space).toBe("Lot C, space 12");
    });

    it("Area admin saves blank reservation email fields", async () => {
      const { area, type } = await seedAreaAndType();
      const vehicle = await makeVehicle(area.id, type.id, "blank");
      const areaAdmin = await signIn([{ role: "area_admin", areaId: area.id }], { email: "area@oc.edu" });

      const saved = await request(app)
        .put(`/api/vehicles/${vehicle.id}/reservation-email`)
        .set(areaAdmin.headers)
        .send({ pickup_instructions: "   ", parking_space: "" });

      expect(saved.status).toBe(200);
      expect(saved.body.pickup_instructions).toBeNull();
      expect(saved.body.parking_space).toBeNull();
    });

    it("System admin cannot save a reservation email", async () => {
      const { area, type } = await seedAreaAndType();
      const vehicle = await makeVehicle(area.id, type.id, "admin");
      const admin = await signIn(["admin"], { email: "admin@oc.edu" });

      const saved = await request(app)
        .put(`/api/vehicles/${vehicle.id}/reservation-email`)
        .set(admin.headers)
        .send({ parking_space: "Lot C" });

      expect(saved.status).toBe(403);
      expect(saved.body).toEqual({ message: "Area admin of this vehicle's area required." });
    });

    it("Area admin cannot save another area's reservation email", async () => {
      const { area, other, type } = await seedAreaAndType();
      const vehicle = await makeVehicle(area.id, type.id, "other");
      const areaAdmin = await signIn([{ role: "area_admin", areaId: other.id }], { email: "music@oc.edu" });

      const saved = await request(app)
        .put(`/api/vehicles/${vehicle.id}/reservation-email`)
        .set(areaAdmin.headers)
        .send({ parking_space: "Lot C" });

      expect(saved.status).toBe(403);
      expect(saved.body).toEqual({ message: "Area admin of this vehicle's area required." });
    });
  });

  describe("US-16.2 — Email the requester when a request status changes", () => {
    // Feature 23: status emails use the trip name, a status label, and the sender's name and email.
    it("Status change emails the requester", async () => {
      const { area } = await seedAreaAndType();
      const requester = await signIn([], { email: "requester@oc.edu" });
      await makeRequest({ userId: requester.user.userId, areaId: area.id, status: "pending" });
      const admin = await signIn(["admin"], { email: "admin@oc.edu" });

      const updated = await request(app).put("/api/requests/12").set(admin.headers).send({ status: "awaiting_vehicle" });

      expect(updated.status).toBe(200);
      expect(deliveredEmails()).toEqual([
        {
          to: "requester@oc.edu",
          subject: "Reservation 12 Awaiting vehicle: Trip with no destinations",
          body: "Reservation 12 has been set to Awaiting vehicle.\n\nJane Doe\nadmin@oc.edu",
          replyTo: "admin@oc.edu",
        },
      ]);
    });

    it("Status email is on the stream", async () => {
      const { area } = await seedAreaAndType();
      const requester = await signIn([], { email: "requester@oc.edu" });
      await makeRequest({ userId: requester.user.userId, areaId: area.id, status: "pending" });
      const admin = await signIn(["admin"], { email: "admin@oc.edu" });
      await request(app).put("/api/requests/12").set(admin.headers).send({ status: "reserved" });

      const stream = await request(app).get("/api/requests/12/emails").set(admin.headers);

      expect(stream.status).toBe(200);
      expect(stream.body).toEqual([
        expect.objectContaining({
          vehicle_request_id: 12,
          kind: "status",
          subject: "Reservation 12 Reserved: Trip with no destinations",
          body: "Reservation 12 has been set to Reserved.\n\nJane Doe\nadmin@oc.edu",
        }),
      ]);
    });

    it("Admin status email starts unread", async () => {
      const { area } = await seedAreaAndType();
      const requester = await signIn([], { email: "requester@oc.edu" });
      await makeRequest({ userId: requester.user.userId, areaId: area.id, status: "pending" });
      const admin = await signIn(["admin"], { email: "admin@oc.edu" });
      await request(app).put("/api/requests/12").set(admin.headers).send({ status: "reserved" });

      const stream = await request(app).get("/api/requests/12/emails").set(admin.headers);

      expect(stream.body[0].read).toBe("unread");
    });

    it("Requester status change has no read tag", async () => {
      const { area } = await seedAreaAndType();
      const requester = await signIn([], { email: "requester@oc.edu" });
      await makeRequest({ userId: requester.user.userId, areaId: area.id, status: "pending" });
      await request(app).put("/api/requests/12").set(requester.headers).send({ status: "cancelled" });

      const admin = await signIn(["admin"], { email: "admin@oc.edu" });
      const stream = await request(app).get("/api/requests/12/emails").set(admin.headers);

      expect(stream.body[0].read).toBeNull();
    });
  });

  describe("US-16.3 — Send a vehicle's reservation email", () => {
    it("Sending a reservation email delivers the pickup instructions", async () => {
      const { area, type } = await seedAreaAndType();
      const vehicle = await makeVehicle(area.id, type.id, "sienna");
      await db.vehicleReservationEmail.create({ vehicleId: vehicle.id, parkingSpace: "Lot C, space 12" });
      const requester = await signIn([], { email: "requester@oc.edu" });
      await makeRequest({ userId: requester.user.userId, areaId: area.id });
      await assign(12, vehicle.id);

      const result = await sendReservationEmail({ requestId: 12, vehicleId: vehicle.id });

      expect(result.sent).toBe(true);
      expect(deliveredEmails()).toEqual([
        expect.objectContaining({
          to: "requester@oc.edu",
          subject: "Reservation 12 Pick Up Instructions",
        }),
      ]);
      expect(deliveredEmails()[0].body).toContain("Reservation 12");
      expect(deliveredEmails()[0].body).toContain("Toyota Sienna");
      expect(deliveredEmails()[0].body).toContain("Lot C, space 12");
      expect(deliveredEmails()[0].body).not.toContain("Gas:");
    });

    it("Reservation email is on the stream", async () => {
      const { area, type } = await seedAreaAndType();
      const vehicle = await makeVehicle(area.id, type.id, "stream");
      const requester = await signIn([], { email: "requester@oc.edu" });
      await makeRequest({ userId: requester.user.userId, areaId: area.id });
      await assign(12, vehicle.id);
      await sendReservationEmail({ requestId: 12, vehicleId: vehicle.id });

      const admin = await signIn(["admin"], { email: "admin@oc.edu" });
      const stream = await request(app).get("/api/requests/12/emails").set(admin.headers);

      expect(stream.body).toEqual([
        expect.objectContaining({ kind: "reservation", read: "unread", vehicle_request_id: 12 }),
      ]);
    });

    it("Reservation email is sent once per vehicle", async () => {
      const { area, type } = await seedAreaAndType();
      const vehicle = await makeVehicle(area.id, type.id, "once");
      const requester = await signIn([], { email: "requester@oc.edu" });
      await makeRequest({ userId: requester.user.userId, areaId: area.id });
      await assign(12, vehicle.id);

      await sendReservationEmail({ requestId: 12, vehicleId: vehicle.id });
      const again = await sendReservationEmail({ requestId: 12, vehicleId: vehicle.id });

      expect(again.sent).toBe(false);
      expect(deliveredEmails()).toHaveLength(1);
    });

    it("A request that is not reserved is not emailed", async () => {
      const { area, type } = await seedAreaAndType();
      const vehicle = await makeVehicle(area.id, type.id, "cancelled");
      const requester = await signIn([], { email: "requester@oc.edu" });
      await makeRequest({ userId: requester.user.userId, areaId: area.id, status: "cancelled" });
      await assign(12, vehicle.id);

      const result = await sendReservationEmail({ requestId: 12, vehicleId: vehicle.id });

      expect(result.sent).toBe(false);
      expect(deliveredEmails()).toHaveLength(0);
    });

    it("Two vehicles send two reservation emails", async () => {
      const { area, type } = await seedAreaAndType();
      const first = await makeVehicle(area.id, type.id, "one", "Toyota", "Sienna");
      const second = await makeVehicle(area.id, type.id, "two", "Honda", "Odyssey");
      const requester = await signIn([], { email: "requester@oc.edu" });
      await makeRequest({ userId: requester.user.userId, areaId: area.id });
      await assign(12, first.id);
      await assign(12, second.id);

      await sendReservationEmail({ requestId: 12, vehicleId: first.id });
      await sendReservationEmail({ requestId: 12, vehicleId: second.id });

      expect(deliveredEmails().map(({ body }) => body)).toEqual([
        expect.stringContaining("Toyota Sienna"),
        expect.stringContaining("Honda Odyssey"),
      ]);
    });
  });

  describe("US-16.4 — Read and write the email stream", () => {
    const withEmail = async () => {
      const { area } = await seedAreaAndType();
      const requester = await signIn([], { email: "requester@oc.edu" });
      await makeRequest({ userId: requester.user.userId, areaId: area.id, status: "pending" });
      const admin = await signIn(["admin"], { email: "admin@oc.edu" });
      await request(app).put("/api/requests/12").set(admin.headers).send({ status: "reserved" });
      return { area, requester, admin };
    };

    it("Requester does not see another requester's email stream", async () => {
      await withEmail();
      const other = await signIn([], { email: "other@oc.edu" });

      const stream = await request(app).get("/api/requests/12/emails").set(other.headers);

      expect(stream.status).toBe(403);
      expect(stream.body).toEqual({ message: "You cannot view emails for this request." });
    });

    it("Area admin does not see a stream outside their area", async () => {
      const { area } = await withEmail();
      const otherArea = await db.area.create({ name: "Facilities" });
      const areaAdmin = await signIn([{ role: "area_admin", areaId: otherArea.id }], { email: "other-area@oc.edu" });

      const stream = await request(app).get("/api/requests/12/emails").set(areaAdmin.headers);

      expect(stream.status).toBe(403);
      expect(area.id).not.toBe(otherArea.id);
    });

    it("Admin sees every email stream", async () => {
      const { admin } = await withEmail();

      const stream = await request(app).get("/api/requests/12/emails").set(admin.headers);

      expect(stream.status).toBe(200);
      expect(stream.body).toHaveLength(1);
    });

    it("Requester sends a custom email to the other people on the ticket", async () => {
      const { area, requester } = await withEmail();
      const areaAdmin = await signIn([{ role: "area_admin", areaId: area.id }], { email: "area@oc.edu" });
      clearDelivered();

      const sent = await request(app)
        .post("/api/requests/12/emails")
        .set(requester.headers)
        .send({ body: "We will be late." });

      expect(sent.status).toBe(201);
      expect(sent.body.recipient_user_ids).toEqual([areaAdmin.user.userId]);
      expect(sent.body.recipient_user_ids).not.toContain(requester.user.userId);
      expect(deliveredEmails().map(({ to }) => to)).toEqual(["area@oc.edu"]);
    });

    it("Admin does not receive their own custom email", async () => {
      const { area, requester, admin } = await withEmail();
      await signIn([{ role: "area_admin", areaId: area.id }], { email: "area@oc.edu" });
      clearDelivered();

      const sent = await request(app).post("/api/requests/12/emails").set(admin.headers).send({ body: "Keys are ready." });

      expect(sent.status).toBe(201);
      expect(sent.body.recipient_user_ids).not.toContain(admin.user.userId);
      expect(sent.body.recipient_user_ids).toContain(requester.user.userId);
      expect(deliveredEmails().map(({ to }) => to)).not.toContain("admin@oc.edu");
      expect(deliveredEmails().map(({ to }) => to)).toContain("requester@oc.edu");
    });

    it("Custom email with an empty body is rejected", async () => {
      const { requester } = await withEmail();

      const sent = await request(app).post("/api/requests/12/emails").set(requester.headers).send({ body: "   " });

      expect(sent.status).toBe(400);
      expect(sent.body).toEqual({ message: "Missing email." });
    });

    it("Maintenance user cannot view the email stream", async () => {
      await withEmail();
      const maintenance = await signIn(["maintenance"], { email: "shop@oc.edu" });

      const stream = await request(app).get("/api/requests/12/emails").set(maintenance.headers);

      expect(stream.status).toBe(403);
      expect(stream.body).toEqual({ message: "You cannot view emails for this request." });
    });
  });

  describe("US-16.5 — Mark staff emails read when the requester visits", () => {
    const unreadStatus = async () => {
      const { area } = await seedAreaAndType();
      const requester = await signIn([], { email: "requester@oc.edu" });
      await makeRequest({ userId: requester.user.userId, areaId: area.id, status: "pending" });
      const admin = await signIn(["admin"], { email: "admin@oc.edu" });
      await request(app).put("/api/requests/12").set(admin.headers).send({ status: "reserved" });
      return { area, requester, admin };
    };

    it("Requester opening the request marks staff messages read", async () => {
      const { requester, admin } = await unreadStatus();

      const opened = await request(app).get("/api/requests/12").set(requester.headers);
      const stream = await request(app).get("/api/requests/12/emails").set(admin.headers);

      expect(opened.status).toBe(200);
      expect(stream.body[0].read).toBe("read");
    });

    it("Area admin opening the request does not mark messages read", async () => {
      const { area, admin } = await unreadStatus();
      const areaAdmin = await signIn([{ role: "area_admin", areaId: area.id }], { email: "area@oc.edu" });

      await request(app).get("/api/requests/12").set(areaAdmin.headers);
      const stream = await request(app).get("/api/requests/12/emails").set(admin.headers);

      expect(stream.body[0].read).toBe("unread");
    });
  });

  describe("Outbound mail format", () => {
    it("renders the same words as a letter and keeps the From mailbox aligned", () => {
      const html = plainTextToHtml("Oklahoma Christian University\nVehicle reservations\n\nBring cones.\n\nTaylor <Athletics>\narea@oc.edu");
      expect(html).toContain("color:#801328");
      expect(html).toContain("Bring cones.");
      expect(html).toContain("Taylor &lt;Athletics&gt;");
      expect(html).toContain("mailto:area@oc.edu");
      expect(html).not.toContain("<Athletics>");

      expect(formatFrom("vehicles@oc.edu", "vehicles@oc.edu")).toBe("OC Vehicle Reservations <vehicles@oc.edu>");
      expect(formatFrom("OC Vehicles <vehicles@oc.edu>", "vehicles@oc.edu")).toBe("OC Vehicles <vehicles@oc.edu>");
      expect(formatFrom("someone@oc.edu", "vehicles@oc.edu")).toBe("OC Vehicle Reservations <vehicles@oc.edu>");
    });
  });
});
