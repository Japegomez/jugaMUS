import type { HistoryEntity, RankAt } from '@/utils/leagueRankingHistory'

export type IndividualPlayerInput = {
  id: string
  name: string
  /** UTC ms of the join date; used as the last, stable tiebreak (earlier joins rank first). */
  joinedAtMs: number
}

/** A confirmed 2 vs 2 result. Players are league_players ids. */
export type IndividualResult = {
  teamAPlayerIds: string[]
  teamBPlayerIds: string[]
  teamAGames: number
  teamBGames: number
  playedAtMs: number
}

export type IndividualScoring = { pointsWin: number; pointsLoss: number }

type IndividualMatchLike = {
  status: string
  team_a_player_ids: string[]
  team_b_player_ids: string[]
  team_a_games: number | null
  team_b_games: number | null
  played_at: string | null
}

/** Only finished matches with a confirmed result and a known date count for the ranking. */
export function individualResultsFromMatches(matches: IndividualMatchLike[]): IndividualResult[] {
  const results: IndividualResult[] = []
  for (const m of matches) {
    if (m.status !== 'finished') continue
    if (m.team_a_games === null || m.team_b_games === null || m.played_at === null) continue
    results.push({
      teamAPlayerIds: m.team_a_player_ids,
      teamBPlayerIds: m.team_b_player_ids,
      teamAGames: m.team_a_games,
      teamBGames: m.team_b_games,
      playedAtMs: new Date(m.played_at).getTime(),
    })
  }
  return results
}

export type IndividualStandingRow = {
  playerId: string
  name: string
  played: number
  wins: number
  losses: number
  points: number
  /** Average points per match played (0 when none). */
  avgPoints: number
  rank: number
}

/**
 * Individual standings: every player of the winning team gets `pointsWin`, every player of
 * the losing team gets `pointsLoss`. Order: total points → average per match → matches
 * played → join date → id. Playing more is rewarded on purpose.
 */
export function computeIndividualStandings(
  players: IndividualPlayerInput[],
  results: IndividualResult[],
  scoring: IndividualScoring
): IndividualStandingRow[] {
  const stats = new Map<string, { played: number; wins: number; losses: number }>()
  for (const p of players) stats.set(p.id, { played: 0, wins: 0, losses: 0 })

  for (const r of results) {
    if (r.teamAGames === r.teamBGames) continue
    const aWon = r.teamAGames > r.teamBGames
    const apply = (ids: string[], won: boolean) => {
      for (const id of ids) {
        const s = stats.get(id)
        if (!s) continue
        s.played += 1
        if (won) s.wins += 1
        else s.losses += 1
      }
    }
    apply(r.teamAPlayerIds, aWon)
    apply(r.teamBPlayerIds, !aWon)
  }

  const rows = players.map((p) => {
    const s = stats.get(p.id)!
    const points = s.wins * scoring.pointsWin + s.losses * scoring.pointsLoss
    return {
      playerId: p.id,
      name: p.name,
      played: s.played,
      wins: s.wins,
      losses: s.losses,
      points,
      avgPoints: s.played === 0 ? 0 : points / s.played,
      joinedAtMs: p.joinedAtMs,
    }
  })

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points
    if (b.avgPoints !== a.avgPoints) return b.avgPoints - a.avgPoints
    if (b.played !== a.played) return b.played - a.played
    if (a.joinedAtMs !== b.joinedAtMs) return a.joinedAtMs - b.joinedAtMs
    return a.playerId.localeCompare(b.playerId)
  })

  return rows.map(({ joinedAtMs: _joinedAtMs, ...row }, index) => ({ ...row, rank: index + 1 }))
}

/** Ranker for buildWeeklyRankingHistory: individual standings as of the cutoff (exclusive). */
export function individualRankAt(results: IndividualResult[], scoring: IndividualScoring): RankAt {
  return (cutoffMs, entities: HistoryEntity[]) =>
    computeIndividualStandings(
      entities.map((e) => ({ id: e.id, name: e.name, joinedAtMs: e.joinedAtMs })),
      results.filter((r) => r.playedAtMs < cutoffMs),
      scoring
    ).map((row) => row.playerId)
}
