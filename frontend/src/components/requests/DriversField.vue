<script setup>
import { computed } from "vue";
import { personName } from "../../models/requests.js";

/** Selected driver ids. */
const driverIds = defineModel({ type: Array, default: () => [] });

const props = defineProps({
  /** Approved drivers to choose from. */
  options: { type: Array, default: () => [] },
  /** Read-only: show these drivers as chips instead of a picker. */
  readonly: Boolean,
  drivers: { type: Array, default: () => [] },
  /** Passengers on the trip. 20 or more with no CDL driver shows a warning (Feature 22). */
  numberOfPeople: { type: [Number, String], default: null },
});

const rules = [(value) => value.length > 0 || "Add at least one driver."];

const driverLabel = (driver) => `${personName(driver)}${driver.hasCDL ? " (CDL)" : ""}`;

/**
 * Feature 22: 20+ passengers, at least one driver, and none of them has a CDL. Saving stays allowed. Only shown to
 * someone who can change the drivers, since it asks them to pick one.
 */
const busWarning = computed(() => {
  const people = Number(props.numberOfPeople);
  if (props.readonly || !Number.isFinite(people) || people < 20 || driverIds.value.length === 0) {
    return false;
  }

  const byId = new Map(props.options.map((driver) => [driver.id, driver]));
  for (const driver of props.drivers) {
    byId.set(driver.id, driver);
  }

  return !driverIds.value.some((id) => byId.get(id)?.hasCDL);
});
</script>

<template>
  <div v-if="readonly" class="d-flex flex-wrap ga-2" data-test="drivers">
    <v-chip v-for="driver in drivers" :key="driver.id" prepend-icon="mdi-account-outline" label>
      {{ driverLabel(driver) }}
    </v-chip>
  </div>
  <v-autocomplete
    v-else
    v-model="driverIds"
    :items="options"
    :item-title="driverLabel"
    item-value="id"
    label="Drivers"
    hint="Not listed? Only approved drivers with a current license appear. An area admin can add a driver."
    persistent-hint
    no-data-text="No approved drivers match. Ask an area admin to add the driver."
    multiple
    chips
    closable-chips
    :rules
    data-test="drivers"
  />
  <v-alert
    v-if="busWarning"
    type="warning"
    variant="tonal"
    density="compact"
    class="mt-2"
    data-test="cdl-passenger-warning"
  >
    If you want a bus, select a driver with a CDL.
  </v-alert>
</template>
