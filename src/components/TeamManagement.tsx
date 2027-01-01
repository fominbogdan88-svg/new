import { useState } from 'react';
import { Check, Edit3, X } from 'lucide-react';
import type { RoomTeam } from '../types';

interface Props {
  teams: RoomTeam[];
  onAction: (message: object) => void;
}

/** Admin-only team name editing and session revocation. */
export default function TeamManagement({ teams, onAction }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');

  const startRename = (team: RoomTeam) => {
    setEditingId(team.id);
    setName(team.name);
  };

  const saveName = () => {
    const cleanName = name.trim();
    if (!editingId || !cleanName) return;
    onAction({ t: 'host:rename-team', teamId: editingId, name: cleanName });
    setEditingId(null);
  };

  const kick = (team: RoomTeam) => {
    if (window.confirm(`Отключить «${team.name}»? Старое подключение телефона будет недействительным.`)) {
      onAction({ t: 'host:kick-team', teamId: team.id });
    }
  };

  return (
    <details className="rounded-2xl border border-[var(--gold)]/20 bg-[var(--surface)]/45 p-4">
      <summary className="cursor-pointer text-sm font-bold uppercase tracking-wider text-[var(--cream)]/60">
        Команды
      </summary>
      <div className="mt-3 space-y-2">
        {teams.map((team) => (
          <div key={team.id} className="rounded-xl bg-[var(--surface)]/70 p-3">
            {editingId === team.id ? (
              <div className="flex items-center gap-2">
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') saveName();
                    if (event.key === 'Escape') setEditingId(null);
                  }}
                  maxLength={24}
                  autoFocus
                  aria-label={`Новое название: ${team.name}`}
                  className="min-w-0 flex-1 rounded-lg border border-[var(--gold)]/40 bg-[var(--surface)] px-3 py-2 text-[var(--cream)]"
                />
                <button
                  type="button"
                  onClick={saveName}
                  disabled={!name.trim()}
                  className="rounded-lg bg-green-900/40 p-2 text-green-300 disabled:opacity-30"
                  aria-label="Сохранить название"
                ><Check className="h-4 w-4" /></button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="rounded-lg bg-white/10 p-2 text-[var(--cream)]/60"
                  aria-label="Отменить переименование"
                ><X className="h-4 w-4" /></button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-[var(--cream)]">
                    {team.emoji} {team.name}
                  </div>
                  <div className="text-xs text-[var(--cream)]/40">
                    {!team.claimed
                      ? team.manuallyScored ? 'без телефона · очки ведущего' : 'без телефона'
                      : `${team.connected ? 'онлайн' : 'не в сети'}${(team.memberCount || 1) > 1 ? ` · телефонов: ${team.memberCount}` : ''}`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startRename(team)}
                  className="rounded-lg bg-white/10 px-3 py-2 text-xs font-bold text-[var(--cream)]/70 hover:bg-white/15"
                ><Edit3 className="mr-1 inline h-3.5 w-3.5" />Имя</button>
                <button
                  type="button"
                  disabled={!team.claimed}
                  onClick={() => kick(team)}
                  className="rounded-lg bg-red-900/30 px-3 py-2 text-xs font-bold text-red-300 hover:bg-red-900/50 disabled:opacity-30"
                >Отключить</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </details>
  );
}
