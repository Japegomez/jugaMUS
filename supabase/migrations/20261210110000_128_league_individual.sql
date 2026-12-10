-- Migration 128: individual open leagues (rotating partners, individual ranking).
--
-- New league format `open_individual`:
--   * participants are individual players (league_players), not fixed pairs;
--   * each match is registered manually with 2 + 2 players (league_match_players);
--   * ranking is computed by the client from confirmed results:
--       points_win per win, points_loss per loss (default 3 / 1), applied to each
--       of the two players of the team. Nothing is stored: corrected or voided
--       matches are reflected automatically.
--   * like open_elo, it requires end_at and finishes only when end_at passes.
--
-- Existing pair formats are untouched. league_pair_a_id / league_pair_b_id stay NULL
-- on individual matches, so pair standings, Elo and league podium badges ignore them.

-- ── leagues: format, end_at rule, points ─────────────────────────────────────

-- The format CHECK is auto-named; find it by definition instead of trusting the name.
DO $$
DECLARE
  v_con RECORD;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    WHERE c.conrelid = 'public.leagues'::regclass
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) LIKE '%single_round%'
  LOOP
    EXECUTE format('ALTER TABLE public.leagues DROP CONSTRAINT %I', v_con.conname);
  END LOOP;
END;
$$;

ALTER TABLE public.leagues
  ADD CONSTRAINT leagues_format_check
  CHECK (format IN ('single_round', 'double_round', 'open_elo', 'open_individual'));

ALTER TABLE public.leagues DROP CONSTRAINT IF EXISTS leagues_open_elo_requires_end_at;
ALTER TABLE public.leagues
  ADD CONSTRAINT leagues_open_requires_end_at
  CHECK (format NOT IN ('open_elo', 'open_individual') OR end_at IS NOT NULL);

ALTER TABLE public.leagues
  ADD COLUMN IF NOT EXISTS points_win INT NOT NULL DEFAULT 3
    CHECK (points_win BETWEEN 0 AND 20),
  ADD COLUMN IF NOT EXISTS points_loss INT NOT NULL DEFAULT 1
    CHECK (points_loss BETWEEN 0 AND 20);

CREATE INDEX IF NOT EXISTS idx_leagues_end_at_individual
  ON public.leagues (end_at) WHERE format = 'open_individual';

-- Leagues use column-level grants (mig. 123): the organizer edits points while registering.
GRANT UPDATE (points_win, points_loss) ON TABLE public.leagues TO authenticated;

-- ── league_players ───────────────────────────────────────────────────────────

CREATE TABLE public.league_players (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  league_id          UUID NOT NULL REFERENCES public.leagues(id) ON DELETE CASCADE,
  -- Registered account OR guest name. Both are NULL after the account is deleted
  -- (the UI shows "Usuario eliminado").
  user_id            UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  display_name       TEXT,
  created_by_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  joined_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT league_players_identity_not_both CHECK (user_id IS NULL OR display_name IS NULL),
  CONSTRAINT league_players_name_length CHECK (
    display_name IS NULL OR CHAR_LENGTH(display_name) BETWEEN 1 AND 60
  )
);

CREATE INDEX idx_league_players_league ON public.league_players (league_id);
CREATE UNIQUE INDEX uq_league_players_user
  ON public.league_players (league_id, user_id) WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX uq_league_players_guest_name
  ON public.league_players (league_id, LOWER(display_name)) WHERE display_name IS NOT NULL;

ALTER TABLE public.league_players ENABLE ROW LEVEL SECURITY;

CREATE POLICY league_players_select ON public.league_players
  FOR SELECT TO authenticated
  USING (public.auth_can_read_league(league_id));

-- Rows are written only by the SECURITY DEFINER RPCs below.
REVOKE INSERT, UPDATE, DELETE ON TABLE public.league_players FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.league_players FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.league_players FROM authenticated;

-- ── league_match_players ─────────────────────────────────────────────────────

CREATE TABLE public.league_match_players (
  match_id         UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  league_player_id UUID NOT NULL REFERENCES public.league_players(id) ON DELETE CASCADE,
  team             TEXT NOT NULL CHECK (team IN ('A', 'B')),
  PRIMARY KEY (match_id, league_player_id)
);

CREATE INDEX idx_league_match_players_player ON public.league_match_players (league_player_id);

ALTER TABLE public.league_match_players ENABLE ROW LEVEL SECURITY;

