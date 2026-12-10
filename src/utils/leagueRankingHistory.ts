import { computeLeagueStandings, type StandingMatchResult } from '@/utils/leagueStandings'

const HOUR_MS = 3_600_000
const DAY_MS = 24 * HOUR_MS

/** Day of month of the last Sunday of the given month (UTC calendar). */
function lastSundayOfMonth(year: number, monthIndex: number): number {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
  const dow = new Date(Date.UTC(year, monthIndex, lastDay)).getUTCDay()
  return lastDay - dow
}

/** Europe/Madrid offset in hours (CET +1 / CEST +2; EU rule: last Sunday of Mar/Oct, 01:00 UTC). */
function madridOffsetHours(utcMs: number): 1 | 2 {
  const year = new Date(utcMs).getUTCFullYear()
  const dstStart = Date.UTC(year, 2, lastSundayOfMonth(year, 2), 1)
  const dstEnd = Date.UTC(year, 9, lastSundayOfMonth(year, 9), 1)
  return utcMs >= dstStart && utcMs < dstEnd ? 2 : 1
}

/** UTC ms of the Monday 00:00 (Europe/Madrid) that starts the week containing `utcMs`. */
export function madridWeekStartMs(utcMs: number): number {
  const local = new Date(utcMs + madridOffsetHours(utcMs) * HOUR_MS)
  const daysSinceMonday = (local.getUTCDay() + 6) % 7
  const mondayLocal = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate() - daysSinceMonday
  )
  for (const off of [1, 2] as const) {
    const candidate = mondayLocal - off * HOUR_MS
    if (madridOffsetHours(candidate) === off) return candidate
  }
  return mondayLocal - HOUR_MS
}

function nextMadridWeekStartMs(weekStartMs: number): number {
  return madridWeekStartMs(weekStartMs + 7 * DAY_MS + 12 * HOUR_MS)
}

/** `dd/mm` of the Monday that starts the week. */
export function formatWeekLabel(weekStartMs: number): string {
  const local = new Date(weekStartMs + madridOffsetHours(weekStartMs) * HOUR_MS)
  const dd = String(local.getUTCDate()).padStart(2, '0')
  const mm = String(local.getUTCMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}`
}

export type HistoryEntity = {
  id: string
  name: string
  /** UTC ms when the entity joined the league; it is not ranked before that week closes. */
  joinedAtMs: number
}

export type RankingHistory = {
  weeks: { startMs: number; label: string }[]
  series: { id: string; name: string; ranks: (number | null)[] }[]
  /** Positions gained (+) / lost (-) between the last two weeks with activity; null when n/a. */
  deltas: Record<string, number | null>
  /** Rank in the latest week snapshot (absent for entities not yet ranked). */
  currentRanks: Record<string, number>
}

/** Returns entity ids ordered from best to worst as of `cutoffMs` (exclusive). */
export type RankAt = (cutoffMs: number, entities: HistoryEntity[]) => string[]

/**
 * Weekly ranking history. One snapshot per Madrid calendar week that has at least one
 * result (weeks without matches are skipped). Every entity that already joined is ranked
 * in every snapshot, so players who did not play can still move.
 */
export function buildWeeklyRankingHistory(params: {
  entities: HistoryEntity[]
  eventTimesMs: number[]
  rankAt: RankAt
}): RankingHistory {
  const { entities, eventTimesMs, rankAt } = params

  const weekStarts = Array.from(new Set(eventTimesMs.map(madridWeekStartMs))).sort((a, b) => a - b)

  const snapshots: Map<string, number>[] = weekStarts.map((startMs) => {
    const endMs = nextMadridWeekStartMs(startMs)
    const included = entities.filter((e) => e.joinedAtMs < endMs)
    const ranks = new Map<string, number>()
    rankAt(endMs, included).forEach((id, index) => ranks.set(id, index + 1))
    return ranks
  })

  const last = snapshots[snapshots.length - 1]
  const prev = snapshots.length >= 2 ? snapshots[snapshots.length - 2] : undefined

  const deltas: Record<string, number | null> = {}
  for (const e of entities) {
    const now = last?.get(e.id)
    const before = prev?.get(e.id)
    deltas[e.id] = now !== undefined && before !== undefined ? before - now : null
  }

  const currentRanks: Record<string, number> = {}
  last?.forEach((rank, id) => {
    currentRanks[id] = rank
  })

  return {
    weeks: weekStarts.map((startMs) => ({ startMs, label: formatWeekLabel(startMs) })),
    series: entities.map((e) => ({
      id: e.id,
      name: e.name,
      ranks: snapshots.map((snap) => snap.get(e.id) ?? null),
    })),
    deltas,
    currentRanks,
  }
}

export type TimedResult = StandingMatchResult & { playedAtMs: number }

/** Round-robin ordering (wins → h2h → games diff → games for → id), as of the cutoff. */
export function roundRobinRankAt(results: TimedResult[]): RankAt {
  return (cutoffMs, entities) =>
    computeLeagueStandings(
      entities.map((e) => ({ id: e.id, name: e.name })),
      results.filter((r) => r.playedAtMs < cutoffMs)
    ).map((row) => row.pairId)
}

export type RatingEvent = { pairId: string; eloAfter: number; atMs: number }

/** Open Elo ordering (elo → wins → name → id), as of the cutoff. */
export function eloRankAt(
  results: TimedResult[],
  ratingEvents: RatingEvent[],
  initialElo: number
): RankAt {
  const sortedEvents = [...ratingEvents].sort((a, b) => a.atMs - b.atMs)
  return (cutoffMs, entities) => {
    const elo = new Map<string, number>()
    for (const ev of sortedEvents) {
      if (ev.atMs < cutoffMs) elo.set(ev.pairId, ev.eloAfter)
    }
    const wins = new Map<string, number>()
    for (const r of results) {
      if (r.playedAtMs >= cutoffMs) continue
      const winner = r.teamAGames > r.teamBGames ? r.pairAId : r.pairBId
      wins.set(winner, (wins.get(winner) ?? 0) + 1)
    }
    return [...entities]
      .sort((a, b) => {
        const eloDiff = (elo.get(b.id) ?? initialElo) - (elo.get(a.id) ?? initialElo)
        if (eloDiff !== 0) return eloDiff
        const winsDiff = (wins.get(b.id) ?? 0) - (wins.get(a.id) ?? 0)
        if (winsDiff !== 0) return winsDiff
        return a.name.localeCompare(b.name) || a.id.localeCompare(b.id)
      })
      .map((e) => e.id)
  }
}

/** Ids of the `limit` best-ranked entities in the latest snapshot. */
export function topEntityIds(history: RankingHistory, limit = 10): string[] {
  return history.series
    .filter((s) => history.currentRanks[s.id] !== undefined)
    .sort((a, b) => history.currentRanks[a.id] - history.currentRanks[b.id])
    .slice(0, limit)
    .map((s) => s.id)
}
