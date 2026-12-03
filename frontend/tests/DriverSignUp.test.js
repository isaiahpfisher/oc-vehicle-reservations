/**
 * Feature 20 — Driver sign-up page
 * Spec: features/feature-20-driver-sign-up.md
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
  apiClient.get.mockImplementation(async (url) =>
    url.startsWith("users/") ? { data: { roles: [] } } : { data: [] },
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
    it("Signed-in user opens driver sign-up", async () => {
      await mountAppAt("/");

      button("Driver sign-up").click();
      await settle();

      await waitFor(() => expect(wrapper.find("h2").text()).toBe("Driver sign-up"));
      expect(await field("VTextField", "First name")).toBeDefined();
      expect(await field("VTextField", "Last name")).toBeDefined();
      expect(await field("VTextField", "Phone number")).toBeDefined();
      expect(await field("VSelect", "License state")).toBeDefined();
      expect(await field("VTextField", "License expiration")).toBeDefined();
    });

    it("Names are filled in from the user", async () => {
      await mountAppAt("/driver-sign-up");

      expect((await field("VTextField", "First name")).props("modelValue")).toBe("Jane");
      expect((await field("VTextField", "Last name")).props("modelValue")).toBe("Doe");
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
