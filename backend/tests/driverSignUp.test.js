/**
 * Feature 20 — Driver Sign-up
 * Spec: features/feature-20-driver-sign-up.md
 *
 * Feature 24 — Demo Feedback (US-24.8): sign-up now takes an email and accepts a phone number however it's typed.
 * Spec: features/feature-24-demo.md
 */
import request from "supertest";
import app from "../server.js";
import db from "../app/models/index.js";
import { registerUser, syncTestDatabase } from "./helpers.js";

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

let phoneCount = 0;
const nextPhoneNumber = () => `405-425-${String(1234 + phoneCount++).padStart(4, "0")}`;

const validBody = (overrides = {}) => ({
  firstName: "John",
  lastName: "Doe",
  // Feature 24 (US-24.8): an email is required.
  email: "john.doe@oc.edu",
  phoneNumber: nextPhoneNumber(),
  licenseState: "OK",
  licenseExpirationDate: "2027-09-01",
  ...overrides,
});

const signUp = (headers, body) => request(app).post("/api/me/driver").set(headers).send(body);
const updateMine = (headers, body) => request(app).put("/api/me/driver").set(headers).send(body);
const getMine = (headers) => request(app).get("/api/me/driver").set(headers);

beforeEach(async () => {
  phoneCount = 0;
  await syncTestDatabase();
});

afterAll(async () => {
  await db.sequelize.close();
});

