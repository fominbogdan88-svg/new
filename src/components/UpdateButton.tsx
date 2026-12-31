import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { GAME_VERSION } from '../shared/version.mjs';

type Status = 'checking' | 'fresh' | 'outdated' | 'offline';

interface Props {
  /** Версия игры, которую сообщает сервер (комната) — если она новее, значит на сайте уже свежая сборка. */
  serverVersion?: string | null;
  /** Тёмная компактная плашка (на телефоне) или обычная кнопка. */
  compact?: boolean;
}

/**
 * Кнопка «Проверить обновления»: спрашивает у сервера версию сборки,
 * сравнивает с версией, которая сейчас открыта в браузере, и при расхождении
 * перезагружает страницу с обходом кеша (cache-busting query).
 * Работает и на локальном сервере, и на Cloudflare (там версию отдаёт воркер).
 */
export default function UpdateButton({ serverVersion, compact = false }: Props) {
  const [status, setStatus] = useState<Status>('checking');
  const [remote, setRemote] = useState<string | null>(null);

  const check = useCallback(async () => {
    setStatus('checking');
    try {
      const response = await fetch(`/api/version?ts=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.json() as { version?: string };
      const version = data?.version || null;
      setRemote(version);
      setStatus(version && version !== GAME_VERSION ? 'outdated' : 'fresh');
    } catch {
      // Запасной путь: версию присылает сервер в состоянии комнаты.
      if (serverVersion) {
        setRemote(serverVersion);
        setStatus(serverVersion !== GAME_VERSION ? 'outdated' : 'fresh');
      } else {
        setStatus('offline');
      }
    }
  }, [serverVersion]);

  useEffect(() => { void check(); }, [check]);

  const apply = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('v', String(Date.now()));
    window.location.replace(url.toString());
  };

  const base = compact
    ? 'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold transition'
    : 'flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition';

  const style = status === 'outdated'
    ? 'border-[var(--gold-soft)]/70 bg-[var(--gold)]/25 text-[var(--gold-soft)] animate-glow'
    : status === 'fresh'
      ? 'border-green-500/40 bg-[var(--surface)]/85 text-green-300'
      : status === 'offline'
        ? 'border-white/10 bg-[var(--surface)]/85 text-[var(--cream)]/45'
        : 'border-[var(--gold)]/30 bg-[var(--surface)]/85 text-[var(--cream)]/60';

  const label = status === 'outdated'
    ? (compact ? 'ОБНОВИТЬ' : 'Доступно обновление — применить')
    : status === 'fresh'
      ? (compact ? 'АКТУАЛЬНО' : `У вас последняя версия (${GAME_VERSION})`)
      : status === 'offline'
        ? (compact ? 'НЕТ СВЯЗИ' : 'Нет связи с сервером')
        : 'Проверяем…';

  const title = status === 'outdated'
    ? `На сайте версия ${remote || 'новее'}, у вас ${GAME_VERSION}. Нажмите, чтобы применить.`
    : `Версия игры: ${GAME_VERSION}`;

  return (
    <button
      type="button"
      onClick={status === 'outdated' ? apply : () => void check()}
      title={title}
      aria-label={title}
      data-update-button={status}
      className={`${base} ${style}`}
    >
      <RefreshCw className={`h-3.5 w-3.5 ${status === 'checking' ? 'animate-spin' : ''}`} />
      <span>{label}</span>
    </button>
  );
}
