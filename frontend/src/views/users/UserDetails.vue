<script setup>
/**
 * Feature 24 (US-24.7): no activity card; the cards stack in one centered column, like the profile.
 * (US-24.2): admins set the user's default area here.
 */
import { computed, watch } from "vue";
import { useNoticeStore } from "../../stores/notice.js";
import { useRouter } from "vue-router";
import userServices from "../../services/userServices.js";
import areaServices from "../../services/areaServices.js";
import { useDeleteUser } from "../../composables/useDeleteUser.js";
import { useRequest } from "../../composables/useRequest.js";
import { useAuthStore } from "../../stores/auth.js";
import UserAccessCard from "../../components/users/UserAccessCard.vue";
import UserDefaultAreaCard from "../../components/users/UserDefaultAreaCard.vue";
import PageShell from "../../components/layout/PageShell.vue";
import DetailHeader from "../../components/layout/DetailHeader.vue";
import SectionCard from "../../components/layout/SectionCard.vue";
import { driverStatusLabel } from "../../models/drivers.js";
import { fullName, initials, memberSince, roleLabel, sortRolesForDisplay } from "../../models/users.js";

// UI/UX backlog #48: the app-wide success toast.
const { notify } = useNoticeStore();
const props = defineProps({
  id: { type: [String, Number], required: true },
});

const router = useRouter();
const auth = useAuthStore();

const { data: user, loading: userLoading, error: userError, run: loadUser } = useRequest(userServices.getUser, {
  fallback: "Failed to load user.",
});
const { data: areas, loading: areasLoading, error: areasError, run: loadAreas } = useRequest(areaServices.getAreas, {
  initial: [],
  fallback: "Failed to load areas.",
});
const loading = computed(() => userLoading.value || areasLoading.value);
const loadError = computed(() => userError.value || areasError.value);

const userId = computed(() => Number(props.id));
const isSelf = computed(() => userId.value === auth.user?.userId);
const name = computed(() => (user.value ? fullName(user.value) : "User"));

const breadcrumbs = computed(() => [
  { title: "Users", to: { name: "users" } },
  { title: name.value, disabled: true },
]);

const driverRows = computed(() => {
  const driver = user.value?.driver;
  if (!driver) return [];

  return [
    { label: "Status", value: driverStatusLabel(driver.status) },
    { label: "License state", value: driver.licenseState },
    { label: "License expiration", value: driver.licenseExpirationDate },
    { label: "Phone number", value: driver.phoneNumber },
  ];
});

const onRolesSaved = (updated) => {
  user.value = { ...user.value, roles: updated.roles };
  if (isSelf.value) auth.setRoles(updated.roles);
};

const onDefaultAreaSaved = (updated) => {
  user.value = { ...user.value, defaultAreaId: updated.defaultAreaId ?? null };
  if (isSelf.value) auth.setDefaultAreaId(updated.defaultAreaId ?? null);
};

const confirmDeleteUser = useDeleteUser();

const deleteUser = async () => {
  if (await confirmDeleteUser(user.value)) {
    notify("User deleted.");
    await router.push({ name: "users" });
  }
};

watch(userId, (id) => Promise.all([loadUser(id), loadAreas()]), { immediate: true });
</script>

<template>
  <PageShell :breadcrumbs :loading :error="loadError" :max-width="720" centered>
    <template #loading>
      <div class="d-flex flex-column ga-6">
        <v-card><v-skeleton-loader type="list-item-avatar-three-line" /></v-card>
        <v-card><v-skeleton-loader type="article, actions" /></v-card>
      </div>
    </template>

    <div class="d-flex flex-column ga-6">
      <!-- Who this is (name and email come from Google, read-only) -->
      <DetailHeader
        :title="name"
        :subtitle="user.email"
        :meta="`Member since ${memberSince(user.createdAt)}`"
        :initials="initials(user)"
      >
        <template #append>
          <v-chip v-for="role in sortRolesForDisplay(user.roles)" :key="role.id" size="small" color="primary" variant="tonal">
            {{ roleLabel(role) }}
          </v-chip>
          <v-chip v-if="!user.roles.length" size="small" variant="outlined">Requester</v-chip>
        </template>
      </DetailHeader>

      <!-- What they can do -->
      <UserAccessCard :user :areas :is-self="isSelf" @saved="onRolesSaved" />

      <UserDefaultAreaCard :user :areas @saved="onDefaultAreaSaved" />

      <SectionCard title="Driver">
        <div v-if="user.driver" class="d-flex flex-column ga-2 text-body-medium">
          <div v-for="row in driverRows" :key="row.label" class="d-flex justify-space-between ga-4">
            <span class="text-medium-emphasis">{{ row.label }}</span>
            <span>{{ row.value }}</span>
          </div>
        </div>
        <div v-else class="text-body-medium text-medium-emphasis">No linked driver.</div>
        <!-- Feature 24: add a driver already linked to this user. The page itself is admin-only. -->
        <template v-if="!user.driver" #actions>
          <v-btn
            color="primary"
            variant="outlined"
            class="oc-cta"
            prepend-icon="mdi-account-plus-outline"
            :to="{ name: 'driverCreate', query: { userId: user.id } }"
            data-test="add-driver"
          >
            Add driver
          </v-btn>
        </template>
      </SectionCard>

      <SectionCard
        title="Account"
        subtitle="Deleting removes this user's roles and sessions. Signing in with Google again creates a new account."
      >
        <v-btn color="error" variant="outlined" prepend-icon="mdi-delete-outline" :disabled="isSelf" @click="deleteUser">
          Delete user
        </v-btn>
        <div v-if="isSelf" class="text-body-small text-medium-emphasis mt-2">You cannot delete yourself.</div>
      </SectionCard>
    </div>
  </PageShell>
</template>
