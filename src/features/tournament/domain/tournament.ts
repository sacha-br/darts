import type { GameRules } from '@/features/game/domain/types'
import { playerKey } from '@/features/matches/domain/player'
import { computeStandings, getStandingsLeaders } from './standings'
import {
  buildPlayoffRounds,
  countPlayoffRounds,
  findPlayoffMatch,
  getGameWinnerId,
  getPlayoffChampionId,
  isPlayable,
  isValidRoundSettings,
  nextGameLineup,
  resolvePlayoff,
} from './playoff'
import type {
  PlayoffGame,
  PlayoffRoundSettings,
  RegularMatch,
  Tournament,
  TournamentFormat,
  TournamentMatch,
  TournamentMatchResult,
  TournamentParticipant,
  TournamentStatus,
} from './types'

export const MIN_TOURNAMENT_PARTICIPANTS = 2

export const DEFAULT_PLANNED_MATCHES = 20
export const MIN_PLANNED_MATCHES = 1
export const MAX_PLANNED_MATCHES = 100

export const TOURNAMENT_FORMATS = ['regular', 'regular_playoff', 'playoff'] as const satisfies readonly TournamentFormat[]
export const DEFAULT_TOURNAMENT_FORMAT: TournamentFormat = 'regular_playoff'

export type ParticipantNameError = 'empty' | 'duplicate'

export interface NewTournamentInput {
  name: string
  format: TournamentFormat
  rules: GameRules
  /** Для формата `playoff` не используется. */
  plannedMatches: number
}

export function hasRegularStage(format: TournamentFormat): boolean {
  return format !== 'playoff'
}

export function hasPlayoffStage(format: TournamentFormat): boolean {
  return format !== 'regular'
}

export function getTournamentStatus(tournament: Tournament): TournamentStatus {
  if (tournament.finishedAt) return 'finished'
  if (tournament.playoff) return 'playoff'
  if (!hasRegularStage(tournament.format)) return 'draft'
  if (countFinishedRegularMatches(tournament) >= tournament.plannedMatches) {
    return hasPlayoffStage(tournament.format) ? 'playoff_setup' : 'regular_completed'
  }
  return tournament.matches.length > 0 ? 'active' : 'draft'
}

export function isValidPlannedMatches(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_PLANNED_MATCHES && value <= MAX_PLANNED_MATCHES
}

function regularMatches(tournament: Tournament): RegularMatch[] {
  return tournament.matches.filter((m): m is RegularMatch => m.stage === 'regular')
}

export function countFinishedRegularMatches(tournament: Tournament): number {
  return regularMatches(tournament).filter((m) => m.status === 'finished').length
}

function nextMatchNumber(tournament: Tournament): number {
  return tournament.matches.reduce((max, m) => Math.max(max, m.number), 0) + 1
}

/** Состав фиксируется с первой партией группового этапа или со стартом плей-офф. */
export function canEditParticipants(tournament: Tournament): boolean {
  return getTournamentStatus(tournament) === 'draft'
}

/** Незавершённые партии тоже занимают место в лимите, иначе партий окажется больше запланированного. */
export function canCreateMatch(tournament: Tournament): boolean {
  const status = getTournamentStatus(tournament)
  return (
    hasRegularStage(tournament.format) &&
    (status === 'draft' || status === 'active') &&
    tournament.participants.length >= MIN_TOURNAMENT_PARTICIPANTS &&
    regularMatches(tournament).length < tournament.plannedMatches
  )
}

export function validateParticipantName(
  participants: readonly TournamentParticipant[],
  name: string,
): ParticipantNameError | null {
  const key = playerKey(name)
  if (!key) return 'empty'
  if (participants.some((p) => playerKey(p.name) === key)) return 'duplicate'
  return null
}

export function createTournament(input: NewTournamentInput & { id: string; createdAt: string }): Tournament {
  const withRegularStage = hasRegularStage(input.format)
  if (withRegularStage && !isValidPlannedMatches(input.plannedMatches)) {
    throw new Error(`Invalid planned matches count: ${input.plannedMatches}`)
  }
  return {
    id: input.id,
    name: input.name.trim(),
    createdAt: input.createdAt,
    format: input.format,
    rules: { ...input.rules },
    plannedMatches: withRegularStage ? input.plannedMatches : 0,
    playoff: null,
    winner: null,
    participants: [],
    matches: [],
    finishedAt: null,
  }
}

