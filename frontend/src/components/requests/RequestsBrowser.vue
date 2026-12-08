<script setup>
import NoteCount from "../common/NoteCount.vue";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import EmptyIllustration from "../common/EmptyIllustration.vue";
import { PAGE_SIZES } from "../../utils/lists.js";
import ListState from "../common/ListState.vue";
import ProblemList from "../vehicles/ProblemList.vue";
import { groupProblems } from "../../models/vehicles.js";
import RequestStatusChip from "./RequestStatusChip.vue";
import { useAuthStore } from "../../stores/auth.js";
import {
  NEEDS_ACTION_STATUSES,
  STATUSES,
  STATUS_OPTIONS,
  calendarEvent,
  calendarTitle,
  formatTripDates,
  overlapsDays,
  personName,
  routeSummary,
  searchText,
  toDateInput,
  tripBounds,
  tripTitle,
  vehicleLabel,
} from "../../models/requests.js";

/** "table", "week", or "month" — owned by the page so RequestViewToggle can sit in the PageShell header. */
const view = defineModel("view", { type: String, default: "month" });

const props = defineProps({
  requests: { type: Array, default: () => [] },
  loading: Boolean,
  error: { type: String, default: "" },
  /** Admin lists show the requester column and the "Needs my action" filter. */
  admin: Boolean,
  emptyTitle: { type: String, required: true },
  emptyText: { type: String, default: "" },
  /** Start with "Needs my action" on (UI/UX backlog #14: where area admins land after signing in). */
  needsActionFirst: Boolean,
  /** Start filtered to one area (an id) and/or statuses, e.g. from an area's "requests waiting" link. */
  startArea: { type: [Number, String], default: null },
  startStatuses: { type: Array, default: () => [] },
});

/**
 * Feature 24: search, status, and the filter buttons stay on one row. When the row is too narrow for the buttons'
 * labels (admins have three), the buttons show only their icon and count, with the label in a tooltip. Phones still
 * wrap the buttons onto their own line.
 */
const toolbar = ref(null);
const compact = ref(false);
const FULL_ROW_WIDTH = 960;
let resizeObserver;
onMounted(() => {
  if (!props.admin || !toolbar.value) return;
  resizeObserver = new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width;
    compact.value = width > 0 && width < FULL_ROW_WIDTH;
  });
  resizeObserver.observe(toolbar.value);
});
onBeforeUnmount(() => resizeObserver?.disconnect());

const emit = defineEmits(["open"]);

const blankFilters = () => ({ area: null, destination: null, driver: null, vehicle: null, from: "", to: "" });

const search = ref("");
const statuses = ref([...props.startStatuses]);
const needsAction = ref(props.admin && props.needsActionFirst);
const problemsOnly = ref(false);

/** Feature 18, US-18.10: vehicles on the request with problems (the admin list sends `vehicleProblems`). */
const problemVehicles = (request) =>
  request.vehicles.filter((vehicle) => (request.vehicleProblems?.[vehicle.id] ?? []).length);
const hasVehicleProblems = (request) => problemVehicles(request).length > 0;
const problemSummary = (request) =>
  problemVehicles(request)
    .map((vehicle) => `${vehicle.universityId}: ${groupProblems(request.vehicleProblems[vehicle.id]).map(({ text }) => text).join(" ")}`)
    .join(" ");
const filters = ref({ ...blankFilters(), area: props.startArea != null && props.startArea !== "" ? Number(props.startArea) : null });
// Starting filtered (from a link) keeps the panel closed; the Filters button's count shows a filter is on.
const showFilters = ref(false);

/** Distinct `{ value, title }` options from every request's `pick(request)` list. */
const optionsFrom = (pick, title) => {
  const seen = new Map();
  props.requests.flatMap(pick).forEach((item) => seen.set(item.id, { value: item.id, title: title(item) }));
  return [...seen.values()].sort((a, b) => a.title.localeCompare(b.title));
};

const areaOptions = computed(() => optionsFrom((request) => (request.area ? [request.area] : []), (area) => area.name));
const destinationOptions = computed(() => optionsFrom((request) => request.destinations, (destination) => destination.name));
const driverOptions = computed(() => optionsFrom((request) => request.drivers, personName));
const vehicleOptions = computed(() =>
  optionsFrom((request) => request.vehicles, (vehicle) => `${vehicleLabel(vehicle)} · ${vehicle.universityId}`),
);

const activeFilterCount = computed(() => Object.values(filters.value).filter(Boolean).length);
const problemsCount = computed(() => props.requests.filter(hasVehicleProblems).length);
const needsActionCount = computed(() => props.requests.filter(({ status }) => NEEDS_ACTION_STATUSES.includes(status)).length);

