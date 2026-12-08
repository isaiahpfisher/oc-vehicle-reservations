/**
 * Feature 8 — Vehicle Request Management
 * Spec: features/feature-8-vehicle-requests.md
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import App from "../src/App.vue";
import router from "../src/router.js";
import areaServices from "../src/services/areaServices.js";
import destinationServices from "../src/services/destinationServices.js";
import driverServices from "../src/services/driverServices.js";
import requestServices from "../src/services/requestServices.js";
import placeServices from "../src/services/placeServices.js";
import noteServices from "../src/services/noteServices.js";
import { STATUSES, calendarTitle, toDateInput } from "../src/models/requests.js";
import { signInAs, vuetify } from "./testUtils.js";

vi.mock("../src/services/services.js", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));

vi.mock("../src/services/areaServices.js", () => ({
  default: { getAreas: vi.fn() },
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

vi.mock("../src/services/driverServices.js", () => ({
  default: { getSelectableDrivers: vi.fn() },
}));

vi.mock("../src/services/destinationServices.js", () => ({
  default: { getSelectableDestinations: vi.fn() },
}));

vi.mock("../src/services/placeServices.js", () => ({
  default: { searchAddresses: vi.fn(), getAddress: vi.fn() },
}));

// Feature 14 (US-14.2): the request page shows its notes thread.
vi.mock("../src/services/noteServices.js", () => ({
  default: { getNotes: vi.fn(), getNote: vi.fn(), createNote: vi.fn(), removeNote: vi.fn() },
}));

const requester = { userId: 2, email: "jane@oc.edu", firstName: "Jane", lastName: "Doe", roles: [], token: "t" };
const admin = { ...requester, userId: 9, firstName: "Ada", lastName: "Admin", roles: [{ id: 1, role: "admin", areaId: null }] };

const athletics = { id: 1, name: "Athletics" };
const music = { id: 2, name: "Music" };
const dana = { id: 1, firstName: "Dana", lastName: "Reyes" };
const sam = { id: 2, firstName: "Sam", lastName: "Okafor" };
const okc = { id: 1, name: "Paycom Center", city: "Oklahoma City", state: "OK", isSaved: true };
const tulsa = { id: 2, name: "BOK Center", city: "Tulsa", state: "OK", isSaved: true };
const van = { id: 5, universityId: "VAN-101", year: 2022, make: "Ford", model: "Transit", passengerCapacity: 8, vehicleType: { name: "Van" } };

const day = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return toDateInput(date);
};

const tripRequest = (overrides = {}) => ({
  id: 1,
  userId: requester.userId,
  areaId: athletics.id,
  purpose: "Away game",
  startAt: day(0),
  endAt: day(0),
  allDay: true,
  numberOfPeople: 9,
  estimatedMiles: 210,
  status: "pending",
  approverId: null,
  approvedAt: null,
  createdAt: new Date().toISOString(),
  area: athletics,
  user: { id: requester.userId, firstName: "Jane", lastName: "Doe", email: requester.email },
  approver: null,
  drivers: [dana],
  destinations: [tulsa],
  vehicles: [],
  ...overrides,
});

const farTrip = tripRequest({
  id: 2,
  purpose: "Spring retreat",
  startAt: day(400),
  endAt: day(401),
  status: "reserved",
  areaId: music.id,
  area: music,
  destinations: [okc],
  drivers: [sam],
});

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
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
      await new Promise((resolve) => setTimeout(resolve, 10));
      await flushPromises();
    }
  }
};

let wrapper;

const mountAppAt = async (path, user = requester) => {
  signInAs(user);
  await router.push(path);
  await router.isReady();
  wrapper = mount(App, { attachTo: document.body, global: { plugins: [vuetify, router] } });
  await settle();
  return wrapper;
};

const named = (text) =>
  [...document.body.querySelectorAll("button, a, .v-chip")].find((el) => el.textContent.trim() === text);

const click = async (text) => {
  const element = await waitFor(() => {
    const match = named(text);
    expect(match).toBeDefined();
    return match;
  });
  element.click();
  await settle();
};

const byTest = (id) => document.body.querySelector(`[data-test="${id}"]`);
const rowTexts = () => [...document.body.querySelectorAll(".v-data-table tbody tr")].map((row) => row.textContent);
const field = (label, name = "VTextField") =>
  wrapper.findAllComponents({ name }).find((component) => component.props("label") === label);
const stopNames = () =>
  [...document.body.querySelectorAll('[data-test="stop"] .route-title')].map((el) => el.textContent.replace(/\s+/g, " ").trim());

/** Fill every required field on the new request form except drivers and destinations. */
const fillBasics = async () => {
  field("Area", "VSelect").vm.$emit("update:modelValue", athletics.id);
  await field("Number of people").setValue("9");
  await field("Purpose", "VTextarea").setValue("Away game");
  await field("Start date").setValue("2030-12-18");
  await field("End date").setValue("2030-12-21");
  await settle();
};

const addSavedDestination = async (destination) => {
  const picker = wrapper
    .findAllComponents({ name: "VAutocomplete" })
    .find((component) => component.props("placeholder") === "Add a saved destination");
  picker.vm.$emit("update:modelValue", destination);
  await settle();
};

const selectDrivers = async (ids) => {
  field("Drivers", "VAutocomplete").vm.$emit("update:modelValue", ids);
  await settle();
};

// The request views are lazy-loaded routes; compile them once up front so no single test pays for it.
beforeAll(async () => {
  await Promise.all([import("../src/views/Request.vue"), import("../src/views/Admin/Requests.vue")]);
});

beforeEach(async () => {
  signInAs(null);
  // UI/UX backlog #50: the remembered list view would otherwise carry from one test to the next.
  localStorage.removeItem("view:myRequests");
  localStorage.removeItem("view:adminRequests");
  vi.resetAllMocks();
  areaServices.getAreas.mockResolvedValue({ data: [athletics, music] });
  driverServices.getSelectableDrivers.mockResolvedValue({ data: [dana, sam] });
  destinationServices.getSelectableDestinations.mockResolvedValue({ data: [okc, tulsa] });
  requestServices.getMyRequests.mockResolvedValue({ data: [] });
  requestServices.getRequests.mockResolvedValue({ data: [] });
  noteServices.getNotes.mockResolvedValue({ data: [] });
  await router.push("/login");
  await router.isReady();
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  document.body.innerHTML = "";
});

