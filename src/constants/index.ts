export const MATCH_STATUS = {
  PLANNED: 'planned',
  IN_PROGRESS: 'in_progress',
  FINISHED: 'finished',
  FINISHED_NO_RESULT: 'finished_no_result',
  CANCELLED: 'cancelled',
} as const

/** `match_results.status` — DB check constraint (migration 010). */
export const RESULT_STATUS = {
  PENDING_VALIDATION: 'pending_validation',
  CONFIRMED: 'confirmed',
  DISPUTED: 'disputed',
  VOID: 'void',
} as const

export const MATCH_VISIBILITY = {
  PUBLIC: 'public',
  LINK: 'link',
  PRIVATE: 'private',
} as const

export const TOURNAMENT_STATUS = {
  REGISTRATION: 'registration',
  IN_PROGRESS: 'in_progress',
  FINISHED: 'finished',
  CANCELLED: 'cancelled',
} as const

export const LEAGUE_STATUS = {
  REGISTRATION: 'registration',
  IN_PROGRESS: 'in_progress',
  FINISHED: 'finished',
  CANCELLED: 'cancelled',
} as const

export const LEAGUE_FORMAT = {
  SINGLE_ROUND: 'single_round',
  DOUBLE_ROUND: 'double_round',
  OPEN_ELO: 'open_elo',
  OPEN_INDIVIDUAL: 'open_individual',
} as const

export type LeagueFormat = (typeof LEAGUE_FORMAT)[keyof typeof LEAGUE_FORMAT]

export const LEAGUE_FORMAT_LABELS: Record<LeagueFormat, string> = {
  single_round: 'Solo ida',
  double_round: 'Ida y vuelta',
  open_elo: 'Liga abierta',
  open_individual: 'Liga individual',
}

export const DEFAULT_ELO_INITIAL = 1000
export const DEFAULT_ELO_K_FACTOR = 32
/** Liga individual: puntos por victoria / derrota (cada jugador de la pareja los suma). */
export const DEFAULT_POINTS_WIN = 3
export const DEFAULT_POINTS_LOSS = 1

/** Ligas: refresco frecuente (datos compartidos entre dispositivos). */
export const LEAGUE_QUERY_STALE_TIME = 30 * 1000 // 30 segundos

export type ExploreContentType = 'all' | 'matches' | 'tournaments' | 'leagues'

export const BRACKET_ROUND_LABELS: Record<number, string> = {
  2: 'Final',
  4: 'Semifinal',
  8: 'Cuartos',
  16: 'Octavos',
  32: 'Dieciseisavos',
}

export const TEAM = {
  A: 'A',
  B: 'B',
} as const

export const DEFAULT_TEAM_A_NAME = 'Equipo A'
export const DEFAULT_TEAM_B_NAME = 'Equipo B'

export const MAX_PLAYERS_PER_TEAM = 2
export const MATCH_PAGE_SIZE = 20
export const QUERY_STALE_TIME = 5 * 60 * 1000 // 5 minutos
/** Torneos: datos compartidos entre dispositivos — refresco más frecuente. */
export const TOURNAMENT_QUERY_STALE_TIME = 30 * 1000 // 30 segundos

/** Tab root screens: one refetch when stale (avoid refetchOnMount:'always' + focus double-fetch). */
export const TAB_SCREEN_QUERY_OPTIONS = {
  staleTime: TOURNAMENT_QUERY_STALE_TIME,
  refetchOnMount: true,
  refetchOnWindowFocus: true,
} as const

/** Puntos que suman una partida de mus (un juego). */
export const MUS_POINTS_PER_GAME = 40

/** Rondas del marcador horizontal (croquis): contadores centrales. */
export const MUS_ROUNDS = ['grande', 'chica', 'pares', 'juego'] as const
export type MusRound = (typeof MUS_ROUNDS)[number]

export const MUS_ROUND_LABELS: Record<MusRound, string> = {
  grande: 'GRANDE',
  chica: 'PEQUEÑA',
  pares: 'PARES',
  juego: 'JUEGO',
}

/** Puntos que suma un toque sobre el contador central de ronda. */
export const MUS_ROUND_TAP_POINTS = 2
