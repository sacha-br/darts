<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { useGameStore } from '@/features/game/stores/gameStore'
import GameRulesSummary from '@/features/game/components/GameRulesSummary.vue'
import { useI18n } from '@/shared/i18n/useI18n'
import { RouteName } from '@/shared/router/routeNames'
import PageHeader from '@/shared/components/PageHeader.vue'
import { useTournamentStore } from '../stores/tournamentStore'
import { useTournamentMatchLauncher } from '../composables/useTournamentMatchLauncher'
import { TOURNAMENT_FORMAT_TEXTS } from '../constants/formats'
import type { PlayoffRoundSettings } from '../domain/types'
import {
  canCreateMatch,
  canEditParticipants,
  canReorderPlayoffSeeds,
  canResetPlayoff,
  canStartPlayoff,
  countFinishedRegularMatches,
  getDefaultPlayoffSeeds,
  getTournamentStatus,
  getWinnerName,
  hasRegularStage,
} from '../domain/tournament'
import { computeStandings, getStandingsLeaders } from '../domain/standings'
import ParticipantsEditor from '../components/ParticipantsEditor.vue'
import TournamentMatchList from '../components/TournamentMatchList.vue'
import TournamentPlayoffBracket from '../components/TournamentPlayoffBracket.vue'
import TournamentPlayoffSetup from '../components/TournamentPlayoffSetup.vue'
import TournamentStageDecision from '../components/TournamentStageDecision.vue'
import TournamentStandingsTable from '../components/TournamentStandingsTable.vue'
import TournamentStatusBadge from '../components/TournamentStatusBadge.vue'
import TournamentWinnerCard from '../components/TournamentWinnerCard.vue'

const props = defineProps<{
  tournamentId: string
}>()

const store = useTournamentStore()
const game = useGameStore()
const launcher = useTournamentMatchLauncher()
const { t, formatDate } = useI18n()

const tournament = computed(() => store.getById(props.tournamentId))

const startingPlayoff = shallowRef(false)

const view = computed(() => {
  const current = tournament.value
  if (!current) return null
  const dates = [t('tournament_started_at', { date: formatDate(current.createdAt) })]
  if (current.finishedAt) {
    dates.push(t('tournament_finished_at', { date: formatDate(current.finishedAt) }))
  }
  return {
    status: getTournamentStatus(current),
    title: t('tournament_title', { name: current.name }),
    dates: dates.join(' · '),
    format: t(TOURNAMENT_FORMAT_TEXTS[current.format].label),
    hasRegularStage: hasRegularStage(current.format),
    participantsLocked: !canEditParticipants(current),
    canCreateMatch: canCreateMatch(current),
    canStartPlayoff: canStartPlayoff(current),
    canReorderSeeds: canReorderPlayoffSeeds(current),
    canResetPlayoff: canResetPlayoff(current),
    matchesProgress: t('tournament_matches_progress', {
      played: countFinishedRegularMatches(current),
      total: current.plannedMatches,
    }),
  }
})

const standings = computed(() => (tournament.value ? computeStandings(tournament.value) : []))

const leaders = computed(() => getStandingsLeaders(standings.value))

const defaultSeeds = computed(() => (tournament.value ? getDefaultPlayoffSeeds(tournament.value) : []))

const winner = computed(() => {
  const current = tournament.value
  const name = current && getWinnerName(current)
  if (!current?.winner || !current.finishedAt || !name) return null
  return {
    name,
    decidedBy: current.winner.decidedBy,
    finishedAt: current.finishedAt,
    points: standings.value.find((s) => s.participantId === current.winner?.participantId)?.points ?? null,
  }
})

const activeMatchId = computed(() => {
  const context = game.context
  return game.isGameStarted &&
    context.kind === 'tournament' &&
    context.tournamentId === props.tournamentId
    ? context.matchId
    : null
})

function onAddParticipant(name: string): void {
  void store.addParticipant(props.tournamentId, name)
}

function onRemoveParticipant(participantId: string): void {
  void store.removeParticipant(props.tournamentId, participantId)
}

function onStartMatch(matchId: string): void {
  const current = tournament.value
  const match = current?.matches.find((m) => m.id === matchId)
  if (!current || !match || !launcher.confirmReplaceActiveGame()) return
  void launcher.play(current, match)
}

