-- Migration 130: hardening of individual leagues (review findings).
--
--  * points_win >= points_loss is enforced by the table, and the points are frozen once the
--    league leaves `registration` (changing them later would silently rewrite the ranking).
--  * remove_league_player locks the player row and create_league_individual_match locks the
--    four players (FOR SHARE), so a concurrent removal cannot cascade-delete a new match's links.
--  * Cron: matches left open after an open league finished are now cancelled once the 24 h
--    grace passes (the league leaves `in_progress` first, so the old loop never saw them again).
--  * list_league_players: league peers' display names, visible to anyone who can read the
--    league. profiles RLS only exposes co-participants, so the plain join showed
--    "Usuario eliminado" for peers.

ALTER TABLE public.leagues
  ADD CONSTRAINT leagues_points_win_gte_loss CHECK (points_win >= points_loss) NOT VALID;

CREATE OR REPLACE FUNCTION public.leagues_freeze_points()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF (NEW.points_win IS DISTINCT FROM OLD.points_win
      OR NEW.points_loss IS DISTINCT FROM OLD.points_loss)
     AND OLD.status <> 'registration' THEN
    RAISE EXCEPTION 'points_locked';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_leagues_freeze_points ON public.leagues;
CREATE TRIGGER trg_leagues_freeze_points
  BEFORE UPDATE OF points_win, points_loss ON public.leagues
  FOR EACH ROW EXECUTE FUNCTION public.leagues_freeze_points();

