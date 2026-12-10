import { useMemo } from 'react'
import type { QueryClient } from '@tanstack/react-query'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { useAuthStore } from '@/hooks/useAuth'
import { invalidateMyMatchesDashboard, invalidatePublicExplore } from '@/hooks/useMatches'
import { LEAGUE_QUERY_STALE_TIME } from '@/constants'
import {
  acceptLeagueChallenge,
  addLeaguePair,
  addLeaguePlayer,
  cancelLeague,
  createLeague,
  createLeagueChallenge,
  createLeagueIndividualMatch,
  displayLeaguePairName,
  displayLeaguePlayerName,
  getLeague,
  grantLeaguePasswordAccess,
  joinLeaguePair,
  listLeagueChallenges,
  listLeagueIndividualMatches,
  listLeagueMatches,
  listLeagueRatingHistory,
  listLeagueResultTimeline,
  listLeagueStandings,
  recordLeagueMatchAsReferee,
  rejectLeagueChallenge,
  removeLeaguePair,
  removeLeaguePlayer,
  startLeague,
  updateLeague,
  updateLeaguePair,
  type AddLeaguePairInput,
  type LeagueInsert,
  type LeagueUpdate,
  type LeagueWithPairs,
  type UpdateLeaguePairInput,
} from '@/services/leagues.service'
import { isIndividualFormat, isOpenEloFormat } from '@/utils/leagueDisplay'
import {
  computeIndividualStandings,
  individualRankAt,
  individualResultsFromMatches,
  type IndividualPlayerInput,
} from '@/utils/leagueIndividualStandings'
import {
  buildWeeklyRankingHistory,
  eloRankAt,
  roundRobinRankAt,
  type HistoryEntity,
  type TimedResult,
} from '@/utils/leagueRankingHistory'

export function leagueQueryKey(id: string) {
  return ['league', id] as const
}

export function leagueStandingsQueryKey(id: string) {
  return ['league-standings', id] as const
}

export function leagueMatchesQueryKey(id: string) {
  return ['league-matches', id] as const
}

export function leagueIndividualMatchesQueryKey(id: string) {
  return ['league-individual-matches', id] as const
}

export function leagueChallengesQueryKey(id: string) {
  return ['league-challenges', id] as const
}

export function invalidateLeagueQueries(queryClient: QueryClient, leagueId: string) {
  queryClient.invalidateQueries({ queryKey: leagueQueryKey(leagueId) })
  queryClient.invalidateQueries({ queryKey: leagueStandingsQueryKey(leagueId) })
  queryClient.invalidateQueries({ queryKey: leagueMatchesQueryKey(leagueId) })
  queryClient.invalidateQueries({ queryKey: leagueChallengesQueryKey(leagueId) })
  queryClient.invalidateQueries({ queryKey: leagueIndividualMatchesQueryKey(leagueId) })
  queryClient.invalidateQueries({ queryKey: leagueRankingHistoryQueryKey(leagueId) })
  queryClient.invalidateQueries({ queryKey: ['league-rating-history', leagueId] })
}

export function useLeague(id: string) {
  return useQuery({
    queryKey: leagueQueryKey(id),
    queryFn: () => getLeague(id),
    enabled: Boolean(id),
    staleTime: LEAGUE_QUERY_STALE_TIME,
    refetchOnWindowFocus: true,
  })
}

export function useLeagueStandings(id: string, enabled = true) {
  return useQuery({
    queryKey: leagueStandingsQueryKey(id),
    queryFn: () => listLeagueStandings(id),
    enabled: Boolean(id) && enabled,
    staleTime: LEAGUE_QUERY_STALE_TIME,
    refetchOnWindowFocus: true,
  })
}

export function useLeagueMatches(id: string, enabled = true) {
  return useQuery({
    queryKey: leagueMatchesQueryKey(id),
    queryFn: () => listLeagueMatches(id),
    enabled: Boolean(id) && enabled,
    staleTime: LEAGUE_QUERY_STALE_TIME,
    refetchOnWindowFocus: true,
  })
}

export function leagueRankingHistoryQueryKey(id: string) {
  return ['league-ranking-history', id] as const
}

/**
 * Weekly ranking history (position deltas + trajectory chart data), derived on the fly
 * from confirmed results. Round-robin ranks like the standings table; open Elo ranks by
 * the Elo recorded after each match.
 */