describe("Feature 8 — Vehicle Request Management", () => {
  describe("US-8.1 — Create vehicle request", () => {
    // UI/UX backlog #64: the request form explains its less obvious fields.
    it("explains Area, Number of people, and who can be a driver", async () => {
      await mountAppAt("/requests/new");
      await waitFor(() => expect(byTest("people")).not.toBeNull());

      expect(document.body.textContent).toContain("The department the trip is for. Its area admins approve the request.");
      expect(document.body.textContent).toContain("Everyone going, drivers included.");
      expect(document.body.textContent).toContain("Not listed? Only approved drivers with a current license appear.");
    });

    it("Authenticated user creates a request", async () => {
      const created = tripRequest({ id: 7, startAt: "2030-12-18", endAt: "2030-12-21" });
      requestServices.createRequest.mockResolvedValue({ status: 201, data: created });
      requestServices.getRequest.mockResolvedValue({ data: created });
      await mountAppAt("/");

      await click("+ New Request");
      await waitFor(() => expect(router.currentRoute.value.name).toBe("createRequest"));
      await fillBasics();
      await selectDrivers([dana.id]);
      await addSavedDestination(tulsa);
      await click("Submit request");

      await waitFor(() => expect(requestServices.createRequest).toHaveBeenCalledTimes(1));
      expect(requestServices.createRequest).toHaveBeenCalledWith({
        areaId: athletics.id,
        purpose: "Away game",
        numberOfPeople: 9,
        allDay: true,
        startAt: "2030-12-18",
        endAt: "2030-12-21",
        drivers: [dana.id],
        destinations: [{ id: tulsa.id }],
      });
      await waitFor(() => expect(router.currentRoute.value.params.requestId).toBe("7"));
    });

    it("User adds drivers to a new request", async () => {
      requestServices.createRequest.mockResolvedValue({ status: 201, data: tripRequest() });
      requestServices.getRequest.mockResolvedValue({ data: tripRequest() });
      await mountAppAt("/requests/new");

      await fillBasics();
      await selectDrivers([dana.id, sam.id]);
      await addSavedDestination(okc);

      const chips = [...byTest("drivers").querySelectorAll(".v-chip")].map((chip) => chip.textContent.trim());
      expect(chips).toEqual(["Dana Reyes", "Sam Okafor"]);

      await click("Submit request");
      await waitFor(() => expect(requestServices.createRequest).toHaveBeenCalledTimes(1));
      expect(requestServices.createRequest.mock.calls[0][0].drivers).toEqual([dana.id, sam.id]);
    });

    it("User adds destinations to a new request", async () => {
      requestServices.createRequest.mockResolvedValue({ status: 201, data: tripRequest() });
      requestServices.getRequest.mockResolvedValue({ data: tripRequest() });
      await mountAppAt("/requests/new");

      await fillBasics();
      await selectDrivers([dana.id]);
      await addSavedDestination(okc);
      await addSavedDestination(tulsa);
      await click("Custom address");
      await field("Place name").setValue("Grandma's House");
      await field("Street address").setValue("1 Main St");
      await field("City").setValue("Guthrie");
      await field("State").setValue("OK");
      byTest("add-custom-destination").click();
      await settle();

      await waitFor(() => expect(stopNames()).toEqual(["Paycom Center", "BOK Center", "Grandma's House New"]));

      await click("Submit request");
      await waitFor(() => expect(requestServices.createRequest).toHaveBeenCalledTimes(1));
      expect(requestServices.createRequest.mock.calls[0][0].destinations).toEqual([
        { id: okc.id },
        { id: tulsa.id },
        { name: "Grandma's House", addressLine1: "1 Main St", addressLine2: "", city: "Guthrie", state: "OK", zipCode: "" },
      ]);
    });

    // UI/UX backlog #6: typing a place that's already saved points to it, so it isn't added again.
    it("User is pointed to the saved destination at the address they type", async () => {
      const bok = { ...tulsa, addressLine1: "200 S Denver Ave", zipCode: "74103" };
      destinationServices.getSelectableDestinations.mockResolvedValue({ data: [okc, bok] });
      requestServices.createRequest.mockResolvedValue({ status: 201, data: tripRequest() });
      requestServices.getRequest.mockResolvedValue({ data: tripRequest() });
      await mountAppAt("/requests/new");

      await fillBasics();
      await selectDrivers([dana.id]);
      await click("Custom address");
      await field("Place name").setValue("Concert");
      expect(byTest("destination-suggestions")).toBeNull();
      await field("Street address").setValue("200 s. denver ave");
      await field("City").setValue("tulsa");
      await settle();

      await waitFor(() => expect(byTest("destination-suggestions")?.textContent).toContain("BOK Center"));
      byTest("use-saved-destination").click();
      await settle();

      await waitFor(() => expect(stopNames()).toEqual(["BOK Center"]));
      await click("Submit request");
      await waitFor(() => expect(requestServices.createRequest).toHaveBeenCalledTimes(1));
      expect(requestServices.createRequest.mock.calls[0][0].destinations).toEqual([{ id: bok.id }]);
    });

    it("User searches for a custom address", async () => {
      requestServices.createRequest.mockResolvedValue({ status: 201, data: tripRequest() });
      requestServices.getRequest.mockResolvedValue({ data: tripRequest() });
      const suggestion = { placeId: "place-1", name: "202 E Oklahoma Ave", description: "Guthrie, OK, USA" };
      placeServices.searchAddresses.mockResolvedValue({ data: [suggestion] });
      placeServices.getAddress.mockResolvedValue({
        data: { addressLine1: "202 East Oklahoma Avenue", addressLine2: "", city: "Guthrie", state: "OK", zipCode: "73044" },
      });
      await mountAppAt("/requests/new");
      await fillBasics();
      await selectDrivers([dana.id]);
      await click("Custom address");
      const search = await waitFor(() => {
        const match = field("Search for an address", "VAutocomplete");
        expect(match).toBeDefined();
        return match;
      });

      // Too short to search; then one search after typing pauses, not one per keystroke.
      search.vm.$emit("update:search", "20");
      search.vm.$emit("update:search", "202 E");
      search.vm.$emit("update:search", "202 E Okla");
      await waitFor(() => expect(placeServices.searchAddresses).toHaveBeenCalledTimes(1));
      const [input, sessionToken] = placeServices.searchAddresses.mock.calls[0];
      expect(input).toBe("202 E Okla");

      search.vm.$emit("update:modelValue", suggestion);
      await waitFor(() => expect(field("City").props("modelValue")).toBe("Guthrie"));
      // Same session token for the lookup, so Google bills one session.
      expect(placeServices.getAddress).toHaveBeenCalledWith("place-1", sessionToken);
      expect(field("Place name").props("modelValue")).toBe("202 E Oklahoma Ave");
      expect(field("Street address").props("modelValue")).toBe("202 East Oklahoma Avenue");

      // The filled fields stay editable.
      await field("Place name").setValue("First Baptist Church");
      byTest("add-custom-destination").click();
      await settle();
      await click("Submit request");
      await waitFor(() => expect(requestServices.createRequest).toHaveBeenCalledTimes(1));
      expect(requestServices.createRequest.mock.calls[0][0].destinations).toEqual([
        { name: "First Baptist Church", addressLine1: "202 East Oklahoma Avenue", addressLine2: "", city: "Guthrie", state: "OK", zipCode: "73044" },
      ]);
    });

    it("User adds more than ten destinations", async () => {
      await mountAppAt("/requests/new");

      for (let i = 0; i < 10; i += 1) {
        await addSavedDestination(i % 2 ? okc : tulsa);
      }

      expect(stopNames()).toHaveLength(10);
      expect(byTest("stops-full").textContent).toContain("up to 10 stops");
      expect(named("Custom address").disabled).toBe(true);
      const picker = wrapper
        .findAllComponents({ name: "VAutocomplete" })
        .find((component) => component.props("placeholder") === "Add a saved destination");
      expect(picker.props("disabled")).toBe(true);
    });

    it("User reorders destinations on a new request", async () => {
      requestServices.createRequest.mockResolvedValue({ status: 201, data: tripRequest() });
      requestServices.getRequest.mockResolvedValue({ data: tripRequest() });
      await mountAppAt("/requests/new");

      await fillBasics();
      await selectDrivers([dana.id]);
      await addSavedDestination(okc);
      await addSavedDestination(tulsa);
      document.body.querySelector('[aria-label="Move Paycom Center down"]').click();
      await settle();

      expect(stopNames()).toEqual(["BOK Center", "Paycom Center"]);

      await click("Submit request");
      await waitFor(() => expect(requestServices.createRequest).toHaveBeenCalledTimes(1));
      expect(requestServices.createRequest.mock.calls[0][0].destinations).toEqual([{ id: tulsa.id }, { id: okc.id }]);
    });

    it("Vehicle assignment is hidden during creation", async () => {
      await mountAppAt("/requests/new", admin);

      await waitFor(() => expect(document.body.textContent).toContain("New Request"));
      expect(byTest("vehicles")).toBeNull();
      expect(byTest("review")).toBeNull();
    });

    it("lists approved drivers and saved destinations in their dropdowns", async () => {
      await mountAppAt("/requests/new");
      const menuItems = () => [...document.body.querySelectorAll(".v-overlay--active .v-list-item")].map((el) => el.textContent);
      const openMenu = async (component) => {
        await component.find(".v-field").trigger("mousedown");
        await settle();
      };

      await openMenu(field("Drivers", "VAutocomplete"));
      await waitFor(() => expect(menuItems()).toHaveLength(2));
      expect(menuItems()[0]).toContain("Dana Reyes");
      expect(menuItems()[1]).toContain("Sam Okafor");

      await openMenu(
        wrapper.findAllComponents({ name: "VAutocomplete" }).find((c) => c.props("placeholder") === "Add a saved destination"),
      );
      await waitFor(() => expect(menuItems().join()).toContain("Paycom Center"));
      expect(menuItems().join()).toContain("Oklahoma City, OK");
    });

    it("blocks submitting a request with missing required fields", async () => {
      await mountAppAt("/requests/new");

      await click("Submit request");

      expect(requestServices.createRequest).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Required field.");
      expect(document.body.textContent).toContain("Add at least one driver.");
      expect(byTest("destinations-error").textContent).toContain("Add at least one destination.");
    });

    it("shows the API error when saving fails", async () => {
      requestServices.createRequest.mockRejectedValue({ response: { data: { message: "Dana Reyes's license has expired." } } });
      await mountAppAt("/requests/new");

      await fillBasics();
      await selectDrivers([dana.id]);
      await addSavedDestination(okc);
      await click("Submit request");

      await waitFor(() => expect(document.body.querySelector(".v-alert").textContent).toContain("license has expired"));
    });
  });

  describe("US-8.2 — View list of my vehicle requests", () => {
    it("User views requests as a table", async () => {
      requestServices.getMyRequests.mockResolvedValue({ data: [tripRequest(), farTrip] });
      await mountAppAt("/");
      await click("Table");

      await waitFor(() => expect(rowTexts()).toHaveLength(2));
      expect(document.body.textContent).toContain("My Requests");
      expect(rowTexts().join()).toContain("Away game");
      expect(rowTexts().join()).toContain("BOK Center");
    });

    it("User views requests as a weekly calendar", async () => {
      requestServices.getMyRequests.mockResolvedValue({ data: [tripRequest(), farTrip] });
      await mountAppAt("/");

      await click("Week");

      const calendar = await waitFor(() => {
        const element = document.body.querySelector(".v-calendar");
        expect(element).not.toBeNull();
        return element;
      });
      // UI/UX backlog #44: events are named like the trip's page, not by the purpose text.
      await waitFor(() => expect(calendar.textContent).toContain("Trip to BOK Center"));
      expect(calendar.textContent).not.toContain("Trip to Paycom Center");
      // The title spans the week, within a month and across months or years.
      expect(calendarTitle("2026-10-30", "week")).toMatch(/^Oct 25\s–\s31, 2026$/);
      expect(calendarTitle("2026-10-01", "week")).toMatch(/^Sep 27\s–\sOct 3, 2026$/);
      expect(calendarTitle("2026-12-30", "week")).toMatch(/^Dec 27, 2026\s–\sJan 2, 2027$/);
    });

    it("User views requests as a monthly calendar", async () => {
      requestServices.getMyRequests.mockResolvedValue({ data: [tripRequest(), farTrip] });
      await mountAppAt("/");

      // UI/UX backlog #50: the table is the default now; the month calendar is one click away.
      await waitFor(() => expect(named("Table").classList).toContain("v-btn--active"));
      await click("Month");

      // UI/UX backlog #44: events are named like the trip's page, not by the purpose text.
      await waitFor(() => expect(document.body.querySelector(".v-calendar")?.textContent).toContain("Trip to BOK Center"));
      expect(document.body.querySelector(".v-calendar").textContent).not.toContain("Trip to Paycom Center");

      // A key names every status's event color, matching the colors the events use.
      const key = [...document.body.querySelectorAll('[aria-label="Status key"] li')];
      expect(key.map((item) => item.textContent.trim())).toEqual(Object.values(STATUSES).map(({ label }) => label));
      // Feature 24: the key shows each status's calendar stripe color; events use the matching tint.
      Object.values(STATUSES).forEach(({ calendarColor }, index) =>
        expect(key[index].querySelector("span").classList).toContain(`bg-${calendarColor}-edge`),
      );
      const event = document.body.querySelector(".v-calendar .calendar-event");
      expect(event.parentElement.classList).toContain(`bg-${STATUSES.pending.calendarColor}`);
    });

    // UI/UX backlog #50: the view you pick is remembered next time.
    it("Remembers the chosen view", async () => {
      requestServices.getMyRequests.mockResolvedValue({ data: [tripRequest()] });
      await mountAppAt("/");
      await click("Week");
      wrapper.unmount();
      document.body.innerHTML = "";

      await mountAppAt("/");
      await waitFor(() => expect(named("Week").classList).toContain("v-btn--active"));
    });

    // UI/UX backlog #49: upcoming trips first (soonest at the top), then past ones; the calendar hides cancelled
    // and denied trips unless the status filter asks for them.
    it("Lists upcoming trips first and keeps cancelled trips off the calendar", async () => {
      const past = tripRequest({ id: 3, purpose: "Last month", startAt: day(-30), endAt: day(-29), status: "returned" });
      const soon = tripRequest({ id: 4, purpose: "Next week", startAt: day(7), endAt: day(7) });
      const later = tripRequest({ id: 5, purpose: "Next month", startAt: day(30), endAt: day(30) });
      const dropped = tripRequest({ id: 6, purpose: "Called off", startAt: day(0), endAt: day(0), status: "cancelled" });
      requestServices.getMyRequests.mockResolvedValue({ data: [past, later, soon, dropped] });
      await mountAppAt("/");

      await waitFor(() => expect(rowTexts()).toHaveLength(4));
      const order = ["Next week", "Next month", "Last month"].map((name) => rowTexts().findIndex((row) => row.includes(name)));
      expect(order).toEqual([...order].sort((a, b) => a - b));

      await click("Month");
      await waitFor(() => expect(document.body.querySelector('[data-test="calendar-hidden"]')?.textContent).toContain("1 cancelled or denied trip is hidden"));
      expect(document.body.querySelector(".v-calendar").textContent).not.toContain("Called off");
    });

    it("User searches and filters requests", async () => {
      requestServices.getMyRequests.mockResolvedValue({ data: [tripRequest(), farTrip] });
      await mountAppAt("/");
      await click("Table");
      await waitFor(() => expect(rowTexts()).toHaveLength(2));

      const search = wrapper
        .findAllComponents({ name: "VTextField" })
        .find((component) => component.props("placeholder")?.startsWith("Search"));
      await search.setValue("tulsa");
      await settle();
      expect(rowTexts()).toHaveLength(1);
      expect(rowTexts()[0]).toContain("Away game");

      await search.setValue("");
      field("Status", "VSelect").vm.$emit("update:modelValue", ["reserved"]);
      await settle();
      expect(rowTexts()).toHaveLength(1);
      expect(rowTexts()[0]).toContain("Spring retreat");
    });

    it("shows the empty state when the user has no requests", async () => {
      await mountAppAt("/");

      await waitFor(() => expect(document.body.textContent).toContain("You have not submitted any requests."));
    });

    it("shows an error alert when requests fail to load", async () => {
      requestServices.getMyRequests.mockRejectedValue({ response: { data: { message: "Server down." } } });
      await mountAppAt("/");

      await waitFor(() => expect(document.body.querySelector(".v-alert")?.textContent).toContain("Server down."));
    });
  });

  describe("US-8.3 — View my single vehicle request", () => {
    it("User views the details of their own request", async () => {
      requestServices.getMyRequests.mockResolvedValue({ data: [tripRequest()] });
      requestServices.getRequest.mockResolvedValue({ data: tripRequest() });
      await mountAppAt("/");
      await click("Table");
      await waitFor(() => expect(rowTexts()).toHaveLength(1));

      document.body.querySelector(".v-data-table tbody tr").click();
      await settle();

      await waitFor(() => expect(router.currentRoute.value.name).toBe("request"));
      expect(requestServices.getRequest).toHaveBeenCalledWith("1");
      await waitFor(() => expect(stopNames()).toEqual(["BOK Center"]));
      expect(document.body.querySelector('[data-test="purpose"] textarea').value).toBe("Away game");
      expect(document.body.querySelector(".detail-header h2").textContent).toBe("Trip to BOK Center");
      // The request number stays in the URL only.
      expect(document.body.textContent).not.toContain("#1");
      expect(document.body.textContent).toContain("Submitted by");
      expect(byTest("drivers").textContent).toContain("Dana Reyes");
      expect(byTest("review")).toBeNull();
      // Feature 14 (US-14.2): the request's notes appear on the page.
      expect(byTest("request-notes").textContent).toContain("No notes yet.");
      expect(noteServices.getNotes).toHaveBeenCalledWith("vehicleRequestId", 1);
    });

    it("locks the form once the request is no longer pending", async () => {
      requestServices.getRequest.mockResolvedValue({
        data: tripRequest({ status: "reserved", destinations: [tulsa, okc] }),
      });
      await mountAppAt("/requests/1");

      await waitFor(() => expect(byTest("locked")).not.toBeNull());
      expect(document.body.querySelector('[data-test^="save-"]')).toBeNull();
      expect(byTest("cancel-request")).not.toBeNull();
      expect(document.body.querySelector(".detail-header h2").textContent).toBe("Trip to BOK Center +1 more");
      expect(byTest("trip-purpose").textContent).toBe("Away game");
    });

    // UI/UX backlog #66: the trip page shows its area's logo.
    it("shows the area's logo on the trip page", async () => {
      requestServices.getRequest.mockResolvedValue({
        data: tripRequest({ area: { ...athletics, logo: "https://example.com/athletics.png" } }),
      });
      await mountAppAt("/requests/1");

      await waitFor(() => expect(byTest("area-logo")).not.toBeNull());
      expect(byTest("area-logo").querySelector("img")?.getAttribute("src")).toBe("https://example.com/athletics.png");
    });

  });

  describe("US-8.4 — List vehicle requests for admins", () => {
    it("Admin sees all requests", async () => {
      requestServices.getRequests.mockResolvedValue({ data: [tripRequest(), farTrip] });
      await mountAppAt("/requests", admin);
      await click("Table");

      await waitFor(() => expect(rowTexts()).toHaveLength(2));
      expect(document.body.textContent).toContain("Requests");
      expect(rowTexts().join()).toContain("Athletics");
      expect(rowTexts().join()).toContain("Music");
      expect(rowTexts().join()).toContain("Jane Doe");
      // My Requests is pinned above the Sidebar profile.
      const navLabels = [
        ...document.body.querySelectorAll('[aria-label="Main navigation"] a, [aria-label="Pinned navigation"] a'),
      ].map((link) => link.textContent.trim());
      expect(navLabels).toEqual(expect.arrayContaining(["My Requests", "Requests"]));
      for (const view of ["Table", "Week", "Month"]) {
        expect(named(view)).toBeDefined();
      }
    });

    it("keeps requesters out of the admin requests view", async () => {
      await mountAppAt("/requests");

      await waitFor(() => expect(router.currentRoute.value.name).toBe("home"));
      expect(requestServices.getRequests).not.toHaveBeenCalled();
    });

    it("shows the admin empty state", async () => {
      await mountAppAt("/requests", admin);

      await waitFor(() => expect(document.body.textContent).toContain("No requests yet"));
    });
  });

  describe("US-8.5 — Search and filter vehicle requests", () => {
    // The Areas page links an area's "awaiting approval" count here as `?area=<id>&status=pending`.
    it("starts filtered from an area's link, with the Filters panel closed", async () => {
      requestServices.getRequests.mockResolvedValue({
        data: [tripRequest(), tripRequest({ id: 2, status: "reserved" }), { ...farTrip, id: 3, status: "pending" }],
      });
      await mountAppAt(`/requests?area=${athletics.id}&status=pending`, admin);
      await click("Table");

      await waitFor(() => expect(rowTexts()).toHaveLength(1));
      expect(byTest("toggle-filters").getAttribute("aria-expanded")).toBe("false");
      expect(byTest("toggle-filters").textContent).toContain("1");
    });

    it("Admin searches and filters requests", async () => {
      requestServices.getRequests.mockResolvedValue({ data: [tripRequest(), farTrip] });
      await mountAppAt("/requests", admin);
      await click("Table");
      await waitFor(() => expect(rowTexts()).toHaveLength(2));

      byTest("toggle-filters").click();
      await settle();
      field("Driver", "VAutocomplete").vm.$emit("update:modelValue", sam.id);
      await settle();

      expect(rowTexts()).toHaveLength(1);
      expect(rowTexts()[0]).toContain("Spring retreat");

      field("Driver", "VAutocomplete").vm.$emit("update:modelValue", null);
      field("Area", "VAutocomplete").vm.$emit("update:modelValue", athletics.id);
      await settle();
      expect(rowTexts()).toHaveLength(1);
      expect(rowTexts()[0]).toContain("Away game");
    });

    it("Admin filters to requests awaiting their action", async () => {
      const awaiting = tripRequest({ id: 3, purpose: "Choir tour", status: "awaiting_vehicle" });
      const cancelled = tripRequest({ id: 4, purpose: "Old trip", status: "cancelled" });
      requestServices.getRequests.mockResolvedValue({ data: [tripRequest(), awaiting, cancelled, farTrip] });
      await mountAppAt("/requests", admin);
      await click("Table");
      await waitFor(() => expect(rowTexts()).toHaveLength(4));

      byTest("needs-action").click();
      await settle();

      const rows = rowTexts().join();
      expect(rowTexts()).toHaveLength(2);
      expect(rows).toContain("Away game");
      expect(rows).toContain("Choir tour");
    });
  });

  describe("US-8.6 — Admin views single vehicle request", () => {
    it("Admin views the details of a request", async () => {
      requestServices.getRequests.mockResolvedValue({ data: [tripRequest()] });
      requestServices.getRequest.mockResolvedValue({ data: tripRequest() });
      await mountAppAt("/requests", admin);
      await click("Table");
      await waitFor(() => expect(rowTexts()).toHaveLength(1));

      document.body.querySelector(".v-data-table tbody tr").click();
      await settle();

      await waitFor(() => expect(byTest("review")).not.toBeNull());
      expect(document.body.textContent).toContain("Submitted by Jane Doe");
      expect(byTest("vehicles")).not.toBeNull();
      expect(document.body.querySelector(".v-breadcrumbs").textContent).toContain("Requests");
    });
  });

  describe("US-8.7 — Admin edits vehicle request", () => {
    it("Admin changes a request's status", async () => {
      requestServices.getRequest.mockResolvedValue({ data: tripRequest() });
      requestServices.updateRequest.mockResolvedValue({
        data: tripRequest({ status: "awaiting_vehicle", approvedAt: new Date().toISOString(), approver: admin }),
      });
      await mountAppAt("/requests/1", admin);

      await click("Approve");

      expect(requestServices.updateRequest).toHaveBeenCalledWith(1, { status: "awaiting_vehicle" });
      await waitFor(() => expect(document.body.textContent).toContain("Awaiting vehicle"));
      expect(named("Approve")).toBeUndefined();
    });

    // UI/UX backlog #11: the any-status picker hides behind "Override status" and asks before saving.
    it("Admin overrides a request's status only after opening the override and confirming", async () => {
      requestServices.getRequest.mockResolvedValue({ data: tripRequest() });
      requestServices.updateRequest.mockResolvedValue({ data: tripRequest({ status: "returned" }) });
      await mountAppAt("/requests/1", admin);

      await waitFor(() => expect(byTest("review")).not.toBeNull());
      expect(byTest("status")).toBeNull();
      // Feature 24 (US-24.1): "Override status" moved into the review row's ⋮ menu.
      byTest("more-actions").click();
      await settle();
      (await waitFor(() => {
        expect(byTest("override-status")).not.toBeNull();
        return byTest("override-status");
      })).click();
      await settle();
      field("Status", "VSelect").vm.$emit("update:modelValue", "returned");
      await settle();

      expect(requestServices.updateRequest).not.toHaveBeenCalled();
      expect(document.body.textContent).toContain("Change this request from Pending to Returned?");
      await click("Change Status");

      expect(requestServices.updateRequest).toHaveBeenCalledWith(1, { status: "returned" });
      await waitFor(() => expect(byTest("status")).toBeNull());
    });

    it("opens a request whose stops are missing so they can be added back", async () => {
      requestServices.getRequest.mockResolvedValue({ data: tripRequest({ destinations: [] }) });
      await mountAppAt("/requests/1", admin);

      await waitFor(() => expect(document.body.querySelector("h2")?.textContent).toContain("Trip with no destinations"));
    });

    it("warns admins that editing an approved request resets it to pending", async () => {
      requestServices.getRequest.mockResolvedValue({
        data: tripRequest({ status: "awaiting_vehicle", approvedAt: new Date().toISOString() }),
      });
      await mountAppAt("/requests/1", admin);
      await waitFor(() => expect(field("Number of people")).toBeDefined());

      await field("Number of people").setValue("14");
      await settle();

      expect(document.body.textContent).toContain("send this request back to pending");
    });
  });

  describe("US-8.8 — Assign vehicles to requests", () => {
    it("Admin assigns vehicles to a request", async () => {
      requestServices.getRequest.mockResolvedValue({ data: tripRequest({ status: "awaiting_vehicle" }) });
      requestServices.getVehicleOptions.mockResolvedValue({
        // Feature 18 (US-18.6): options carry status, problems, and the next service.
        data: [{ vehicle: van, conflictingRequestIds: [], status: "available", problems: [], nextService: {} }],
      });
      requestServices.updateRequest.mockResolvedValue({ data: tripRequest({ status: "reserved", vehicles: [van] }) });
      await mountAppAt("/requests/1", admin);

      await waitFor(() => expect(byTest("assign-vehicles")).not.toBeNull());
      byTest("assign-vehicles").click();
      await settle();
      const option = await waitFor(() => {
        const element = byTest("vehicle-option");
        expect(element).not.toBeNull();
        return element;
      });
      option.click();
      await settle();

      // 8 seats for 9 people: flagged but still saveable (FR-004).
      expect(byTest("capacity-warning").textContent).toContain("8 seats selected for 9 people");
      byTest("save-vehicles").click();
      await settle();

      expect(requestServices.updateRequest).toHaveBeenCalledWith(1, { vehicles: [van.id] });
      await waitFor(() => expect(byTest("vehicles").textContent).toContain("2022 Ford Transit"));
      expect(document.body.textContent).toContain("Reserved");
      expect(byTest("vehicles").querySelector('[data-test="capacity-warning"]')).not.toBeNull();
      // Feature 14 (US-14.6): once a vehicle is assigned, the trip links to a new issue report for it.
      expect(byTest("report-issue").getAttribute("href")).toBe("/issue-reports/new?vehicleRequestId=1&vehicleId=5");
    });

    // A trip with several vehicles asks which one, then opens the form with the trip and that vehicle filled in.
    it("Report an issue on a trip with several vehicles asks which vehicle", async () => {
      const bus = { ...van, id: 8, universityId: "BUS-1", year: 2019, make: "Blue Bird", model: "Vision", vehicleType: { name: "Bus" } };
      requestServices.getRequest.mockResolvedValue({ data: tripRequest({ status: "reserved", vehicles: [van, bus] }) });
      await mountAppAt("/requests/1", admin);

      const button = await waitFor(() => {
        expect(byTest("report-issue")).not.toBeNull();
        return byTest("report-issue");
      });
      expect(button.getAttribute("href")).toBeNull();
      button.click();
      await settle();

      const menu = await waitFor(() => {
        expect(byTest("report-issue-vehicles")).not.toBeNull();
        return byTest("report-issue-vehicles");
      });
      expect(menu.textContent).toContain("Which vehicle?");
      expect(byTest("report-issue-5").getAttribute("href")).toBe("/issue-reports/new?vehicleRequestId=1&vehicleId=5");
      expect(byTest("report-issue-8").getAttribute("href")).toBe("/issue-reports/new?vehicleRequestId=1&vehicleId=8");
      expect(byTest("report-issue-8").textContent).toContain("BUS-1");
    });

    it("hides reserved vehicles until the admin clears that filter", async () => {
      requestServices.getRequest.mockResolvedValue({ data: tripRequest() });
      requestServices.getVehicleOptions.mockResolvedValue({
        data: [
          // Feature 18 (US-18.6): a booked vehicle comes back with a blocking `booked` problem.
          {
            vehicle: van,
            conflictingRequestIds: [4],
            status: "available",
            problems: [{ type: "booked", blocking: true, message: "Booked for another trip at the same time." }],
            nextService: {},
          },
          {
            vehicle: { ...van, id: 6, universityId: "BUS-1", vehicleType: { name: "Bus" } },
            conflictingRequestIds: [],
            status: "available",
            problems: [],
            nextService: {},
          },
        ],
      });
      await mountAppAt("/requests/1", admin);

      await waitFor(() => expect(byTest("assign-vehicles")).not.toBeNull());
      byTest("assign-vehicles").click();
      await settle();

      await waitFor(() => expect(document.body.textContent).toContain("1 hidden by filters"));
      expect(document.body.querySelectorAll('[data-test="vehicle-option"]')).toHaveLength(1);

      await click("Available on these dates");
      await waitFor(() => expect(document.body.querySelectorAll('[data-test="vehicle-option"]')).toHaveLength(2));
      // Feature 18 (US-18.6): the chip reads "Booked" and the row is disabled with the reason.
      expect(document.body.textContent).toContain("Booked for another trip at the same time.");
      expect(document.body.textContent).not.toContain("#4");
      // Feature 22 adds a "Does not require CDL" filter. These vehicles don't require one.
      expect(document.body.textContent).not.toContain("Requires a CDL");
    });
  });

  describe("US-8.9 — View estimated mileage of trip", () => {
    it("Estimated mileage is added when a request is created", async () => {
      requestServices.getRequest.mockResolvedValue({ data: tripRequest({ estimatedMiles: 1210 }) });
      await mountAppAt("/requests/1");

      await waitFor(() => expect(byTest("estimated-miles")?.textContent).toContain("1,210 mi"));
    });

    it("Estimated mileage updates when destinations change", async () => {
      requestServices.getRequest.mockResolvedValue({ data: tripRequest() });
      requestServices.updateRequest.mockResolvedValue({ data: tripRequest({ destinations: [okc, tulsa], estimatedMiles: 230 }) });
      await mountAppAt("/requests/1");
      await waitFor(() => expect(byTest("estimated-miles")?.textContent).toContain("210 mi"));

      await addSavedDestination(okc);
      byTest("save-stops").click();
      await settle();

      expect(requestServices.updateRequest.mock.calls[0][1].destinations).toEqual([{ id: tulsa.id }, { id: okc.id }]);
      await waitFor(() => expect(byTest("estimated-miles").textContent).toContain("230 mi"));
    });

    it("shows unknown mileage when the trip couldn't be estimated", async () => {
      requestServices.getRequest.mockResolvedValue({ data: tripRequest({ estimatedMiles: null }) });
      await mountAppAt("/requests/1");

      await waitFor(() => expect(byTest("estimated-miles")?.textContent).toContain("Unknown"));
      expect(document.body.textContent).toContain("mileage couldn't be estimated");
    });
  });
});

