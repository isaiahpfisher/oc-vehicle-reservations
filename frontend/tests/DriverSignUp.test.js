/**
 * Feature 20 — Driver sign-up page
 * Spec: features/feature-20-driver-sign-up.md
 * Feature 24 — Demo Feedback (US-24.8 email, phone formatting, sign-up from the profile)
 * Spec: features/feature-24-demo.md
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import App from "../src/App.vue";
import router from "../src/router.js";
import apiClient from "../src/services/services.js";
import driverSignUpServices from "../src/services/driverSignUpServices.js";
import { apiError, settle, signInAs, vuetify, waitFor } from "./testUtils.js";

vi.mock("../src/services/services.js", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

vi.mock("../src/services/driverSignUpServices.js", () => ({
  default: {
    getMine: vi.fn(),
    createMine: vi.fn(),
    updateMine: vi.fn(),
  },
}));

const user = { userId: 4, email: "jane@oc.edu", firstName: "Jane", lastName: "Doe", roles: [], token: "token" };

const saved = {
  id: 1,
  userId: 4,
  firstName: "John",
  lastName: "Doe",
  phoneNumber: "405-425-1234",
  licenseState: "TX",
  licenseExpirationDate: "2027-09-01",
  status: "pending",
  approvedAt: null,
};

let wrapper;

const mountAppAt = async (path) => {
  await router.push(path);
  await router.isReady();
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [vuetify, router] } });
  await settle();
};

const field = (name, label) =>
  waitFor(() => {
    const match = wrapper.findAllComponents({ name }).find((component) => component.props("label") === label);
    expect(match).toBeDefined();
    return match;
  });

const button = (text) => [...document.body.querySelectorAll("button, a")].find((el) => el.textContent.trim() === text);

beforeEach(async () => {
  signInAs(null);
  vi.resetAllMocks();
  // Feature 24 (US-24.8): sign-up opens from the profile, which loads the whole user.
  apiClient.get.mockImplementation(async (url) =>
    url.startsWith("users/")
      ? { data: { id: 4, email: "jane@oc.edu", firstName: "Jane", lastName: "Doe", createdAt: "2026-10-20T15:04:00.000Z", roles: [], driver: null } }
      : { data: [] },
  );
  driverSignUpServices.getMine.mockRejectedValue(apiError(404, "No driver record."));
  await router.push("/login");
  await router.isReady();
  signInAs(user);
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = "";
});

describe("Feature 20 — Driver sign-up", () => {
  describe("US-20.1 — Sign up as a driver", () => {
    // Feature 24 (US-24.8): sign-up opens from the profile's Driver card instead of the sidebar.
    it("Signed-in user opens driver sign-up", async () => {
      await mountAppAt("/profile");

      (await waitFor(() => {
        expect(button("Sign up to drive")).toBeTruthy();
        return button("Sign up to drive");
      })).click();
      await settle();

      await waitFor(() => expect(wrapper.find("h2").text()).toBe("Driver sign-up"));
      expect(await field("VTextField", "First name")).toBeDefined();
      expect(await field("VTextField", "Last name")).toBeDefined();
      expect(await field("VTextField", "Email")).toBeDefined();
      expect(await field("VTextField", "Phone number")).toBeDefined();
      expect(await field("VSelect", "License state")).toBeDefined();
      expect(await field("VTextField", "License expiration")).toBeDefined();
    });

    it("Names are filled in from the user", async () => {
      await mountAppAt("/driver-sign-up");

      expect((await field("VTextField", "First name")).props("modelValue")).toBe("Jane");
      expect((await field("VTextField", "Last name")).props("modelValue")).toBe("Doe");
      // Feature 24 (US-24.8): the email is filled in from the user too.
      expect((await field("VTextField", "Email")).props("modelValue")).toBe("jane@oc.edu");
      expect((await field("VSelect", "License state")).props("modelValue")).toBe("OK");
    });
  });

  describe("US-20.2 — See my driver status", () => {
    it("Signed-in user sees their driver status", async () => {
      driverSignUpServices.getMine.mockResolvedValue({ data: saved });
      await mountAppAt("/driver-sign-up");

      await waitFor(() => expect(document.body.textContent).toContain("Pending"));
      expect((await field("VTextField", "First name")).props("modelValue")).toBe("John");
      expect((await field("VTextField", "Phone number")).props("modelValue")).toBe("405-425-1234");
      expect((await field("VSelect", "License state")).props("modelValue")).toBe("TX");
      expect((await field("VTextField", "License expiration")).props("modelValue")).toBe("2027-09-01");
      expect(wrapper.findAllComponents({ name: "VSelect" }).some((select) => select.props("label") === "Status")).toBe(false);
    });

    it("User with no driver sees the sign-up form", async () => {
      await mountAppAt("/driver-sign-up");

      await waitFor(() => expect(button("Sign up")).toBeTruthy());
      expect(button("Save")).toBeUndefined();
      expect((await field("VTextField", "Phone number")).props("modelValue")).toBe("");
      expect(document.body.textContent).not.toContain("Pending");
    });
  });

  describe("US-20.4 — Only my own driver record", () => {
    it("Un-signed-in user accesses driver sign-up", async () => {
      signInAs(null);
      await mountAppAt("/driver-sign-up");

      expect(router.currentRoute.value.path).toBe("/login");
    });
  });
});

describe("Feature 24 — Demo Feedback", () => {
  describe("US-24.8 — Sign up to drive from my profile", () => {
    it("Phone number is formatted as typed", async () => {
      await mountAppAt("/driver-sign-up");

      const phone = await field("VTextField", "Phone number");
      const input = phone.find("input");
      await input.setValue("(405) 425-1234");
      await input.trigger("blur");
      await settle();

      expect(phone.props("modelValue")).toBe("405-425-1234");
      expect(input.element.value).toBe("405-425-1234");
    });

    it("Sign-up saves email and returns to the profile", async () => {
      driverSignUpServices.createMine.mockResolvedValue({ data: { ...saved, email: "jane.doe@oc.edu" } });
      await mountAppAt("/driver-sign-up");

      await (await field("VTextField", "Email")).find("input").setValue("Jane.Doe@OC.edu");
      await (await field("VTextField", "Phone number")).find("input").setValue("405 425 1234");
      await (await field("VTextField", "License expiration")).find("input").setValue("2030-09-01");
      await settle();
      button("Sign up").click();
      await settle();

      await waitFor(() => expect(driverSignUpServices.createMine).toHaveBeenCalled());
      expect(driverSignUpServices.createMine).toHaveBeenCalledWith({
        firstName: "Jane",
        lastName: "Doe",
        email: "jane.doe@oc.edu",
        phoneNumber: "405-425-1234",
        licenseState: "OK",
        licenseExpirationDate: "2030-09-01",
      });
      await waitFor(() => expect(router.currentRoute.value.name).toBe("profile"));
      await waitFor(() => expect(document.body.textContent).toContain("Driver sign-up sent."));
    });
  });
});
