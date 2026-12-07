import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { createId } from '@/shared/lib/id'
import type {
  PlayoffGame,
  PlayoffRoundSettings,
  Tournament,
  TournamentMatch,
  TournamentMatchResult,
} from '../domain/types'
import {
  addParticipant as addParticipantRule,
  createRegularMatch,
  createTournament,
  finishTournament,
  recordMatchResult as recordMatchResultRule,
  removeParticipant as removeParticipantRule,
  removePendingMatch,
  resetPlayoff as resetPlayoffRule,
  startPlayoff as startPlayoffRule,
  startPlayoffGame as startPlayoffGameRule,
  type NewTournamentInput,
} from '../domain/tournament'
import { getReigningChampion } from '../domain/champion'
import { createTournamentRepository } from '../storage'

export const useTournamentStore = defineStore('tournament', () => {
  const repository = createTournamentRepository()

  const tournaments = ref<Tournament[]>([])
  const isLoaded = shallowRef(false)
  let loading: Promise<void> | null = null

  const sortedTournaments = computed(() =>
    [...tournaments.value].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  )

  const champion = computed(() => getReigningChampion(tournaments.value))

  function getById(id: string): Tournament | undefined {
    return tournaments.value.find((t) => t.id === id)
  }

  function requireTournament(id: string): Tournament {
    const tournament = getById(id)
    if (!tournament) throw new Error(`Tournament "${id}" not found`)
    return tournament
  }

  function load(): Promise<void> {
    if (isLoaded.value) return Promise.resolve()
    loading ??= repository
      .list()
      .then((list) => {
        tournaments.value = list
        isLoaded.value = true
      })
      .finally(() => {
        loading = null
      })
    return loading
  }

  async function commit(next: Tournament): Promise<void> {
    const index = tournaments.value.findIndex((t) => t.id === next.id)
    if (index === -1) tournaments.value.push(next)
    else tournaments.value[index] = next
    await repository.save(next)
  }

  async function create(input: NewTournamentInput): Promise<Tournament> {
    const tournament = createTournament({
      ...input,
      id: createId(),
      createdAt: new Date().toISOString(),
    })
    await commit(tournament)
    return tournament
  }

  async function addParticipant(tournamentId: string, name: string): Promise<void> {
    const next = addParticipantRule(requireTournament(tournamentId), { id: createId(), name })
    await commit(next)
  }

  async function removeParticipant(tournamentId: string, participantId: string): Promise<void> {
    await commit(removeParticipantRule(requireTournament(tournamentId), participantId))
  }

  async function createMatch(tournamentId: string, lineup: string[]): Promise<TournamentMatch> {
    const { tournament, match } = createRegularMatch(requireTournament(tournamentId), {
      id: createId(),
      lineup,
      createdAt: new Date().toISOString(),
    })
    await commit(tournament)
    return match
  }

  async function removeMatch(tournamentId: string, matchId: string): Promise<void> {
    await commit(removePendingMatch(requireTournament(tournamentId), matchId))
  }

  async function recordMatchResult(
    tournamentId: string,
    matchId: string,
    results: TournamentMatchResult[],
  ): Promise<void> {
    const next = recordMatchResultRule(requireTournament(tournamentId), {
      matchId,
      results,
      finishedAt: new Date().toISOString(),
    })
    await commit(next)
  }

  async function startPlayoff(
    tournamentId: string,
    input: { seeds: string[]; rounds: PlayoffRoundSettings[] },
  ): Promise<void> {
    await commit(
      startPlayoffRule(requireTournament(tournamentId), {
        ...input,
        startedAt: new Date().toISOString(),
      }),
    )
  }

  async function resetPlayoff(tournamentId: string): Promise<void> {
    await commit(resetPlayoffRule(requireTournament(tournamentId)))
  }

  async function startPlayoffGame(tournamentId: string, playoffMatchId: string): Promise<PlayoffGame> {
    const current = requireTournament(tournamentId)
    const { tournament, game } = startPlayoffGameRule(current, {
      playoffMatchId,
      id: createId(),
      createdAt: new Date().toISOString(),
    })
    if (tournament !== current) await commit(tournament)
    return game
  }

  async function finish(tournamentId: string, winnerId: string): Promise<void> {
    await commit(
      finishTournament(requireTournament(tournamentId), {
        winnerId,
        finishedAt: new Date().toISOString(),
      }),
    )
  }

  return {
    tournaments,
    isLoaded,
    sortedTournaments,
    champion,

    getById,
    load,
    create,
    addParticipant,
    removeParticipant,
    createMatch,
    removeMatch,
    recordMatchResult,
    startPlayoff,
    resetPlayoff,
    startPlayoffGame,
    finish,
  }
})
