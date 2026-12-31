/**
 * The total score displayed for a team. Older saved rooms could contain
 * numeric strings, so normalize them here as well as in the engine.
 * @param {{ score: number | string }} team
 * @returns {number}
 */
export function totalScore(team) {
  const value = Number(team.score);
  return Number.isFinite(value) ? value : 0;
}

/**
 * A slot can have a result without a currently connected phone:
 * the host may award points manually, and a disconnected team keeps its score.
 * Completely untouched slots are not participants in the final standings.
 * `manuallyScored` also preserves a team whose manual score later returns to 0.
 * @param {{ claimed?: boolean, manuallyScored?: boolean, score: number | string }} team
 */
export function isTeamWithResult(team) {
  return Boolean(
    team.claimed ||
    team.manuallyScored ||
    totalScore(team) !== 0,
  );
}

/**
 * Competition ranking: equal scores share a place, e.g. 1, 1, 3.
 * @template {{ score: number | string }} T
 * @param {T[]} teams
 * @param {number | string} score
 * @returns {number}
 */
export function rankForScore(teams, score) {
  const target = Number(score);
  return 1 + teams.filter((team) => totalScore(team) > target).length;
}

/**
 * Порядок команд для итогового табло: по местам (больше очков — выше).
 * При равных очках порядок остаётся тем, что передан в teams (фиксированная
 * посадка 3 → 2 → 1). Команды без результата (никто не подключался и очков
 * нет) идут в конце, чтобы не занимать верхние строки.
 * Исходный массив не меняется.
 * @template {{ claimed?: boolean, manuallyScored?: boolean, score: number | string }} T
 * @param {T[]} teams
 * @returns {T[]}
 */
export function standingsOrder(teams) {
  const indexed = teams.map((team, index) => ({ team, index }));
  const players = indexed.filter((entry) => isTeamWithResult(entry.team));
  const rest = indexed.filter((entry) => !isTeamWithResult(entry.team));
  players.sort((a, b) => totalScore(b.team) - totalScore(a.team) || a.index - b.index);
  return [...players, ...rest].map((entry) => entry.team);
}

/**
 * Calculate standings from the teams' total scores without changing the fixed
 * slot order supplied by the caller. Answer verdicts and connection status do
 * not participate in this calculation.
 * `topScore` is null when there are no participants, so the UI must not invent
 * a zero-point winner.
 * @template {{ claimed?: boolean, manuallyScored?: boolean, score: number | string }} T
 * @param {T[]} teams
 * @returns {{ ranked: T[], topScore: number | null, winners: T[] }}
 */
export function resultSummary(teams) {
  const ranked = teams.filter(isTeamWithResult);
  const topScore = ranked.length
    ? Math.max(...ranked.map((team) => totalScore(team)))
    : null;
  const winners = topScore === null
    ? []
    : ranked.filter((team) => totalScore(team) === topScore);
  return { ranked, topScore, winners };
}
