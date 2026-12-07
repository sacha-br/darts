import type {
  PlayoffGame,
  PlayoffMatch,
  PlayoffRound,
  PlayoffRoundSettings,
  PlayoffSlotSource,
  Tournament,
  TournamentMatchResult,
} from './types'

export const BEST_OF_OPTIONS = [1, 3, 5, 7, 9] as const
export const DEFAULT_BEST_OF = 3
export const MIN_START_SCORE = 2

export type PlayoffMatchStatus = 'waiting' | 'ready' | 'in_progress' | 'finished'

export interface PlayoffSlotState {
  source: PlayoffSlotSource
  /** `null` - матч-источник ещё не сыгран. */
  participantId: string | null
  wins: number
}

export interface PlayoffMatchState {
  id: string
  roundNumber: number
  /** Номер матча внутри круга, начиная с 1 */
  order: number
  bestOf: number
  /** Проигравший выбывает (последний матч круга). */
  isElimination: boolean
  home: PlayoffSlotState
  away: PlayoffSlotState
  status: PlayoffMatchStatus
  /** Игры серии в порядке создания, включая незавершённую. */
  games: PlayoffGame[]
  pendingGame: PlayoffGame | null
  winnerId: string | null
  loserId: string | null
}

export interface PlayoffRoundState {
  number: number
  bestOf: number
  startScore: number
  isFinal: boolean
  bye: { source: PlayoffSlotSource; participantId: string | null } | null
  matches: PlayoffMatchState[]
  eliminatedId: string | null
}

export function isValidBestOf(value: number): boolean {
  return (BEST_OF_OPTIONS as readonly number[]).includes(value)
}

export function isValidStartScore(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_START_SCORE
}

export function isValidRoundSettings(settings: PlayoffRoundSettings): boolean {
  return isValidBestOf(settings.bestOf) && isValidStartScore(settings.startScore)
}

export function winsNeeded(bestOf: number): number {
  return Math.floor(bestOf / 2) + 1
}

/** Из каждого круга выбывает ровно один участник, поэтому кругов на один меньше, чем участников. */
export function countPlayoffRounds(participantsCount: number): number {
  return Math.max(participantsCount - 1, 0)
}

/**
 * Пары составляются сверху вниз (1-й со 2-м, 3-й с 4-м…), при нечётном числе участников первый проходит без игры.
 * В следующем круге победитель каждого матча стоит выше проигравшего, а проигравший последнего матча выбывает.
 */
export function buildPlayoffRounds(
  seedCount: number,
  settingsByRound: readonly PlayoffRoundSettings[],
): PlayoffRound[] {
  if (settingsByRound.length !== countPlayoffRounds(seedCount)) {
    throw new Error(`Expected ${countPlayoffRounds(seedCount)} rounds, got ${settingsByRound.length}`)
  }

  const rounds: PlayoffRound[] = []
  let slots: PlayoffSlotSource[] = Array.from({ length: seedCount }, (_, i) => ({ kind: 'seed', seed: i + 1 }))

  settingsByRound.forEach(({ bestOf, startScore }, roundIndex) => {
    const roundNumber = roundIndex + 1
    const bye = slots.length % 2 === 1 ? slots[0]! : null
    const paired = bye ? slots.slice(1) : slots

    const matches: PlayoffMatch[] = []
    for (let i = 0; i < paired.length; i += 2) {
      matches.push({ id: `r${roundNumber}-m${i / 2 + 1}`, home: paired[i]!, away: paired[i + 1]! })
    }

    slots = bye ? [bye] : []
    matches.forEach((match, index) => {
      slots.push({ kind: 'winner', matchId: match.id })
      if (index < matches.length - 1) slots.push({ kind: 'loser', matchId: match.id })
    })

    rounds.push({ number: roundNumber, bestOf, startScore, bye, matches })
  })

  return rounds
}

/** Ничья в игре 1-на-1 невозможна: побеждает единственный занявший 1-е место. */
export function getGameWinnerId(results: readonly TournamentMatchResult[]): string | null {
  const winners = results.filter((r) => r.place === 1)
  return winners.length === 1 ? winners[0]!.participantId : null
}