const clearFilters = () => {
  filters.value = blankFilters();
};

const clearAll = () => {
  search.value = "";
  statuses.value = [];
  needsAction.value = false;
  problemsOnly.value = false;
  clearFilters();
};

const visible = computed(() => {
  const term = search.value?.trim().toLowerCase() ?? "";
  const { area, destination, driver, vehicle, from, to } = filters.value;

  return props.requests.filter(
    (request) =>
      (!term || searchText(request).includes(term)) &&
      (!statuses.value.length || statuses.value.includes(request.status)) &&
      (!needsAction.value || NEEDS_ACTION_STATUSES.includes(request.status)) &&
      (!problemsOnly.value || hasVehicleProblems(request)) &&
      (!area || request.areaId === area) &&
      (!destination || request.destinations.some(({ id }) => id === destination)) &&
      (!driver || request.drivers.some(({ id }) => id === driver)) &&
      (!vehicle || request.vehicles.some(({ id }) => id === vehicle)) &&
      overlapsDays(request, from, to),
  );
});

// Status leads. Admins see who asked (with the area underneath); requesters see the area. Vehicles sit under the head count.
/**
 * Sort value for the Dates column (UI/UX backlog #49): ascending puts trips that haven't ended first, soonest first,
 * then ended trips, most recent first.
 */
const tripOrder = (request) => {
  const [start, end] = tripBounds(request);
  const today = new Date(new Date().toDateString());
  return end >= today ? start.getTime() : 1e15 - start.getTime();
};

const headers = computed(() => [
  { title: "Status", key: "status" },
  { title: "Trip", key: "purpose", minWidth: "220px" },
  // UI/UX backlog #49: upcoming trips first, soonest at the top, then past trips, newest first.
  { title: "Dates", key: "dates", value: tripOrder },
  props.admin
    ? { title: "Requester", key: "requester", value: (request) => personName(request.user) }
    : { title: "Area", key: "area", value: (request) => request.area?.name ?? "" },
  { title: "People", key: "numberOfPeople" },
]);

// Feature 24 (FR-007): My Requests also lists trips I drive; mark the ones someone else made.
const auth = useAuthStore();
const drivingOnly = (request) => request.isDriver && request.userId !== auth.user?.userId;

const sortBy = ref([{ key: "dates", order: "asc" }]);
const page = ref(1);

// ui-style-system.mdc: changing search or filters returns to page 1.
watch([search, statuses, needsAction, problemsOnly, filters], () => (page.value = 1), { deep: true });

const focus = ref(toDateInput(new Date()));
// UI/UX backlog #49: the calendar leaves out trips that won't happen unless the status filter asks for them.
const HIDDEN_ON_CALENDAR = ["cancelled", "denied"];
const hiddenOnCalendar = computed(() =>
  visible.value.filter((request) => HIDDEN_ON_CALENDAR.includes(request.status) && !statuses.value.includes(request.status)).length,
);
const events = computed(() =>
  visible.value
    .filter((request) => !HIDDEN_ON_CALENDAR.includes(request.status) || statuses.value.includes(request.status))
    .map(calendarEvent),
);
const title = computed(() => calendarTitle(focus.value, view.value));
/** The key explains the calendar's vehicle-problem mark only when one is showing. */
const problemsOnCalendar = computed(() => events.value.some(({ request }) => hasVehicleProblems(request)));

const moveCalendar = (direction) => {
  const date = new Date(`${focus.value}T00:00:00`);
  if (view.value === "month") {
    date.setMonth(date.getMonth() + direction, 1);
  } else {
    date.setDate(date.getDate() + 7 * direction);
  }
  focus.value = toDateInput(date);
};
</script>

