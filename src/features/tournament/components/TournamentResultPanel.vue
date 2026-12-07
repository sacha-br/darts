<script setup lang="ts">
import { useI18n } from '@/shared/i18n/useI18n'

defineProps<{
  saving: boolean
  /** Номер следующей игры матча плей-офф; `null` - продолжения нет. */
  nextGameNumber: number | null
}>()

const emit = defineEmits<{
  save: []
  saveAndContinue: []
}>()

const { t } = useI18n()
</script>

<template>
  <div class="p-4 bg-white shadow rounded text-center mb-3">
    <h3 class="text-success mb-3">{{ t('msg_game_over') }}</h3>
    <div class="d-grid gap-2">
      <button
        v-if="nextGameNumber !== null"
        type="button"
        class="btn btn-primary btn-lg"
        :disabled="saving"
        @click="emit('saveAndContinue')"
      >
        {{ t('btn_save_result_next_game', { number: nextGameNumber }) }}
      </button>
      <button
        type="button"
        class="btn btn-lg"
        :class="nextGameNumber !== null ? 'btn-outline-primary' : 'btn-primary'"
        :disabled="saving"
        @click="emit('save')"
      >
        {{ t('btn_save_result') }}
      </button>
    </div>
  </div>
</template>