describe("Feature 22 — CDLs", () => {
  const cdlBus = {
    ...van,
    id: 8,
    universityId: "BUS-1",
    vehicleType: { id: 2, name: "Bus", requiresCDL: true },
  };
  const plainVan = {
    ...van,
    id: 6,
    universityId: "VAN-2",
    vehicleType: { id: 1, name: "Van", requiresCDL: false },
  };
  const option = (vehicle) => ({
    vehicle,
    conflictingRequestIds: [],
    status: "available",
    problems: [],
    nextService: {},
  });

  const openAssign = async (drivers) => {
    requestServices.getRequest.mockResolvedValue({
      data: tripRequest({ status: "awaiting_vehicle", drivers }),
    });
    requestServices.getVehicleOptions.mockResolvedValue({ data: [option(cdlBus), option(plainVan)] });
    await mountAppAt("/requests/1", admin);
    await waitFor(() => expect(byTest("assign-vehicles")).not.toBeNull());
    byTest("assign-vehicles").click();
    await settle();
    await waitFor(() => expect(document.body.querySelectorAll('[data-test="vehicle-option"]').length).toBeGreaterThan(0));
  };

  const cdlLines = () =>
    [...document.body.querySelectorAll('[data-test="problem-line"]')].filter((line) => line.textContent.includes("Requires a CDL"));

  describe("US-22.3 — Vehicle requests show what drivers have a CDL", () => {
    it("Vehicle requests show what drivers have a CDL", async () => {
      driverServices.getSelectableDrivers.mockResolvedValue({
        data: [
          { ...dana, hasCDL: true },
          { ...sam, hasCDL: false },
        ],
      });
      await mountAppAt("/requests/new");

      await field("Drivers", "VAutocomplete").find(".v-field").trigger("mousedown");
      await settle();

      await waitFor(() => {
        const options = [...document.body.querySelectorAll(".v-overlay--active .v-list-item")].map((el) =>
          el.textContent.replace(/\s+/g, " ").trim(),
        );
        expect(options[0]).toContain("Dana Reyes (CDL)");
        expect(options[1]).toContain("Sam Okafor");
        expect(options[1]).not.toContain("(CDL)");
      });
    });
  });

  describe("US-22.4 — Show a warning for many passengers and no driver has a CDL", () => {
    it("Show a warning for many passengers and no driver has a CDL", async () => {
      driverServices.getSelectableDrivers.mockResolvedValue({
        data: [
          { ...dana, hasCDL: false },
          { ...sam, hasCDL: true },
        ],
      });
      const created = tripRequest({ id: 7, numberOfPeople: 20 });
      requestServices.createRequest.mockResolvedValue({ status: 201, data: created });
      requestServices.getRequest.mockResolvedValue({ data: created });
      await mountAppAt("/requests/new");

      await fillBasics();
      await field("Number of people").setValue("20");
      await selectDrivers([dana.id]);
      await settle();

      expect(byTest("cdl-passenger-warning").textContent).toContain("If you want a bus, select a driver with a CDL.");

      await addSavedDestination(tulsa);
      await click("Submit request");
      await waitFor(() => expect(requestServices.createRequest).toHaveBeenCalledTimes(1));
      expect(requestServices.createRequest.mock.calls[0][0].numberOfPeople).toBe(20);
      expect(requestServices.createRequest.mock.calls[0][0].drivers).toEqual([dana.id]);
    });
  });

  describe("US-22.5 — List vehicles that the selected drivers are permitted to drive on vehicle request", () => {
    it("Warnings on vehicles that require a CDL for drivers without a CDL", async () => {
      await openAssign([{ ...dana, hasCDL: false }]);

      // Feature 21: shown like every other vehicle problem, a warning line plus a chip.
      const warned = cdlLines();
      expect(warned).toHaveLength(1);
      const bus = warned[0].closest('[data-test="vehicle-option"]');
      expect(bus.getAttribute("data-vehicle")).toBe("BUS-1");
      expect(warned[0].textContent).toContain("Requires a CDL. No selected driver has a CDL.");
      expect(warned[0].classList.contains("text-warning")).toBe(true);
      expect(bus.textContent).toContain("Needs a CDL");
    });

    it("No warnings on vehicles that require a CDL for drivers with a CDL", async () => {
      await openAssign([{ ...dana, hasCDL: true }]);

      expect(cdlLines()).toHaveLength(0);
      expect(document.body.textContent).not.toContain("Needs a CDL");
      expect(document.body.querySelector('[data-vehicle="BUS-1"]')).not.toBeNull();
    });

    it("Filter on assign vehicle for has CDL", async () => {
      await openAssign([{ ...dana, hasCDL: false }]);

      expect(document.body.textContent).toContain("Does not require CDL");
      expect(document.body.querySelectorAll('[data-test="vehicle-option"]')).toHaveLength(2);

      await click("Does not require CDL");

      await waitFor(() => expect(document.body.querySelectorAll('[data-test="vehicle-option"]')).toHaveLength(1));
      expect(document.body.querySelector('[data-test="vehicle-option"]').getAttribute("data-vehicle")).toBe("VAN-2");
    });
  });
});

