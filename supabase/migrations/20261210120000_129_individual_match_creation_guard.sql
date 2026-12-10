-- Migration 129: close a ranking-manipulation hole in create_league_individual_match.
--
-- In migration 128 any league member could register a match with any four players,
-- e.g. themself + a guest vs two guests. Guests are not match participants, so the rival
-- team had no registered participant and submit_match_result auto-confirmed the result,
-- letting the member award themself points. Now a non-organizer must play in the match and
-- both teams must include an account, so the rival always has someone who validates it.
-- The organizer (match creator) keeps full control, as with pair leagues.
-- Grants are preserved by CREATE OR REPLACE (same signature).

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

  IF (
    SELECT COUNT(*) FROM public.league_players
    WHERE league_id = p_league_id AND id = ANY (v_all)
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