export function addParticipant(
  tournament: Tournament,
  participant: TournamentParticipant,
): Tournament {
  if (!canEditParticipants(tournament)) {
    throw new Error('Participants are locked after the tournament has started')
  }
  if (validateParticipantName(tournament.participants, participant.name)) {
    throw new Error(`Invalid participant name: "${participant.name}"`)
  }
  return {
    ...tournament,
    participants: [
      ...tournament.participants,
      { id: participant.id, name: participant.name.trim() },
    ],
  }
}

export function removeParticipant(
  tournament: Tournament,
  participantId: string,
): Tournament {
  if (!canEditParticipants(tournament)) {
    throw new Error('Participants are locked after the tournament has started')
  }
  return {
    ...tournament,
    participants: tournament.participants.filter((p) => p.id !== participantId),
  }
}

/** Каждый участник турнира ровно один раз: состав партии группового этапа или посев плей-офф. */
export function isFullLineup(tournament: Tournament, lineup: readonly string[]): boolean {
  const ids = new Set(tournament.participants.map((p) => p.id))
  return lineup.length === ids.size && new Set(lineup).size === ids.size && lineup.every((id) => ids.has(id))
}

export function createRegularMatch(
  tournament: Tournament,
  input: { id: string; lineup: string[]; createdAt: string },
): { tournament: Tournament; match: RegularMatch } {
  if (!canCreateMatch(tournament)) {
    throw new Error('Tournament does not accept new matches')
  }
  if (!isFullLineup(tournament, input.lineup)) {
    throw new Error('Regular match must include every participant exactly once')
  }

  const match: RegularMatch = {
    id: input.id,
    number: nextMatchNumber(tournament),
    stage: 'regular',
    lineup: [...input.lineup],
    status: 'pending',
    createdAt: input.createdAt,
    finishedAt: null,
    results: [],
  }
  return { tournament: { ...tournament, matches: [...tournament.matches, match] }, match }
}

/** Незавершённая игра плей-офф не удаляется: её можно только начать заново. */
export function removePendingMatch(tournament: Tournament, matchId: string): Tournament {
  const match = tournament.matches.find((m) => m.id === matchId)
  if (!match || match.stage !== 'regular' || match.status !== 'pending') {
    throw new Error('Only pending regular matches can be removed')
  }
  return { ...tournament, matches: tournament.matches.filter((m) => m.id !== matchId) }
}

/** Финал решает исход турнира, поэтому его последняя игра сразу завершает турнир. */
function finishIfPlayoffDecided(tournament: Tournament, finishedAt: string): Tournament {
  const championId = getPlayoffChampionId(tournament)
  if (!championId) return tournament
  return {
    ...tournament,
    winner: { participantId: championId, decidedBy: 'playoff' },
    finishedAt,
  }
}

export function recordMatchResult(
  tournament: Tournament,
  input: { matchId: string; results: TournamentMatchResult[]; finishedAt: string },
): Tournament {
  const match = tournament.matches.find((m) => m.id === input.matchId)
  if (!match || match.status !== 'pending') {
    throw new Error('Result can be recorded only for a pending match')
  }
  if (match.stage === 'playoff' && !getGameWinnerId(input.results)) {
    throw new Error('Playoff game must have exactly one winner')
  }

  const next: Tournament = {
    ...tournament,
    matches: tournament.matches.map((m) =>
      m.id === input.matchId
        ? { ...m, status: 'finished', finishedAt: input.finishedAt, results: input.results.map((r) => ({ ...r })) }
        : m,
    ),
  }
  return match.stage === 'playoff' ? finishIfPlayoffDecided(next, input.finishedAt) : next
}

export function canStartPlayoff(tournament: Tournament): boolean {
  const status = getTournamentStatus(tournament)
  if (status === 'playoff_setup') return true
  return (
    tournament.format === 'playoff' &&
    status === 'draft' &&
    tournament.participants.length >= MIN_TOURNAMENT_PARTICIPANTS
  )
}

/** После группового этапа посев определяет таблица, в турнире без него - организаторы. */
export function canReorderPlayoffSeeds(tournament: Tournament): boolean {
  return tournament.format === 'playoff'
}

export function getDefaultPlayoffSeeds(tournament: Tournament): string[] {
  return hasRegularStage(tournament.format)
    ? computeStandings(tournament).map((s) => s.participantId)
    : tournament.participants.map((p) => p.id)
}

