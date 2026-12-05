<script setup>
import { computed, ref, watch } from "vue";
import { useNoticeStore } from "../stores/notice.js";
import { useRoute, useRouter } from "vue-router";
import driverServices from "../services/driverServices.js";
import { useRequest } from "../composables/useRequest.js";
import { useUnsavedChanges } from "../composables/useUnsavedChanges.js";
import FormSection from "../components/layout/FormSection.vue";
import PageShell from "../components/layout/PageShell.vue";
import MoreActionsMenu from "../components/common/MoreActionsMenu.vue";
import { useConfirm } from "../composables/useConfirm.js";
import { DRIVER_STATUS_OPTIONS, LICENSE_STATES, isValidEmail, isValidPhoneNumber, normalizePhoneNumber } from "../models/drivers.js";
import { fullName } from "../models/users.js";

// UI/UX backlog #48: the app-wide success toast.
const { notify } = useNoticeStore();
const props = defineProps({
  /** The driver being edited; none on the create route. */
  id: { type: [String, Number], default: null },
});

const router = useRouter();
const route = useRoute();
const formRef = ref(null);

const blank = () => ({
  userId: null,
  firstName: "",
  lastName: "",
  email: "",
  phoneNumber: "",
  licenseState: "OK",
  licenseExpirationDate: "",
  status: "pending",
  hasCDL: false,
});

const form = ref(blank());
// UI/UX backlog #31: ask before leaving with unsaved changes. `baseline` is the form as loaded.
const baseline = ref("");
const snapshot = () => {
  baseline.value = JSON.stringify(form.value);
};
const dirty = computed(() => baseline.value !== "" && JSON.stringify(form.value) !== baseline.value);
const { allowLeave } = useUnsavedChanges(dirty);


const loadForm = async (id) => {
  const [users, driver] = await Promise.all([
    driverServices.getAvailableUsers(id ?? undefined),
    id ? driverServices.getDriver(id) : null,
  ]);
  return { users: users.data, driver: driver?.data ?? null };
};

const {
  data: loaded,
  loading,
  error: loadError,
  run: load,
} = useRequest(loadForm, {
  initial: { users: [], driver: null },
  fallback: "Failed to load driver.",
  select: (result) => result,
});

const {
  loading: saving,
  error: saveError,
  run: saveDriver,
} = useRequest(
  (payload) => (props.id ? driverServices.updateDriver(props.id, payload) : driverServices.createDriver(payload)),
  { fallback: "Failed to save driver." },
);

const title = computed(() => {
  if (!props.id) return "New Driver";
  return loaded.value.driver ? fullName(loaded.value.driver) : "";
});

const breadcrumbs = computed(() => [
  { title: "Drivers", to: { name: "drivers" } },
  { title: title.value || "Driver", disabled: true },
]);

const userLabel = (user) => `${fullName(user)} (${user.email})`;

const required = (value) => !!String(value ?? "").trim() || "Required";
const maxLength = (value) => String(value ?? "").trim().length <= 255 || "Must be 255 characters or fewer.";
const phoneFormat = (value) =>
  isValidPhoneNumber(normalizePhoneNumber(value)) || "Enter a 10-digit phone number, like 405-425-1234.";

const emailFormat = (value) => isValidEmail(value) || "Enter an email address, like name@oc.edu.";

/** Linking a user with no email typed yet fills in theirs; one already typed is left alone. */
const onUserPicked = (userId) => {
  const user = loaded.value.users.find(({ id }) => id === userId);
  if (user?.email && !form.value.email.trim()) form.value.email = user.email;
};

/**
 * Feature 24: the user page's "Add driver" opens this form with `?userId=`. That user is picked as if chosen here, if
 * they can still be linked; the pre-fill alone isn't an unsaved change.
 */
const preselectUser = () => {
  const userId = Number(route.query.userId);
  if (!loaded.value.users.some(({ id }) => id === userId)) return;
  form.value.userId = userId;
  onUserPicked(userId);
};

const toPayload = (values) => ({
  ...values,
  firstName: values.firstName.trim(),
  lastName: values.lastName.trim(),
  email: values.email.trim().toLowerCase(),
  phoneNumber: normalizePhoneNumber(values.phoneNumber),
});

const save = async () => {
  const { valid } = await formRef.value.validate();
  if (!valid) return;

  if (await saveDriver(toPayload(form.value))) {
    notify(props.id ? "Driver saved." : "Driver created.");
    allowLeave();
    await router.push({ name: "drivers" });
  }
};

const cancel = () => {
  allowLeave();
  router.push({ name: "drivers" });
};