function onRemoveMatch(matchId: string): void {
  if (!confirm(t('confirm_delete_match'))) return
  void store.removeMatch(props.tournamentId, matchId)
}

function onFinish(winnerId: string): void {
  void store.finish(props.tournamentId, winnerId)
}

async function onStartPlayoff(input: { seeds: string[]; rounds: PlayoffRoundSettings[] }): Promise<void> {
  if (startingPlayoff.value) return
  startingPlayoff.value = true
  try {
    await store.startPlayoff(props.tournamentId, input)
  } finally {
    startingPlayoff.value = false
  }
}

function onResetPlayoff(): void {
  void store.resetPlayoff(props.tournamentId)
}

async function onPlayPlayoffMatch(playoffMatchId: string): Promise<void> {
  if (!launcher.confirmReplaceActiveGame()) return
  const playoffGame = await store.startPlayoffGame(props.tournamentId, playoffMatchId)
  const current = store.getById(props.tournamentId)
  if (current) await launcher.play(current, playoffGame)
}
</script>

<template>
  <div v-if="tournament && view">
    <RouterLink :to="{ name: RouteName.Tournaments }" class="small text-decoration-none">
      {{ t('nav_all_tournaments') }}
    </RouterLink>

    <div class="d-flex justify-content-between align-items-start gap-2 mt-1">
      <PageHeader :title="view.title" :subtitle="view.dates" />
      <TournamentStatusBadge :status="view.status" />
    </div>

    <div class="row g-3">
      <div class="col-lg-4 d-grid gap-3 align-content-start">
        <ParticipantsEditor
          :participants="tournament.participants"
          :locked="view.participantsLocked"
          @add="onAddParticipant"
          @remove="onRemoveParticipant"
        />

        <section class="card shadow-sm border-0">
          <div class="card-header bg-white fw-bold">{{ t('tournament_rules_title') }}</div>
          <div class="card-body">
            <dl class="row mb-0 small">
              <dt class="col-6 fw-normal text-muted">{{ t('label_tournament_format') }}</dt>
              <dd class="col-6 mb-1 fw-bold text-end">{{ view.format }}</dd>
            </dl>
            <GameRulesSummary :rules="tournament.rules" />
          </div>
        </section>
      </div>

      <div class="col-lg-8 d-grid gap-3 align-content-start">
        <TournamentWinnerCard v-if="winner" v-bind="winner" />
        <TournamentStageDecision
          v-else-if="view.status === 'regular_completed'"
          :leaders="leaders"
          :planned-matches="tournament.plannedMatches"
          @finish="onFinish"
        />
        <TournamentPlayoffSetup
          v-else-if="view.canStartPlayoff"
          :participants="tournament.participants"
          :default-seeds="defaultSeeds"
          :default-start-score="tournament.rules.startScore"
          :can-reorder="view.canReorderSeeds"
          :submitting="startingPlayoff"
          @start="onStartPlayoff"
        />

        <TournamentPlayoffBracket
          v-if="tournament.playoff"
          :tournament="tournament"
          :active-match-id="activeMatchId"
          :can-reset="view.canResetPlayoff"
          @play="onPlayPlayoffMatch"
          @resume="launcher.resume()"
          @reset="onResetPlayoff"
        />

        <section v-if="view.hasRegularStage" class="card shadow-sm border-0">
          <div class="card-header bg-white fw-bold d-flex justify-content-between align-items-center">
            <span>
              {{ t('tournament_matches_title') }}
              <span class="fw-normal text-muted ms-1">{{ view.matchesProgress }}</span>
            </span>
            <RouterLink
              v-if="view.canCreateMatch"
              :to="{ name: RouteName.TournamentMatchCreate, params: { tournamentId } }"
              class="btn btn-sm btn-primary"
            >
              {{ t('btn_new_match') }}
            </RouterLink>
          </div>
          <div class="card-body py-2">
            <TournamentMatchList
              :tournament="tournament"
              :active-match-id="activeMatchId"
              @start="onStartMatch"
              @resume="launcher.resume()"
              @remove="onRemoveMatch"
            />
          </div>
        </section>

        <TournamentStandingsTable v-if="view.hasRegularStage" :standings="standings" />
      </div>
    </div>
  </div>
</template>