export function startPlayoff(
  tournament: Tournament,
  input: { seeds: string[]; rounds: PlayoffRoundSettings[]; startedAt: string },
): Tournament {
  if (!canStartPlayoff(tournament)) {
    throw new Error('Playoff cannot be started now')
  }
  if (!isFullLineup(tournament, input.seeds)) {
    throw new Error('Playoff seeds must include every participant exactly once')
  }
  if (
    !canReorderPlayoffSeeds(tournament) &&
    getDefaultPlayoffSeeds(tournament).some((id, index) => input.seeds[index] !== id)
  ) {
    throw new Error('Playoff seeds must follow the standings')
  }
  if (
    input.rounds.length !== countPlayoffRounds(input.seeds.length) ||
    !input.rounds.every(isValidRoundSettings)
  ) {
    throw new Error('Invalid playoff round settings')
  }

  return {
    ...tournament,
    playoff: {
      seeds: [...input.seeds],
      rounds: buildPlayoffRounds(input.seeds.length, input.rounds),
      startedAt: input.startedAt,
    },
  }
}

/** Настройки можно поменять, пока не начата ни одна игра плей-офф. */
export function canResetPlayoff(tournament: Tournament): boolean {
  return getTournamentStatus(tournament) === 'playoff' && !tournament.matches.some((m) => m.stage === 'playoff')
}

export function resetPlayoff(tournament: Tournament): Tournament {
  if (!canResetPlayoff(tournament)) {
    throw new Error('Playoff with games cannot be reset')
  }
  return { ...tournament, playoff: null }
}

/** Незавершённая игра матча продолжается заново с тем же составом, новая создаётся, только если её нет. */
export function startPlayoffGame(
  tournament: Tournament,
  input: { playoffMatchId: string; id: string; createdAt: string },
): { tournament: Tournament; game: PlayoffGame } {
  if (getTournamentStatus(tournament) !== 'playoff') {
    throw new Error('Playoff is not in progress')
  }
  const match = findPlayoffMatch(resolvePlayoff(tournament), input.playoffMatchId)
  if (!match || !isPlayable(match)) {
    throw new Error(`Playoff match "${input.playoffMatchId}" cannot be played now`)
  }
  if (match.pendingGame) return { tournament, game: match.pendingGame }

  const game: PlayoffGame = {
    id: input.id,
    number: nextMatchNumber(tournament),
    stage: 'playoff',
    playoffMatchId: match.id,
    lineup: nextGameLineup(match),
    status: 'pending',
    createdAt: input.createdAt,
    finishedAt: null,
    results: [],
  }
  return { tournament: { ...tournament, matches: [...tournament.matches, game] }, game }
}

/** После группового этапа без плей-офф победителем может стать только лидер таблицы. */
export function finishTournament(
  tournament: Tournament,
  input: { winnerId: string; finishedAt: string },
): Tournament {
  const status = getTournamentStatus(tournament)
  if (status !== 'regular_completed') {
    throw new Error(`Tournament cannot be finished manually in status "${status}"`)
  }

  const leaders = getStandingsLeaders(computeStandings(tournament))
  if (!leaders.some((s) => s.participantId === input.winnerId)) {
    throw new Error('Winner must lead the standings')
  }
  return {
    ...tournament,
    winner: { participantId: input.winnerId, decidedBy: 'standings' },
    finishedAt: input.finishedAt,
  }
}

export function getWinnerName(tournament: Tournament): string | null {
  const winnerId = tournament.winner?.participantId
  return tournament.participants.find((p) => p.id === winnerId)?.name ?? null
}

/** Игры плей-офф играются до очков своего круга, остальные правила общие для турнира. */
export function getMatchRules(tournament: Tournament, match: TournamentMatch): GameRules {
  if (match.stage !== 'playoff') return { ...tournament.rules }
  const round = tournament.playoff?.rounds.find((r) => r.matches.some((m) => m.id === match.playoffMatchId))
  return { ...tournament.rules, startScore: round?.startScore ?? tournament.rules.startScore }
}

export function lineupNames(tournament: Tournament, lineup: readonly string[]): string[] {
  const byId = new Map(tournament.participants.map((p) => [p.id, p.name]))
  return lineup.map((id) => byId.get(id) ?? '?')
}