function playoffGamesByMatch(tournament: Tournament): Map<string, PlayoffGame[]> {
  const byMatch = new Map<string, PlayoffGame[]>()
  for (const match of tournament.matches) {
    if (match.stage !== 'playoff') continue
    const games = byMatch.get(match.playoffMatchId) ?? []
    games.push(match)
    byMatch.set(match.playoffMatchId, games)
  }
  for (const games of byMatch.values()) games.sort((a, b) => a.number - b.number)
  return byMatch
}

/** Состояние сетки целиком выводится из посева и сыгранных игр. */
export function resolvePlayoff(tournament: Tournament): PlayoffRoundState[] {
  const playoff = tournament.playoff
  if (!playoff) return []

  const gamesByMatch = playoffGamesByMatch(tournament)
  const outcomes = new Map<string, { winnerId: string | null; loserId: string | null }>()

  function resolveSource(source: PlayoffSlotSource): string | null {
    if (source.kind === 'seed') return playoff!.seeds[source.seed - 1] ?? null
    const outcome = outcomes.get(source.matchId)
    return (source.kind === 'winner' ? outcome?.winnerId : outcome?.loserId) ?? null
  }

  return playoff.rounds.map((round, roundIndex) => {
    const matches = round.matches.map((match, index): PlayoffMatchState => {
      const homeId = resolveSource(match.home)
      const awayId = resolveSource(match.away)
      const games = gamesByMatch.get(match.id) ?? []

      let homeWins = 0
      let awayWins = 0
      for (const game of games) {
        if (game.status !== 'finished') continue
        const winnerId = getGameWinnerId(game.results)
        if (winnerId && winnerId === homeId) homeWins++
        else if (winnerId && winnerId === awayId) awayWins++
      }

      const needed = winsNeeded(round.bestOf)
      const winnerId = homeWins >= needed ? homeId : awayWins >= needed ? awayId : null
      const loserId = winnerId === null ? null : winnerId === homeId ? awayId : homeId
      outcomes.set(match.id, { winnerId, loserId })

      let status: PlayoffMatchStatus = 'ready'
      if (winnerId) status = 'finished'
      else if (!homeId || !awayId) status = 'waiting'
      else if (games.length > 0) status = 'in_progress'

      return {
        id: match.id,
        roundNumber: round.number,
        order: index + 1,
        bestOf: round.bestOf,
        isElimination: index === round.matches.length - 1,
        home: { source: match.home, participantId: homeId, wins: homeWins },
        away: { source: match.away, participantId: awayId, wins: awayWins },
        status,
        games,
        pendingGame: games.find((g) => g.status === 'pending') ?? null,
        winnerId,
        loserId,
      }
    })

    return {
      number: round.number,
      bestOf: round.bestOf,
      startScore: round.startScore,
      isFinal: roundIndex === playoff.rounds.length - 1,
      bye: round.bye ? { source: round.bye, participantId: resolveSource(round.bye) } : null,
      matches,
      eliminatedId: matches.at(-1)?.loserId ?? null,
    }
  })
}

export function findPlayoffMatch(
  rounds: readonly PlayoffRoundState[],
  matchId: string,
): PlayoffMatchState | null {
  for (const round of rounds) {
    const match = round.matches.find((m) => m.id === matchId)
    if (match) return match
  }
  return null
}

export function getPlayoffChampionId(tournament: Tournament): string | null {
  return resolvePlayoff(tournament).at(-1)?.matches[0]?.winnerId ?? null
}

export function isPlayable(match: PlayoffMatchState): boolean {
  return match.status === 'ready' || match.status === 'in_progress'
}

/** Начинающий чередуется: в нечётных играх первым бросает `home`. */
export function nextGameLineup(match: PlayoffMatchState): string[] {
  const { participantId: homeId } = match.home
  const { participantId: awayId } = match.away
  if (!homeId || !awayId) throw new Error(`Playoff match "${match.id}" has unknown opponents`)
  return match.games.length % 2 === 0 ? [homeId, awayId] : [awayId, homeId]
}

/** Станет ли победа `winnerId` в текущей игре решающей для матча. */
export function isDecidingGame(match: PlayoffMatchState, winnerId: string): boolean {
  const wins = winnerId === match.home.participantId ? match.home.wins : match.away.wins
  return wins + 1 >= winsNeeded(match.bestOf)
}

export function playoffMatchLabel(match: Pick<PlayoffMatchState, 'roundNumber' | 'order'>): string {
  return `${match.roundNumber}.${match.order}`
}