describe("Feature 20 — Driver Sign-up", () => {
  describe("US-20.1 — Sign up as a driver", () => {
    it("Driver sign-up saves a pending driver", async () => {
      const { body: user } = await registerUser({ email: "john@oc.edu", firstName: "John", lastName: "Doe" });

      const response = await signUp(bearer(user.token), validBody({ phoneNumber: "405-425-1234" }));

      expect(response.status).toBe(201);
      expect(response.body).toEqual({
        id: 1,
        userId: user.userId,
        firstName: "John",
        lastName: "Doe",
        email: "john.doe@oc.edu",
        phoneNumber: "405-425-1234",
        licenseState: "OK",
        licenseExpirationDate: "2027-09-01",
        status: "pending",
        approvedAt: null,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      });
      expect(response.body.hasCDL).toBeUndefined();
      expect((await db.driver.findByPk(1)).hasCDL).toBe(false);

      const snake = await registerUser({ email: "snake@oc.edu" });
      const aliased = await signUp(bearer(snake.body.token), {
        first_name: " Ann ",
        last_name: " Bee ",
        email: "ann.bee@oc.edu",
        phone_number: " 405-425-1235 ",
        license_state: "TX",
        license_expiration_date: "2028-01-02",
        userId: user.userId,
        status: "approved",
      });
      expect(aliased.status).toBe(201);
      expect(aliased.body).toMatchObject({
        userId: snake.body.userId,
        firstName: "Ann",
        lastName: "Bee",
        phoneNumber: "405-425-1235",
        licenseState: "TX",
        licenseExpirationDate: "2028-01-02",
        status: "pending",
        approvedAt: null,
      });
    });

    it("Cannot submit without required fields", async () => {
      const { body: user } = await registerUser();
      const headers = bearer(user.token);
      const missing = [
        ["firstName", "Missing first name."],
        ["lastName", "Missing last name."],
        ["email", "Missing email."],
        ["phoneNumber", "Missing phone number."],
        ["licenseState", "Missing license state."],
        ["licenseExpirationDate", "Missing license expiration date."],
      ];

      for (const [key, message] of missing) {
        for (const value of [undefined, "   "]) {
          const body = validBody();
          if (value === undefined) {
            delete body[key];
          } else {
            body[key] = value;
          }
          const response = await signUp(headers, body);
          expect(response.status).toBe(400);
          expect(response.body).toEqual({ message });
        }
      }

      const longName = await signUp(headers, validBody({ firstName: "A".repeat(256) }));
      expect(longName.status).toBe(400);
      expect(longName.body).toEqual({ message: "First name too long." });

      const badState = await signUp(headers, validBody({ licenseState: "Oklahoma" }));
      expect(badState.status).toBe(400);
      expect(badState.body).toEqual({ message: "Invalid license state." });

      const badDate = await signUp(headers, validBody({ licenseExpirationDate: "2027-02-31" }));
      expect(badDate.status).toBe(400);
      expect(badDate.body).toEqual({ message: "License expiration date must be in format 'yyyy-mm-dd'." });
    });

    it("Invalid phone number is rejected", async () => {
      const { body: user } = await registerUser();

      // Feature 24 (US-24.8): 10 digits typed any way are accepted now, so only a number without 10 digits fails.
      const response = await signUp(bearer(user.token), validBody({ phoneNumber: "425-1234" }));

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ message: "Phone number must be in format 'xxx-xxx-xxxx'." });
    });

    it("Duplicate phone number is rejected", async () => {
      const { body: other } = await registerUser({ email: "other@oc.edu" });
      await signUp(bearer(other.token), validBody({ phoneNumber: "405-425-9999" }));
      const { body: user } = await registerUser({ email: "me@oc.edu" });

      const response = await signUp(bearer(user.token), validBody({ phoneNumber: "405-425-9999" }));

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ message: "Phone number already taken." });
    });

    it("Past license expiration date is accepted", async () => {
      const { body: user } = await registerUser();

      const response = await signUp(bearer(user.token), validBody({ licenseExpirationDate: "2000-01-01" }));

      expect(response.status).toBe(201);
      expect(response.body.licenseExpirationDate).toBe("2000-01-01");
    });

    it("A second sign-up is rejected", async () => {
      const { body: user } = await registerUser();
      const headers = bearer(user.token);
      expect((await signUp(headers, validBody())).status).toBe(201);

      const response = await signUp(headers, validBody());

      expect(response.status).toBe(400);
      expect(response.body).toEqual({ message: "User is already linked to a driver." });
    });

    it("Client-supplied user and status are ignored", async () => {
      const { body: other } = await registerUser({ email: "other@oc.edu" });
      const { body: user } = await registerUser({ email: "me@oc.edu" });

      const response = await signUp(
        bearer(user.token),
        validBody({ userId: other.userId, status: "approved", approvedAt: "2020-01-01T00:00:00.000Z" }),
      );

      expect(response.status).toBe(201);
      expect(response.body.userId).toBe(user.userId);
      expect(response.body.status).toBe("pending");
      expect(response.body.approvedAt).toBeNull();
    });
  });

  describe("US-20.3 — Update my driver details", () => {
    it("Signed-in user updates their license", async () => {
      const { body: user } = await registerUser();
      const headers = bearer(user.token);
      const missing = await updateMine(headers, { licenseExpirationDate: "2028-04-01" });
      expect(missing.status).toBe(404);
      expect(missing.body).toEqual({ message: "No driver record." });

      const created = await signUp(headers, validBody({ phoneNumber: "405-425-1234" }));
      const response = await updateMine(headers, { licenseExpirationDate: "2028-04-01" });

      expect(response.status).toBe(200);
      expect(response.body.licenseExpirationDate).toBe("2028-04-01");
      expect(response.body.firstName).toBe(created.body.firstName);
      expect(response.body.phoneNumber).toBe("405-425-1234");
      expect(response.body.status).toBe("pending");
    });

    it("Updating a driver does not change status", async () => {
      const { body: user } = await registerUser();
      const approvedAt = new Date("2026-03-01T12:00:00.000Z");
      await db.driver.create({
        userId: user.userId,
        firstName: "John",
        lastName: "Doe",
        email: "john.doe@oc.edu",
        phoneNumber: "405-425-1234",
        licenseState: "OK",
        licenseExpirationDate: "2027-09-01",
        status: "approved",
        approvedAt,
      });
      const before = await getMine(bearer(user.token));

      const response = await updateMine(bearer(user.token), { phoneNumber: "405-425-7777", status: "pending" });

      expect(response.status).toBe(200);
      expect(response.body.phoneNumber).toBe("405-425-7777");
      expect(response.body.status).toBe("approved");
      expect(response.body.approvedAt).toBe(before.body.approvedAt);
    });

    it("Saving the same phone number is allowed", async () => {
      const { body: user } = await registerUser();
      const headers = bearer(user.token);
      await signUp(headers, validBody({ phoneNumber: "405-425-1234" }));

      const response = await updateMine(headers, { phoneNumber: "405-425-1234" });

      expect(response.status).toBe(200);
      expect(response.body.phoneNumber).toBe("405-425-1234");
    });
  });

  describe("US-20.4 — Only my own driver record", () => {
    it("Signed-in user does not see another user's driver", async () => {
      const { body: other } = await registerUser({ email: "other@oc.edu" });
      await db.driver.create({
        userId: other.userId,
        firstName: "Ann",
        lastName: "Other",
        email: "ann.other@oc.edu",
        phoneNumber: "405-425-2222",
        licenseState: "TX",
        licenseExpirationDate: "2028-01-01",
        status: "approved",
      });
      const { body: user } = await registerUser({ email: "me@oc.edu" });

      const response = await getMine(bearer(user.token));

      expect(response.status).toBe(404);
      expect(response.body).toEqual({ message: "No driver record." });
      expect(JSON.stringify(response.body)).not.toContain("Ann");
    });

    it("Un-signed-in driver sign-up request is rejected", async () => {
      for (const call of [
        request(app).get("/api/me/driver"),
        request(app).post("/api/me/driver").send(validBody()),
        request(app).put("/api/me/driver").send({ phoneNumber: "405-425-1234" }),
      ]) {
        const response = await call;
        expect(response.status).toBe(401);
        expect(response.body).toEqual({ message: "Unauthorized! No token provided." });
      }
    });

    it("A pending driver is not selectable", async () => {
      const { body: user } = await registerUser({ email: "me@oc.edu" });
      const signedUp = await signUp(bearer(user.token), validBody({ firstName: "Pat", lastName: "Pending" }));
      await db.driver.create({
        firstName: "Ada",
        lastName: "Approved",
        email: "ada@oc.edu",
        phoneNumber: nextPhoneNumber(),
        licenseState: "OK",
        licenseExpirationDate: "2999-01-01",
        status: "approved",
      });

      const response = await request(app).get("/api/drivers/selectable").set(bearer(user.token));

      expect(response.status).toBe(200);
      expect(response.body.map((driver) => driver.id)).not.toContain(signedUp.body.id);
      expect(response.body.map((driver) => driver.lastName)).toContain("Approved");
    });
  });
});