<template>
  <div>
    <div ref="toolbar" class="browser-toolbar d-flex align-center ga-3 mb-4">
      <v-text-field
        v-model="search"
        prepend-inner-icon="mdi-magnify"
        placeholder="Search trips, people, places…"
        aria-label="Search requests"
        variant="outlined"
        density="compact"
        hide-details
        clearable
        class="browser-search"
      />
      <v-select
        v-model="statuses"
        :items="STATUS_OPTIONS"
        label="Status"
        variant="outlined"
        density="compact"
        multiple
        hide-details
        clearable
        class="browser-status"
      >
        <template #selection="{ item, index }">
          <span v-if="index === 0" class="text-truncate">{{ item.title }}</span>
          <span v-else-if="index === 1" class="text-medium-emphasis ml-1">+{{ statuses.length - 1 }}</span>
        </template>
      </v-select>
      <!-- The buttons wrap as one group, so none is left alone on a line (search takes the slack). -->
      <div class="browser-actions d-flex align-center ga-2">
        <!-- Feature 24: the three toggles share one look, primary outlined when off and filled when on. -->
        <v-tooltip text="Filters" location="bottom" :disabled="!compact">
          <template #activator="{ props: tip }">
            <v-btn
              v-bind="tip"
              :variant="showFilters || activeFilterCount ? 'flat' : 'outlined'"
              color="primary"
              prepend-icon="mdi-tune-variant"
              height="40"
              class="oc-cta"
              :class="{ 'browser-compact': compact }"
              :aria-expanded="showFilters"
              data-test="toggle-filters"
              @click="showFilters = !showFilters"
            >
              <span class="browser-label">Filters</span>
              <!-- Any active filter fills the button, so the count is always on primary. -->
              <v-badge v-if="activeFilterCount" :content="activeFilterCount" color="surface" inline />
            </v-btn>
          </template>
        </v-tooltip>
        <v-tooltip v-if="admin" text="Needs my action" location="bottom" :disabled="!compact">
          <template #activator="{ props: tip }">
            <v-btn
              v-bind="tip"
              :variant="needsAction ? 'flat' : 'outlined'"
              color="primary"
              :prepend-icon="needsAction ? 'mdi-check' : 'mdi-bell-outline'"
              height="40"
              class="oc-cta"
              :class="{ 'browser-compact': compact }"
              :aria-pressed="needsAction"
              data-test="needs-action"
              @click="needsAction = !needsAction"
            >
              <span class="browser-label">Needs my action</span>
              <v-badge
                v-if="needsActionCount"
                :content="needsActionCount"
                :color="needsAction ? 'surface' : 'primary'"
                inline
              />
            </v-btn>
          </template>
        </v-tooltip>
        <v-tooltip v-if="admin" text="Vehicle problems" location="bottom" :disabled="!compact">
          <template #activator="{ props: tip }">
            <v-btn
              v-bind="tip"
              :variant="problemsOnly ? 'flat' : 'outlined'"
              color="primary"
              :prepend-icon="problemsOnly ? 'mdi-check' : 'mdi-car-wrench'"
              height="40"
              class="oc-cta"
              :class="{ 'browser-compact': compact }"
              :aria-pressed="problemsOnly"
              data-test="vehicle-problems-filter"
              @click="problemsOnly = !problemsOnly"
            >
              <span class="browser-label">Vehicle problems</span>
              <v-badge v-if="problemsCount" :content="problemsCount" :color="problemsOnly ? 'surface' : 'primary'" inline />
            </v-btn>
          </template>
        </v-tooltip>
      </div>
    </div>

    <v-expand-transition>
      <div v-show="showFilters" data-test="filters">
        <v-card border flat class="mb-4 pa-4">
          <v-row density="comfortable">
            <v-col cols="12" sm="6" md="3">
              <v-autocomplete
                v-model="filters.area"
                :items="areaOptions"
                label="Area"
                variant="outlined"
                density="compact"
                clearable
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="6" md="3">
              <v-autocomplete
                v-model="filters.destination"
                :items="destinationOptions"
                label="Destination"
                variant="outlined"
                density="compact"
                clearable
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="6" md="3">
              <v-autocomplete
                v-model="filters.driver"
                :items="driverOptions"
                label="Driver"
                variant="outlined"
                density="compact"
                clearable
                hide-details
              />
            </v-col>
            <v-col cols="12" sm="6" md="3">
              <v-autocomplete
                v-model="filters.vehicle"
                :items="vehicleOptions"
                label="Vehicle"
                variant="outlined"
                density="compact"
                clearable
                hide-details
              />
            </v-col>
            <v-col cols="6" md="3">
              <v-text-field v-model="filters.from" type="date" label="From" variant="outlined" density="compact" hide-details />
            </v-col>
            <v-col cols="6" md="3">
              <v-text-field v-model="filters.to" type="date" label="To" variant="outlined" density="compact" hide-details />
            </v-col>
            <v-col cols="12" md="6" class="d-flex align-center justify-end">
              <v-btn variant="text" color="secondary" class="oc-cta" :disabled="!activeFilterCount" @click="clearFilters">
                Clear filters
              </v-btn>
            </v-col>
          </v-row>
        </v-card>
      </div>
    </v-expand-transition>

    <ListState
      :loading
      :error
      :empty="!requests.length"
      :empty-title="emptyTitle"
      :empty-text="emptyText"
      empty-art="trips"
    >
      <template #empty-actions><slot name="empty-actions" /></template>

      <template v-if="view === 'table'">
        <!-- UI/UX backlog #46: the app's own drawing, not a stock icon. -->
        <v-empty-state
          v-if="!visible.length"
          title="No matching requests"
          text="Try a different search, or clear your filters to see everything."
        >
          <template #media><EmptyIllustration name="search" /></template>
          <template #actions>
            <v-btn variant="outlined" color="primary" class="oc-cta" @click="clearAll">Clear search and filters</v-btn>
          </template>
        </v-empty-state>

        <v-card v-else border flat class="browser-card">
          <v-data-table
            v-model:sort-by="sortBy"
            v-model:page="page"
            :items-per-page-options="PAGE_SIZES"
            :headers
            :items="visible"
            item-value="id"
            mobile-breakpoint="sm"
            hover
            class="browser-table"
            @click:row="(_event, { item }) => emit('open', item)"
          >
            <template #item.purpose="{ item }">
              <div class="py-3">
                <!-- UI/UX backlog #44: named like the trip's page ("Trip to BOK Center +1 more"); the purpose under it. -->
                <router-link
                  :to="{ name: 'request', params: { requestId: item.id } }"
                  class="trip-link d-block text-truncate font-weight-bold"
                  :title="routeSummary(item)"
                  @click.stop
                >
                  {{ tripTitle(item) }}
                </router-link>
                <!-- UI/UX backlog #73: which trips have a conversation. -->
                <div class="d-flex align-center ga-2">
                  <div class="trip-route d-block text-truncate text-body-medium text-medium-emphasis" :title="item.purpose">
                    {{ item.purpose }}
                  </div>
                  <v-chip v-if="drivingOnly(item)" size="x-small" variant="tonal" color="primary" class="flex-shrink-0" label data-test="driving">
                    Driving
                  </v-chip>
                  <NoteCount :record="item" class="flex-shrink-0" />
                </div>
              </div>
            </template>
            <template #item.dates="{ item }">
              <span class="text-no-wrap">{{ formatTripDates(item) }}</span>
            </template>
            <template #item.requester="{ item }">
              <div class="text-no-wrap">{{ personName(item.user) }}</div>
              <div class="text-no-wrap text-body-medium text-medium-emphasis">{{ item.area?.name }}</div>
            </template>
            <template #item.numberOfPeople="{ item }">
              <div class="text-no-wrap">{{ item.numberOfPeople }}</div>
              <div class="d-flex align-center ga-1 text-no-wrap text-body-medium" :class="item.vehicles.length ? 'text-medium-emphasis' : 'text-disabled'">
                {{ item.vehicles.length ? item.vehicles.map((vehicle) => vehicle.universityId).join(", ") : "No vehicle" }}
                <v-tooltip v-if="hasVehicleProblems(item)" location="top" max-width="360">
                  <template #activator="{ props: tip }">
                    <v-icon
                      v-bind="tip"
                      icon="mdi-alert"
                      color="warning"
                      size="18"
                      role="img"
                      :aria-label="`Vehicle problems. ${problemSummary(item)}`"
                      data-test="vehicle-problem-flag"
                    />
                  </template>
                  <div v-for="vehicle in problemVehicles(item)" :key="vehicle.id" class="problem-tip">
                    <div class="font-weight-bold">{{ vehicle.universityId }}</div>
                    <ProblemList :problems="item.vehicleProblems[vehicle.id]" plain />
                  </div>
                </v-tooltip>
              </div>
            </template>
            <template #item.status="{ item }">
              <RequestStatusChip :status="item.status" class="text-no-wrap" />
            </template>
          </v-data-table>
        </v-card>
      </template>

      <v-card v-else border flat class="browser-card">
        <div class="d-flex align-center ga-1 px-4 py-3">
          <h2 class="text-title-large font-weight-bold my-0 mr-auto">{{ title }}</h2>
          <v-btn variant="outlined" color="secondary" size="small" class="oc-cta mr-2" @click="focus = toDateInput(new Date())">
            Today
          </v-btn>
          <v-btn
            icon="mdi-chevron-left"
            variant="text"
            density="comfortable"
            :aria-label="view === 'month' ? 'Previous month' : 'Previous week'"
            @click="moveCalendar(-1)"
          />
          <v-btn
            icon="mdi-chevron-right"
            variant="text"
            density="comfortable"
            :aria-label="view === 'month' ? 'Next month' : 'Next week'"
            @click="moveCalendar(1)"
          />
        </div>
        <ul class="calendar-legend d-flex flex-wrap ga-4 px-4 pb-3 text-body-small" aria-label="Status key">
          <li v-for="(meta, status) in STATUSES" :key="status" class="d-flex align-center ga-2">
            <span class="calendar-legend-swatch" :class="`bg-${meta.calendarColor}-edge`" />
            {{ meta.label }}
          </li>
          <li v-if="problemsOnCalendar" class="d-flex align-center ga-1" data-test="calendar-problem-key">
            <v-icon icon="mdi-alert" color="warning" size="16" />
            Vehicle problem
          </li>
        </ul>
        <div v-if="hiddenOnCalendar" class="px-4 pb-3 text-body-small text-medium-emphasis" data-test="calendar-hidden">
          {{ hiddenOnCalendar }} cancelled or denied trip{{ hiddenOnCalendar === 1 ? " is" : "s are" }} hidden. Filter by status to show
          {{ hiddenOnCalendar === 1 ? "it" : "them" }}.
        </div>
        <v-divider />
        <v-calendar
          v-model="focus"
          :type="view"
          :events
          color="primary"
          :day-format="(day) => String(day.day)"
          :show-month-on-first="false"
          :first-interval="6"
          :interval-count="16"
          event-overlap-mode="stack"
          class="browser-calendar"
          @click:event="(_event, { event }) => emit('open', event.request)"
        >
          <!-- Like the table's flag: a small mark before the trip's name when one of its vehicles has a problem. -->
          <template #event="{ event, eventSummary }">
            <!-- Feature 24: a stripe in the status's stronger color, so the light tints are easy to tell apart. -->
            <div
              class="pl-1 calendar-event"
              :style="{ borderInlineStart: `3px solid rgb(var(--v-theme-${event.color}-edge))` }"
              :title="hasVehicleProblems(event.request) ? `Vehicle problems. ${problemSummary(event.request)}` : undefined"
            >
              <v-icon
                v-if="hasVehicleProblems(event.request)"
                icon="mdi-alert"
                size="13"
                class="calendar-event__flag"
                role="img"
                aria-label="Vehicle problems"
                data-test="calendar-problem-flag"
              />
              <component :is="eventSummary" />
            </div>
          </template>
        </v-calendar>
      </v-card>
    </ListState>
  </div>
