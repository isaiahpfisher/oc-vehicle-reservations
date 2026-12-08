<script setup>
/**
 * Feature 24 (US-24.4): on My Requests, the requester's reserved trips that have started, each with **Mark returned**
 * right on the row, so returning a vehicle doesn't mean finding the trip first. A trip that has ended is flagged.
 * After a trip is marked returned, its row asks whether anything was wrong with a vehicle, like the request page.
 */
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { canOpen } from "../../router.js";
import requestServices from "../../services/requestServices.js";
import { useConfirm } from "../../composables/useConfirm.js";
import { useNoticeStore } from "../../stores/notice.js";
import SectionCard from "../layout/SectionCard.vue";
import { formatTripDates, tripHasEnded, tripTitle, vehicleLabel } from "../../models/requests.js";

const props = defineProps({
  /** Reserved trips that have started (`tripsToReturn`). */
  requests: { type: Array, default: () => [] },
});

const emit = defineEmits(["returned"]);

const router = useRouter();
const confirm = useConfirm();
const { notify } = useNoticeStore();

const canReportIssues = computed(() => canOpen(router.resolve({ name: "issueReportCreate" })));
/** Trips just marked returned, still asking about their vehicles until dismissed. */
const asking = ref([]);

const rows = computed(() => [
  ...asking.value.map((trip) => ({ trip, returned: true })),
  ...props.requests.map((trip) => ({ trip, returned: false })),
]);

const vehicleNames = (trip) => trip.vehicles?.map(vehicleLabel).join(", ") ?? "";
const details = (trip) => [formatTripDates(trip), vehicleNames(trip)].filter(Boolean).join(" · ");

const reportIssueFor = (trip, vehicle) => ({
  name: "issueReportCreate",
  query: { vehicleRequestId: trip.id, vehicleId: vehicle.id },
});

const markReturned = async (trip) => {
  let updated = null;
  const returned = await confirm({
    title: "Mark returned",
    message: `Mark "${tripTitle(trip)}" returned?`,
    confirmText: "Mark Returned",
    onConfirm: async () => {
      updated = (await requestServices.updateRequest(trip.id, { status: "returned" })).data;
    },
  });
  if (!returned) return;

  notify("Trip marked returned.");
  if (canReportIssues.value && updated.vehicles?.length) asking.value = [updated, ...asking.value];
  emit("returned", updated);
};

const dismiss = (trip) => {
  asking.value = asking.value.filter(({ id }) => id !== trip.id);
};
</script>

<template>
  <SectionCard
    v-if="rows.length"
    title="Trips to return"
    subtitle="Mark a trip returned once its vehicle is back, so it's ready for the next trip."
    data-test="trips-to-return"
  >
    <div class="d-flex flex-column">
      <template v-for="({ trip, returned }, index) in rows" :key="`${trip.id}-${returned}`">
        <v-divider v-if="index" class="my-3" />

        <!-- Just returned: anything wrong with a vehicle? -->
        <div v-if="returned" class="return-row" data-test="return-issue-prompt">
          <v-icon icon="mdi-check-circle-outline" color="success" />
          <div class="return-row__text">
            <div class="font-weight-bold">{{ tripTitle(trip) }} is returned.</div>
            <div class="text-body-small text-medium-emphasis">Anything wrong with a vehicle? Report it so it gets fixed before the next trip.</div>
          </div>
          <div class="return-row__actions">
            <v-btn color="secondary" variant="text" class="oc-cta" data-test="return-all-good" @click="dismiss(trip)">No, all good</v-btn>
            <v-btn
              v-for="vehicle in trip.vehicles"
              :key="vehicle.id"
              color="primary"
              variant="outlined"
              class="oc-cta"
              prepend-icon="mdi-alert-circle-outline"
              :to="reportIssueFor(trip, vehicle)"
              data-test="return-report-issue"
            >
              Report an issue{{ trip.vehicles.length > 1 ? ` with ${vehicleLabel(vehicle)}` : "" }}
            </v-btn>
          </div>
        </div>

        <!-- Still out: mark it returned. -->
        <div v-else class="return-row" data-test="return-row">
          <v-icon icon="mdi-van-passenger" color="primary" />
          <div class="return-row__text">
            <router-link :to="{ name: 'request', params: { requestId: trip.id } }" class="oc-link font-weight-bold">
              {{ tripTitle(trip) }}
            </router-link>
            <div class="text-body-small text-medium-emphasis">{{ details(trip) }}</div>
          </div>
          <div class="return-row__actions">
            <v-chip v-if="tripHasEnded(trip)" color="warning" size="small" variant="tonal" label prepend-icon="mdi-clock-alert-outline">
              Trip ended
            </v-chip>
            <v-chip v-else color="success" size="small" variant="tonal" label prepend-icon="mdi-map-marker-path">
              In progress
            </v-chip>
            <v-btn
              color="primary"
              variant="elevated"
              class="oc-cta"
              prepend-icon="mdi-keyboard-return"
              data-test="return-mark-returned"
              @click="markReturned(trip)"
            >
              Mark returned
            </v-btn>
          </div>
        </div>
      </template>
    </div>
  </SectionCard>
</template>

<style scoped>
/* One row per trip: what it is on the left, its state and button on the right; wraps on phones. */
.return-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.return-row__text {
  flex: 1 1 240px;
  min-width: 0;
}

.return-row__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-inline-start: auto;
}
</style>
