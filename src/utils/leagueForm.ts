import { DEFAULT_POINTS_LOSS, DEFAULT_POINTS_WIN, LEAGUE_FORMAT } from '@/constants'

export const DEFAULT_LEAGUE_TITLE = 'Liga'
export const DEFAULT_LEAGUE_CITY = 'Ciudad por definir'

export const AUTO_START_LEAGUE_ALERT = {
  title: 'Liga creada',
  message:
    'Añade al menos 2 parejas completas y pulsa «Iniciar liga» cuando estés listo. En ida/ida y vuelta se generarán los enfrentamientos automáticamente.',
} as const

export const INDIVIDUAL_LEAGUE_CREATED_ALERT = {
  title: 'Liga creada',
  message:
    'Añade al menos 4 jugadores (o que se apunten ellos) y pulsa «Iniciar liga» cuando estés listo. Los partidos se registran eligiendo quién juega con quién.',
} as const

export function leaguePlacePayload(placeText: string | undefined | null): {
  place_defined: boolean
  place_text: string | null
} {
  const trimmed = placeText?.trim() ?? ''
  if (!trimmed) {
    return { place_defined: false, place_text: null }
  }
  return { place_defined: true, place_text: trimmed }
}

/** Formats accepted by the league forms (order = chip order). */
export const LEAGUE_FORM_FORMATS = [
  LEAGUE_FORMAT.SINGLE_ROUND,
  LEAGUE_FORMAT.DOUBLE_ROUND,
  LEAGUE_FORMAT.OPEN_ELO,
  LEAGUE_FORMAT.OPEN_INDIVIDUAL,
] as const

export const DEFAULT_POINTS_WIN_TEXT = String(DEFAULT_POINTS_WIN)
export const DEFAULT_POINTS_LOSS_TEXT = String(DEFAULT_POINTS_LOSS)

const MAX_POINTS = 20

function parsePointsValue(value: string | undefined): number | null {
  const trimmed = (value ?? '').trim()
  if (!/^\d+$/.test(trimmed)) return null
  const n = Number(trimmed)
  return n >= 0 && n <= MAX_POINTS ? n : null
}

/** Individual-league scoring: integers 0–20, a win never worth less than a loss. */
export function validateLeaguePoints(
  win: string | undefined,
  loss: string | undefined
): { points_win?: string; points_loss?: string } {
  const errors: { points_win?: string; points_loss?: string } = {}
  const w = parsePointsValue(win)
  const l = parsePointsValue(loss)
  if (w === null) errors.points_win = `Entero entre 0 y ${MAX_POINTS}`
  if (l === null) errors.points_loss = `Entero entre 0 y ${MAX_POINTS}`
  if (w !== null && l !== null && w < l) {
    errors.points_win = 'La victoria no puede valer menos que la derrota'
  }
  return errors
}

/** Parsed points for the API; falls back to the defaults when the text is not valid. */
export function parseLeaguePoints(
  win: string | undefined,
  loss: string | undefined
): { points_win: number; points_loss: number } {
  return {
    points_win: parsePointsValue(win) ?? DEFAULT_POINTS_WIN,
    points_loss: parsePointsValue(loss) ?? DEFAULT_POINTS_LOSS,
  }
}
