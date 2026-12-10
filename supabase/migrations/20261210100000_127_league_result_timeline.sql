-- Migration 127: read-only timeline of confirmed league results.
--
-- Used by the client to rebuild the weekly ranking history of a league
-- (position change indicator + trajectory chart). Nothing is stored: the
-- history is derived from matches, so corrected/voided results are reflected
-- automatically.
--
-- played_at = first non-void result submission for the match (stable even if
-- the result is later corrected); games = latest confirmed result.

CREATE OR REPLACE FUNCTION public.list_league_result_timeline(p_league_id UUID)
RETURNS TABLE (
  match_id UUID,
  pair_a_id UUID,
  pair_b_id UUID,
  team_a_games INT,
  team_b_games INT,
  played_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.auth_can_read_league(p_league_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN QUERY
  SELECT
    m.id,
    m.league_pair_a_id,
    m.league_pair_b_id,
    cr.team_a_games,
    cr.team_b_games,
    (
      SELECT MIN(r.created_at)
      FROM public.match_results r
      WHERE r.match_id = m.id AND r.status <> 'void'
    )
  FROM public.matches m
  JOIN LATERAL (
    SELECT r.team_a_games, r.team_b_games
    FROM public.match_results r
    WHERE r.match_id = m.id AND r.status = 'confirmed'
    ORDER BY r.created_at DESC
    LIMIT 1
  ) cr ON TRUE
  WHERE m.league_id = p_league_id
    AND m.status = 'finished'
    AND m.league_pair_a_id IS NOT NULL
    AND m.league_pair_b_id IS NOT NULL
  ORDER BY 6, m.id;
END;
$$;

REVOKE ALL ON FUNCTION public.list_league_result_timeline(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_league_result_timeline(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.list_league_result_timeline(UUID) TO authenticated;
