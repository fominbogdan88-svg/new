export interface Team {
  id: number;
  name: string;
  emoji: string;
  score: number;
  color: string;
  finalBet: number;
  finalAnswer: string;
  claimed: boolean;
  manuallyScored: boolean;
  connected: boolean;
}

export interface RoomAccess {
  joinPassword: string;
  adminPassword: string;
}

export const TEAM_COLORS = ['#e74c3c', '#3498db', '#2ecc71'];

export interface Media {
  image: string | null;
  audio: string | null;
}

export interface BoardCategory {
  name: string;
  questions: { id: string; value: number }[];
}

export interface RoomQuestion extends Media {
  id: string;
  category: string;
  value: number;
  question: string;
  answer: string | null;
}

export interface RoomFinal extends Media {
  theme: string;
  question: string | null;
  answer: string | null;
}

export interface MediaItem extends Media {
  key: string;
  label: string;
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
  manuallyScored: boolean;
  connected: boolean;
  buzzAt: number | null;
  answer: string;
  bet: number;
  betPlaced: boolean;
  verdict: 'correct' | 'wrong' | 'zero' | null;
  finalVerdict: 'correct' | 'wrong' | null;
}

export interface RoomFinalPool {
  /** Themes still in the elimination pool, aligned with themeIndices. */
  themes: string[];
  /** Stable indices into the deck's final question bank. */
  themeIndices: number[];
  current: RoomFinal | null;
  remaining: number;
  bankSize: number;
  turnSlot: number | null;
  turnTeamId: string | null;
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
  deckTitle: string;
  joinPassword: string | null;
  roundCount: number;
  audioNonce: number;
  board: BoardCategory[];
  question: RoomQuestion | null;
  final: RoomFinalPool;
  mediaList: MediaItem[] | null;
  teams: RoomTeam[];
  buzzOrder: string[];
  events: RoomEvent[];
  seq: number;
}

export const toUiTeams = (room: Pick<RoomState, 'teams'>): Team[] =>
  room.teams.map((t) => ({
    id: t.slot,
    name: t.name,
    emoji: t.emoji,
    score: t.score,
    color: t.color,
    finalBet: t.bet,
    finalAnswer: t.answer,
    claimed: t.claimed,
    manuallyScored: t.manuallyScored,
    connected: t.connected,
  }));
