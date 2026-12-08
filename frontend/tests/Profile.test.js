/**
 * UI/UX backlog #13 — Profile page
 * Spec: docs/ui-ux-backlog.md (no feature spec yet; scratch branch)
 * Feature 24 — Demo Feedback (US-24.7 no activity card, US-24.8 sign up from the profile)
 * Spec: features/feature-24-demo.md
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import App from "../src/App.vue";
import router from "../src/router.js";
import userServices from "../src/services/userServices.js";
import requestServices from "../src/services/requestServices.js";
import issueReportServices from "../src/services/issueReportServices.js";
import maintenanceNeedServices from "../src/services/maintenanceNeedServices.js";
import driverSignUpServices from "../src/services/driverSignUpServices.js";
import { apiError, settle, signInAs, vuetify, waitFor } from "./testUtils.js";

vi.mock("../src/services/userServices.js", () => ({ default: { getUser: vi.fn() } }));
vi.mock("../src/services/requestServices.js", () => ({ default: { getMyRequests: vi.fn(), getRequests: vi.fn() } }));
vi.mock("../src/services/issueReportServices.js", () => ({ default: { getIssueReports: vi.fn() } }));
vi.mock("../src/services/maintenanceNeedServices.js", () => ({ default: { getMaintenanceNeeds: vi.fn() } }));
// Feature 24 (US-24.8): "Profile links to sign-up" opens the sign-up page, which loads your driver record.
vi.mock("../src/services/driverSignUpServices.js", () => ({ default: { getMine: vi.fn() } }));

const createdAt = "2026-10-20T15:04:00.000Z";
const maintenanceRole = { id: 4, role: "maintenance", areaId: null, area: null };
const jane = { id: 2, firstName: "Jane", lastName: "Doe", email: "jane@eagles.oc.edu", createdAt, roles: [], driver: null };
const driver = {
  id: 7,
  status: "approved",
  licenseState: "OK",
  licenseExpirationDate: "2030-05-01",
  phoneNumber: "405-555-1234",
};

let wrapper;

const openProfile = async (user) => {
  signInAs({ userId: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, roles: user.roles, token: "t" });
  userServices.getUser.mockResolvedValue({ data: user });
  await router.push("/profile");
  await router.isReady();
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [vuetify, router] } });
  await settle();
};

const byTest = (id) => document.body.querySelector(`[data-test="${id}"]`);
const tabTitles = () => [...document.body.querySelectorAll(".v-tab")].map((el) => el.textContent.replace(/\s+/g, " ").trim());

beforeEach(() => {
  vi.resetAllMocks();
  requestServices.getMyRequests.mockResolvedValue({ data: [] });
  issueReportServices.getIssueReports.mockResolvedValue({ data: [] });
  maintenanceNeedServices.getMaintenanceNeeds.mockResolvedValue({ data: [] });
  driverSignUpServices.getMine.mockRejectedValue(apiError(404, "No driver record."));
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = "";
});

describe("UI/UX backlog #13 — Profile page", () => {
  // Feature 24 (US-24.7): the profile no longer lists the user's trips; (US-24.8) the Driver card offers sign-up.
  it("shows a requester who they are and that they aren't a driver", async () => {
    await openProfile(jane);

    await waitFor(() => expect(document.body.querySelector(".detail-header h2").textContent).toBe("Jane Doe"));
    expect(document.body.textContent).toContain("jane@eagles.oc.edu");
    expect(document.body.textContent).toContain("Requester");
    expect(byTest("profile-driver").textContent).toContain("Drive for a trip?");
    expect(userServices.getUser).toHaveBeenCalledWith(2);
  });

  it("shows a linked driver record, and warns when the license has expired", async () => {
    await openProfile({ ...jane, driver: { ...driver, licenseExpirationDate: "2020-01-01" } });

    const card = await waitFor(() => {
      expect(byTest("profile-driver").textContent).toContain("Approved");
      return byTest("profile-driver");
    });
    expect(card.textContent).toContain("405-555-1234");
    expect(card.textContent).toContain("Jan 1, 2020");
    expect(card.textContent).toContain("Your license has expired");
  });

  // Feature 24 (US-24.7) removed the activity tabs and tiles; see "Profile has no activity card" below.

  it("shows the error when the profile can't load", async () => {
    signInAs({ userId: 2, email: jane.email, firstName: "Jane", lastName: "Doe", roles: [], token: "t" });
    userServices.getUser.mockRejectedValue(apiError(500, "Failed to fetch user."));
    await router.push("/profile");
    await router.isReady();
    wrapper = mount(App, { attachTo: document.body, global: { plugins: [vuetify, router] } });
    await settle();

    await waitFor(() => expect(document.body.querySelector(".v-alert").textContent).toContain("Failed to fetch user."));
  });

  it("is opened from the profile menu", async () => {
    await openProfile(jane);
    await router.push("/");
    await settle();

    document.body.querySelector('[aria-label="Open profile menu"]').click();
    await settle();
    const link = await waitFor(() => {
      expect(byTest("profile-link")).not.toBeNull();
      return byTest("profile-link");
    });
    link.click();
    await settle();

    await waitFor(() => expect(router.currentRoute.value.name).toBe("profile"));
  });
});

describe("Feature 24 — Demo Feedback", () => {
  describe("US-24.7 — Simpler profile and user pages", () => {
    it("Profile has no activity card", async () => {
      await openProfile({ ...jane, roles: [maintenanceRole] });

      await waitFor(() => expect(byTest("profile-driver")).not.toBeNull());
      expect(tabTitles()).toEqual([]);
      expect(document.body.textContent).not.toMatch(/Upcoming trips|Open issue reports/);
      expect(requestServices.getMyRequests).not.toHaveBeenCalled();
      expect(issueReportServices.getIssueReports).not.toHaveBeenCalled();
      expect(maintenanceNeedServices.getMaintenanceNeeds).not.toHaveBeenCalled();
    });
  });

  describe("US-24.8 — Sign up to drive from my profile", () => {
    it("Profile links to sign-up", async () => {
      await openProfile(jane);

      const card = await waitFor(() => {
        expect(byTest("profile-driver")).not.toBeNull();
        return byTest("profile-driver");
      });
      expect(card.textContent).toContain("Drive for a trip? Sign up and an area admin will review it.");
      expect(byTest("edit-driver")).toBeNull();

      byTest("sign-up-to-drive").click();
      await settle();

      await waitFor(() => expect(router.currentRoute.value.name).toBe("driverSignUp"));
    });

    it("A driver edits their details from the profile", async () => {
      await openProfile({ ...jane, driver });

      await waitFor(() => expect(byTest("edit-driver")).not.toBeNull());
      expect(byTest("sign-up-to-drive")).toBeNull();
      expect(byTest("edit-driver").getAttribute("href")).toBe("/driver-sign-up");
    });
  });
});
