import {
  buildWeeklyRankingHistory,
  eloRankAt,
  formatWeekLabel,
  madridWeekStartMs,
  roundRobinRankAt,
  topEntityIds,
  type HistoryEntity,
  type TimedResult,
} from '@/utils/leagueRankingHistory'

describe('madridWeekStartMs', () => {
  it('returns Monday 00:00 CET in winter', () => {
    // Wed 2026-12-09 12:00 UTC -> Monday 2026-12-07 00:00 CET = Sun 23:00 UTC
    expect(madridWeekStartMs(Date.UTC(2026, 11, 9, 12))).toBe(Date.UTC(2026, 11, 6, 23))
  })

  it('returns Monday 00:00 CEST in summer', () => {
    expect(madridWeekStartMs(Date.UTC(2026, 6, 15, 10))).toBe(Date.UTC(2026, 6, 12, 22))
  })

  it('puts Sunday night local time in the same week and Monday 00:30 local in the next', () => {
    // Sun 2026-07-12 23:30 local (21:30 UTC) is still the week of Mon 6 Jul
    expect(madridWeekStartMs(Date.UTC(2026, 6, 12, 21, 30))).toBe(Date.UTC(2026, 6, 5, 22))
    // Mon 2026-07-13 00:30 local (22:30 UTC) starts the next week
    expect(madridWeekStartMs(Date.UTC(2026, 6, 12, 22, 30))).toBe(Date.UTC(2026, 6, 12, 22))
  })

  it('handles the DST switch week (last Sunday of March)', () => {
    // Mon 2026-03-30 is CEST; the week starts Sun 29 Mar 22:00 UTC
    expect(madridWeekStartMs(Date.UTC(2026, 2, 30, 10))).toBe(Date.UTC(2026, 2, 29, 22))
    // Sunday 29 Mar (after the switch) still belongs to the week of Mon 23 Mar (CET)
    expect(madridWeekStartMs(Date.UTC(2026, 2, 29, 12))).toBe(Date.UTC(2026, 2, 22, 23))
  })
})

describe('formatWeekLabel', () => {
  it('formats the Monday as dd/mm in Madrid time', () => {
    expect(formatWeekLabel(Date.UTC(2026, 11, 6, 23))).toBe('07/12')
  })
})

describe('buildWeeklyRankingHistory (round-robin)', () => {
  const entities: HistoryEntity[] = [
    { id: 'a', name: 'A', joinedAtMs: 0 },
    { id: 'b', name: 'B', joinedAtMs: 0 },
    { id: 'c', name: 'C', joinedAtMs: 0 },
  ]
  const week1 = Date.UTC(2026, 11, 1, 12) // week of Mon 30 Nov
  const week3 = Date.UTC(2026, 11, 15, 12) // week of Mon 14 Dec (week of 7 Dec has no matches)
  const results: TimedResult[] = [
    { pairAId: 'a', pairBId: 'b', teamAGames: 3, teamBGames: 0, playedAtMs: week1 },
    { pairAId: 'c', pairBId: 'a', teamAGames: 3, teamBGames: 0, playedAtMs: week3 },
    { pairAId: 'c', pairBId: 'b', teamAGames: 3, teamBGames: 0, playedAtMs: week3 },
  ]

  it('skips weeks without matches and keeps everyone in every snapshot', () => {
    const h = buildWeeklyRankingHistory({
      entities,
      eventTimesMs: results.map((r) => r.playedAtMs),
      rankAt: roundRobinRankAt(results),
    })
    expect(h.weeks).toHaveLength(2)
    expect(h.series.find((s) => s.id === 'a')?.ranks).toEqual([1, 2])
    expect(h.series.find((s) => s.id === 'b')?.ranks).toEqual([3, 3])
    expect(h.series.find((s) => s.id === 'c')?.ranks).toEqual([2, 1])
  })

  it('computes position deltas between the last two snapshots (+ = moved up)', () => {
    const h = buildWeeklyRankingHistory({
      entities,
      eventTimesMs: results.map((r) => r.playedAtMs),
      rankAt: roundRobinRankAt(results),
    })
    expect(h.deltas).toEqual({ a: -1, b: 0, c: 1 })
    expect(h.currentRanks).toEqual({ c: 1, a: 2, b: 3 })
  })

  it('has no delta with a single snapshot', () => {
    const only = results.slice(0, 1)
    const h = buildWeeklyRankingHistory({
      entities,
      eventTimesMs: only.map((r) => r.playedAtMs),
      rankAt: roundRobinRankAt(only),
    })
    expect(h.weeks).toHaveLength(1)
    expect(h.deltas).toEqual({ a: null, b: null, c: null })
  })

  it('does not rank entities before they joined and gives them no delta', () => {
    const withLate: HistoryEntity[] = [
      ...entities,
      { id: 'd', name: 'D', joinedAtMs: Date.UTC(2026, 11, 10) },
    ]
    const h = buildWeeklyRankingHistory({
      entities: withLate,
      eventTimesMs: results.map((r) => r.playedAtMs),
      rankAt: roundRobinRankAt(results),
    })
    const d = h.series.find((s) => s.id === 'd')!
    expect(d.ranks[0]).toBeNull()
    expect(d.ranks[1]).not.toBeNull()
    expect(h.deltas.d).toBeNull()
  })

  it('returns an empty history without results', () => {
    const h = buildWeeklyRankingHistory({
      entities,
      eventTimesMs: [],
      rankAt: roundRobinRankAt([]),
    })
    expect(h.weeks).toEqual([])
    expect(h.currentRanks).toEqual({})
    expect(h.deltas).toEqual({ a: null, b: null, c: null })
    expect(topEntityIds(h)).toEqual([])
  })
})

describe('eloRankAt', () => {
  const entities: HistoryEntity[] = [
    { id: 'a', name: 'A', joinedAtMs: 0 },
    { id: 'b', name: 'B', joinedAtMs: 0 },
  ]
  const t = Date.UTC(2026, 11, 1, 12)
  const results: TimedResult[] = [
    { pairAId: 'b', pairBId: 'a', teamAGames: 3, teamBGames: 1, playedAtMs: t },
  ]
  const ratings = [
    { pairId: 'b', eloAfter: 1016, atMs: t },
    { pairId: 'a', eloAfter: 984, atMs: t },
  ]

  it('uses the initial Elo (then name) before any rating event', () => {
    expect(eloRankAt(results, ratings, 1000)(t - 1, entities)).toEqual(['a', 'b'])
  })

  it('orders by the latest Elo before the cutoff', () => {
    expect(eloRankAt(results, ratings, 1000)(t + 1, entities)).toEqual(['b', 'a'])
  })
})

describe('topEntityIds', () => {
  it('returns the best-ranked ids from the latest snapshot, limited', () => {
    const h = buildWeeklyRankingHistory({
      entities: [
        { id: 'a', name: 'A', joinedAtMs: 0 },
        { id: 'b', name: 'B', joinedAtMs: 0 },
        { id: 'c', name: 'C', joinedAtMs: 0 },
      ],
      eventTimesMs: [Date.UTC(2026, 11, 1, 12)],
      rankAt: () => ['c', 'a', 'b'],
    })
    expect(topEntityIds(h, 2)).toEqual(['c', 'a'])
  })
})