</template>

<style scoped>
/* Feature 24: one row from tablets up; search gives up room first, then the buttons drop their labels. */
.browser-toolbar {
  flex-wrap: nowrap;
}

.browser-search {
  flex: 1 1 240px;
  min-width: 160px;
}

.browser-actions {
  flex: 0 0 auto;
}

.browser-status {
  flex: 0 1 200px;
  min-width: 140px;
}

/* Icon and count only; the label stays for screen readers and shows in the tooltip. */
.browser-compact {
  min-width: 0;
  padding-inline: 10px;
}

.browser-compact :deep(.v-btn__prepend) {
  margin-inline: 0;
}

.browser-compact .browser-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* On phones the buttons take their own full line and share it evenly. */
@media (max-width: 599px) {
  .browser-toolbar {
    flex-wrap: wrap;
  }

  .browser-actions {
    flex: 1 1 100%;
    flex-wrap: wrap;
  }

  .browser-actions .v-btn {
    flex: 1 1 auto;
  }
}

.browser-card {
  overflow: hidden;
}

.browser-table :deep(tbody tr) {
  cursor: pointer;
}

.trip-link,
.trip-route {
  max-width: 280px;
}

.trip-link {
  color: inherit;
  text-decoration: none;
}

.trip-link:hover {
  color: rgb(var(--v-theme-primary));
  text-decoration: underline;
}

.browser-table :deep(th) {
  white-space: nowrap;
}

.browser-calendar {
  min-height: 600px;
}

.calendar-legend {
  list-style: none;
  margin: 0;
}

.calendar-legend-swatch {
  width: 12px;
  height: 12px;
  border-radius: 4px;
}

.problem-tip + .problem-tip {
  margin-top: 8px;
}

.browser-calendar :deep(.v-event) {
  cursor: pointer;
}

/* The mark sits before the name, in the event's own text color, so it reads on every status color. The name keeps
   Vuetify's own clipping ("…" when it runs out of room). */
.calendar-event {
  display: flex;
  align-items: flex-start;
  min-width: 0;
}

.calendar-event__flag {
  flex: 0 0 auto;
  margin: 3px 2px 0 0;
}

.calendar-event :deep(.v-event-summary) {
  flex: 1 1 auto;
  min-width: 0;
}
</style>
