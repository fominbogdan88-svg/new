import type { RoomGameEvent, RoomTeam } from '../types';

interface Props {
  teams: RoomTeam[];
  event: RoomGameEvent | null;
  onClose: () => void;
}

/** Read-only view for a legacy event room saved before presets were introduced. */
export default function EventPanel({ teams, event, onClose }: Props) {
  if (!event) return null;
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
              ? '✓ Эффект применён'
              : 'Ожидает первой кнопки'}
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="mt-4 rounded-lg border border-[#c9a84c]/40 px-4 py-2 text-sm font-bold text-[#c9a84c]"
      >
        {event.labelOnly ? 'Закрыть метку' : 'Закрыть событие'}
      </button>
    </div>
  );
}
