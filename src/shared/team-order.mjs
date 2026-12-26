/**
 * Fixed team positions, independent of scores.
 * Left-to-right / top-to-bottom: team 3, team 2, team 1.
 * Thus team 1 is on the right, team 2 in the center, team 3 on the left.
 *
 * @template {{ slot: number }} T
 * @param {T[]} teams
 * @returns {T[]}
 */
export function fixedSlotOrder(teams) {
  return [...teams].sort((a, b) => b.slot - a.slot);
}

/**
 * The same fixed order for UI teams, whose numeric id is their slot.
 *
 * @template {{ id: number }} T
 * @param {T[]} teams
 * @returns {T[]}
 */
export function fixedTeamOrder(teams) {
  return [...teams].sort((a, b) => b.id - a.id);
}