CREATE POLICY league_match_players_select ON public.league_match_players
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.league_players lp
      WHERE lp.id = league_match_players.league_player_id
        AND public.auth_can_read_league(lp.league_id)
    )
  );

REVOKE INSERT, UPDATE, DELETE ON TABLE public.league_match_players FROM PUBLIC;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.league_match_players FROM anon;
REVOKE INSERT, UPDATE, DELETE ON TABLE public.league_match_players FROM authenticated;

-- ── create_league: new format + points ───────────────────────────────────────
-- Dropped and recreated (new defaulted params). Old clients keep working: they call it
-- by parameter name and the new params have defaults.

DROP FUNCTION IF EXISTS public.create_league(
  TEXT, TIMESTAMPTZ, TEXT, INT, TEXT, TIMESTAMPTZ, TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, INT, INT
);

CREATE OR REPLACE FUNCTION public.create_league(
  p_title TEXT,
  p_start_at TIMESTAMPTZ,
  p_city TEXT,
  p_duration_target_games INT,
  p_format TEXT,
  p_end_at TIMESTAMPTZ DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_place_defined BOOLEAN DEFAULT TRUE,
  p_place_text TEXT DEFAULT NULL,
  p_visibility TEXT DEFAULT 'public',
  p_location_privacy TEXT DEFAULT 'participants_only',
  p_elo_initial INT DEFAULT 1000,
  p_elo_k_factor INT DEFAULT 32,
  p_points_win INT DEFAULT 3,
  p_points_loss INT DEFAULT 1
)
RETURNS public.leagues
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.leagues%ROWTYPE;
  v_format TEXT := COALESCE(NULLIF(BTRIM(p_format), ''), 'single_round');
  v_points_win INT := COALESCE(p_points_win, 3);
  v_points_loss INT := COALESCE(p_points_loss, 1);
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF NULLIF(BTRIM(p_title), '') IS NULL THEN
    RAISE EXCEPTION 'title_required';
  END IF;

  IF NULLIF(BTRIM(p_city), '') IS NULL THEN
    RAISE EXCEPTION 'city_required';
  END IF;

  IF v_format NOT IN ('single_round', 'double_round', 'open_elo', 'open_individual') THEN
    RAISE EXCEPTION 'invalid_format';
  END IF;

  IF v_format IN ('open_elo', 'open_individual') AND p_end_at IS NULL THEN
    RAISE EXCEPTION 'end_at_required_for_open_elo';
  END IF;

  IF p_end_at IS NOT NULL AND p_end_at <= p_start_at THEN
    RAISE EXCEPTION 'end_at_must_be_after_start_at';
  END IF;

  IF v_points_win NOT BETWEEN 0 AND 20 OR v_points_loss NOT BETWEEN 0 AND 20 THEN
    RAISE EXCEPTION 'invalid_points';
  END IF;
  IF v_points_win < v_points_loss THEN
    RAISE EXCEPTION 'invalid_points';
  END IF;

  INSERT INTO public.leagues (
    title, description, notes, start_at, end_at, city,
    place_defined, place_text, duration_target_games,
    visibility, location_privacy, format, elo_initial, elo_k_factor,
    points_win, points_loss,
    creator_id, status
  ) VALUES (
    BTRIM(p_title),
    NULLIF(BTRIM(p_description), ''),
    NULLIF(BTRIM(p_notes), ''),
    p_start_at,
    p_end_at,
    BTRIM(p_city),
    COALESCE(p_place_defined, TRUE),
    CASE WHEN COALESCE(p_place_defined, TRUE) THEN NULLIF(BTRIM(p_place_text), '') ELSE NULL END,
    p_duration_target_games,
    COALESCE(p_visibility, 'public'),
    COALESCE(p_location_privacy, 'participants_only'),
    v_format,
    COALESCE(p_elo_initial, 1000),
    COALESCE(p_elo_k_factor, 32),
    v_points_win,
    v_points_loss,
    auth.uid(),
    'registration'
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.create_league(
  TEXT, TIMESTAMPTZ, TEXT, INT, TEXT, TIMESTAMPTZ, TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, INT, INT, INT, INT
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_league(
  TEXT, TIMESTAMPTZ, TEXT, INT, TEXT, TIMESTAMPTZ, TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, INT, INT, INT, INT
) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_league(
  TEXT, TIMESTAMPTZ, TEXT, INT, TEXT, TIMESTAMPTZ, TEXT, TEXT, BOOLEAN, TEXT, TEXT, TEXT, INT, INT, INT, INT
) TO authenticated;

-- ── start: open_individual needs >= 4 players ────────────────────────────────

CREATE OR REPLACE FUNCTION public.start_open_league(p_league_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_league public.leagues%ROWTYPE;
  v_n INT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT * INTO v_league FROM public.leagues WHERE id = p_league_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'league_not_found'; END IF;
  IF v_league.creator_id <> auth.uid() THEN RAISE EXCEPTION 'not_creator'; END IF;
  IF v_league.status <> 'registration' THEN RAISE EXCEPTION 'invalid_status'; END IF;
  IF v_league.format NOT IN ('open_elo', 'open_individual') THEN
    RAISE EXCEPTION 'not_open_elo';
  END IF;
  IF v_league.end_at IS NULL OR v_league.end_at <= NOW() THEN
    RAISE EXCEPTION 'end_at_invalid';
  END IF;

  IF v_league.format = 'open_individual' THEN
    SELECT COUNT(*) INTO v_n FROM public.league_players WHERE league_id = p_league_id;
    IF v_n < 4 THEN RAISE EXCEPTION 'need_at_least_four_players'; END IF;
  ELSE
    SELECT COUNT(*) INTO v_n
    FROM public.league_pairs
    WHERE league_id = p_league_id
      AND public.league_pair_is_complete(league_pairs);
    IF v_n < 2 THEN RAISE EXCEPTION 'need_at_least_two_complete_pairs'; END IF;
  END IF;

  UPDATE public.leagues
  SET status = 'in_progress'
  WHERE id = p_league_id;
END;
$$;

-- ── lifecycle: open_individual finishes by end_at, never "when all matches are done" ──

CREATE OR REPLACE FUNCTION public.maybe_finish_league(p_league_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_league public.leagues%ROWTYPE;
  v_pending INT;
  v_has_matches BOOLEAN;
BEGIN
  SELECT * INTO v_league FROM public.leagues WHERE id = p_league_id FOR UPDATE;
  IF NOT FOUND OR v_league.status <> 'in_progress' THEN RETURN; END IF;

  IF v_league.format IN ('open_elo', 'open_individual') THEN
    IF v_league.end_at IS NOT NULL AND NOW() > v_league.end_at THEN
      UPDATE public.league_challenges
      SET status = 'expired', responded_at = COALESCE(responded_at, NOW())
      WHERE league_id = p_league_id AND status = 'pending';

      UPDATE public.leagues SET status = 'finished', updated_at = NOW() WHERE id = p_league_id;
    END IF;
    RETURN;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.matches WHERE league_id = p_league_id
  ) INTO v_has_matches;

  IF NOT v_has_matches THEN
    RETURN;
  END IF;

  SELECT COUNT(*) INTO v_pending
  FROM public.matches
  WHERE league_id = p_league_id
    AND status NOT IN ('finished', 'finished_no_result', 'cancelled');

  IF v_pending = 0 THEN
    UPDATE public.leagues SET status = 'finished', updated_at = NOW() WHERE id = p_league_id;
  END IF;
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
  -- Finish open leagues past end_at (grace: cancel unfinished matches older than end_at + 24h)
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

-- ── add / remove players ─────────────────────────────────────────────────────

-- Players join themselves (p_user_id = caller); the organizer can add anyone's account
-- id or a guest name (p_name) for players without an account.
CREATE OR REPLACE FUNCTION public.add_league_player(
  p_league_id UUID,
  p_user_id UUID DEFAULT NULL,
  p_name TEXT DEFAULT NULL
)
RETURNS public.league_players
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_league public.leagues%ROWTYPE;
  v_row public.league_players%ROWTYPE;
  v_name TEXT := NULLIF(BTRIM(COALESCE(p_name, '')), '');
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;

  SELECT * INTO v_league FROM public.leagues WHERE id = p_league_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'league_not_found'; END IF;
  IF v_league.format <> 'open_individual' THEN RAISE EXCEPTION 'not_individual_league'; END IF;
  IF v_league.status NOT IN ('registration', 'in_progress') THEN
    RAISE EXCEPTION 'league_not_accepting_pairs';
  END IF;
  IF v_league.end_at IS NOT NULL AND NOW() > v_league.end_at THEN
    RAISE EXCEPTION 'league_ended';
  END IF;
  IF NOT public.auth_can_read_league(p_league_id) THEN RAISE EXCEPTION 'forbidden'; END IF;

  IF (p_user_id IS NULL) = (v_name IS NULL) THEN
    RAISE EXCEPTION 'invalid_player';
  END IF;

  IF p_user_id IS NOT NULL THEN
    IF p_user_id <> auth.uid() AND v_league.creator_id <> auth.uid() THEN
      RAISE EXCEPTION 'forbidden';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.league_players
      WHERE league_id = p_league_id AND user_id = p_user_id
    ) THEN
      RAISE EXCEPTION 'already_in_league';
    END IF;
  ELSE
    IF v_league.creator_id <> auth.uid() THEN RAISE EXCEPTION 'forbidden'; END IF;
    IF CHAR_LENGTH(v_name) > 60 THEN RAISE EXCEPTION 'name_too_long'; END IF;
    IF EXISTS (
      SELECT 1 FROM public.league_players
      WHERE league_id = p_league_id AND LOWER(display_name) = LOWER(v_name)
    ) THEN
      RAISE EXCEPTION 'name_taken';
    END IF;
  END IF;

  INSERT INTO public.league_players (league_id, user_id, display_name, created_by_user_id)
  VALUES (p_league_id, p_user_id, v_name, auth.uid())
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- Organizer only; a player that already appears in a match cannot be removed.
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

  SELECT * INTO v_player FROM public.league_players WHERE id = p_player_id;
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

-- ── manual 2 vs 2 match ──────────────────────────────────────────────────────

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

-- ── read: matches of an individual league ────────────────────────────────────
-- Confirmed results (status finished + games not null) feed the client-side ranking.
-- played_at = first non-void result submission (stable if the result is corrected).

CREATE OR REPLACE FUNCTION public.list_league_individual_matches(p_league_id UUID)
RETURNS TABLE (
  match_id UUID,
  title TEXT,
  start_at TIMESTAMPTZ,
  status TEXT,
  team_a_name TEXT,
  team_b_name TEXT,
  team_a_player_ids UUID[],
  team_b_player_ids UUID[],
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
    m.title,
    m.start_at,
    m.status,
    m.team_a_name,
    m.team_b_name,
    COALESCE((
      SELECT ARRAY_AGG(x.league_player_id ORDER BY x.league_player_id)
      FROM public.league_match_players x
      WHERE x.match_id = m.id AND x.team = 'A'
    ), ARRAY[]::UUID[]),
    COALESCE((
      SELECT ARRAY_AGG(x.league_player_id ORDER BY x.league_player_id)
      FROM public.league_match_players x
      WHERE x.match_id = m.id AND x.team = 'B'
    ), ARRAY[]::UUID[]),
    cr.team_a_games,
    cr.team_b_games,
    (
      SELECT MIN(r.created_at)
      FROM public.match_results r
      WHERE r.match_id = m.id AND r.status <> 'void'
    )
  FROM public.matches m
  LEFT JOIN LATERAL (
    SELECT r.team_a_games, r.team_b_games
    FROM public.match_results r
    WHERE r.match_id = m.id AND r.status = 'confirmed'
    ORDER BY r.created_at DESC
    LIMIT 1
  ) cr ON TRUE
  WHERE m.league_id = p_league_id
    AND EXISTS (
      SELECT 1 FROM public.league_match_players y WHERE y.match_id = m.id
    )
  ORDER BY m.start_at DESC, m.id;
END;
$$;

-- ── grants ───────────────────────────────────────────────────────────────────

REVOKE ALL ON FUNCTION public.add_league_player(UUID, UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.add_league_player(UUID, UUID, TEXT) FROM anon;
GRANT EXECUTE ON FUNCTION public.add_league_player(UUID, UUID, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.remove_league_player(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.remove_league_player(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.remove_league_player(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.create_league_individual_match(UUID, UUID[], UUID[], TIMESTAMPTZ) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_league_individual_match(UUID, UUID[], UUID[], TIMESTAMPTZ) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_league_individual_match(UUID, UUID[], UUID[], TIMESTAMPTZ) TO authenticated;

REVOKE ALL ON FUNCTION public.list_league_individual_matches(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_league_individual_matches(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.list_league_individual_matches(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
