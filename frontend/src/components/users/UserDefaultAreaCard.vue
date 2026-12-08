<script setup>
/**
 * Feature 24 (US-24.2): the area a user's new requests start in. Admins set it here; users can't set their own.
 */
import { computed, ref, watch } from "vue";
import { useNoticeStore } from "../../stores/notice.js";
import userServices from "../../services/userServices.js";
import { useRequest } from "../../composables/useRequest.js";
import SectionCard from "../layout/SectionCard.vue";

const { notify } = useNoticeStore();

const props = defineProps({
  user: { type: Object, required: true },
  areas: { type: Array, default: () => [] },
});

const emit = defineEmits(["saved"]);

const saved = computed(() => props.user.defaultAreaId ?? null);
const selected = ref(saved.value);

const {
  data: savedUser,
  loading: saving,
  error: saveError,
  run: updateDefaultArea,
} = useRequest(userServices.updateUserDefaultArea, { fallback: "Failed to save default area." });

const options = computed(() => [
  { title: "None", value: null },
  ...props.areas.map((area) => ({ title: area.name, value: area.id })),
]);
const dirty = computed(() => (selected.value ?? null) !== saved.value);

// A fresh user (after save or navigation) resets the select.
watch(saved, (value) => {
  selected.value = value;
});

const cancel = () => {
  selected.value = saved.value;
  saveError.value = "";
};

const save = async () => {
  if (await updateDefaultArea(props.user.id, selected.value ?? null)) {
    emit("saved", savedUser.value);
    notify("Default area saved.");
  }
};
</script>

<template>
  <SectionCard title="Default area" subtitle="New requests start in this area. They can still pick another." data-test="default-area">
    <v-select
      v-model="selected"
      :items="options"
      label="Default area"
      hide-details="auto"
      data-test="default-area-select"
    />

    <v-alert v-if="saveError" type="error" density="compact" class="mt-4">{{ saveError }}</v-alert>

    <template #actions>
      <v-btn color="secondary" variant="text" :disabled="!dirty || saving" @click="cancel">Cancel</v-btn>
      <v-btn
        color="primary"
        variant="elevated"
        class="oc-cta"
        :disabled="!dirty"
        :loading="saving"
        data-test="save-default-area"
        @click="save"
      >
        Save
      </v-btn>
    </template>
  </SectionCard>
</template>
