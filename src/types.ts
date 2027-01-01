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

export interface BoardQuestion {
  id: string;
  value: number;
  /** Исходная SIQ-карточка с модификатором: нейтральная точка, без автоматических эффектов. */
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
  sourceModifier?: boolean;
  /** Карточка-модификатор ещё закрыта: текст откроется после нажатия кнопки. */
  modifierHidden?: boolean;
  category: string;
  value: number;
  question: string;
  answer: string | null;
  /** True when the source has no answer and the answer is visible to this viewer. */
  answerMissing?: boolean;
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
  /** Сколько телефонов подключено к команде (1 — только основной). */
  memberCount?: number;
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

export interface BuzzBonusState {
  questionId: string | null;
  teamId: string | null;
  amount: number;
}

/** Отдельная механика модификатора текущего вопроса. */
export type ModifierKind =
  | 'bribe'
  | 'swap'
  | 'buzz-bonus'
  | 'far-penalty'
  | 'sign-flip'
  | 'gift'
  | 'steal'
  | 'leader-penalty';

/** Кто принимает решение: команда, ведущий или всё срабатывает само. */
export type ModifierActor = 'team' | 'host' | 'auto';

export interface ModifierState {
  questionId: string;
  /** null, пока карточка закрыта заглушкой «❄ Модификатор». */
  kind: ModifierKind | null;
  title: string;
  rule: string;
  actor: ModifierActor;
  /** Карточка уже раскрыта — текст и механика видны всем. */
  revealed?: boolean;
  resolved: boolean;
  /** Ничья лидеров: ждём выбора ведущего. */
  awaitingHost?: boolean;
  result: { text: string; teamIds: string[] } | null;
  canApply: boolean;
}

/** Источник тем для табло: «микс» всех архивов или один из .siq-архивов. */
export type ArchiveMode = 'mix' | number;

export interface ArchiveOption {
  id: ArchiveMode;
  label: string;
  hint: string;
}

export interface RoomState {
  code: string;
  /** Build version of the game rules/deck; clients reload when it differs. */
  gameVersion: string;
  deckId: string;
  joinPasswordRequired: boolean;
  adminPasswordRequired: boolean;
  stage: Stage;
  roundIndex: number;
  answered: string[];
  currentId: string | null;
  answerVisible: boolean;
  modifierRevealed?: boolean;
  finalThemeIndex: number | null;
  deckTitle: string;
  joinPassword: string | null;
  roundCount: number;
  categoriesPerRound: number;
  /** Выбранный источник тем и список вариантов для кнопки в углу. */
  archiveMode?: ArchiveMode;
  archives?: ArchiveOption[];
  /** Оформление сайта: общее для всех экранов комнаты, на игру не влияет. */
  theme?: string;
  themes?: { id: string; label: string; hint: string }[];
  audioNonce: number;
  board: BoardCategory[];
  question: RoomQuestion | null;
  final: RoomFinalPool;
  mediaList: MediaItem[] | null;
  teams: RoomTeam[];
  buzzOrder: string[];
  buzzBonus: BuzzBonusState;
  /** Правило и применение модификатора текущего вопроса. */
  modifier?: ModifierState | null;
  /** Разсадка команд за столом: id команд слева направо. */
  seats?: string[];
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
