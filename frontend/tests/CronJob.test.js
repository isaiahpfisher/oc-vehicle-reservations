/**
 * Feature 23 — cron job
 * Spec: features/feature-23-cron-job.md
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import App from "../src/App.vue";
import router from "../src/router.js";
import apiClient from "../src/services/services.js";
import emailServices from "../src/services/emailServices.js";
import requestServices from "../src/services/requestServices.js";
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

const areaAdmin = {
  userId: 2,
  email: "area@oc.edu",
  firstName: "Ada",
  lastName: "Admin",
  roles: [{ id: 1, role: "area_admin", areaId: 1, area: { id: 1, name: "Athletics" } }],
  token: "area-token",
};

const trip = {
  id: 12,
  userId: 5,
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
  user: { id: 5, firstName: "Pat", lastName: "Lee" },
  approver: null,
  destinations: [{ name: "Pops", city: "Arcadia", state: "OK" }],
  drivers: [],
  vehicles: [],
  vehicleProblems: {},
  driverProblems: {},
};

const instructionsEmail = {
  id: 4,
  vehicle_request_id: 12,
  kind: "reservation",
  subject: "Reservation 12 instructions",
  body: "Pick up from the Athletics lot, Riley.",
  sender_user_id: null,
  recipient_user_ids: [],
  read: null,
  sent_at: "2026-06-01T09:00:00.000Z",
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

beforeEach(async () => {
  signInAs(null);
  vi.resetAllMocks();
  roles = areaAdmin.roles;
  signInAs(areaAdmin);
  apiClient.get.mockImplementation(async (url) => {
    if (String(url).startsWith("users/")) {
      return { data: { roles } };
    }
    return { data: [] };
  });
  emailServices.getEmails.mockResolvedValue({ data: [instructionsEmail] });
  requestServices.getRequest.mockResolvedValue({ data: trip });
  requestServices.getVehicleOptions.mockResolvedValue({ data: [] });
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
});

describe("Feature 23 — cron job", () => {
  describe("US-23.3 — See list of sent emails for that request.", () => {
    it("See the emails that have been sent on that request.", async () => {
      await mountAppAt("/requests/12");

      await waitFor(() => {
        expect(document.querySelector("[data-test='review']")).toBeTruthy();
        expect(document.querySelector("[data-test='email-subject']")?.textContent).toContain("Reservation 12 instructions");
      });

      const review = document.querySelector("[data-test='review']");
      const emails = document.querySelector("[data-test='emails']");
      expect(review.compareDocumentPosition(emails) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(document.querySelector("[data-test='send-email']")).toBeNull();
      expect(document.querySelector("[data-test='email-read']")).toBeNull();
      expect(document.querySelector("[data-test='email-preview']")?.textContent).toContain("Pick up from the Athletics lot, Riley.");
      expect(document.querySelector("[data-test='email-sent']")?.textContent?.trim()).toBeTruthy();
    });
  });
});
