/**
 * Feature 4 — Vehicle Type Management
 * Spec: features/feature-4-vehicle-types.md
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import App from "../src/App.vue";
import router from "../src/router.js";
import apiClient from "../src/services/services.js";
import vehicleTypeServices from "../src/services/vehicleTypeServices.js";
import { apiError, chooseMoreAction, signInAs, vuetify } from "./testUtils.js";

vi.mock("../src/services/services.js", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

vi.mock("../src/services/vehicleTypeServices.js", () => ({
  default: {
    getVehicleTypes: vi.fn(),
    getVehicleTypeById: vi.fn(),
    createVehicleType: vi.fn(),
    updateVehicleType: vi.fn(),
    removeVehicleType: vi.fn(),
  },
}));

const signedInUser = {
  userId: 2,
  email: "jane@oc.edu",
  firstName: "Jane",
  lastName: "Doe",
  roles: [{ id: 1, role: "admin", areaId: null, area: null }],
  token: "admin-token",
};

const bus = { id: 1, name: "Bus", identifier: "VIN" };
const golfCart = { id: 2, name: "Golf Cart", identifier: "Serial" };
const tooLong = "a".repeat(256);

let roles = signedInUser.roles;
let wrapper;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await flushPromises();
  }
};

const waitFor = async (assertion, timeout = 1500) => {
  const start = Date.now();
  for (;;) {
    try {
      return assertion();
    } catch (error) {
      if (Date.now() - start > timeout) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 10));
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

const signIn = (nextRoles = signedInUser.roles) => {
  roles = nextRoles;
  signInAs({ ...signedInUser, roles });
};

const namedButton = (text) =>
  [...document.body.querySelectorAll("button, a")].find((el) => el.textContent.trim() === text);

const navLabels = () =>
  [...document.body.querySelectorAll('[aria-label="Main navigation"] a')].map((link) => link.textContent.trim());

const field = async (name, label) =>
  waitFor(() => {
    const match = wrapper.findAllComponents({ name }).find((component) => component.props("label") === label);
    expect(match).toBeDefined();
    return match;
  });

const textField = (label) => field("VTextField", label);
const selectField = (label) => field("VSelect", label);

const openNewVehicleType = async () => {
  namedButton("+ New Vehicle Type").click();
  await settle();
  await waitFor(() => {
    expect(document.body.textContent).toContain("New vehicle type");
  });
};

const clickNamed = async (text) => {
  const button = await waitFor(() => {
    const match = namedButton(text);
    expect(match).toBeDefined();
    return match;
  });
  button.click();
  await settle();
};

// UI/UX backlog #74: vehicle types are cards; the whole card links to the type's page.
const rows = () => [...document.body.querySelectorAll('[data-test="type-card"]')];
const rowFor = (name) => rows().find((row) => row.textContent.includes(name));

// UI/UX backlog #9 / #36: a vehicle type's card opens its page, which has Edit and the ⋮ menu (delete).
const openType = async (name) => {
  const link = await waitFor(() => {
    const match = rowFor(name);
    expect(match).toBeTruthy();
    return match;
  });
  link.click();
  await settle();
  await waitFor(() => expect(router.currentRoute.value.name).toBe("vehicleTypeDetails"));
  await waitFor(() => expect(document.body.querySelector('[data-test="instructions"]')).toBeTruthy());
};

const openEdit = async (name) => {
  await openType(name);
  await waitFor(() => expect(document.body.querySelector('[data-test="edit-vehicle-type"]')).toBeTruthy());
  document.body.querySelector('[data-test="edit-vehicle-type"]').click();
  await settle();
  await waitFor(() => expect(namedButton("Save")).toBeTruthy());
};

beforeEach(async () => {
  roles = signedInUser.roles;
  signInAs(null);
  vi.resetAllMocks();
  apiClient.get.mockImplementation(async (url) => {
    if (String(url).startsWith("users/")) {
      return { data: { roles } };
    }
    return { data: [] };
  });
  vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [] });
  vehicleTypeServices.getVehicleTypeById.mockImplementation(async (id) => ({
    data: [bus, golfCart].find((type) => String(type.id) === String(id)) ?? bus,
  }));
  vehicleTypeServices.createVehicleType.mockResolvedValue({ status: 201, data: bus });
  vehicleTypeServices.updateVehicleType.mockResolvedValue({ status: 200, data: bus });
  vehicleTypeServices.removeVehicleType.mockResolvedValue({
    status: 200,
    data: { message: "Vehicle type deleted successfully." },
  });
  await router.push("/login");
  await router.isReady();
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = "";
});

describe("Feature 4 — Vehicle Type Management", () => {
  describe("US-4.1 — Create vehicle types", () => {
    it("Admin user creates a vehicle type", async () => {
      signIn();
      await mountAppAt("/vehicle-types");

      await openNewVehicleType();

      expect(await textField("Name")).toBeDefined();
      expect(await selectField("Identifier")).toBeDefined();
    });

    it("Admin user saves vehicle type", async () => {
      signIn();
      const saved = { status: 201, data: bus };
      vehicleTypeServices.createVehicleType.mockResolvedValue(saved);
      vehicleTypeServices.getVehicleTypes.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [bus] });
      await mountAppAt("/vehicle-types");

      await openNewVehicleType();
      await (await textField("Name")).setValue("Bus");
      await (await selectField("Identifier")).setValue("VIN");
      await clickNamed("Create");

      await waitFor(() => expect(vehicleTypeServices.createVehicleType).toHaveBeenCalledTimes(1));
      // Feature 22 (US-22.2): Requires a CDL starts unchecked.
      expect(vehicleTypeServices.createVehicleType).toHaveBeenCalledWith({ name: "Bus", identifier: "VIN", requiresCDL: false });
      expect(saved.status).toBe(201);
      await waitFor(() => expect(wrapper.text()).toContain("Bus"));
    });

    it("Admin user creates vehicle type with missing name", async () => {
      signIn();
      await mountAppAt("/vehicle-types");

      await openNewVehicleType();
      await (await selectField("Identifier")).setValue("VIN");
      await clickNamed("Create");

      expect(vehicleTypeServices.createVehicleType).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Required field.");
    });

    it("Admin user creates vehicle type with missing identifier", async () => {
      signIn();
      await mountAppAt("/vehicle-types");

      await openNewVehicleType();
      await (await textField("Name")).setValue("Bus");
      await clickNamed("Create");

      expect(vehicleTypeServices.createVehicleType).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Required field.");
    });

    it("Admin user creates vehicle type with a whitespace-only name", async () => {
      signIn();
      await mountAppAt("/vehicle-types");

      await openNewVehicleType();
      await (await textField("Name")).setValue(" ");
      await (await selectField("Identifier")).setValue("VIN");
      await clickNamed("Create");

      expect(vehicleTypeServices.createVehicleType).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Required field.");
    });

    it("Admin user creates vehicle type with name longer than 255 characters", async () => {
      signIn();
      await mountAppAt("/vehicle-types");

      await openNewVehicleType();
      await (await textField("Name")).setValue(tooLong);
      await (await selectField("Identifier")).setValue("VIN");
      await clickNamed("Create");

      expect(vehicleTypeServices.createVehicleType).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Name too long.");
    });

    it("Admin user creates a vehicle type with a non-unique name", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus] });
      await mountAppAt("/vehicle-types");

      await openNewVehicleType();
      await (await textField("Name")).setValue("Bus");
      await (await selectField("Identifier")).setValue("VIN");
      await clickNamed("Create");

      expect(vehicleTypeServices.createVehicleType).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Name already taken.");
    });

    it("Admin user creates a vehicle type with a non-unique name that is not case-sensitive", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus] });
      await mountAppAt("/vehicle-types");

      await openNewVehicleType();
      await (await textField("Name")).setValue("bus");
      await (await selectField("Identifier")).setValue("VIN");
      await clickNamed("Create");

      expect(vehicleTypeServices.createVehicleType).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Name already taken.");
    });
  });

  describe("US-4.2 — View vehicle types", () => {
    it("Vehicle types view lists vehicle types", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus, golfCart] });
      await mountAppAt("/vehicle-types");

      await waitFor(() => {
        expect(rowFor("Bus")?.textContent).toContain("VIN");
        expect(rowFor("Golf Cart")?.textContent).toContain("Serial");
      });
    });

    it("Vehicle types empty state", async () => {
      signIn();
      await mountAppAt("/vehicle-types");

      await waitFor(() => {
        expect(document.body.textContent).toContain("No vehicle types yet");
      });
    });
  });

  // UI/UX backlog #9 / #36: rows link to the type's page; edit and delete moved there.
  describe("US-4.3 — Manage vehicle type rows", () => {
    // UI/UX backlog #74: the whole card is the link (with a chevron), so any part of it opens the type.
    it("Vehicle type cards open the type's page, which has edit and delete", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus] });
      await mountAppAt("/vehicle-types");

      await waitFor(() => expect(rowFor("Bus")).toBeTruthy());
      expect(rowFor("Bus").getAttribute("href")).toBe("/vehicle-types/1");
      expect(document.body.querySelector('[aria-label="Delete vehicle type"]')).toBeNull();
      await openType("Bus");
      expect(router.currentRoute.value.params.id).toBe("1");
      expect(document.body.querySelector('[data-test="more-actions"]')).toBeTruthy();
    });
  });

  describe("US-4.4 — Edit and delete vehicle types", () => {
    it("Admin user edits a vehicle type name", async () => {
      signIn();
      const updated = { status: 200, data: { ...bus, name: "Golf Cart" } };
      vehicleTypeServices.updateVehicleType.mockResolvedValue(updated);
      vehicleTypeServices.getVehicleTypes
        .mockResolvedValueOnce({ data: [bus] })
        .mockResolvedValue({ data: [updated.data] });
      vehicleTypeServices.getVehicleTypeById.mockResolvedValueOnce({ data: bus }).mockResolvedValue({ data: updated.data });
      await mountAppAt("/vehicle-types");

      await openEdit("Bus");
      await (await textField("Name")).setValue("Golf Cart");
      await clickNamed("Save");

      await waitFor(() => expect(vehicleTypeServices.updateVehicleType).toHaveBeenCalledTimes(1));
      // Feature 22 (US-22.2): an edit sends the dialog's Requires a CDL checkbox.
      expect(vehicleTypeServices.updateVehicleType).toHaveBeenCalledWith(1, { name: "Golf Cart", identifier: "VIN", requiresCDL: false });
      expect(updated.status).toBe(200);
      await waitFor(() => expect(wrapper.text()).toContain("Golf Cart"));
    });

    // UI/UX backlog #30: Enter saves an inline row edit.
    // UI/UX backlog #34: edit opens the same dialog as create; it's a form, so Enter (a submit) saves.
    it("Admin user saves a vehicle type name by pressing Enter", async () => {
      signIn();
      vehicleTypeServices.updateVehicleType.mockResolvedValue({ status: 200, data: { ...bus, name: "Golf Cart" } });
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus] });
      await mountAppAt("/vehicle-types");

      await openEdit("Bus");
      await waitFor(() => expect(document.body.querySelector(".v-dialog.v-overlay--active")?.textContent).toContain("Edit vehicle type"));
      const name = await textField("Name");
      expect(name.props("modelValue")).toBe("Bus");
      await name.setValue("Golf Cart");
      document.body.querySelector(".v-dialog.v-overlay--active form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await settle();

      await waitFor(() => expect(vehicleTypeServices.updateVehicleType).toHaveBeenCalledWith(1, { name: "Golf Cart", identifier: "VIN", requiresCDL: false }));
    });

    it("Admin user edits a vehicle type identifier", async () => {
      signIn();
      const updated = { status: 200, data: { ...bus, identifier: "Serial" } };
      vehicleTypeServices.updateVehicleType.mockResolvedValue(updated);
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus] });
      await mountAppAt("/vehicle-types");

      await openEdit("Bus");
      await (await selectField("Identifier")).setValue("Serial");
      await clickNamed("Save");

      await waitFor(() => expect(vehicleTypeServices.updateVehicleType).toHaveBeenCalledTimes(1));
      expect(vehicleTypeServices.updateVehicleType).toHaveBeenCalledWith(1, { name: "Bus", identifier: "Serial", requiresCDL: false });
      expect(updated.status).toBe(200);
      expect(updated.data.identifier).toBe("Serial");
    });

    it("Admin user edits a vehicle type to have a missing name", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus] });
      await mountAppAt("/vehicle-types");

      await openEdit("Bus");
      await (await textField("Name")).setValue("");
      await clickNamed("Save");

      expect(vehicleTypeServices.updateVehicleType).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Required field.");
    });

    it("Admin user edits a vehicle type to have a missing identifier", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus] });
      await mountAppAt("/vehicle-types");

      await openEdit("Bus");
      await (await selectField("Identifier")).setValue(null);
      await clickNamed("Save");

      expect(vehicleTypeServices.updateVehicleType).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Required field.");
    });

    it("Admin user edits a vehicle type to have a whitespace-only name", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus] });
      await mountAppAt("/vehicle-types");

      await openEdit("Bus");
      await (await textField("Name")).setValue(" ");
      await clickNamed("Save");

      expect(vehicleTypeServices.updateVehicleType).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Required field.");
    });

    it("Admin user edits a vehicle type to have a name longer than 255 characters", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus] });
      await mountAppAt("/vehicle-types");

      await openEdit("Bus");
      await (await textField("Name")).setValue(tooLong);
      await clickNamed("Save");

      expect(vehicleTypeServices.updateVehicleType).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Name too long.");
    });

    it("Admin user updates a vehicle type to have a non-unique name", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus, golfCart] });
      await mountAppAt("/vehicle-types");

      await openEdit("Golf Cart");
      await (await textField("Name")).setValue("Bus");
      await clickNamed("Save");

      expect(vehicleTypeServices.updateVehicleType).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Name already taken.");
    });

    it("Admin user edits a vehicle type to have a non-unique name that is not case-sensitive", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus, golfCart] });
      await mountAppAt("/vehicle-types");

      await openEdit("Golf Cart");
      await (await textField("Name")).setValue("bus");
      await clickNamed("Save");

      expect(vehicleTypeServices.updateVehicleType).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Name already taken.");
    });

    it("Admin user deletes a vehicle type", async () => {
      signIn();
      const removed = { status: 200, data: { message: "Vehicle type deleted successfully." } };
      vehicleTypeServices.removeVehicleType.mockResolvedValue(removed);
      vehicleTypeServices.getVehicleTypes.mockResolvedValueOnce({ data: [bus] }).mockResolvedValueOnce({ data: [bus] }).mockResolvedValue({ data: [] });
      await mountAppAt("/vehicle-types");

      await openType("Bus");
      await chooseMoreAction("delete-vehicle-type");
      await clickNamed("Delete");

      await waitFor(() => expect(vehicleTypeServices.removeVehicleType).toHaveBeenCalledWith(1));
      expect(removed.status).toBe(200);
      await waitFor(() => {
        expect(router.currentRoute.value.name).toBe("vehicle-types");
        expect(document.body.textContent).toContain("No vehicle types yet");
      });
    });

    it("Admin user tries to delete a vehicle type with a vehicle", async () => {
      signIn();
      const message = "Vehicle type has vehicles. Delete vehicles or reassign them to a different vehicle type first.";
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus] });
      vehicleTypeServices.removeVehicleType.mockRejectedValue(apiError(400, message));
      await mountAppAt("/vehicle-types");

      await openType("Bus");
      await chooseMoreAction("delete-vehicle-type");
      await clickNamed("Delete");

      await waitFor(() => expect(document.body.textContent).toContain(message));
      expect(document.body.textContent).toContain("Bus");
    });
  });

  // UI/UX backlog #33: a type that still has vehicles can move them to another type as part of the delete.
  describe("UI/UX backlog #33 — Move vehicles, then delete", () => {
    it("Admin user moves a type's vehicles to another type and deletes it", async () => {
      signIn();
      apiClient.get.mockImplementation(async (url) => {
        if (String(url).startsWith("users/")) return { data: { roles } };
        if (url === "vehicles") return { data: [{ id: 7, vehicleTypeId: 1 }, { id: 8, vehicleTypeId: 1 }, { id: 9, vehicleTypeId: 2 }] };
        return { data: [] };
      });
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus, golfCart] });
      vehicleTypeServices.removeVehicleType.mockResolvedValue({ status: 200, data: {} });
      await mountAppAt("/vehicle-types");

      await openType("Bus");
      await chooseMoreAction("delete-vehicle-type");

      await waitFor(() => expect(document.body.textContent).toContain("Bus has 2 vehicles. Move them to another vehicle type, then delete Bus."));
      const target = wrapper.findAllComponents({ name: "VSelect" }).find((field) => field.props("label") === "Move vehicles to");
      expect(target.props("items")).toEqual([{ title: "Golf Cart", value: 2 }]);
      await target.setValue(2);
      await clickNamed("Move and Delete");

      await waitFor(() => expect(vehicleTypeServices.removeVehicleType).toHaveBeenCalledWith(1, 2));
    });
  });

  describe("US-4.5: Signed-in admin user access only", () => {
    it("Signed-in admin user sees nav link", async () => {
      signIn();
      await mountAppAt("/");

      await waitFor(() => expect(navLabels()).toContain("Vehicle Types"));
    });

    it("Signed-in admin user clicks on nav link", async () => {
      signIn();
      await mountAppAt("/");

      const item = await waitFor(() => {
        const match = wrapper
          .findAllComponents({ name: "VListItem" })
          .find((component) => component.props("title") === "Vehicle Types");
        expect(match).toBeDefined();
        return match;
      });
      await item.trigger("click");
      await waitFor(() => expect(router.currentRoute.value.path).toBe("/vehicle-types"));
    });

    // UI/UX backlog #9: area admins open vehicle types (read-only) for their areas' instructions.
    it("Signed-in area admin sees the nav link and a read-only list", async () => {
      signIn([{ id: 3, role: "area_admin", areaId: 1, area: { id: 1, name: "Athletics" } }]);
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [bus] });
      await mountAppAt("/vehicle-types");

      await waitFor(() => expect(navLabels()).toContain("Vehicle Types"));
      await waitFor(() => expect(rowFor("Bus")).toBeTruthy());
      expect(namedButton("+ New Vehicle Type")).toBeUndefined();
      expect(rowFor("Bus").getAttribute("href")).toBe("/vehicle-types/1");
      await openType("Bus");
      expect(document.body.querySelector('[data-test="edit-vehicle-type"]')).toBeNull();
      expect(document.body.querySelector('[data-test="more-actions"]')).toBeNull();
    });

    it("Signed-in user without admin role does not see nav link", async () => {
      signIn([{ id: 2, role: "maintenance", areaId: null, area: null }]);
      await mountAppAt("/");

      await waitFor(() => expect(navLabels()).not.toContain("Vehicle Types"));
    });

    it("Un-signed-in user accesses vehicle types page", async () => {
      await mountAppAt("/vehicle-types");

      expect(router.currentRoute.value.path).toBe("/login");
    });

    it("Signed-in user without admin role accesses vehicle types page", async () => {
      signIn([{ id: 2, role: "maintenance", areaId: null, area: null }]);
      await mountAppAt("/vehicle-types");

      expect(router.currentRoute.value.path).toBe("/");
    });
  });
});

// Feature 22, on Feature 21's cards: types edit in the dialog, and the card says "Requires a CDL" instead of a column.
describe("Feature 22 — CDLs", () => {
  const cdlBox = () => field("VCheckbox", "Requires a CDL");

  describe("US-22.2 — Vehicle types have CDL", () => {
    it("Admin user sees CDL field on vehicle types create", async () => {
      signIn();
      await mountAppAt("/vehicle-types");

      await openNewVehicleType();

      expect((await cdlBox()).props("modelValue")).toBe(false);
    });

    it("Admin user creates vehicle type with CDL", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValueOnce({ data: [] }).mockResolvedValue({ data: [{ ...bus, requiresCDL: true }] });
      await mountAppAt("/vehicle-types");

      await openNewVehicleType();
      await (await textField("Name")).setValue("Bus");
      await (await selectField("Identifier")).setValue("VIN");
      await (await cdlBox()).setValue(true);
      await clickNamed("Create");

      await waitFor(() => expect(vehicleTypeServices.createVehicleType).toHaveBeenCalledTimes(1));
      expect(vehicleTypeServices.createVehicleType).toHaveBeenCalledWith({ name: "Bus", identifier: "VIN", requiresCDL: true });
    });

    it("Admin user sees CDL field on vehicle types edit", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [{ ...bus, requiresCDL: true }] });
      vehicleTypeServices.getVehicleTypeById.mockResolvedValue({ data: { ...bus, requiresCDL: true } });
      await mountAppAt("/vehicle-types");

      await openEdit("Bus");

      expect((await cdlBox()).props("modelValue")).toBe(true);
    });

    it("Admin user edits vehicle type to have CDL", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [{ ...bus, requiresCDL: false }] });
      vehicleTypeServices.getVehicleTypeById.mockResolvedValue({ data: { ...bus, requiresCDL: false } });
      vehicleTypeServices.updateVehicleType.mockResolvedValue({ status: 200, data: { ...bus, requiresCDL: true } });
      await mountAppAt("/vehicle-types");

      await openEdit("Bus");
      await (await cdlBox()).setValue(true);
      await clickNamed("Save");

      await waitFor(() => expect(vehicleTypeServices.updateVehicleType).toHaveBeenCalledTimes(1));
      expect(vehicleTypeServices.updateVehicleType).toHaveBeenCalledWith(1, { name: "Bus", identifier: "VIN", requiresCDL: true });
    });

    it("Admin user sees CDL column for vehicle types", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({
        data: [
          { ...bus, requiresCDL: true },
          { ...golfCart, requiresCDL: false },
        ],
      });
      await mountAppAt("/vehicle-types");

      await waitFor(() => expect(rows()).toHaveLength(2));
      expect(rowFor("Bus").querySelector('[data-test="type-cdl"]').textContent.trim()).toBe("Requires a CDL");
      expect(rowFor("Bus").getAttribute("aria-label")).toContain("requires a CDL");
      expect(rowFor("Golf Cart").querySelector('[data-test="type-cdl"]')).toBeNull();
    });

    it("A type that requires a CDL says so on its page", async () => {
      signIn();
      vehicleTypeServices.getVehicleTypes.mockResolvedValue({ data: [{ ...bus, requiresCDL: true }] });
      vehicleTypeServices.getVehicleTypeById.mockResolvedValue({ data: { ...bus, requiresCDL: true } });
      await mountAppAt("/vehicle-types");

      await openType("Bus");

      await waitFor(() => expect(document.body.textContent).toContain("Identified by VIN · 0 vehicles · Requires a CDL"));
    });
  });
});
