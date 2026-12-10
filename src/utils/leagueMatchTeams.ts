export type MatchTeam = 'A' | 'B'

/**
 * Next team when tapping a player in the individual-match picker:
 * none → A → B → none, skipping a team that already has 2 players.
 * `counts` must not include the tapped player.
 */
export function nextTeamAssignment(
  current: MatchTeam | undefined,
  counts: { A: number; B: number }
): MatchTeam | undefined {
  const order: (MatchTeam | undefined)[] = [undefined, 'A', 'B']
  const start = order.indexOf(current)
  for (let i = 1; i <= order.length; i += 1) {
    const candidate = order[(start + i) % order.length]
    if (candidate === undefined) return undefined
    if (counts[candidate] < 2) return candidate
  }
  return undefined
}
