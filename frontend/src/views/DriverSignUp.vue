<script setup>
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import PageShell from "../components/layout/PageShell.vue";
import FormSection from "../components/layout/FormSection.vue";
import driverSignUpServices from "../services/driverSignUpServices.js";
import { useAuthStore } from "../stores/auth.js";
import { useNoticeStore } from "../stores/notice.js";
import {
  driverStatusColor,
  driverStatusLabel,
  isValidEmail,
  isValidPhoneNumber,
  LICENSE_STATES,
  normalizePhoneNumber,
} from "../models/drivers.js";

const router = useRouter();
const auth = useAuthStore();
// UI/UX backlog #48: the app-wide success toast.
const { notify } = useNoticeStore();
const formRef = ref(null);
const loading = ref(true);
const loadError = ref("");
const saveError = ref("");
const saving = ref(false);
const driver = ref(null);

// Feature 24 (US-24.8): the form starts with the account's name and email.
const blank = () => ({
  firstName: auth.user?.firstName ?? "",
  lastName: auth.user?.lastName ?? "",
  email: auth.user?.email ?? "",
  phoneNumber: "",
  licenseState: "OK",
  licenseExpirationDate: "",
});

const form = ref(blank());

// The same rules and messages as the admin Driver form (DriverForm.vue).
const required = (value) => !!String(value ?? "").trim() || "Required field.";
const maxLength = (value) => String(value ?? "").trim().length <= 255 || "Must be 255 characters or fewer.";
const emailFormat = (value) => isValidEmail(value) || "Enter an email address, like name@oc.edu.";
const phoneFormat = (value) =>
  isValidPhoneNumber(normalizePhoneNumber(value)) || "Enter a 10-digit phone number, like 405-425-1234.";

const fill = (record) => {
  form.value = {
    firstName: record.firstName,
    lastName: record.lastName,
    email: record.email ?? auth.user?.email ?? "",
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

const breadcrumbs = [
  { title: "Your profile", to: { name: "profile" } },
  { title: "Driver sign-up", disabled: true },
];

const save = async () => {
  form.value.phoneNumber = normalizePhoneNumber(form.value.phoneNumber);
  const { valid } = await formRef.value.validate();
  if (!valid) return;

  saving.value = true;
  saveError.value = "";
  const payload = {
    firstName: form.value.firstName.trim(),
    lastName: form.value.lastName.trim(),
    email: form.value.email.trim().toLowerCase(),
    phoneNumber: form.value.phoneNumber,
    licenseState: form.value.licenseState,
    licenseExpirationDate: form.value.licenseExpirationDate,
  };

  try {
    const signingUp = !driver.value;
    if (signingUp) {
      await driverSignUpServices.createMine(payload);
    } else {
      await driverSignUpServices.updateMine(payload);
    }
    notify(signingUp ? "Driver sign-up sent." : "Driver details saved.");
    await router.push({ name: "profile" });
  } catch (error) {
    saveError.value = error.response?.data?.message || "Failed to save driver.";
  } finally {
    saving.value = false;
  }
};

const cancel = () => router.push({ name: "profile" });
</script>

<template>
  <PageShell
    title="Driver sign-up"
    subtitle="Sign up to drive for trips. An area admin reviews your details before you can be chosen."
    :breadcrumbs
    :loading
    :error="loadError"
    :max-width="880"
    centered
  >
    <template v-if="statusLabel" #actions>
      <v-chip :color="driverStatusColor(driver.status)" variant="tonal" label data-test="driver-status">{{ statusLabel }}</v-chip>
    </template>

    <v-form ref="formRef" @submit.prevent="save">
      <FormSection title="Name" subtitle="How you appear on vehicle requests.">
        <v-row density="comfortable">
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.firstName" hide-details="auto" label="First name" :rules="[required, maxLength]" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.lastName" hide-details="auto" label="Last name" :rules="[required, maxLength]" />
          </v-col>
        </v-row>
      </FormSection>

      <FormSection title="Contact" subtitle="Where to reach you about a trip.">
        <v-row density="comfortable">
          <v-col cols="12" sm="6">
            <v-text-field
              v-model="form.email"
              hide-details="auto"
              label="Email"
              type="email"
              inputmode="email"
              placeholder="name@oc.edu"
              :rules="[required, emailFormat, maxLength]"
            />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field
              v-model="form.phoneNumber"
              hide-details="auto"
              label="Phone number"
              placeholder="405-425-1234"
              inputmode="tel"
              :rules="[required, phoneFormat]"
              @blur="form.phoneNumber = normalizePhoneNumber(form.phoneNumber)"
            />
          </v-col>
        </v-row>
      </FormSection>

      <FormSection title="License" subtitle="You can't be chosen for a trip that ends after your license expires.">
        <v-row density="comfortable">
          <v-col cols="12" sm="6">
            <v-select v-model="form.licenseState" hide-details="auto" :items="LICENSE_STATES" label="License state" :rules="[required]" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.licenseExpirationDate" hide-details="auto" label="License expiration" type="date" :rules="[required]" />
          </v-col>
        </v-row>
      </FormSection>

      <v-divider />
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
