import {
  AUTO_START_LEAGUE_ALERT,
  DEFAULT_LEAGUE_CITY,
  DEFAULT_LEAGUE_TITLE,
  leaguePlacePayload,
  parseLeaguePoints,
  validateLeaguePoints,
} from '@/utils/leagueForm'

describe('leagueForm', () => {
  it('exports defaults and start alert', () => {
    expect(DEFAULT_LEAGUE_TITLE).toBe('Liga')
    expect(DEFAULT_LEAGUE_CITY).toBe('Ciudad por definir')
    expect(AUTO_START_LEAGUE_ALERT.message).toContain('Iniciar liga')
  })

  describe('leaguePlacePayload', () => {
    it('returns undefined place when text empty', () => {
      expect(leaguePlacePayload('')).toEqual({
        place_defined: false,
        place_text: null,
      })
    })

    it('trims and marks defined when text provided', () => {
      expect(leaguePlacePayload('  Peña Mus  ')).toEqual({
        place_defined: true,
        place_text: 'Peña Mus',
      })
    })
  })
})

describe('league points helpers', () => {
  it('accepts integers 0-20 where win >= loss', () => {
    expect(validateLeaguePoints('3', '1')).toEqual({})
    expect(validateLeaguePoints('0', '0')).toEqual({})
    expect(validateLeaguePoints('20', '20')).toEqual({})
  })

  it('rejects empty, decimals, negatives and out-of-range values', () => {
    expect(validateLeaguePoints('', '1').points_win).toBeDefined()
    expect(validateLeaguePoints('3', '1.5').points_loss).toBeDefined()
    expect(validateLeaguePoints('-1', '1').points_win).toBeDefined()
    expect(validateLeaguePoints('21', '1').points_win).toBeDefined()
  })

  it('rejects a win worth less than a loss', () => {
    expect(validateLeaguePoints('1', '3').points_win).toMatch(/derrota/)
  })

  it('parses valid text and falls back to defaults otherwise', () => {
    expect(parseLeaguePoints('5', '2')).toEqual({ points_win: 5, points_loss: 2 })
    expect(parseLeaguePoints('x', undefined)).toEqual({ points_win: 3, points_loss: 1 })
  })
})