export function useLeagueRankingHistory(league: LeagueWithPairs | undefined, enabled = true) {
  const id = league?.id ?? ''
  const isElo = Boolean(league && isOpenEloFormat(league.format))
  const isIndividual = Boolean(league && isIndividualFormat(league.format))
  const active = Boolean(id) && enabled

  const timelineQ = useQuery({
    queryKey: leagueRankingHistoryQueryKey(id),
    queryFn: () => listLeagueResultTimeline(id),
    enabled: active && !isIndividual,
    staleTime: LEAGUE_QUERY_STALE_TIME,
    refetchOnWindowFocus: true,
  })
  const ratingQ = useQuery({
    queryKey: ['league-rating-history', id] as const,
    queryFn: () => listLeagueRatingHistory(id),
    enabled: active && isElo,
    staleTime: LEAGUE_QUERY_STALE_TIME,
    refetchOnWindowFocus: true,
  })

  const individualQ = useQuery({
    queryKey: leagueIndividualMatchesQueryKey(id),
    queryFn: () => listLeagueIndividualMatches(id),
    enabled: active && isIndividual,
    staleTime: LEAGUE_QUERY_STALE_TIME,
    refetchOnWindowFocus: true,
  })

  const history = useMemo(() => {
    if (!league) return null

    if (isIndividual) {
      if (!individualQ.data) return null
      const results = individualResultsFromMatches(individualQ.data)
      return buildWeeklyRankingHistory({
        entities: league.players.map((p) => ({
          id: p.id,
          name: displayLeaguePlayerName(p),
          joinedAtMs: new Date(p.joined_at).getTime(),
        })),
        eventTimesMs: results.map((r) => r.playedAtMs),
        rankAt: individualRankAt(results, {
          pointsWin: league.points_win,
          pointsLoss: league.points_loss,
        }),
      })
    }

    if (!timelineQ.data) return null
    if (isElo && !ratingQ.data) return null

    const entities: HistoryEntity[] = league.pairs.map((p) => ({
      id: p.id,
      name: displayLeaguePairName(p),
      joinedAtMs: new Date(p.created_at).getTime(),
    }))
    const results: TimedResult[] = timelineQ.data.map((r) => ({
      pairAId: r.pair_a_id,
      pairBId: r.pair_b_id,
      teamAGames: r.team_a_games,
      teamBGames: r.team_b_games,
      playedAtMs: new Date(r.played_at).getTime(),
    }))
    const rankAt = isElo
      ? eloRankAt(
          results,
          (ratingQ.data ?? []).map((e) => ({
            pairId: e.pair_id,
            eloAfter: e.elo_after,
            atMs: new Date(e.created_at).getTime(),
          })),
          league.elo_initial
        )
      : roundRobinRankAt(results)

    return buildWeeklyRankingHistory({
      entities,
      eventTimesMs: results.map((r) => r.playedAtMs),
      rankAt,
    })
  }, [league, isElo, isIndividual, timelineQ.data, ratingQ.data, individualQ.data])

  return {
    history,
    isLoading:
      (!isIndividual && timelineQ.isLoading) ||
      (isElo && ratingQ.isLoading) ||
      (isIndividual && individualQ.isLoading),
    refetch: async () => {
      if (!active) return
      await Promise.all([
        isIndividual ? individualQ.refetch() : timelineQ.refetch(),
        isElo ? ratingQ.refetch() : Promise.resolve(),
      ])
    },
  }
}

export function useLeagueIndividualMatches(id: string, enabled = true) {
  return useQuery({
    queryKey: leagueIndividualMatchesQueryKey(id),
    queryFn: () => listLeagueIndividualMatches(id),
    enabled: Boolean(id) && enabled,
    staleTime: LEAGUE_QUERY_STALE_TIME,
    refetchOnWindowFocus: true,
  })
}

