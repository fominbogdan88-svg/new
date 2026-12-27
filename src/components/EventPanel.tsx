import { useEffect, useMemo, useState } from 'react';
import { eventsForRound } from '../shared/modifiers.mjs';
import type { BoardCategory, ModifierConfig, RoomGameEvent, RoomTeam } from '../types';

interface Props {
  teams: RoomTeam[];
  roundIndex: number;
  board: BoardCategory[];
  answered: string[];
  event: RoomGameEvent | null;
  onOpen: (id: string, config: ModifierConfig) => void;
  onClose: () => void;
}

/** Host controls for the two gift labels/events. */
export default function EventPanel({
  teams, roundIndex, board, answered, event, onOpen, onClose,
}: Props) {
  const options = eventsForRound(roundIndex);
  const [selectedId, setSelectedId] = useState(options[0]?.id || '');
  const [questionId, setQuestionId] = useState(event?.questionId || '');

  const questions = useMemo(() => board.flatMap((category) => category.questions
    .filter((question) => !answered.includes(question.id))
    .map((question) => ({ ...question, category: category.name }))), [board, answered]);

  useEffect(() => {
    if (event) {
      setSelectedId(event.id);
      setQuestionId(event.questionId || '');
    } else {
      setSelectedId(options[0]?.id || '');
      setQuestionId('');
    }
  }, [event?.id, roundIndex]);

  const selected = options.find((option) => option.id === selectedId);
  const needsQuestion = selectedId === 'gift';
  const canOpen = Boolean(selected) && (!needsQuestion || Boolean(questionId));

  const open = () => {
    if (!selectedId || !canOpen) return;
    onOpen(selectedId, needsQuestion ? { qId: questionId } : {});
  };

  if (event) {
    const winner = event.teamId ? teams.find((team) => team.id === event.teamId) : null;
    return (
      <div className="rounded-2xl border border-[#c9a84c]/30 bg-[#c9a84c]/10 p-4">
        <div className="text-lg font-black text-[#c9a84c]">{event.emoji} {event.name}</div>
        <p className="mt-2 text-sm leading-relaxed text-[#e8dcc8]/70">{event.description}</p>
        <div className="mt-3 space-y-1 text-sm text-[#e8dcc8]/75">
          {event.questionId && <div>Вопрос: <b>{event.questionId}</b> · номинал {event.value ?? '?'}</div>}
          {winner && <div>Команда: {winner.emoji} {winner.name}</div>}
          <div>
            {event.labelOnly
              ? 'Видимая метка активна'
              : event.applied
                ? '✓ Подарок начислен'
                : 'Ожидает первой кнопки'}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-[#c9a84c]/40 px-4 py-2 text-sm font-bold text-[#c9a84c]">
            {event.labelOnly ? 'Закрыть метку' : 'Закрыть событие'}
          </button>
        </div>
      </div>
    );
  }

  if (!options.length) return null;

  return (
    <div className="rounded-2xl border border-[#c9a84c]/25 bg-[#0d2818]/45 p-4">
      <div className="mb-3 text-sm font-bold uppercase tracking-wider text-[#c9a84c]">🎭 Отдельные события</div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-[#e8dcc8]/55">
          <span className="mb-1 block">Событие</span>
          <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="w-full rounded-lg border border-[#c9a84c]/30 bg-[#0d2818] px-2 py-2 text-sm text-[#e8dcc8]">
            {options.map((option) => <option key={option.id} value={option.id}>{option.emoji} {option.name}</option>)}
          </select>
        </label>
        {needsQuestion && (
          <label className="text-xs text-[#e8dcc8]/55">
            <span className="mb-1 block">Вопрос для номинала</span>
            <select value={questionId} onChange={(e) => setQuestionId(e.target.value)} className="w-full rounded-lg border border-[#c9a84c]/30 bg-[#0d2818] px-2 py-2 text-sm text-[#e8dcc8]">
              <option value="">Выберите вопрос</option>
              {questions.map((question) => <option key={question.id} value={question.id}>{question.category} · {question.value ?? '?'} · {question.id}</option>)}
            </select>
          </label>
        )}
      </div>
      {selected && <p className="mt-3 text-xs leading-relaxed text-[#e8dcc8]/55">{selected.description}</p>}
      <button type="button" onClick={open} disabled={!canOpen} className="mt-3 rounded-lg border border-[#c9a84c]/40 bg-[#c9a84c]/15 px-4 py-2 text-sm font-bold text-[#c9a84c] disabled:opacity-30">
        Открыть событие
      </button>
    </div>
  );
}
