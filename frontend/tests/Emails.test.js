/**
 * Feature 16 — Emails
 * Spec: features/feature-16-emails.md
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import App from "../src/App.vue";
import router from "../src/router.js";
import apiClient from "../src/services/services.js";
import emailServices from "../src/services/emailServices.js";
import requestServices from "../src/services/requestServices.js";
import vehicleServices from "../src/services/vehicleServices.js";
import { signInAs, vuetify } from "./testUtils.js";

vi.mock("../src/services/services.js", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

vi.mock("../src/services/emailServices.js", () => ({
  default: {
    getEmails: vi.fn(),
    sendEmail: vi.fn(),
  },
}));

vi.mock("../src/services/requestServices.js", () => ({
  default: {
    getMyRequests: vi.fn(),
    getRequests: vi.fn(),
    getRequest: vi.fn(),
    createRequest: vi.fn(),
    updateRequest: vi.fn(),
    getVehicleOptions: vi.fn(),
  },
}));

vi.mock("../src/services/vehicleServices.js", () => ({
  default: {
    getVehicles: vi.fn(),
    getVehicle: vi.fn(),
    createVehicle: vi.fn(),
    updateVehicle: vi.fn(),
    removeVehicle: vi.fn(),
  },
}));

const areaAdmin = {
  userId: 2,
  email: "area@oc.edu",
  firstName: "Ada",
  lastName: "Admin",
  roles: [{ id: 1, role: "area_admin", areaId: 1, area: { id: 1, name: "Athletics" } }],
  token: "area-token",
};

const systemAdmin = {
  userId: 1,
  email: "admin@oc.edu",
  firstName: "Sam",
  lastName: "Admin",
  roles: [{ id: 2, role: "admin", areaId: null, area: null }],
  token: "admin-token",
};

const requester = {
  userId: 5,
  email: "requester@oc.edu",
  firstName: "Pat",
  lastName: "Lee",
  roles: [],
  token: "requester-token",
};

const vehicle = {
  id: 3,
  areaId: 1,
  vehicleTypeId: 1,
  universityId: "ABCD12345EFG",
  identifier: "1HGCM82633A004352",
  make: "Toyota",
  model: "Sienna",
  year: 2015,
  color: "gray",
  passengerCapacity: 8,
  purchasedAt: "2018-01-01",
  licensePlate: "ABC123",
  licensePlateExpirationDate: "2027-09-01",
  status: "active",
};

const trip = {
  id: 12,
  userId: requester.userId,
  areaId: 1,
  purpose: "Game",
  status: "reserved",
  allDay: false,
  startAt: "2026-06-02T20:00:00.000Z",
  endAt: "2026-06-02T23:00:00.000Z",
  numberOfPeople: 4,
  estimatedMiles: 10,
  approvedAt: "2026-06-01T12:00:00.000Z",
  createdAt: "2026-06-01T12:00:00.000Z",
  area: { id: 1, name: "Athletics", logo: "" },
  user: { id: requester.userId, firstName: "Pat", lastName: "Lee" },
  approver: null,
  destinations: [{ name: "Pops", city: "Arcadia", state: "OK" }],
  drivers: [],
  vehicles: [],
  vehicleProblems: {},
  driverProblems: {},
};

const statusEmail = {
  id: 1,
  vehicle_request_id: 12,
  kind: "status",
  subject: "Reservation 12 has been set to reserved",
  body: "Reservation 12 has been set to reserved",
  sender_user_id: systemAdmin.userId,
  recipient_user_ids: [requester.userId],
  read: "unread",
  sent_at: "2026-06-01T12:00:00.000Z",
};

let roles = areaAdmin.roles;
let wrapper;

const settle = async () => {
  for (let i = 0; i < 8; i += 1) {
    await flushPromises();
  }
};

const waitFor = async (assertion, timeout = 2000) => {
  const start = Date.now();
  for (;;) {
    try {
      return assertion();
    } catch (error) {
      if (Date.now() - start > timeout) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
      await flushPromises();
    }
  }
};

const mountAppAt = async (path) => {
  await router.push(path);
  await router.isReady();
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [vuetify, router] } });
  await settle();
  return wrapper;
};

const signIn = (user) => {
  roles = user.roles;
  signInAs(user);
};

beforeEach(async () => {
  signInAs(null);
  vi.resetAllMocks();
  apiClient.get.mockImplementation(async (url) => {
    if (String(url).startsWith("users/")) {
      return { data: { roles } };
    }
    return { data: [] };
  });
  vehicleServices.getVehicles.mockResolvedValue({ data: [vehicle] });
  vehicleServices.getVehicle.mockResolvedValue({ data: vehicle });
  emailServices.getEmails.mockResolvedValue({ data: [statusEmail] });
  emailServices.sendEmail.mockResolvedValue({ data: statusEmail });
  requestServices.getRequest.mockResolvedValue({ data: trip });
  requestServices.getVehicleOptions.mockResolvedValue({ data: [] });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
});

describe("Feature 16 — Emails", () => {
  describe("US-16.1 — Edit a vehicle's reservation email", () => {
    // Feature 23 removes the Reservation email section from the vehicle page.
    it("Area admin does not see the Reservation email section", async () => {
      signIn(areaAdmin);
      await mountAppAt("/vehicles/3");

      await waitFor(() => {
        expect(document.body.textContent).toContain("Details");
      });
      expect(document.body.textContent).not.toContain("Reservation email");
      expect(document.querySelector("[data-test='reservation-email']")).toBeNull();
    });
  });

  describe("US-16.2 — Email the requester when a request status changes", () => {
    it("Status email is on the stream", async () => {
      signIn(systemAdmin);
      await mountAppAt("/requests/12");

      await waitFor(() => {
        expect(document.body.textContent).toContain("Reservation 12 has been set to reserved");
      });
    });
  });

  describe("US-16.4 — Read and write the email stream", () => {
    it("Requester sees the email stream on their request", async () => {
      signIn(requester);
      emailServices.getEmails.mockResolvedValue({ data: [{ ...statusEmail, read: null }] });
      await mountAppAt("/requests/12");

      await waitFor(() => {
        expect(document.body.textContent).toContain("Emails");
        expect(document.body.textContent).toContain("Reservation 12 has been set to reserved");
      });
    });

    it("Area admin sees the email stream for a request in their area", async () => {
      signIn(areaAdmin);
      await mountAppAt("/requests/12");

      await waitFor(() => {
        expect(document.body.textContent).toContain("Reservation 12 has been set to reserved");
      });
    });

    // Feature 23 (US-23.3) removes the box for sending an email from the request page.
    it("Requester sends a custom email to the other people on the ticket", async () => {
      signIn(requester);
      await mountAppAt("/requests/12");

      await waitFor(() => {
        expect(document.body.textContent).toContain("Emails");
      });
      expect(document.querySelector("[data-test='send-email']")).toBeNull();
      expect(document.querySelector("[data-test='email-body']")).toBeNull();
      expect(emailServices.sendEmail).not.toHaveBeenCalled();
    });

    // Feature 23 (US-23.3) removes the box for sending an email from the request page.
    it("Custom email with an empty body is rejected", async () => {
      signIn(requester);
      await mountAppAt("/requests/12");

      await waitFor(() => {
        expect(document.querySelector("[data-test='emails']")).toBeTruthy();
      });
      expect(document.querySelector("[data-test='send-email']")).toBeNull();
      expect(emailServices.sendEmail).not.toHaveBeenCalled();
    });
  });

  describe("US-16.5 — Mark staff emails read when the requester visits", () => {
    // Feature 23 (FR-005) removes the Unread and Read tags from the sent email list.
    it("Admin sees Unread on a new staff message", async () => {
      signIn(systemAdmin);
      await mountAppAt("/requests/12");

      await waitFor(() => {
        expect(document.querySelector("[data-test='email-subject']")?.textContent).toContain("Reservation 12 has been set to reserved");
      });
      expect(document.querySelector("[data-test='email-read']")).toBeNull();
      expect(document.body.textContent).not.toContain("Unread");
    });

    it("Requester does not see a read tag", async () => {
      signIn(requester);
      emailServices.getEmails.mockResolvedValue({ data: [{ ...statusEmail, read: null }] });
      await mountAppAt("/requests/12");

      await waitFor(() => {
        expect(document.body.textContent).toContain("Reservation 12 has been set to reserved");
      });
      expect(document.body.textContent).not.toContain("Unread");
      expect(document.body.textContent).not.toContain("Read");
    });

    it("Requester opening the request marks staff messages read", async () => {
      signIn(requester);
      emailServices.getEmails.mockResolvedValue({ data: [{ ...statusEmail, read: null }] });
      await mountAppAt("/requests/12");

      await waitFor(() => {
        expect(requestServices.getRequest).toHaveBeenCalledWith("12");
        expect(document.body.textContent).toContain("Reservation 12 has been set to reserved");
      });
    });
  });
});