CREATE OR REPLACE FUNCTION public.remove_league_player(p_player_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_player public.league_players%ROWTYPE;
  v_league public.leagues%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT * INTO v_player FROM public.league_players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'player_not_found'; END IF;

  SELECT * INTO v_league FROM public.leagues WHERE id = v_player.league_id;
  IF v_league.creator_id <> auth.uid() THEN RAISE EXCEPTION 'forbidden'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.league_match_players WHERE league_player_id = p_player_id
  ) THEN
    RAISE EXCEPTION 'player_has_matches';
  END IF;

  DELETE FROM public.league_players WHERE id = p_player_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_league_individual_match(
  p_league_id UUID,
  p_team_a UUID[],
  p_team_b UUID[],
  p_start_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_league public.leagues%ROWTYPE;
  v_all UUID[];
  v_match_id UUID;
  v_name_a1 TEXT;
  v_name_a2 TEXT;
  v_name_b1 TEXT;
  v_name_b2 TEXT;
  v_is_player BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT * INTO v_league FROM public.leagues WHERE id = p_league_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'league_not_found'; END IF;
  IF v_league.format <> 'open_individual' THEN RAISE EXCEPTION 'not_individual_league'; END IF;
  IF v_league.status <> 'in_progress' THEN RAISE EXCEPTION 'league_not_in_progress'; END IF;
  IF v_league.end_at IS NOT NULL AND NOW() > v_league.end_at THEN
    RAISE EXCEPTION 'league_ended';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.league_players
    WHERE league_id = p_league_id AND user_id = auth.uid()
  ) INTO v_is_player;
  IF v_league.creator_id <> auth.uid() AND NOT v_is_player THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF p_team_a IS NULL OR p_team_b IS NULL
     OR COALESCE(CARDINALITY(p_team_a), 0) <> 2
     OR COALESCE(CARDINALITY(p_team_b), 0) <> 2
     OR p_team_a[1] IS NULL OR p_team_a[2] IS NULL
     OR p_team_b[1] IS NULL OR p_team_b[2] IS NULL
  THEN
    RAISE EXCEPTION 'need_two_players_per_team';
  END IF;

  v_all := ARRAY[p_team_a[1], p_team_a[2], p_team_b[1], p_team_b[2]];
  IF (SELECT COUNT(DISTINCT x) FROM UNNEST(v_all) AS x) <> 4 THEN
    RAISE EXCEPTION 'duplicate_players';
  END IF;

  -- FOR SHARE (ordered) so a concurrent remove_league_player cannot delete one of these
  -- players, and cascade away this match's links, between this check and the inserts.
  IF (
    SELECT COUNT(*) FROM (
      SELECT lp.id FROM public.league_players lp
      WHERE lp.league_id = p_league_id AND lp.id = ANY (v_all)
      ORDER BY lp.id
      FOR SHARE
    ) locked
  ) <> 4 THEN
    RAISE EXCEPTION 'player_not_in_league';
  END IF;

  -- Non-organizers can only register matches they play in, and each team must include a
  -- registered account. Otherwise the rival has no one who can validate the result and
  -- submit_match_result would auto-confirm it, letting a member fabricate wins.
  IF v_league.creator_id <> auth.uid() THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.league_players
      WHERE league_id = p_league_id AND user_id = auth.uid() AND id = ANY (v_all)
    ) THEN
      RAISE EXCEPTION 'must_play_in_match';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.league_players
      WHERE id = ANY (ARRAY[p_team_a[1], p_team_a[2]]) AND user_id IS NOT NULL
    ) OR NOT EXISTS (
      SELECT 1 FROM public.league_players
      WHERE id = ANY (ARRAY[p_team_b[1], p_team_b[2]]) AND user_id IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'each_team_needs_account';
    END IF;
  END IF;

  SELECT COALESCE(pr.display_name, lp.display_name, 'Usuario eliminado') INTO v_name_a1
  FROM public.league_players lp LEFT JOIN public.profiles pr ON pr.id = lp.user_id
  WHERE lp.id = p_team_a[1];
  SELECT COALESCE(pr.display_name, lp.display_name, 'Usuario eliminado') INTO v_name_a2
  FROM public.league_players lp LEFT JOIN public.profiles pr ON pr.id = lp.user_id
  WHERE lp.id = p_team_a[2];
  SELECT COALESCE(pr.display_name, lp.display_name, 'Usuario eliminado') INTO v_name_b1
  FROM public.league_players lp LEFT JOIN public.profiles pr ON pr.id = lp.user_id
  WHERE lp.id = p_team_b[1];
  SELECT COALESCE(pr.display_name, lp.display_name, 'Usuario eliminado') INTO v_name_b2
  FROM public.league_players lp LEFT JOIN public.profiles pr ON pr.id = lp.user_id
  WHERE lp.id = p_team_b[2];

  INSERT INTO public.matches (
    title, start_at, city, place_defined, place_text,
    duration_target_games, visibility, location_privacy,
    creator_id, status,
    league_id,
    team_a_name, team_b_name,
    team_a_player_1, team_a_player_2, team_b_player_1, team_b_player_2
  ) VALUES (
    v_league.title || ' — Partido',
    COALESCE(p_start_at, NOW()),
    v_league.city, v_league.place_defined, v_league.place_text,
    v_league.duration_target_games, v_league.visibility, v_league.location_privacy,
    v_league.creator_id, 'planned',
    p_league_id,
    v_name_a1 || ' - ' || v_name_a2,
    v_name_b1 || ' - ' || v_name_b2,
    v_name_a1, v_name_a2, v_name_b1, v_name_b2
  )
  RETURNING id INTO v_match_id;

  INSERT INTO public.league_match_players (match_id, league_player_id, team)
  VALUES
    (v_match_id, p_team_a[1], 'A'),
    (v_match_id, p_team_a[2], 'A'),
    (v_match_id, p_team_b[1], 'B'),
    (v_match_id, p_team_b[2], 'B');

  -- Registered accounts become match participants (they can confirm the result).
  INSERT INTO public.match_participants (match_id, user_id, team)
  SELECT v_match_id, lp.user_id, lmp.team
  FROM public.league_match_players lmp
  JOIN public.league_players lp ON lp.id = lmp.league_player_id
  WHERE lmp.match_id = v_match_id AND lp.user_id IS NOT NULL
  ON CONFLICT (match_id, user_id) DO UPDATE
    SET team = EXCLUDED.team, state = 'confirmed', left_at = NULL, joined_at = NOW();

  RETURN v_match_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.process_league_lifecycle()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_league RECORD;
BEGIN
  -- Finish open leagues past end_at.
  FOR v_league IN
    SELECT id, end_at FROM public.leagues
    WHERE format IN ('open_elo', 'open_individual')
      AND status = 'in_progress'
      AND end_at IS NOT NULL
      AND NOW() > end_at
  LOOP
    UPDATE public.league_challenges
    SET status = 'expired', responded_at = COALESCE(responded_at, NOW())
    WHERE league_id = v_league.id AND status = 'pending';

    IF NOW() > v_league.end_at + INTERVAL '24 hours' THEN
      UPDATE public.matches
      SET status = 'cancelled'
      WHERE league_id = v_league.id
        AND status IN ('planned', 'in_progress');
    END IF;

    PERFORM public.maybe_finish_league(v_league.id);
  END LOOP;

  -- Grace cleanup for leagues that already finished: cancel matches still open 24 h after end_at.
  UPDATE public.matches m
  SET status = 'cancelled'
  FROM public.leagues l
  WHERE m.league_id = l.id
    AND l.format IN ('open_elo', 'open_individual')
    AND l.status = 'finished'
    AND l.end_at IS NOT NULL
    AND NOW() > l.end_at + INTERVAL '24 hours'
    AND m.status IN ('planned', 'in_progress');

  -- Auto-finish round-robin when all matches done
  FOR v_league IN
    SELECT id FROM public.leagues
    WHERE format IN ('single_round', 'double_round')
      AND status = 'in_progress'
  LOOP
    PERFORM public.maybe_finish_league(v_league.id);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.list_league_players(p_league_id UUID)
RETURNS TABLE (
  id UUID,
  league_id UUID,
  user_id UUID,
  display_name TEXT,
  created_by_user_id UUID,
  joined_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ,
  profile_display_name TEXT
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
  SELECT lp.id, lp.league_id, lp.user_id, lp.display_name, lp.created_by_user_id,
         lp.joined_at, lp.created_at, pr.display_name
  FROM public.league_players lp
  LEFT JOIN public.profiles pr ON pr.id = lp.user_id
  WHERE lp.league_id = p_league_id
  ORDER BY lp.joined_at, lp.id;
END;
$$;

REVOKE ALL ON FUNCTION public.list_league_players(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_league_players(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.list_league_players(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
