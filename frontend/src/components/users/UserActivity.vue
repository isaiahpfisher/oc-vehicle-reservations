<script setup>
/**
 * UI/UX backlog #13: what a person has done — their trips, the issue reports they filed or were assigned, and
 * (for maintenance users) the maintenance needs they created or are working. Replaces the "Coming soon" tabs on the
 * user page and fills the profile page.
 *
 * `self` loads through the endpoints a person may use for themselves; otherwise the viewer is an admin and the lists
 * come from the admin endpoints, filtered to `person`.
 */
import { computed, ref, watch } from "vue";
import { needStatusLabel } from "../../models/maintenanceNeeds.js";
import requestServices from "../../services/requestServices.js";
import issueReportServices from "../../services/issueReportServices.js";
import maintenanceNeedServices from "../../services/maintenanceNeedServices.js";
import Utils from "../../config/utils.js";
import RequestStatusChip from "../requests/RequestStatusChip.vue";
import { formatTripDates, tripBounds, tripTitle } from "../../models/requests.js";
import { statusDetails, statusLabel, typeLabel } from "../../models/issueReports.js";

const props = defineProps({
  /** `{ id, roles }` — the person whose activity is shown. */
  person: { type: Object, required: true },
  self: Boolean,
});

const SHOWN = 10;

const holds = (role) => props.person.roles.some((held) => held.role === role);
// UI/UX backlog #28: someone whose only role is maintenance doesn't use issue reports.
const maintenanceOnly = computed(() => props.person.roles.length > 0 && props.person.roles.every(({ role }) => role === "maintenance"));
const showsMaintenance = computed(() => holds("maintenance"));

const tab = ref("requests");
const lists = ref({ requests: [], issues: [], maintenance: [] });
const errors = ref({ requests: "", issues: "", maintenance: "" });
const loading = ref(false);

const newestFirst = (rows, date) => [...rows].sort((a, b) => new Date(date(b)) - new Date(date(a)));

const loaders = {
  requests: async () => {
    const { data } = props.self ? await requestServices.getMyRequests() : await requestServices.getRequests();
    const mine = props.self ? data : data.filter((request) => request.userId === props.person.id);
    return newestFirst(mine, (request) => tripBounds(request)[0]);
  },
  issues: async () => {
    const { data } = await issueReportServices.getIssueReports(props.self ? { userId: props.person.id } : undefined);
    const mine = data.filter((report) => report.authorId === props.person.id || report.assigneeId === props.person.id);
    return newestFirst(mine, (report) => report.createdAt);
  },
  maintenance: async () => {
    const { data } = await maintenanceNeedServices.getMaintenanceNeeds();
    const mine = data.filter((need) => need.assigneeId === props.person.id || need.authorId === props.person.id);
    return newestFirst(mine, (need) => need.createdAt);
  },
};

const tabs = computed(() => [
  { value: "requests", title: "Requests" },
  ...(maintenanceOnly.value ? [] : [{ value: "issues", title: "Issue reports" }]),
  ...(showsMaintenance.value ? [{ value: "maintenance", title: "Maintenance" }] : []),
]);

const load = async () => {
  loading.value = true;
  await Promise.all(
    tabs.value.map(async ({ value }) => {
      errors.value[value] = "";
      try {
        // Await first: spreading `lists.value` before the await would let the lists overwrite each other.
        const rows = await loaders[value]();
        lists.value = { ...lists.value, [value]: rows };
      } catch (error) {
        errors.value[value] = Utils.errorMessage(error, "Couldn't load this list.");
      }
    }),
  );
  loading.value = false;
};

watch(() => props.person.id, load, { immediate: true });

// Keep the selected tab valid when a tab disappears.
watch(tabs, (list) => {
  if (!list.some((item) => item.value === tab.value)) tab.value = list[0].value;
});

const EMPTY = {
  requests: (self) => (self ? "You haven't requested any trips yet." : "No trips requested yet."),
  issues: (self) => (self ? "You haven't reported or been assigned any issues." : "No issue reports filed or assigned."),
  maintenance: (self) => (self ? "No maintenance needs assigned to you or created by you." : "No maintenance needs assigned or created."),
};

/**
 * At-a-glance tiles over the tabs: what's coming up or still open, with the total underneath. Each opens its tab.
 * Upcoming matches the Requests page: the trip hasn't ended before today, and it wasn't cancelled or denied.
 */
const OPEN_NEED = ["Open", "In Progress"];
const isUpcoming = (request) => {
  const today = new Date(new Date().toDateString());
  return !["cancelled", "denied", "returned"].includes(request.status) && tripBounds(request)[1] >= today;
};
const inAll = (count) => `${count} in all`;
const TILES = {
  requests: (rows) => ({ label: "Upcoming trips", value: rows.filter(isUpcoming).length, detail: `${rows.length} requested in all` }),
  issues: (rows) => ({ label: "Open issue reports", value: rows.filter(({ status }) => status === "pending").length, detail: inAll(rows.length) }),
  maintenance: (rows) => ({
    label: "Open maintenance needs",
    value: rows.filter(({ status }) => OPEN_NEED.includes(status)).length,
    detail: inAll(rows.length),
  }),
};
const tiles = computed(() =>
  tabs.value.map(({ value }) => ({ tab: value, error: !!errors.value[value], ...TILES[value](lists.value[value]) })),
);

const formatDay = (value) => new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const relation = (row) => (row.assigneeId === props.person.id ? "Assigned" : props.self ? "You reported" : "Reported");
const needRelation = (need) => (need.assigneeId === props.person.id ? "Assigned" : "Created");
</script>