/** Individual league ranking (points), computed on the fly from confirmed results. */
export function useLeagueIndividualStandings(league: LeagueWithPairs | undefined, enabled = true) {
  const isIndividual = Boolean(league && isIndividualFormat(league.format))
  const matchesQ = useLeagueIndividualMatches(league?.id ?? '', enabled && isIndividual)

  const rows = useMemo(() => {
    if (!league || !isIndividual) return []
    const players: IndividualPlayerInput[] = league.players.map((p) => ({
      id: p.id,
      name: displayLeaguePlayerName(p),
      joinedAtMs: new Date(p.joined_at).getTime(),
    }))
    return computeIndividualStandings(players, individualResultsFromMatches(matchesQ.data ?? []), {
      pointsWin: league.points_win,
      pointsLoss: league.points_loss,
    })
  }, [league, isIndividual, matchesQ.data])

  return {
    rows,
    matches: matchesQ.data ?? [],
    isLoading: matchesQ.isLoading,
    /** True when the results could not be loaded: do not show a ranking computed without them. */
    isError: matchesQ.isError && !matchesQ.data,
    isRefetching: matchesQ.isRefetching,
    /** No-op unless this is an individual league the viewer can read. */
    refetch: async () => {
      if (league && isIndividual && enabled) await matchesQ.refetch()
    },
  }
}

export function useLeagueChallenges(id: string, enabled = true) {
  return useQuery({
    queryKey: leagueChallengesQueryKey(id),
    queryFn: () => listLeagueChallenges(id),
    enabled: Boolean(id) && enabled,
    staleTime: LEAGUE_QUERY_STALE_TIME,
    refetchOnWindowFocus: true,
  })
}

export function useCreateLeague() {
  const queryClient = useQueryClient()
  const sessionUserId = useAuthStore((s) => s.session?.user.id)

  return useMutation({
    mutationFn: ({ data, password }: { data: LeagueInsert; password?: string }) => {
      if (!sessionUserId) throw new Error('No autenticado')
      return createLeague(sessionUserId, data, password)
    },
    onSuccess: (row) => {
      queryClient.invalidateQueries({ queryKey: leagueQueryKey(row.id) })
      invalidatePublicExplore(queryClient)
      invalidateMyMatchesDashboard(queryClient, sessionUserId)
    },
  })
}

export function useUpdateLeague() {
  const queryClient = useQueryClient()
  const sessionUserId = useAuthStore((s) => s.session?.user.id)

  return useMutation({
    mutationFn: ({ id, data, password }: { id: string; data: LeagueUpdate; password?: string }) =>
      updateLeague(id, data, password),
    onSuccess: (row) => {
      invalidateLeagueQueries(queryClient, row.id)
      invalidatePublicExplore(queryClient)
      invalidateMyMatchesDashboard(queryClient, sessionUserId)
    },
  })
}

export function useCancelLeague() {
  const queryClient = useQueryClient()
  const sessionUserId = useAuthStore((s) => s.session?.user.id)

  return useMutation({
    mutationFn: (id: string) => cancelLeague(id),
    onSuccess: (row) => {
      invalidateLeagueQueries(queryClient, row.id)
      invalidatePublicExplore(queryClient)
      invalidateMyMatchesDashboard(queryClient, sessionUserId)
      queryClient.invalidateQueries({ queryKey: ['match'], exact: false })
    },
  })
}

export function useGrantLeaguePasswordAccess() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ leagueId, password }: { leagueId: string; password: string }) =>
      grantLeaguePasswordAccess(leagueId, password),
    onSuccess: (_void, { leagueId }) => {
      invalidateLeagueQueries(queryClient, leagueId)
      invalidatePublicExplore(queryClient)
    },
  })
}

export function useAddLeaguePair() {
  const queryClient = useQueryClient()
  const sessionUserId = useAuthStore((s) => s.session?.user.id)

  return useMutation({
    mutationFn: (input: AddLeaguePairInput) => addLeaguePair(input),
    onSuccess: (_pair, input) => {
      invalidateLeagueQueries(queryClient, input.leagueId)
      invalidateMyMatchesDashboard(queryClient, sessionUserId)
    },
  })
}

export function useAddLeaguePlayer() {
  const queryClient = useQueryClient()
  const sessionUserId = useAuthStore((s) => s.session?.user.id)

  return useMutation({
    mutationFn: (input: { leagueId: string; userId?: string | null; name?: string | null }) =>
      addLeaguePlayer(input),
    onSuccess: (_player, input) => {
      invalidateLeagueQueries(queryClient, input.leagueId)
      invalidateMyMatchesDashboard(queryClient, sessionUserId)
    },
  })
}

