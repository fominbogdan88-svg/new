/**
 * A slot can have a result without a currently connected phone:
 * the host may award points manually, and a disconnected team keeps its score.
 * Completely untouched slots are not participants in the final standings.
 * `manuallyScored` also preserves a team whose manual score later returns to 0.
 */
export function isTeamWithResult(team) {
  return Boolean(
    team.claimed ||
    team.manuallyScored ||
    (Number.isFinite(team.score) && team.score !== 0),
  );
}

/**
 * Competition ranking: equal scores share a place, e.g. 1, 1, 3.
 * @template {{ score: number }} T
 * @param {T[]} teams
 * @param {number} score
 * @returns {number}
 */
export function rankForScore(teams, score) {
  return 1 + teams.filter((team) => team.score > score).length;
}

/**
 * Calculate standings without changing the fixed slot order supplied by the caller.
 * `topScore` is null when there are no participants, so the UI must not invent
 * a zero-point winner.
 * @template {{ claimed: boolean, manuallyScored?: boolean, score: number }} T
 * @param {T[]} teams
 * @returns {{ ranked: T[], topScore: number | null, winners: T[] }}
 */
export function resultSummary(teams) {
  const ranked = teams.filter(isTeamWithResult);
  const topScore = ranked.length ? Math.max(...ranked.map((team) => team.score)) : null;
  const winners = topScore === null ? [] : ranked.filter((team) => team.score === topScore);
  return { ranked, topScore, winners };
}