<template>
  <v-card>
    <!-- At a glance: each tile opens its tab. -->
    <div class="activity-tiles pa-4 pb-0" data-test="activity-summary">
      <template v-if="loading">
        <v-skeleton-loader v-for="item in tabs" :key="item.value" type="heading" class="activity-tile" />
      </template>
      <template v-else>
        <button
          v-for="tile in tiles"
          :key="tile.tab"
          type="button"
          class="activity-tile"
          :class="{ 'activity-tile--active': tab === tile.tab }"
          :aria-pressed="tab === tile.tab"
          :aria-label="tile.error ? `${tile.label}: couldn't load` : `${tile.label}: ${tile.value}, ${tile.detail}`"
          :data-test="`activity-tile-${tile.tab}`"
          @click="tab = tile.tab"
        >
          <span class="activity-tile__label">{{ tile.label }}</span>
          <span class="activity-tile__value">{{ tile.error ? "—" : tile.value }}</span>
          <span class="activity-tile__detail">{{ tile.error ? "Couldn't load" : tile.detail }}</span>
        </button>
      </template>
    </div>

    <v-tabs v-model="tab" color="primary" class="px-2 mt-2">
      <v-tab v-for="item in tabs" :key="item.value" :value="item.value" :data-test="`activity-tab-${item.value}`">
        {{ item.title }}
        <!-- A count pill, like the vehicle page's Work and history tabs. -->
        <v-badge
          v-if="!loading && lists[item.value].length"
          :content="lists[item.value].length"
          color="primary"
          inline
          class="ml-1"
          :data-test="`activity-count-${item.value}`"
        />
      </v-tab>
    </v-tabs>
    <v-divider />

    <v-tabs-window v-model="tab">
      <v-tabs-window-item v-for="item in tabs" :key="item.value" :value="item.value">
        <div class="pa-4" :data-test="`activity-${item.value}`">
          <v-skeleton-loader v-if="loading" type="list-item-two-line@3" />
          <v-alert v-else-if="errors[item.value]" type="error" density="compact">{{ errors[item.value] }}</v-alert>
          <!-- Text only (no stock icon), per the empty-state rule in docs/ui-ux-backlog.md. -->
          <p v-else-if="!lists[item.value].length" class="text-body-medium text-medium-emphasis text-center py-6 mb-0">
            {{ EMPTY[item.value](self) }}
          </p>

          <v-list v-else-if="item.value === 'requests'" density="compact" class="py-0 bg-transparent">
            <v-list-item
              v-for="request in lists.requests.slice(0, SHOWN)"
              :key="request.id"
              :to="{ name: 'request', params: { requestId: request.id } }"
              :title="tripTitle(request)"
              :subtitle="`${formatTripDates(request)} · ${request.area?.name ?? ''}`"
              class="activity-row px-2"
            >
              <template #append><RequestStatusChip :status="request.status" /></template>
            </v-list-item>
          </v-list>

          <v-list v-else-if="item.value === 'issues'" density="compact" class="py-0 bg-transparent">
            <v-list-item
              v-for="report in lists.issues.slice(0, SHOWN)"
              :key="report.id"
              :to="{ name: 'issueReport', params: { issueReportId: report.id } }"
              :subtitle="`${typeLabel(report.type)} · ${report.vehicle?.universityId ?? ''} · ${relation(report)} ${formatDay(report.createdAt)}`"
              class="activity-row px-2"
            >
              <v-list-item-title class="text-truncate" :title="report.description">{{ report.description }}</v-list-item-title>
              <template #append>
                <v-chip :color="statusDetails(report.status).color" size="small" variant="tonal" label>
                  {{ statusLabel(report.status) }}
                </v-chip>
              </template>
            </v-list-item>
          </v-list>

          <v-list v-else density="compact" class="py-0 bg-transparent">
            <v-list-item
              v-for="need in lists.maintenance.slice(0, SHOWN)"
              :key="need.id"
              :to="{ name: 'maintenanceNeedEdit', params: { id: need.id } }"
              :title="need.title"
              :subtitle="`${need.vehicle?.universityId ?? ''} · ${need.priority} priority · ${needRelation(need)}`"
              class="activity-row px-2"
            >
              <template #append>
                <v-chip size="small" variant="tonal" label>{{ needStatusLabel(need.status) }}</v-chip>
              </template>
            </v-list-item>
          </v-list>

          <div
            v-if="!loading && lists[item.value].length > SHOWN"
            class="text-body-small text-medium-emphasis mt-2 px-2"
          >
            Showing the latest {{ SHOWN }} of {{ lists[item.value].length }}.
          </div>
        </div>
      </v-tabs-window-item>
    </v-tabs-window>
  </v-card>
</template>

<style scoped>
.activity-tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 12px;
}

/* Same look as the vehicle Status card's tiles, but each is a button. */
.activity-tile {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 12px 16px;
  text-align: left;
  border: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 8px;
  background: rgb(var(--v-theme-surface));
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.activity-tile:hover {
  background: rgba(var(--v-theme-primary), 0.04);
}

.activity-tile:focus-visible {
  outline: 2px solid rgb(var(--v-theme-primary));
  outline-offset: 2px;
}

.activity-tile--active {
  border-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.04);
}

.activity-tile__label {
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.activity-tile__value {
  margin-top: 2px;
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.3;
  color: rgb(var(--v-theme-primary));
}

.activity-tile__detail {
  font-size: 0.8125rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.activity-row + .activity-row {
  border-top: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
