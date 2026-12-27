import { Zap } from 'lucide-react';
import type { RoomGameEvent, RoomTeam } from '../types';

interface Props {
  event: RoomGameEvent;
  teams: RoomTeam[];
  buzzOrder: string[];
  onClose?: () => void;
}

/** Shared display for a gift event or label, not for a normal question. */
export default function GameEventModal({ event, teams, buzzOrder, onClose }: Props) {
  const firstBuzzer = teams.find((team) => team.id === buzzOrder[0]);
  const team = teams.find((item) => item.id === event.teamId);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-4 animate-fade-in">
      <div className="absolute inset-0 bg-[#04120b]/85 backdrop-blur-md" />
      <div className="ny-card z-10 max-h-[94vh] w-full max-w-3xl overflow-y-auto p-6 text-center sm:p-10">
        <div className="text-6xl">{event.emoji}</div>
        <h2 className="title-gold mt-3 text-3xl sm:text-4xl">{event.name}</h2>
        <p className="mx-auto mt-4 max-w-2xl text-lg leading-relaxed text-[#e8dcc8]/80">{event.description}</p>

        <div className="mx-auto mt-6 max-w-xl rounded-2xl border border-[#c9a84c]/30 bg-[#0d2818]/60 p-4">
          {event.id === 'gift' && (
            <div className="text-5xl font-black text-[#c9a84c]">{event.value ?? '?'}</div>
          )}
          {event.teamId && (
            <div className="mt-2 text-lg font-bold text-[#e8dcc8]">
              {team?.emoji} {team?.name || event.teamId}
            </div>
          )}
          <div className="mt-3 text-sm text-[#e8dcc8]/60">
            {event.applied ? '✓ Эффект применён' : event.labelOnly ? 'Метка видна на табло' : 'Ожидаем первой кнопки'}
          </div>
        </div>

        {event.id === 'gift' && (
          <div className="mt-5 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-red-200">
            {firstBuzzer ? (
              <div className="flex items-center justify-center gap-2 font-bold"><Zap className="h-5 w-5" /> Первый на кнопке: {firstBuzzer.emoji} {firstBuzzer.name}</div>
            ) : 'Первая команда, нажавшая кнопку, получит номинал'}
          </div>
        )}

        {onClose && (
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button type="button" onClick={onClose} className="rounded-xl border border-[#c9a84c]/40 px-5 py-3 font-bold text-[#c9a84c]">
              {event.labelOnly ? 'Закрыть метку' : 'Закрыть событие'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