export function useRemoveLeaguePlayer() {
  const queryClient = useQueryClient()
  const sessionUserId = useAuthStore((s) => s.session?.user.id)

  return useMutation({
    mutationFn: ({ playerId }: { playerId: string; leagueId: string }) =>
      removeLeaguePlayer(playerId),
    onSuccess: (_void, { leagueId }) => {
      invalidateLeagueQueries(queryClient, leagueId)
      invalidateMyMatchesDashboard(queryClient, sessionUserId)
    },
  })
}

export function useCreateLeagueIndividualMatch() {
  const queryClient = useQueryClient()
  const sessionUserId = useAuthStore((s) => s.session?.user.id)

  return useMutation({
    mutationFn: (input: { leagueId: string; teamA: [string, string]; teamB: [string, string] }) =>
      createLeagueIndividualMatch(input),
    onSuccess: (_matchId, input) => {
      invalidateLeagueQueries(queryClient, input.leagueId)
      invalidateMyMatchesDashboard(queryClient, sessionUserId)
    },
  })
}

export function useJoinLeaguePair() {
  const queryClient = useQueryClient()
  const sessionUserId = useAuthStore((s) => s.session?.user.id)

  return useMutation({
    mutationFn: ({
      pairId,
      slot,
      asText,
      leagueId: _leagueId,
    }: {
      pairId: string
      slot: 'a' | 'b'
      asText?: string | null
      leagueId: string
    }) => joinLeaguePair(pairId, slot, asText),
    onSuccess: (_pair, { leagueId }) => {
      invalidateLeagueQueries(queryClient, leagueId)
      invalidateMyMatchesDashboard(queryClient, sessionUserId)
    },
  })
}

export function useUpdateLeaguePair() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: UpdateLeaguePairInput & { leagueId: string }) => updateLeaguePair(input),
    onSuccess: (_pair, input) => {
      invalidateLeagueQueries(queryClient, input.leagueId)
    },
  })
}

export function useRemoveLeaguePair() {
  const queryClient = useQueryClient()
  const sessionUserId = useAuthStore((s) => s.session?.user.id)

  return useMutation({
    mutationFn: ({ pairId, leagueId: _leagueId }: { pairId: string; leagueId: string }) =>
      removeLeaguePair(pairId),
    onSuccess: (_void, { leagueId }) => {
      invalidateLeagueQueries(queryClient, leagueId)
      invalidateMyMatchesDashboard(queryClient, sessionUserId)
    },
  })
}

export function useStartLeague() {
  const queryClient = useQueryClient()
  const sessionUserId = useAuthStore((s) => s.session?.user.id)

  return useMutation({
    mutationFn: ({ leagueId, format }: { leagueId: string; format: string }) =>
      startLeague(leagueId, format),
    onSuccess: (_void, { leagueId }) => {
      invalidateLeagueQueries(queryClient, leagueId)
      invalidatePublicExplore(queryClient)
      invalidateMyMatchesDashboard(queryClient, sessionUserId)
    },
  })
}

export function useCreateLeagueChallenge() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ leagueId, challengedPairId }: { leagueId: string; challengedPairId: string }) =>
      createLeagueChallenge(leagueId, challengedPairId),
    onSuccess: (_ch, { leagueId }) => {
      invalidateLeagueQueries(queryClient, leagueId)
    },
  })
}

export function useAcceptLeagueChallenge() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ challengeId, leagueId: _leagueId }: { challengeId: string; leagueId: string }) =>
      acceptLeagueChallenge(challengeId),
    onSuccess: (_ch, { leagueId }) => {
      invalidateLeagueQueries(queryClient, leagueId)
      queryClient.invalidateQueries({ queryKey: ['match'], exact: false })
    },
  })
}

export function useRejectLeagueChallenge() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ challengeId, leagueId: _leagueId }: { challengeId: string; leagueId: string }) =>
      rejectLeagueChallenge(challengeId),
    onSuccess: (_ch, { leagueId }) => {
      invalidateLeagueQueries(queryClient, leagueId)
    },
  })
}

export function useRecordLeagueMatchAsReferee() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      matchId,
      teamAGames,
      teamBGames,
      leagueId: _leagueId,
    }: {
      matchId: string
      teamAGames: number
      teamBGames: number
      leagueId: string
    }) => recordLeagueMatchAsReferee(matchId, teamAGames, teamBGames),
    onSuccess: (_void, { leagueId, matchId }) => {
      invalidateLeagueQueries(queryClient, leagueId)
      queryClient.invalidateQueries({ queryKey: ['match', matchId] })
    },
  })
}
