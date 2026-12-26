export { rankForScore } from '../shared/results.mjs';

export const sortByScore = <T extends { score: number }>(teams: T[]): T[] =>
  [...teams].sort((a, b) => b.score - a.score);