watch(
  () => props.id,
  async (id) => {
    if (await load(id)) {
      const { driver } = loaded.value;
      form.value = driver
        ? {
            userId: driver.userId,
            firstName: driver.firstName,
            lastName: driver.lastName,
            email: driver.email ?? "",
            phoneNumber: driver.phoneNumber,
            licenseState: driver.licenseState,
            licenseExpirationDate: driver.licenseExpirationDate,
            status: driver.status,
            hasCDL: driver.hasCDL === true,
          }
        : blank();
      if (!driver) preselectUser();
      snapshot();
    }
  },
  { immediate: true },
);

/** UI/UX backlog #36: delete lives in the page's ⋮ menu, not on every list row. */
const confirmDelete = useConfirm();
const deleteDriver = async () => {
  const deleted = await confirmDelete({
    title: "Delete driver",
    message: `Delete "${title.value}"? This action is permanent.`,
    confirmText: "Delete Driver",
    confirmColor: "error",
    onConfirm: () => driverServices.removeDriver(props.id),
  });

  if (deleted) {
    notify("Driver deleted.");
    allowLeave();
    await router.push({ name: "drivers" });
  }
};
</script>

<template>
  <PageShell
    :title
    subtitle="Their name, contact, account, license, and approval."
    :breadcrumbs
    :loading
    :error="loadError"
    :max-width="1040"
    centered
  >
    <template v-if="id" #actions>
      <MoreActionsMenu>
        <v-list-item
          prepend-icon="mdi-delete-outline"
          title="Delete driver"
          base-color="error"
          data-test="delete-driver"
          @click="deleteDriver"
        />
      </MoreActionsMenu>
    </template>

    <v-form ref="formRef" @submit.prevent="save">
      <FormSection title="Name" subtitle="How the driver appears in the drivers list and on vehicle requests.">
        <v-row density="comfortable">
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.firstName" hide-details="auto" label="First Name" :rules="[required, maxLength]" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.lastName" hide-details="auto" label="Last Name" :rules="[required, maxLength]" />
          </v-col>
        </v-row>
      </FormSection>

      <FormSection title="Contact" subtitle="How to reach the driver about a trip.">
        <v-row density="comfortable">
          <v-col cols="12" sm="6">
            <v-text-field
              v-model="form.email"
              hide-details="auto"
              label="Email"
              type="email"
              inputmode="email"
              autocomplete="off"
              placeholder="name@oc.edu"
              :rules="[required, emailFormat, maxLength]"
              data-test="driver-email"
            />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field
              v-model="form.phoneNumber"
              hide-details="auto"
              label="Phone Number"
              placeholder="405-425-1234"
              inputmode="tel"
              :rules="[required, phoneFormat]"
              @blur="form.phoneNumber = normalizePhoneNumber(form.phoneNumber)"
            />
          </v-col>
        </v-row>
      </FormSection>

      <FormSection
        title="User account"
        subtitle="Optional. A linked user sees these driver details on their profile. Search by name or email; only users without a driver can be chosen."
      >
        <v-autocomplete
          v-model="form.userId"
          hide-details="auto"
          :items="loaded.users"
          :item-title="userLabel"
          item-value="id"
          label="User"
          no-data-text="No matching users."
          clearable
          @update:model-value="onUserPicked"
        />
      </FormSection>

      <FormSection title="License" subtitle="Drivers with an expired license can't be chosen for vehicle requests.">
        <v-row density="comfortable">
          <v-col cols="12" sm="6">
            <v-select v-model="form.licenseState" hide-details="auto" :items="LICENSE_STATES" label="License State" :rules="[required]" />
          </v-col>
          <v-col cols="12" sm="6">
            <v-text-field v-model="form.licenseExpirationDate" hide-details="auto" label="License Expiration Date" type="date" :rules="[required]" />
          </v-col>
          <v-col cols="12">
            <v-checkbox v-model="form.hasCDL" label="CDL" color="primary" density="compact" hide-details="auto" />
          </v-col>
        </v-row>
      </FormSection>

      <FormSection title="Approval" subtitle="Only approved drivers can be chosen for vehicle requests.">
        <v-row density="comfortable">
          <v-col cols="12" sm="6">
            <v-select v-model="form.status" hide-details="auto" :items="DRIVER_STATUS_OPTIONS" label="Status" :rules="[required]" />
          </v-col>
        </v-row>
      </FormSection>

      <v-divider />
      <v-alert v-if="saveError" type="error" density="compact" class="mt-6">{{ saveError }}</v-alert>
      <div class="d-flex justify-end ga-2 pt-6">
        <v-btn color="secondary" variant="text" :disabled="saving" @click="cancel">Cancel</v-btn>
        <v-btn color="primary" variant="elevated" class="oc-cta" type="submit" :loading="saving">Save</v-btn>
      </div>
    </v-form>
  </PageShell>
</template>
