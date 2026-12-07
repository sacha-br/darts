import type { Champion, Tournament } from './types'
import { getWinnerName } from './tournament'

/** Победитель последнего завершённого турнира */
export function getReigningChampion(tournaments: readonly Tournament[]): Champion | null {
  let latest: { tournament: Tournament; finishedAt: string; name: string } | null = null

  for (const tournament of tournaments) {
    const name = getWinnerName(tournament)
    const finishedAt = tournament.finishedAt
    if (!name || !finishedAt) continue
    if (!latest || finishedAt > latest.finishedAt) latest = { tournament, finishedAt, name }
  }

  return latest
    ? { name: latest.name, since: latest.finishedAt, source: 'tournament', tournamentId: latest.tournament.id }
    : null
}
