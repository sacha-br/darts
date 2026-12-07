import type { GameRules } from '@/features/game/domain/types'

export interface TournamentParticipant {
  id: string
  name: string
}

/** `regular` - только групповой этап; `regular_playoff` - групповой этап, затем плей-офф; `playoff` - только плей-офф. */
export type TournamentFormat = 'regular' | 'regular_playoff' | 'playoff'

/** `regular` - партии группового этапа со всеми участниками; `playoff` - игры матчей плей-офф 1-на-1. */
export type TournamentStage = 'regular' | 'playoff'

export type TournamentMatchStatus = 'pending' | 'finished'

export interface TournamentMatchResult {
  participantId: string
  place: number | null
}

interface TournamentMatchBase {
  id: string
  /** Порядковый номер партии внутри турнира, начиная с 1 */
  number: number
  /** Id участников в порядке бросков */
  lineup: string[]
  status: TournamentMatchStatus
  createdAt: string
  finishedAt: string | null
  results: TournamentMatchResult[]
}

export interface RegularMatch extends TournamentMatchBase {
  stage: 'regular'
}

/** Одна игра матча плей-офф; матч состоит из нескольких таких игр (Best-of). */
export interface PlayoffGame extends TournamentMatchBase {
  stage: 'playoff'
  playoffMatchId: string
}

export type TournamentMatch = RegularMatch | PlayoffGame

/** Откуда участник попадает в слот: по посеву или по исходу более раннего матча. */
export type PlayoffSlotSource =
  | { kind: 'seed'; seed: number }
  | { kind: 'winner' | 'loser'; matchId: string }

export interface PlayoffMatch {
  id: string
  /** Стоит выше в паре и бросает первым в нечётных играх серии. */
  home: PlayoffSlotSource
  away: PlayoffSlotSource
}

export interface PlayoffRoundSettings {
  /** Максимум игр в матче (нечётное число): побеждает выигравший больше половины. */
  bestOf: number
  /** До скольки очков играются игры круга (заменяет `startScore` правил турнира). */
  startScore: number
}

export interface PlayoffRound extends PlayoffRoundSettings {
  number: number
  /** При нечётном числе участников первый проходит в следующий круг без игры. */
  bye: PlayoffSlotSource | null
  /** Проигравший последнего матча выбывает, остальные проходят в следующий круг. */
  matches: PlayoffMatch[]
}

export interface TournamentPlayoff {
  /** Id участников по посеву: `seeds[0]` - 1-й номер. */
  seeds: string[]
  rounds: PlayoffRound[]
  startedAt: string
}

export interface Tournament {
  id: string
  name: string
  createdAt: string
  format: TournamentFormat
  /** Правила фиксируются при создании и действуют для всех партий турнира. */
  rules: GameRules
  /** Сколько партий группового этапа нужно сыграть; для формата `playoff` - 0. */
  plannedMatches: number
  /** `null` - плей-офф ещё не начат или не предусмотрен форматом. */
  playoff: TournamentPlayoff | null
  winner: TournamentWinner | null
  participants: TournamentParticipant[]
  matches: TournamentMatch[]
  finishedAt: string | null
}

/** `standings` - лидер таблицы группового этапа;
 * `playoff` - победитель финала плей-офф. */
export interface TournamentWinner {
  participantId: string
  decidedBy: 'standings' | 'playoff'
}

/**
 * `regular_completed` - все партии группового этапа сыграны, ждём подтверждения победителя;
 * `playoff_setup` - групповой этап сыгран, ждём настройки и старта плей-офф.
 */
export type TournamentStatus =
  | 'draft'
  | 'active'
  | 'regular_completed'
  | 'playoff_setup'
  | 'playoff'
  | 'finished'

export interface TournamentStanding {
  participantId: string
  name: string
  /** Игроки, равные по всем критериям, делят позицию: 1, 1, 3. */
  position: number
  played: number
  points: number
  /** `placeCounts[i]` - сколько раз участник занял место `i + 1`. */
  placeCounts: number[]
  averagePlace: number | null
  /** На сколько позиций поднялся (+) или опустился (−) после последней завершённой партии; `null`, если пока сравнивать не с чем. */
  positionChange: number | null
}

/** Действующий чемпион: назначен вручную или победитель последнего турнира - побеждает более позднее событие. */
export interface Champion {
  name: string
  since: string
  source: 'manual' | 'tournament'
  /** Турнир, в котором завоёван титул; `null` для назначенного вручную. */
  tournamentId: string | null
}
