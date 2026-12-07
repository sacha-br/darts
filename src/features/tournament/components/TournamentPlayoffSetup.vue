<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '@/shared/i18n/useI18n'
import type { PlayoffRoundSettings, TournamentParticipant } from '../domain/types'
import {
  BEST_OF_OPTIONS,
  DEFAULT_BEST_OF,
  MIN_START_SCORE,
  countPlayoffRounds,
  isValidStartScore,
  winsNeeded,
} from '../domain/playoff'
import MatchLineupEditor from './MatchLineupEditor.vue'

const props = defineProps<{
  participants: TournamentParticipant[]
  /** Посев по умолчанию: итоговая таблица или порядок добавления участников. */
  defaultSeeds: string[]
  /** Очки из правил турнира - значение по умолчанию для каждого круга. */
  defaultStartScore: number
  canReorder: boolean
  submitting?: boolean
}>()

const emit = defineEmits<{
  start: [input: { seeds: string[]; rounds: PlayoffRoundSettings[] }]
}>()

const { t } = useI18n()

const START_SCORE_SUGGESTIONS = [101, 201, 301, 501, 701, 1001] as const

const seeds = ref<string[]>([...props.defaultSeeds])
/** Только изменённые пользователем значения; остальные берутся по умолчанию. */
const roundOverrides = ref<Partial<PlayoffRoundSettings>[]>([])

/** Пока участников можно менять, сохраняем выбранный порядок: новые встают в конец, удалённые убираются. */
watch(
  () => props.defaultSeeds,
  (next) => {
    if (!props.canReorder) {
      seeds.value = [...next]
      return
    }
    const known = new Set(next)
    const kept = seeds.value.filter((id) => known.has(id))
    seeds.value = [...kept, ...next.filter((id) => !kept.includes(id))]
  },
)

const names = computed(() => new Map(props.participants.map((p) => [p.id, p.name])))

const bestOfOptions = computed(() =>
  BEST_OF_OPTIONS.map((count) => ({ value: count, label: t('best_of_option', { count, wins: winsNeeded(count) }) })),
)

const rounds = computed(() => {
  const count = countPlayoffRounds(seeds.value.length)
  return Array.from({ length: count }, (_, index) => ({
    index,
    title: index === count - 1 ? t('playoff_final_title') : t('playoff_round_title', { number: index + 1 }),
    participants: t('playoff_round_participants', { count: seeds.value.length - index }),
    bestOf: roundOverrides.value[index]?.bestOf ?? DEFAULT_BEST_OF,
    startScore: roundOverrides.value[index]?.startScore ?? props.defaultStartScore,
  })).map((round) => ({ ...round, isStartScoreValid: isValidStartScore(round.startScore) }))
})

const canStart = computed(() => !props.submitting && rounds.value.every((round) => round.isStartScoreValid))

function updateRound(index: number, patch: Partial<PlayoffRoundSettings>): void {
  const next = [...roundOverrides.value]
  next[index] = { ...next[index], ...patch }
  roundOverrides.value = next
}

function onStart(): void {
  if (!canStart.value) return
  emit('start', {
    seeds: [...seeds.value],
    rounds: rounds.value.map(({ bestOf, startScore }) => ({ bestOf, startScore })),
  })
}
</script>

<template>
  <section class="card shadow-sm border-primary">
    <div class="card-header bg-primary-subtle text-primary-emphasis fw-bold">
      ⚔️ {{ t('playoff_setup_title') }}
    </div>

    <div class="card-body">
      <p class="mb-1">
        {{ canReorder ? t('playoff_setup_text_manual') : t('playoff_setup_text_standings') }}
      </p>
      <p class="small text-muted mb-3">{{ t('playoff_rules_hint') }}</p>

      <div class="row g-3 mb-3">
        <div class="col-md-6">
          <MatchLineupEditor
            v-if="canReorder"
            v-model="seeds"
            :participants="participants"
            :title="t('playoff_seeds_title')"
            :hint="t('playoff_seeds_hint')"
          />
          <section v-else class="card shadow-sm border-0">
            <div class="card-header bg-white fw-bold">{{ t('playoff_seeds_title') }}</div>
            <ol class="list-group list-group-flush list-group-numbered">
              <li v-for="id in seeds" :key="id" class="list-group-item fw-bold">
                {{ names.get(id) ?? '?' }}
              </li>
            </ol>
            <div class="card-body py-2">
              <p class="small text-muted mb-0">{{ t('playoff_seeds_hint') }}</p>
            </div>
          </section>
        </div>

        <div class="col-md-6">
          <section class="card shadow-sm border-0">
            <div class="card-header bg-white fw-bold">{{ t('playoff_rounds_title') }}</div>
            <ul class="list-group list-group-flush">
              <li v-for="round in rounds" :key="round.index" class="list-group-item">
                <div class="d-flex justify-content-between small mb-2">
                  <span class="fw-bold">{{ round.title }}</span>
                  <span class="text-muted">{{ round.participants }}</span>
                </div>
                <div class="row g-2">
                  <div class="col-7">
                    <label class="form-label small text-muted mb-1" :for="`playoffBestOf-${round.index}`">
                      {{ t('label_round_best_of') }}
                    </label>
                    <select
                      :id="`playoffBestOf-${round.index}`"
                      class="form-select form-select-sm"
                      :value="round.bestOf"
                      @change="
                        updateRound(round.index, { bestOf: Number(($event.target as HTMLSelectElement).value) })
                      "
                    >
                      <option v-for="option in bestOfOptions" :key="option.value" :value="option.value">
                        {{ option.label }}
                      </option>
                    </select>
                  </div>
                  <div class="col-5">
                    <label class="form-label small text-muted mb-1" :for="`playoffStartScore-${round.index}`">
                      {{ t('label_play_to_score') }}
                    </label>
                    <input
                      :id="`playoffStartScore-${round.index}`"
                      type="number"
                      class="form-control form-control-sm"
                      :class="{ 'is-invalid': !round.isStartScoreValid }"
                      :value="round.startScore"
                      :min="MIN_START_SCORE"
                      step="1"
                      list="playoffStartScoreOptions"
                      @input="
                        updateRound(round.index, {
                          startScore: ($event.target as HTMLInputElement).valueAsNumber,
                        })
                      "
                    />
                    <div class="invalid-feedback">{{ t('start_score_error', { min: MIN_START_SCORE }) }}</div>
                  </div>
                </div>
              </li>
            </ul>
            <datalist id="playoffStartScoreOptions">
              <option v-for="score in START_SCORE_SUGGESTIONS" :key="score" :value="score" />
            </datalist>
          </section>
        </div>
      </div>

      <button type="button" class="btn btn-primary w-100" :disabled="!canStart" @click="onStart">
        {{ t('btn_start_playoff') }}
      </button>
    </div>
  </section>
</template>
