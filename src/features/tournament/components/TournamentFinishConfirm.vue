<script setup lang="ts">
import { useI18n } from '@/shared/i18n/useI18n'

defineProps<{
  /** `null` — победитель ещё не выбран, подтверждать нечего. */
  winnerName: string | null
}>()

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const { t } = useI18n()
</script>

<template>
  <div class="finish-confirm rounded p-3" role="group" :aria-label="t('btn_finish_tournament')">
    <p class="mb-3">
      <template v-if="winnerName">
        {{ t('finish_confirm_winner', { name: winnerName }) }}
        <br />
        {{ t('finish_confirm_text') }}
      </template>
      <template v-else>
        {{ t('finish_confirm_pick') }}
      </template>
    </p>
    <div class="d-flex flex-wrap gap-2">
      <button type="button" class="btn btn-success" :disabled="!winnerName" @click="emit('confirm')">
        {{ t('btn_finish_confirm') }}
      </button>
      <button type="button" class="btn btn-outline-secondary" @click="emit('cancel')">
        {{ t('btn_back') }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.finish-confirm {
  background: #fff9e6;
  border: 1px solid #ffeeba;
  color: #664d03;
}
</style>