describe("Feature 24 — Demo Feedback", () => {
  const areaAdmin = {
    ...requester,
    userId: 8,
    firstName: "Avery",
    lastName: "Area",
    roles: [{ id: 2, role: "area_admin", areaId: athletics.id, area: athletics }],
  };
  const follows = (first, second) => !!(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
  const cardTitled = (title) =>
    [...document.body.querySelectorAll(".v-card")].find((card) => card.querySelector(".v-card-title")?.textContent.trim() === title);

  describe("US-24.1 — See the next review step first", () => {
    it("Review sits above the trip details", async () => {
      requestServices.getRequest.mockResolvedValue({ data: tripRequest() });
      await mountAppAt("/requests/1", areaAdmin);

      const review = await waitFor(() => {
        expect(byTest("review")).not.toBeNull();
        return byTest("review");
      });
      const header = document.body.querySelector(".detail-header");
      const tripDetails = cardTitled("Trip details");
      expect(follows(header, review)).toBe(true);
      expect(follows(review, tripDetails)).toBe(true);
      expect(follows(byTest("approve"), tripDetails)).toBe(true);
      expect(follows(named("Deny"), tripDetails)).toBe(true);
    });
  });

  describe("US-24.2 — Start a request in my usual area", () => {
    it("New request starts in the default area", async () => {
      await mountAppAt("/requests/new", { ...requester, defaultAreaId: athletics.id });

      await waitFor(() => expect(field("Area", "VSelect").props("modelValue")).toBe(athletics.id));
      expect(field("Area", "VSelect").props("items").map((area) => area.id ?? area.value)).toEqual([athletics.id, music.id]);

      // Leaving the untouched form doesn't ask to discard it.
      await router.push("/");
      await settle();
      expect(document.body.textContent).not.toContain("Discard changes?");
      await waitFor(() => expect(router.currentRoute.value.path).toBe("/"));

      // Another area can still be picked.
      wrapper.unmount();
      await mountAppAt("/requests/new", { ...requester, defaultAreaId: athletics.id });
      await waitFor(() => expect(field("Area", "VSelect").props("modelValue")).toBe(athletics.id));
      field("Area", "VSelect").vm.$emit("update:modelValue", music.id);
      await settle();
      expect(field("Area", "VSelect").props("modelValue")).toBe(music.id);
    });
  });

  describe("US-24.4 — Mark my trip returned", () => {
    it("Mark returned, then report an issue", async () => {
      const started = tripRequest({ status: "reserved", startAt: day(-1), endAt: day(-1), vehicles: [van] });
      requestServices.getRequest.mockResolvedValue({ data: started });
      requestServices.updateRequest.mockResolvedValue({ data: { ...started, status: "returned" } });
      await mountAppAt("/requests/1");

      const button = await waitFor(() => {
        expect(byTest("mark-returned")).not.toBeNull();
        return byTest("mark-returned");
      });
      expect(button.disabled).toBe(false);
      expect(byTest("issue-prompt")).toBeNull();

      button.click();
      await settle();
      await click("Mark Returned");

      expect(requestServices.updateRequest).toHaveBeenCalledWith(1, { status: "returned" });
      await waitFor(() => expect(byTest("issue-prompt")).not.toBeNull());
      expect(document.body.textContent).toContain("Trip marked returned.");
      expect(byTest("your-trip")).toBeNull();
      expect(byTest("prompt-report-issue").getAttribute("href")).toBe("/issue-reports/new?vehicleRequestId=1&vehicleId=5");

      byTest("prompt-all-good").click();
      await settle();
      expect(byTest("issue-prompt")).toBeNull();
    });

    it("Mark returned waits until the trip starts", async () => {
      requestServices.getRequest.mockResolvedValue({
        data: tripRequest({ status: "reserved", startAt: day(1), endAt: day(1), vehicles: [van] }),
      });
      await mountAppAt("/requests/1");

      await waitFor(() => expect(byTest("mark-returned")).not.toBeNull());
      expect(byTest("mark-returned").disabled).toBe(true);
      expect(byTest("your-trip").textContent).toContain("You can mark this trip returned once it starts");
    });

    it("My Requests lists trips to return", async () => {
      const ended = tripRequest({ id: 3, status: "reserved", startAt: day(-2), endAt: day(-1), vehicles: [van] });
      const upcoming = tripRequest({ id: 4, status: "reserved", startAt: day(7), endAt: day(7), destinations: [okc], vehicles: [van] });
      requestServices.getMyRequests.mockResolvedValue({ data: [ended, upcoming] });
      requestServices.updateRequest.mockResolvedValue({ data: { ...ended, status: "returned" } });
      await mountAppAt("/");

      const card = await waitFor(() => {
        expect(byTest("trips-to-return")).not.toBeNull();
        return byTest("trips-to-return");
      });
      const rows = card.querySelectorAll('[data-test="return-row"]');
      expect(rows).toHaveLength(1);
      expect(rows[0].textContent).toContain("Trip to BOK Center");
      expect(rows[0].textContent).toContain("Trip ended");
      expect(card.textContent).not.toContain("Trip to Paycom Center");

      rows[0].querySelector('[data-test="return-mark-returned"]').click();
      await settle();
      await click("Mark Returned");

      expect(requestServices.updateRequest).toHaveBeenCalledWith(3, { status: "returned" });
      await waitFor(() => expect(byTest("return-issue-prompt")).not.toBeNull());
      expect(document.body.textContent).toContain("Trip marked returned.");
      expect(byTest("return-row")).toBeNull();
      expect(byTest("return-report-issue").getAttribute("href")).toBe("/issue-reports/new?vehicleRequestId=3&vehicleId=5");

      byTest("return-all-good").click();
      await settle();
      expect(byTest("trips-to-return")).toBeNull();
    });

    it("My Requests shows trips I drive", async () => {
      // Trip 3 is mine and I drive it too; trip 4 someone else made and I drive.
      const mine = tripRequest({ id: 3, startAt: day(5), endAt: day(5), isDriver: true });
      const driven = tripRequest({
        id: 4,
        userId: 99,
        user: { id: 99, firstName: "Sam", lastName: "Other", email: "sam@example.com" },
        startAt: day(6),
        endAt: day(6),
        destinations: [okc],
        isDriver: true,
      });
      requestServices.getMyRequests.mockResolvedValue({ data: [mine, driven] });
      await mountAppAt("/");

      await waitFor(() => expect(document.body.textContent).toContain("Trip to Paycom Center"));
      const rowOf = (text) => [...document.querySelectorAll("tbody tr")].find((row) => row.textContent.includes(text));
      expect(rowOf("Trip to BOK Center")).toBeDefined();
      expect(rowOf("Trip to BOK Center").querySelector('[data-test="driving"]')).toBeNull();
      expect(rowOf("Trip to Paycom Center").querySelector('[data-test="driving"]').textContent).toContain("Driving");
      expect(document.querySelectorAll('[data-test="driving"]')).toHaveLength(1);
    });
  });

  describe("US-24.6 — Only pick drivers who can drive the trip", () => {
    it("Driver picker hides drivers whose license ends mid-trip", async () => {
      // Sam's license expires Dec 10, 2030.
      driverServices.getSelectableDrivers.mockImplementation(async (through) => ({
        data: through && through > "2030-12-10" ? [dana] : [dana, sam],
      }));
      await mountAppAt("/requests/new");
      await waitFor(() => expect(field("Start date")).toBeDefined());
      const listed = () => field("Drivers", "VAutocomplete").props("items").map((driver) => driver.id ?? driver.value);

      await field("Start date").setValue("2030-12-05");
      await field("End date").setValue("2030-12-12");
      await settle();

      expect(driverServices.getSelectableDrivers).toHaveBeenLastCalledWith("2030-12-12");
      await waitFor(() => expect(listed()).toEqual([dana.id]));

      await field("End date").setValue("2030-12-08");
      await settle();

      expect(driverServices.getSelectableDrivers).toHaveBeenLastCalledWith("2030-12-08");
      await waitFor(() => expect(listed()).toEqual([dana.id, sam.id]));
    });
  });
});
