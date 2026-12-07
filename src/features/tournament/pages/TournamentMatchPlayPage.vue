<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useGameStore } from '@/features/game/stores/gameStore'
import GameArena from '@/features/game/components/GameArena.vue'
import RemoteControlPanel from '@/features/remote/components/RemoteControlPanel.vue'
import { useRemoteHost } from '@/features/remote/composables/useRemoteHost'
import { useI18n } from '@/shared/i18n/useI18n'
import { RouteName } from '@/shared/router/routeNames'
import { useTournamentStore } from '../stores/tournamentStore'
import { useTournamentMatchLauncher } from '../composables/useTournamentMatchLauncher'
import { findPlayoffMatch, isDecidingGame, playoffMatchLabel, resolvePlayoff } from '../domain/playoff'
import TournamentMatchBanner from '../components/TournamentMatchBanner.vue'
import TournamentResultPanel from '../components/TournamentResultPanel.vue'

const props = defineProps<{
  tournamentId: string
  matchId: string
}>()

const store = useTournamentStore()
const game = useGameStore()
const launcher = useTournamentMatchLauncher()
const router = useRouter()
const { t } = useI18n()

useRemoteHost()

const tournament = computed(() => store.getById(props.tournamentId))
const match = computed(() => tournament.value?.matches.find((m) => m.id === props.matchId))

const playoffMatch = computed(() => {
  const current = match.value
  if (!tournament.value || current?.stage !== 'playoff') return null
  return findPlayoffMatch(resolvePlayoff(tournament.value), current.playoffMatchId)
})

const bannerText = computed(() => {
  const current = match.value
  const name = tournament.value?.name ?? ''
  if (!current) return ''
  if (!playoffMatch.value) return t('tournament_match_banner', { name, number: current.number })
  return t('tournament_match_banner_playoff', {
    name,
    match: playoffMatchLabel(playoffMatch.value),
    game: playoffMatch.value.games.findIndex((g) => g.id === current.id) + 1,
  })
})

/** Игроки в партии создаются в порядке lineup, поэтому место берётся по индексу. */
function collectResults(lineup: readonly string[]) {
  return lineup.map((participantId, index) => ({
    participantId,
    place: game.players[index]?.place ?? null,
  }))
}

const nextGameNumber = computed(() => {
  const current = match.value
  const state = playoffMatch.value
  if (!current || !state || !game.isGameOver) return null
  const winnerId = current.lineup[game.players.findIndex((p) => p.place === 1)]
  if (!winnerId || isDecidingGame(state, winnerId)) return null
  return state.games.length + 1
})

const saving = shallowRef(false)

const detailsLocation = computed(() => ({
  name: RouteName.TournamentDetails,
  params: { tournamentId: props.tournamentId },
}))

watch(
  () => game.isGameStarted,
  (started) => {
    if (!started) void router.replace(detailsLocation.value)
  },
)

async function onSaveResult(continueMatch: boolean): Promise<void> {
  const current = match.value
  if (!current || saving.value) return

  saving.value = true
  try {
    await store.recordMatchResult(props.tournamentId, current.id, collectResults(current.lineup))

    if (continueMatch && current.stage === 'playoff') {
      const nextGame = await store.startPlayoffGame(props.tournamentId, current.playoffMatchId)
      const updated = store.getById(props.tournamentId)
      if (updated) {
        await launcher.play(updated, nextGame)
        return
      }
    }

    await router.replace(detailsLocation.value)
    game.newGame()
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <TournamentMatchBanner v-if="tournament && match" :tournament-id="tournamentId" :text="bannerText" />

  <GameArena>
    <template #game-over>
      <TournamentResultPanel
        :saving="saving"
        :next-game-number="nextGameNumber"
        @save="onSaveResult(false)"
        @save-and-continue="onSaveResult(true)"
      />
    </template>
  </GameArena>

  <RemoteControlPanel />
</template>
