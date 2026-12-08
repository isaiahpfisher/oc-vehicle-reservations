<script setup>
import { onMounted, ref } from "vue";
import emailServices from "../../services/emailServices.js";
import SectionCard from "../layout/SectionCard.vue";
import Utils from "../../config/utils.js";

const props = defineProps({
  requestId: { type: [String, Number], required: true },
});

const emails = ref([]);
const error = ref("");
const loading = ref(true);

const load = async () => {
  loading.value = true;
  try {
    const { data } = await emailServices.getEmails(props.requestId);
    emails.value = data ?? [];
  } catch (err) {
    error.value = Utils.errorMessage(err, "Failed to load emails.");
  } finally {
    loading.value = false;
  }
};

/** The first line of the message, the way an inbox shows a preview. */
const preview = (body) =>
  String(body ?? "")
    .split("\n")
    .map((line) => line.trim())
    .find(Boolean) ?? "";

const sentLabel = (value) => {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  const now = new Date();
  const sameDay = date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth() && date.getDate() === now.getDate();
  if (sameDay) {
    return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
  }
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  }).format(date);
};

onMounted(load);
</script>

<template>
  <SectionCard title="Emails" data-test="emails">
    <v-alert v-if="error" type="error" density="compact" class="mb-4" data-test="email-error">{{ error }}</v-alert>
    <p v-if="!loading && !emails.length" class="text-body-medium text-medium-emphasis">No emails yet.</p>
    <v-list v-if="emails.length" class="email-inbox" lines="two" density="comfortable" bg-color="transparent">
      <template v-for="(email, index) in emails" :key="email.id">
        <v-divider v-if="index > 0" />
        <v-list-item data-test="email" class="px-0">
          <v-list-item-title class="text-body-large" data-test="email-subject">{{ email.subject }}</v-list-item-title>
          <v-list-item-subtitle v-if="preview(email.body)" data-test="email-preview">{{ preview(email.body) }}</v-list-item-subtitle>
          <template #append>
            <span class="email-sent text-body-small text-medium-emphasis" data-test="email-sent">{{ sentLabel(email.sent_at) }}</span>
          </template>
        </v-list-item>
      </template>
    </v-list>
  </SectionCard>
</template>

<style scoped>
.email-inbox {
  margin: 8px -24px -24px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.email-inbox :deep(.v-list-item) {
  padding-inline: 24px;
}

.email-sent {
  white-space: nowrap;
}
</style>
