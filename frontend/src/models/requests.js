/**
 * `color` is for chips and text; `calendarColor` (Feature 24) is the calendar event's tint, with a `-edge` stripe
 * (plugins/vuetify.js). The dark status colors look too alike as calendar blocks.
 */
export const STATUSES = {
  pending: { label: "Pending", color: "warning", calendarColor: "cal-pending", icon: "mdi-clock-outline" },
  awaiting_vehicle: { label: "Awaiting vehicle", color: "primary", calendarColor: "cal-awaiting", icon: "mdi-car-clock" },
  reserved: { label: "Reserved", color: "success", calendarColor: "cal-reserved", icon: "mdi-check-circle-outline" },
  returned: { label: "Returned", color: "secondary", calendarColor: "cal-returned", icon: "mdi-keyboard-return" },
  cancelled: { label: "Cancelled", color: "outline", calendarColor: "cal-cancelled", icon: "mdi-cancel" },
  denied: { label: "Denied", color: "error", calendarColor: "cal-denied", icon: "mdi-close-circle-outline" },
};

export const STATUS_OPTIONS = Object.entries(STATUSES).map(([value, { label }]) => ({ value, title: label }));

/** Statuses an admin still has to act on (US-8.5). */
export const NEEDS_ACTION_STATUSES = ["pending", "awaiting_vehicle"];

/** Statuses a requester can still cancel from. */
export const OPEN_STATUSES = ["pending", "awaiting_vehicle", "reserved"];

export const CAMPUS_NAME = "Oklahoma Christian University";

/** FR-009: most destinations on one trip (the API rejects more). */
export const MAX_STOPS = 10;

export const statusMeta = (status) =>
  STATUSES[status] ?? { label: status, color: "secondary", calendarColor: "cal-returned", icon: "mdi-help-circle-outline" };

export const personName = (person) => (person ? `${person.firstName} ${person.lastName}` : "");

export const vehicleLabel = (vehicle) => `${vehicle.year} ${vehicle.make} ${vehicle.model}`;

export const destinationPlace = (destination) => [destination.city, destination.state].filter(Boolean).join(", ");

/** `addressLine1, city, state zip` for display; empty parts are skipped. */
export const destinationAddress = (destination) =>
  [destination.addressLine1, destination.addressLine2, destinationPlace(destination), destination.zipCode]
    .filter(Boolean)
    .join(", ");

const stopKey = (stop) =>
  stop.id ? `id:${stop.id}` : destinationAddress(stop).toLowerCase() || stop.name.toLowerCase();

/** True if any destination is listed twice in a row (not allowed on a trip). */
export const repeatsInARow = (stops) => stops.some((stop, i) => i > 0 && stopKey(stop) === stopKey(stops[i - 1]));

export const routeSummary = (request) => request.destinations.map(({ name }) => name).join(" → ");

/**
 * Short name for a request: "Trip to BOK Center", "Trip to BOK Center +2 more". Purpose is long-form text, so it isn't used.
 * A request saved without stops (only possible through old data) still gets a name, so its page can load and be fixed.
 */
export const tripTitle = ({ destinations: [first, ...rest] = [] }) =>
  first ? `Trip to ${first.name}${rest.length ? ` +${rest.length} more` : ""}` : "Trip with no destinations";

const pad = (value) => String(value).padStart(2, "0");

/** Local `YYYY-MM-DD`, the format of `<input type="date">`. */
export const toDateInput = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** Local `HH:MM`, the format of `<input type="time">`. */
export const toTimeInput = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;

const localDay = (day) => new Date(`${day}T00:00:00`);

/** Trip start and end as local Dates. All-day trips come back from the API as `YYYY-MM-DD`. */
export const tripBounds = (request) =>
  request.allDay
    ? [localDay(request.startAt), localDay(request.endAt)]
    : [new Date(request.startAt), new Date(request.endAt)];

/** Feature 24 (US-24.4): the trip has started, so the requester or a driver may mark it returned. */
export const tripHasStarted = (request, now = new Date()) => tripBounds(request)[0] <= now;

