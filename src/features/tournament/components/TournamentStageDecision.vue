<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { useI18n } from '@/shared/i18n/useI18n'
import type { TournamentStanding } from '../domain/types'
import TournamentFinishConfirm from './TournamentFinishConfirm.vue'

const props = defineProps<{
  leaders: TournamentStanding[]
  plannedMatches: number
}>()

const emit = defineEmits<{
  finish: [winnerId: string]
}>()

const { t } = useI18n()

const step = shallowRef<'review' | 'confirm'>('review')
const pickedLeaderId = shallowRef<string | null>(null)

const isTie = computed(() => props.leaders.length > 1)

const winner = computed(() =>
  isTie.value
    ? (props.leaders.find((l) => l.participantId === pickedLeaderId.value) ?? null)
    : (props.leaders[0] ?? null),
)

const finishDescription = computed(() => {
  const [leader] = props.leaders
  if (isTie.value || !leader) {
    return t('stage_option_finish_tie_text', { names: props.leaders.map((l) => l.name).join(', ') })
  }
  return t('stage_option_finish_text', { name: leader.name, points: leader.points })
})

function onConfirm(): void {
  if (winner.value) emit('finish', winner.value.participantId)
}
</script>

<template>
  <section class="card shadow-sm border-success">
    <div class="card-header bg-success-subtle text-success-emphasis fw-bold">
      ✅ {{ t('stage_decision_title') }}
    </div>

    <div class="card-body">
      <p class="mb-1">{{ t('stage_decision_text', { total: plannedMatches }) }}</p>
      <p class="mb-3">{{ finishDescription }}</p>

      <button v-if="step === 'review'" type="button" class="btn btn-success" @click="step = 'confirm'">
        {{ t('btn_finish_tournament') }}
      </button>

      <template v-else>
        <fieldset v-if="isTie" class="mb-3">
          <legend class="fs-6 fw-bold">{{ t('stage_tie_legend') }}</legend>
          <div v-for="leader in leaders" :key="leader.participantId" class="form-check">
            <input
              :id="`standings-winner-${leader.participantId}`"
              v-model="pickedLeaderId"
              class="form-check-input"
              type="radio"
              name="standingsWinner"
              :value="leader.participantId"
            />
            <label class="form-check-label" :for="`standings-winner-${leader.participantId}`">
              {{ t('stage_tie_option', { name: leader.name, points: leader.points }) }}
            </label>
          </div>
        </fieldset>

        <TournamentFinishConfirm
          :winner-name="winner?.name ?? null"
          @confirm="onConfirm"
          @cancel="step = 'review'"
        />
      </template>
    </div>
  </section>
</template>
