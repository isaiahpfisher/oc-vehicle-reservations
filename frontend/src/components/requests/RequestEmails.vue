<script setup>
import { onMounted, ref } from "vue";
import emailServices from "../../services/emailServices.js";
import SectionCard from "../layout/SectionCard.vue";
import Utils from "../../config/utils.js";

const props = defineProps({
  requestId: { type: [String, Number], required: true },
});

const emails = ref([]);
const draft = ref("");
const error = ref("");
const loading = ref(true);
const sending = ref(false);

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

const send = async () => {
  const body = draft.value.trim();
  if (!body) {
    error.value = "Missing email.";
    return;
  }

  sending.value = true;
  error.value = "";
  try {
    await emailServices.sendEmail(props.requestId, { body });
    draft.value = "";
    await load();
  } catch (err) {
    error.value = Utils.errorMessage(err, "Failed to send email.");
  } finally {
    sending.value = false;
  }
};

onMounted(load);
</script>

<template>
  <SectionCard title="Emails" data-test="emails">
    <v-alert v-if="error" type="error" density="compact" class="mb-4" data-test="email-error">{{ error }}</v-alert>
    <p v-if="!loading && !emails.length" class="text-body-medium text-medium-emphasis">No emails yet.</p>
    <div v-for="email in emails" :key="email.id" class="mb-4" data-test="email">
      <div class="d-flex align-center ga-2">
        <div class="text-title-small" data-test="email-subject">{{ email.subject }}</div>
        <v-chip v-if="email.read" size="small" :color="email.read === 'unread' ? 'primary' : 'secondary'" data-test="email-read">
          {{ email.read === "unread" ? "Unread" : "Read" }}
        </v-chip>
      </div>
      <pre class="email-body text-body-medium mt-1">{{ email.body }}</pre>
    </div>
    <v-form class="d-flex flex-column ga-3" @submit.prevent="send">
      <v-textarea v-model="draft" label="Email" rows="3" data-test="email-body" />
      <div class="d-flex justify-end">
        <v-btn type="submit" color="primary" class="oc-cta" :loading="sending" data-test="send-email">Send email</v-btn>
      </div>
    </v-form>
  </SectionCard>
</template>

<style scoped>
.email-body {
  white-space: pre-wrap;
  font-family: inherit;
  margin: 0;
}
</style>
