<script setup>
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import PageShell from "../components/layout/PageShell.vue";
import driverSignUpServices from "../services/driverSignUpServices.js";
import { useAuthStore } from "../stores/auth.js";
import { driverStatusLabel, LICENSE_STATES } from "../models/drivers.js";

const router = useRouter();
const auth = useAuthStore();
const formRef = ref(null);
const loading = ref(true);
const loadError = ref("");
const saveError = ref("");
const saving = ref(false);
const driver = ref(null);

const blank = () => ({
  firstName: auth.user?.firstName ?? "",
  lastName: auth.user?.lastName ?? "",
  phoneNumber: "",
  licenseState: "OK",
  licenseExpirationDate: "",
});

const form = ref(blank());

const required = (value) => !!String(value ?? "").trim() || "Required field.";

const fill = (record) => {
  form.value = {
    firstName: record.firstName,
    lastName: record.lastName,
    phoneNumber: record.phoneNumber,
    licenseState: record.licenseState,
    licenseExpirationDate: record.licenseExpirationDate,
  };
};

onMounted(async () => {
  try {
    const { data } = await driverSignUpServices.getMine();
    driver.value = data;
    fill(data);
  } catch (error) {
    if (error.response?.status !== 404) {
      loadError.value = error.response?.data?.message || "Failed to load driver.";
    }
  } finally {
    loading.value = false;
  }
});

const statusLabel = computed(() => (driver.value ? driverStatusLabel(driver.value.status) : ""));

const save = async () => {
  const { valid } = await formRef.value.validate();
  if (!valid) return;

  saving.value = true;
  saveError.value = "";
  const payload = {
    firstName: form.value.firstName.trim(),
    lastName: form.value.lastName.trim(),
    phoneNumber: form.value.phoneNumber.trim(),
    licenseState: form.value.licenseState,
    licenseExpirationDate: form.value.licenseExpirationDate,
  };

  try {
    const response = driver.value
      ? await driverSignUpServices.updateMine(payload)
      : await driverSignUpServices.createMine(payload);
    driver.value = response.data;
    fill(response.data);
  } catch (error) {
    saveError.value = error.response?.data?.message || "Failed to save driver.";
  } finally {
    saving.value = false;
  }
};

const cancel = () => router.push({ name: "home" });
</script>

<template>
  <PageShell title="Driver sign-up" :loading :error="loadError" :max-width="720" centered>
    <v-form ref="formRef" @submit.prevent="save">
      <p v-if="statusLabel" class="text-body-large mb-4">{{ statusLabel }}</p>
      <v-row density="comfortable">
        <v-col cols="12" sm="6">
          <v-text-field v-model="form.firstName" hide-details="auto" label="First name" :rules="[required]" />
        </v-col>
        <v-col cols="12" sm="6">
          <v-text-field v-model="form.lastName" hide-details="auto" label="Last name" :rules="[required]" />
        </v-col>
        <v-col cols="12" sm="6">
          <v-text-field v-model="form.phoneNumber" hide-details="auto" label="Phone number" placeholder="405-425-1234" :rules="[required]" />
        </v-col>
        <v-col cols="12" sm="6">
          <v-select v-model="form.licenseState" hide-details="auto" :items="LICENSE_STATES" label="License state" :rules="[required]" />
        </v-col>
        <v-col cols="12" sm="6">
          <v-text-field v-model="form.licenseExpirationDate" hide-details="auto" label="License expiration" type="date" :rules="[required]" />
        </v-col>
      </v-row>
      <v-alert v-if="saveError" type="error" density="compact" class="mt-6">{{ saveError }}</v-alert>
      <div class="d-flex justify-end ga-2 pt-6">
        <v-btn color="secondary" variant="text" :disabled="saving" @click="cancel">Cancel</v-btn>
        <v-btn color="primary" variant="elevated" class="oc-cta" type="submit" :loading="saving">
          {{ driver ? "Save" : "Sign up" }}
        </v-btn>
      </div>
    </v-form>
  </PageShell>
</template>