describe("Feature 24 — Demo Feedback", () => {
  describe("US-24.8 — Sign up to drive from my profile", () => {
    it("API requires a valid email", async () => {
      const { body: user } = await registerUser();
      const headers = bearer(user.token);
      const cases = [
        [undefined, "Missing email."],
        ["  ", "Missing email."],
        ["not-an-email", "Email must be a valid email address."],
        ["a@b", "Email must be a valid email address."],
        [`${"a".repeat(250)}@oc.edu`, "Email too long."],
      ];

      for (const [email, message] of cases) {
        const response = await signUp(headers, validBody({ email }));
        expect(response.status).toBe(400);
        expect(response.body).toEqual({ message });
      }
      expect(await db.driver.count()).toBe(0);

      const created = await signUp(headers, validBody({ email: " Me@OC.edu ", phoneNumber: "+1 (405) 425-1234" }));
      expect(created.status).toBe(201);
      expect(created.body).toMatchObject({ email: "me@oc.edu", phoneNumber: "405-425-1234" });

      const badUpdate = await updateMine(headers, { email: "nope" });
      expect(badUpdate.status).toBe(400);
      expect(badUpdate.body).toEqual({ message: "Email must be a valid email address." });

      const updated = await updateMine(headers, { email: "New@OC.edu ", phoneNumber: "405.425.7777" });
      expect(updated.status).toBe(200);
      expect(updated.body).toMatchObject({ email: "new@oc.edu", phoneNumber: "405-425-7777" });
    });
  });
});
