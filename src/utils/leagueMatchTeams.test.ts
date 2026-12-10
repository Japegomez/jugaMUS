import { nextTeamAssignment } from '@/utils/leagueMatchTeams'

describe('nextTeamAssignment', () => {
  it('cycles none → A → B → none when there is room', () => {
    const counts = { A: 0, B: 0 }
    expect(nextTeamAssignment(undefined, counts)).toBe('A')
    expect(nextTeamAssignment('A', counts)).toBe('B')
    expect(nextTeamAssignment('B', counts)).toBeUndefined()
  })

  it('skips a full team', () => {
    expect(nextTeamAssignment(undefined, { A: 2, B: 0 })).toBe('B')
    expect(nextTeamAssignment('A', { A: 1, B: 2 })).toBeUndefined()
  })

  it('returns none when both teams are full', () => {
    expect(nextTeamAssignment(undefined, { A: 2, B: 2 })).toBeUndefined()
  })
})
