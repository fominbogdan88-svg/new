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
  /** All source pictures/audio; the first item is also image/audio. */
  images?: string[];
  audios?: string[];
  /** Answer-only media is sent only when the answer is visible to the viewer. */
  answerImage?: string | null;
  answerAudio?: string | null;
  answerImages?: string[];
  answerAudios?: string[];
}

export interface BoardModifier {
  id: string;
  name: string;
  emoji: string;
}

export interface BoardQuestion {
  id: string;
  /** Null only while the auction participant has not placed a bet. */
  value: number | null;
  /** Legacy field: automatic modifiers are disabled, so this is always null. */
  modifier: BoardModifier | null;
  /** A source instruction card marked with a neutral dot in the UI. */
  sourceModifier?: boolean;
}

export interface BoardCategory {
  /** Stable original category index; useful when names repeat across archives. */
  id: string;
  name: string;
  /** Source archive metadata makes the weighted random draw auditable. */
  source?: string | null;
  archive?: number;
  questions: BoardQuestion[];
}

export interface RoomQuestion extends Media {
  id: string;
  category: string;
  value: number | null;
  valueHidden?: boolean;
  question: string;
  answer: string | null;
  /** True when the source has no answer and the answer is visible to this viewer. */
  answerMissing?: boolean;
  /** Legacy field: automatic replacement cards are disabled. */
  modifierOnly?: boolean;
  /** True for a source instruction card marked with a neutral dot. */
  sourceModifier?: boolean;
}

export interface RoomFinal extends Media {
  theme: string;
  question: string | null;
  answer: string | null;
  answerMissing?: boolean;
}

export interface MediaItem extends Media {
  key: string;
  label: string;
}

export type Stage =
  | 'lobby'
  | 'board'
  | 'question'
  | 'event'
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
  amount: number | null;
  /** Optional player context; the host may transfer any amount instead. */
  requestedAmount?: number | null;
  requested?: boolean;
  resolution?: 'pending' | 'awarded' | 'none' | null;
  labelOnly?: boolean;
  applied: boolean;
  /** The first buzzer reveals the replacement modifier. */
  revealed: boolean;
  /** Auction only: the ordinary question opens after the bet is placed. */
  questionOpen: boolean;
  notice?: boolean;
  /** Auction bet state; null amount means that no bet has been placed. */
  betPlaced?: boolean;
  roundLong?: boolean;
}

/** A separate host-led event, rather than a question with a modifier. */
export interface RoomGameEvent {
  id: string;
  name: string;
  emoji: string;
  description: string;
  questionId: string | null;
  value: number | null;
  teamId: string | null;
  applied: boolean;
  labelOnly: boolean;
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
  /** The current modifier replaces the ordinary question until reveal/bet flow. */
  modifierOnly: boolean;
  modifier: RoomModifier | null;
  /** Separate event shown instead of a question. */
  event: RoomGameEvent | null;
  /** Round-long immunity label, retained between questions. */
  roundModifier: RoomModifier | null;
  immunityTeamId: string | null;
  finalThemeIndex: number | null;
  deckTitle: string;
  joinPassword: string | null;
  roundCount: number;
  categoriesPerRound: number;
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
