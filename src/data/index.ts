import zoomer from './decks/zoomer.json';
import classic from './decks/classic.json';
import newyear76 from './decks/newyear76.json';
import type { Deck } from '../types';

export const DECK_LIST: Deck[] = [zoomer as Deck, classic as Deck, newyear76 as Deck];
export const DECKS: Record<string, Deck> = Object.fromEntries(DECK_LIST.map((d) => [d.id, d]));

export const allQuestions = (deck: Deck) =>
  deck.rounds.flatMap((r) => r.categories.flatMap((c) => c.questions));

export const findQuestion = (deck: Deck, id: string | null) =>
  id ? allQuestions(deck).find((q) => q.id === id) || null : null;

export const categoryOf = (deck: Deck, qId: string | null) => {
  for (const r of deck.rounds) {
    for (const c of r.categories) {
      if (c.questions.some((q) => q.id === qId)) return c.name;
    }
  }
  return '';
};
