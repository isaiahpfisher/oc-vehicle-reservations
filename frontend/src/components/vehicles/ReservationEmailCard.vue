<script setup>
import { onMounted, ref } from "vue";
import emailServices from "../../services/emailServices.js";
import SectionCard from "../layout/SectionCard.vue";
import Utils from "../../config/utils.js";

const props = defineProps({
  vehicleId: { type: [String, Number], required: true },
  canEdit: { type: Boolean, default: false },
});

const FIELDS = [
  ["pickup_instructions", "Instructions for Pickup"],
  ["parking_space", "Parking space"],
  ["key_pickup", "Where to get keys"],
  ["return_instructions", "Return instructions"],
  ["gas_instructions", "Gas"],
  ["cleaning_instructions", "Cleaning"],
  ["key_return", "Where to put keys"],
  ["point_of_contact", "Point of Contact during reservation"],
];

const blank = () => Object.fromEntries(FIELDS.map(([key]) => [key, ""]));

const form = ref(blank());
const loading = ref(true);
const saving = ref(false);
const error = ref("");

const apply = (data) => {
  form.value = Object.fromEntries(FIELDS.map(([key]) => [key, data?.[key] ?? ""]));
};

const load = async () => {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await emailServices.getReservationEmail(props.vehicleId);
    apply(data);
  } catch (err) {
    error.value = Utils.errorMessage(err, "Failed to load reservation email.");
  } finally {
    loading.value = false;
  }
};

const save = async () => {
  saving.value = true;
  error.value = "";
  try {
    const { data } = await emailServices.updateReservationEmail(props.vehicleId, form.value);
    apply(data);
  } catch (err) {
    error.value = Utils.errorMessage(err, "Failed to save reservation email.");
  } finally {
    saving.value = false;
  }
};

onMounted(load);
</script>

<template>
  <SectionCard title="Reservation email" data-test="reservation-email">
    <v-alert v-if="error" type="error" density="compact" class="mb-4">{{ error }}</v-alert>
    <v-form v-if="canEdit" class="d-flex flex-column ga-4" @submit.prevent="save">
      <v-textarea
        v-for="[key, label] in FIELDS"
        :key="key"
        v-model="form[key]"
        :label="label"
        rows="2"
        auto-grow
      />
      <div class="d-flex justify-end">
        <v-btn type="submit" color="primary" class="oc-cta" :loading="saving" data-test="reservation-email-save">Save</v-btn>
      </div>
    </v-form>
    <dl v-else class="reservation-email">
      <template v-for="[key, label] in FIELDS" :key="key">
        <dt>{{ label }}</dt>
        <dd>{{ form[key] || "—" }}</dd>
      </template>
    </dl>
  </SectionCard>
</template>

<style scoped>
.reservation-email {
  display: grid;
  grid-template-columns: minmax(140px, auto) 1fr;
  gap: 8px 24px;
  margin: 0;
}
</style>
