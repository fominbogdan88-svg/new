export const sortByScore = <T extends { score: number }>(teams: T[]): T[] =>
  [...teams].sort((a, b) => b.score - a.score);

/** Competition ranking: equal scores share a place, e.g. 1, 1, 3. */
export const rankForScore = <T extends { score: number }>(teams: T[], score: number): number =>
  1 + teams.filter((team) => team.score > score).length;
