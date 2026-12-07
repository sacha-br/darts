<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '@/shared/i18n/useI18n'
import { RouteName } from '@/shared/router/routeNames'
import type { Tournament } from '../domain/types'
import {
  countFinishedRegularMatches,
  getTournamentStatus,
  getWinnerName,
  hasRegularStage,
} from '../domain/tournament'
import { TOURNAMENT_FORMAT_TEXTS } from '../constants/formats'
import TournamentStatusBadge from './TournamentStatusBadge.vue'

const props = defineProps<{
  tournaments: Tournament[]
}>()

const { t, formatDate } = useI18n()

const rows = computed(() =>
  props.tournaments.map((tournament) => ({
    id: tournament.id,
    name: tournament.name,
    status: getTournamentStatus(tournament),
    winnerName: getWinnerName(tournament),
    createdAt: formatDate(tournament.createdAt),
    participantsLabel: t('tournament_participants_count', { count: tournament.participants.length }),
    stageLabel: hasRegularStage(tournament.format)
      ? t('tournament_matches_count', {
          played: countFinishedRegularMatches(tournament),
          total: tournament.plannedMatches,
        })
      : t(TOURNAMENT_FORMAT_TEXTS[tournament.format].label),
  })),
)
</script>

<template>
  <div v-if="rows.length === 0" class="text-muted text-center py-4">
    {{ t('tournaments_empty') }}
  </div>

  <div v-else class="list-group shadow-sm">
    <RouterLink
      v-for="row in rows"
      :key="row.id"
      :to="{ name: RouteName.TournamentDetails, params: { tournamentId: row.id } }"
      class="list-group-item list-group-item-action d-flex justify-content-between align-items-center gap-3"
    >
      <span class="d-flex flex-column">
        <span class="fw-bold">{{ row.name }}</span>
        <span class="small text-muted">
          {{ row.createdAt }} · {{ row.participantsLabel }} · {{ row.stageLabel }}
        </span>
      </span>
      <span class="d-flex flex-column flex-sm-row align-items-end align-items-sm-center gap-1 gap-sm-2 flex-shrink-0">
        <span v-if="row.winnerName" class="small fw-bold winner-name">🏆 {{ row.winnerName }}</span>
        <TournamentStatusBadge :status="row.status" />
      </span>
    </RouterLink>
  </div>
</template>

<style scoped>
.winner-name {
  color: #856404;
}
</style>
