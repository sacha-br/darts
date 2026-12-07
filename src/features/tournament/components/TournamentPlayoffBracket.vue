<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/shared/i18n/useI18n'
import type { PlayoffSlotSource, Tournament } from '../domain/types'
import { playoffMatchLabel, resolvePlayoff, type PlayoffMatchState } from '../domain/playoff'

const props = defineProps<{
  tournament: Tournament
  /** Партия, идущая сейчас в движке игры. */
  activeMatchId: string | null
  canReset: boolean
}>()

const emit = defineEmits<{
  play: [playoffMatchId: string]
  resume: []
  reset: []
}>()

const { t } = useI18n()

const rounds = computed(() => resolvePlayoff(props.tournament))

const names = computed(() => new Map(props.tournament.participants.map((p) => [p.id, p.name])))

const labels = computed(() => {
  const byId = new Map<string, string>()
  for (const round of rounds.value) {
    for (const match of round.matches) byId.set(match.id, playoffMatchLabel(match))
  }
  return byId
})

function slotName(source: PlayoffSlotSource, participantId: string | null): { text: string; known: boolean } {
  if (participantId) return { text: names.value.get(participantId) ?? '?', known: true }
  if (source.kind === 'seed') return { text: '?', known: false }
  const label = labels.value.get(source.matchId) ?? '?'
  return {
    text: source.kind === 'winner' ? t('playoff_slot_winner', { label }) : t('playoff_slot_loser', { label }),
    known: false,
  }
}

function slotView(match: PlayoffMatchState, side: 'home' | 'away') {
  const slot = match[side]
  const name = slotName(slot.source, slot.participantId)
  return {
    ...name,
    isWinner: match.winnerId !== null && match.winnerId === slot.participantId,
    isLoser: match.loserId !== null && match.loserId === slot.participantId,
  }
}

function action(match: PlayoffMatchState) {
  if (match.pendingGame && match.pendingGame.id === props.activeMatchId) return { kind: 'resume' } as const
  if (match.status === 'ready') return { kind: 'play', text: t('btn_play_match') } as const
  if (match.status === 'in_progress') {
    const finishedGames = match.games.filter((g) => g.status === 'finished').length
    return { kind: 'play', text: t('btn_play_game', { number: finishedGames + 1 }) } as const
  }
  if (match.status === 'waiting') return { kind: 'waiting' } as const
  return { kind: 'none' } as const
}

const view = computed(() =>
  rounds.value.map((round) => {
    const eliminatedName = round.eliminatedId ? (names.value.get(round.eliminatedId) ?? '?') : null
    return {
      number: round.number,
      title: round.isFinal ? t('playoff_final_title') : t('playoff_round_title', { number: round.number }),
      settings: t('playoff_round_settings_badge', {
        bestOf: t('best_of_badge', { count: round.bestOf }),
        score: round.startScore,
      }),
      bye: round.bye ? slotName(round.bye.source, round.bye.participantId).text : null,
      eliminated: eliminatedName
        ? round.isFinal
          ? t('playoff_runner_up', { name: eliminatedName })
          : t('playoff_eliminated', { name: eliminatedName })
        : null,
      matches: round.matches.map((match) => ({
        id: match.id,
        title: t('playoff_match_title', { label: playoffMatchLabel(match) }),
        showEliminationBadge: match.isElimination && !round.isFinal,
        hasScore: match.status === 'in_progress' || match.status === 'finished',
        score: `${match.home.wins} : ${match.away.wins}`,
        home: slotView(match, 'home'),
        away: slotView(match, 'away'),
        action: action(match),
      })),
    }
  }),
)
</script>

<template>
  <section class="card shadow-sm border-0">
    <div class="card-header bg-white fw-bold d-flex justify-content-between align-items-center gap-2">
      <span>⚔️ {{ t('playoff_title') }}</span>
      <button v-if="canReset" type="button" class="btn btn-sm btn-outline-secondary" @click="emit('reset')">
        {{ t('btn_reset_playoff') }}
      </button>
    </div>

    <div class="card-body d-grid gap-4">
      <section v-for="round in view" :key="round.number" :aria-labelledby="`playoffRound-${round.number}`">
        <h6 :id="`playoffRound-${round.number}`" class="fw-bold d-flex align-items-center gap-2 mb-2">
          {{ round.title }}
          <span class="badge text-bg-light border fw-normal">{{ round.settings }}</span>
        </h6>

        <ul class="list-group">
          <li v-for="match in round.matches" :key="match.id" class="list-group-item">
            <div class="d-flex align-items-center gap-2 small text-muted mb-1">
              {{ match.title }}
              <span v-if="match.showEliminationBadge" class="badge bg-danger-subtle text-danger-emphasis fw-normal">
                {{ t('playoff_elimination_badge') }}
              </span>
            </div>

            <div class="playoff-pair">
              <span
                class="text-end"
                :class="{
                  'fw-bold': match.home.known && !match.home.isLoser,
                  'text-muted fst-italic small': !match.home.known,
                  'text-muted text-decoration-line-through': match.home.isLoser,
                }"
              >
                <span v-if="match.home.isWinner" aria-hidden="true">✅ </span>{{ match.home.text }}
              </span>

              <div class="playoff-center d-flex flex-column align-items-center gap-1">
                <span v-if="match.hasScore" class="fw-bold fs-5 playoff-score">{{ match.score }}</span>
                <button
                  v-if="match.action.kind === 'resume'"
                  type="button"
                  class="btn btn-sm btn-success text-nowrap"
                  @click="emit('resume')"
                >
                  {{ t('btn_match_continue') }}
                </button>
                <button
                  v-else-if="match.action.kind === 'play'"
                  type="button"
                  class="btn btn-sm btn-outline-success text-nowrap"
                  @click="emit('play', match.id)"
                >
                  ▶ {{ match.action.text }}
                </button>
                <button
                  v-else-if="match.action.kind === 'waiting'"
                  type="button"
                  class="btn btn-sm btn-outline-secondary text-nowrap"
                  disabled
                  :title="t('playoff_waiting_hint')"
                >
                  {{ t('btn_play_match') }}
                </button>
              </div>

              <span
                :class="{
                  'fw-bold': match.away.known && !match.away.isLoser,
                  'text-muted fst-italic small': !match.away.known,
                  'text-muted text-decoration-line-through': match.away.isLoser,
                }"
              >
                {{ match.away.text }}<span v-if="match.away.isWinner" aria-hidden="true"> ✅</span>
              </span>
            </div>
          </li>
        </ul>

        <p v-if="round.bye" class="small text-muted mt-2 mb-0">⏭ {{ t('playoff_bye', { name: round.bye }) }}</p>
        <p v-if="round.eliminated" class="small text-danger-emphasis mt-1 mb-0">{{ round.eliminated }}</p>
      </section>
    </div>
  </section>
</template>

<style scoped>
.playoff-pair {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 0.75rem;
}

.playoff-center {
  min-width: 7.5rem;
}

.playoff-score {
  font-variant-numeric: tabular-nums;
  line-height: 1;
}
</style>
