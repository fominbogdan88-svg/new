export interface Team {
  id: number;
  name: string;
  emoji: string;
  score: number;
  color: string;
  finalBet: number;
  finalAnswer: string;
  claimed: boolean;
  connected: boolean;
}

export interface RoomAccess {
  joinPassword: string;
  adminPassword: string;
}

export const TEAM_COLORS = ['#e74c3c', '#3498db', '#2ecc71'];

export interface Question {
  id: string;
  value: number;
  question: string;
  answer: string;
}

export interface Category {
  name: string;
  questions: Question[];
}

export interface RoundData {
  name: string;
  multiplier: number;
  categories: Category[];
}

export interface FinalTheme {
  theme: string;
  question: string;
  answer: string;
}

export interface Deck {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  rounds: RoundData[];
  final: { themes: FinalTheme[] };
}

export type Stage =
  | 'lobby'
  | 'board'
  | 'question'
  | 'final-themes'
  | 'final-bets'
  | 'final-question'
  | 'final-answer'
  | 'results';

export interface RoomTeam {
  id: string;
  slot: number;
  name: string;
  emoji: string;
  color: string;
  score: number;
  claimed: boolean;
  connected: boolean;
  buzzAt: number | null;
  answer: string;
  bet: number;
  verdict: 'correct' | 'wrong' | 'zero' | null;
  finalVerdict: 'correct' | 'wrong' | null;
}

export interface RoomEvent {
  id: number;
  kind: string;
  text: string;
  teamId: string | null;
  at: number;
}

export interface RoomModifier {
  id: string;
  name: string;
  emoji: string;
  description: string;
  teamId: string | null;
  teamId2: string | null;
  amount: number | null;
  applied: boolean;
}

export interface ModifierConfig {
  teamId?: string;
  teamId2?: string;
  amount?: number;
}

export interface RoomState {
  code: string;
  deckId: string;
  joinPasswordRequired: boolean;
  adminPasswordRequired: boolean;
  stage: Stage;
  roundIndex: number;
  answered: string[];
  currentId: string | null;
  answerVisible: boolean;
  modifier: RoomModifier | null;
  finalThemeIndex: number | null;
  teams: RoomTeam[];
  buzzOrder: string[];
  events: RoomEvent[];
  seq: number;
}

export const toUiTeams = (room: RoomState): Team[] =>
  room.teams.map((t) => ({
    id: t.slot,
    name: t.name,
    emoji: t.emoji,
    score: t.score,
    color: t.color,
    finalBet: t.bet,
    finalAnswer: t.answer,
    claimed: t.claimed,
    connected: t.connected,
  }));
