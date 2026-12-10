import {
  computeIndividualStandings,
  individualRankAt,
  individualResultsFromMatches,
  type IndividualResult,
} from '@/utils/leagueIndividualStandings'
import { buildWeeklyRankingHistory } from '@/utils/leagueRankingHistory'

const scoring = { pointsWin: 3, pointsLoss: 1 }

const players = [
  { id: 'a', name: 'Ana', joinedAtMs: 1 },
  { id: 'b', name: 'Beto', joinedAtMs: 2 },
  { id: 'c', name: 'Carla', joinedAtMs: 3 },
  { id: 'd', name: 'Dani', joinedAtMs: 4 },
  { id: 'e', name: 'Eva', joinedAtMs: 5 },
]

function result(
  teamA: string[],
  teamB: string[],
  a: number,
  b: number,
  playedAtMs = 0
): IndividualResult {
  return {
    teamAPlayerIds: teamA,
    teamBPlayerIds: teamB,
    teamAGames: a,
    teamBGames: b,
    playedAtMs,
  }
}

describe('computeIndividualStandings', () => {
  it('gives pointsWin to both winners and pointsLoss to both losers', () => {
    const rows = computeIndividualStandings(
      players,
      [result(['a', 'b'], ['c', 'd'], 3, 1)],
      scoring
    )
    const byId = Object.fromEntries(rows.map((r) => [r.playerId, r]))
    expect(byId.a.points).toBe(3)
    expect(byId.b.points).toBe(3)
    expect(byId.c.points).toBe(1)
    expect(byId.d.points).toBe(1)
    expect(byId.e.points).toBe(0)
    expect(byId.e.played).toBe(0)
  })

  it('accumulates points across matches', () => {
    const rows = computeIndividualStandings(
      players,
      [
        result(['a', 'b'], ['c', 'd'], 3, 0), // a,b +3 ; c,d +1
        result(['c', 'e'], ['a', 'b'], 0, 3), // a,b +3 (6) ; c +1 (2) ; e +1
        result(['c', 'd'], ['a', 'e'], 0, 3), // a,e +3 (a 9, e 4) ; c +1 (3) ; d +1 (2)
      ],
      scoring
    )
    expect(rows.map((r) => r.playerId)).toEqual(['a', 'b', 'e', 'c', 'd'])
    expect(rows.find((r) => r.playerId === 'a')?.points).toBe(9)
  })

  it('breaks point ties by average per match before join order', () => {
    // p: 1 win (3 pts, avg 3). q: 3 losses (3 pts, avg 1) and joined earlier than p.
    const rows = computeIndividualStandings(
      [
        { id: 'p', name: 'P', joinedAtMs: 2 },
        { id: 'q', name: 'Q', joinedAtMs: 1 },
        { id: 'r', name: 'R', joinedAtMs: 3 },
        { id: 's', name: 'S', joinedAtMs: 4 },
        { id: 't', name: 'T', joinedAtMs: 5 },
      ],
      [
        result(['p', 'r'], ['s', 't'], 3, 0),
        result(['q', 'r'], ['s', 't'], 0, 3),
        result(['q', 's'], ['r', 't'], 0, 3),
        result(['q', 't'], ['r', 's'], 0, 3),
      ],
      scoring
    )
    const p = rows.find((r) => r.playerId === 'p')!
    const q = rows.find((r) => r.playerId === 'q')!
    expect(p.points).toBe(3)
    expect(q.points).toBe(3)
    expect(p.rank).toBeLessThan(q.rank)
  })

  it('ranks players with no matches by join order', () => {
    const rows = computeIndividualStandings(players, [], scoring)
    expect(rows.map((r) => r.playerId)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(rows.every((r) => r.points === 0 && r.avgPoints === 0)).toBe(true)
  })

  it('ignores ties and unknown players', () => {
    const rows = computeIndividualStandings(
      players,
      [result(['a', 'b'], ['c', 'd'], 2, 2), result(['zzz', 'a'], ['c', 'd'], 3, 0)],
      scoring
    )
    expect(rows.find((r) => r.playerId === 'a')).toMatchObject({ played: 1, points: 3 })
    expect(rows.find((r) => r.playerId === 'b')?.played).toBe(0)
  })

  it('assigns consecutive ranks starting at 1', () => {
    const rows = computeIndividualStandings(
      players,
      [result(['a', 'b'], ['c', 'd'], 3, 1)],
      scoring
    )
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5])
  })
})

describe('individualRankAt with weekly history', () => {
  const week1 = Date.UTC(2026, 11, 1, 12)
  const week3 = Date.UTC(2026, 11, 15, 12)
  const results = [
    result(['a', 'b'], ['c', 'd'], 3, 0, week1),
    result(['c', 'e'], ['a', 'b'], 3, 1, week3),
  ]

  it('moves a player who did not play down when others overtake', () => {
    const entities = players.map((p) => ({ id: p.id, name: p.name, joinedAtMs: 0 }))
    const h = buildWeeklyRankingHistory({
      entities,
      eventTimesMs: results.map((r) => r.playedAtMs),
      rankAt: individualRankAt(results, scoring),
    })
    expect(h.weeks).toHaveLength(2)
    // Week 1: a,b 3 pts; c,d 1 pt; e 0 -> a1 b2 c3 d4 e5.
    expect(h.series.find((s) => s.id === 'e')?.ranks[0]).toBe(5)
    // Week 3: a,b,c 4 pts; e 3; d 1 -> a1 b2 c3 e4 d5.
    expect(h.series.find((s) => s.id === 'e')?.ranks[1]).toBe(4)
    expect(h.deltas.e).toBe(1)
    // d did not play in week 3 but still dropped a place.
    expect(h.deltas.d).toBe(-1)
  })
})

describe('individualResultsFromMatches', () => {
  const base = {
    team_a_player_ids: ['a', 'b'],
    team_b_player_ids: ['c', 'd'],
    team_a_games: 3,
    team_b_games: 1,
    played_at: '2026-12-01T12:00:00Z',
  }

  it('keeps only finished matches with a confirmed result and a date', () => {
    const results = individualResultsFromMatches([
      { ...base, status: 'finished' },
      { ...base, status: 'planned' },
      { ...base, status: 'cancelled' },
      { ...base, status: 'finished', team_a_games: null, team_b_games: null },
      { ...base, status: 'finished', played_at: null },
    ])
    expect(results).toHaveLength(1)
    expect(results[0]).toMatchObject({
      teamAPlayerIds: ['a', 'b'],
      teamBPlayerIds: ['c', 'd'],
      teamAGames: 3,
      teamBGames: 1,
      playedAtMs: Date.UTC(2026, 11, 1, 12),
    })
  })
})