/** The trip is over: past its end time, or past the whole last day of an all-day trip. */
export const tripHasEnded = (request, now = new Date()) => {
  const [, end] = tripBounds(request);
  if (request.allDay) end.setDate(end.getDate() + 1);
  return end <= now;
};

/** Reserved trips that have started, waiting for the requester to mark them returned; the longest-overdue first. */
export const tripsToReturn = (requests, now = new Date()) =>
  requests
    .filter((request) => request.status === "reserved" && tripHasStarted(request, now))
    .sort((a, b) => tripBounds(a)[1] - tripBounds(b)[1]);

const dayFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** Shortest readable range: "Oct 29 – 30, 2026", "Oct 31 – Nov 3, 2026", "Oct 28, 2026, 9:00 AM – 1:00 PM". */
export const formatTripDates = (request) => {
  const [start, end] = tripBounds(request);
  return (request.allDay ? dayFormat : timeFormat).formatRange(start, end);
};

/** Lowercased text a search box matches against. */
export const searchText = (request) =>
  [
    request.purpose,
    request.area?.name,
    personName(request.user),
    statusMeta(request.status).label,
    ...request.destinations.flatMap((destination) => [destination.name, destinationPlace(destination)]),
    ...request.drivers.map(personName),
    ...request.vehicles.flatMap((vehicle) => [vehicleLabel(vehicle), vehicle.universityId]),
  ]
    .join(" ")
    .toLowerCase();

/** True if the trip touches any day in `from`–`to` (`YYYY-MM-DD`, either may be empty). */
export const overlapsDays = (request, from, to) => {
  const [start, end] = tripBounds(request);
  const afterTo = to && start >= new Date(localDay(to).getTime() + 24 * 60 * 60 * 1000);
  const beforeFrom = from && end < localDay(from);
  return !afterTo && !beforeFrom;
};

/** "October 2026" for month view; "Oct 25 – 31, 2026" (or across months/years) for the week containing `day`. */
export const calendarTitle = (day, view) => {
  const focus = localDay(day);
  if (view === "month") {
    return focus.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  }

  const start = new Date(focus);
  start.setDate(focus.getDate() - focus.getDay());
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return dayFormat.formatRange(start, end);
};

/** A `v-calendar` event for the request. All-day trips use date strings so they render as all-day. */
export const calendarEvent = (request) => {
  const [start, end] = tripBounds(request);

  return {
    // UI/UX backlog #44: the same name as the trip's page and the table.
    name: tripTitle(request),
    start: request.allDay ? request.startAt : start,
    end: request.allDay ? request.endAt : end,
    timed: !request.allDay,
    color: statusMeta(request.status).calendarColor,
    request,
  };
};

/** Seats across `vehicles` and whether they cover the people on the request (FR-004). */
export const capacityCheck = (vehicles, people) => {
  const seats = vehicles.reduce((sum, vehicle) => sum + vehicle.passengerCapacity, 0);
  return { seats, short: vehicles.length > 0 && seats < people };
};

/** Lowercase, no punctuation, single spaces, for comparing names and addresses. */
const plain = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * UI/UX backlog #6: saved destinations that look like the custom stop being typed: the same street address (and city,
 * once typed), or a name that contains, or is contained in, the typed name (3+ characters). At most 3, closest first.
 */
export const similarDestinations = (form, saved) => {
  const name = plain(form.name);
  const street = plain(form.addressLine1);
  const city = plain(form.city);
  const sameStreet = (destination) =>
    street.length >= 3 && plain(destination.addressLine1) === street && (!city || plain(destination.city) === city);
  const similarName = (destination) => {
    const other = plain(destination.name);
    return name.length >= 3 && (other.includes(name) || name.includes(other));
  };

  return saved
    .filter((destination) => sameStreet(destination) || similarName(destination))
    .sort((a, b) => Number(sameStreet(b)) - Number(sameStreet(a)))
    .slice(0, 3);
};
