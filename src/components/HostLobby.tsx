import { useState } from 'react';
import { Copy, Check, Users, Radio, Smartphone, ShieldCheck, Monitor } from 'lucide-react';
import { GAME_TITLE } from '../data/meta';
import { fixedSlotOrder } from '../shared/team-order.mjs';
import { roomShareUrl } from '../lib/connection';
import QRCode from './QRCode';
import type { RoomState } from '../types';

interface Props {
  room: RoomState | null;
  onCreate: () => void;
  onOpen: (mode: 'admin' | 'screen' | 'play') => void;
}

export default function HostLobby({ room, onCreate, onOpen }: Props) {
  const [copied, setCopied] = useState(false);

  const link = room ? roomShareUrl(room.code) : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt('Скопируйте ссылку:', link);
    }
  };

  if (!room) {
    return (
      <div className="screen">
        <div className="ny-card w-full max-w-4xl animate-slide-up p-6 sm:p-10">
          <div className="mb-8 text-center">
            <div className="mb-1 animate-float text-5xl">🎄</div>
            <h1 className="title-gold text-5xl sm:text-7xl">{GAME_TITLE.toUpperCase()}</h1>
            <div className="divider mt-3 text-sm font-semibold uppercase tracking-[0.25em]">Новогоднее шоу</div>
          </div>

          <div className="relative mb-8 rounded-2xl border border-[var(--gold)]/25 bg-[var(--surface)]/60 px-5 py-6 text-center">
            <p className="text-lg font-bold text-[var(--cream)]">{GAME_TITLE}</p>
            <p className="mt-2 text-sm text-[var(--cream)]/55">Все вопросы уже выбраны — выбор не нужен</p>
          </div>

          <button onClick={onCreate} className="btn-gold relative flex w-full items-center justify-center gap-3 rounded-2xl py-4 text-xl font-black">
            <Radio className="h-6 w-6" /> Создать комнату
          </button>
          <button onClick={() => onOpen('admin')} className="relative mx-auto mt-4 flex items-center gap-2 text-sm font-semibold text-[var(--cream)]/65 hover:text-[var(--gold-soft)]">
            <ShieldCheck className="h-4 w-4" /> Я ведущий — войти по коду
          </button>
          <button onClick={() => onOpen('screen')} className="relative mx-auto mt-4 flex items-center gap-2 text-sm font-semibold text-[var(--cream)]/65 hover:text-[var(--gold-soft)]">
            <Monitor className="h-4 w-4" /> Общий экран — показать по коду
          </button>
          <button onClick={() => onOpen('play')} className="relative mx-auto mt-4 flex items-center gap-2 text-sm font-semibold text-[var(--cream)]/65 hover:text-[var(--gold-soft)]">
            <Smartphone className="h-4 w-4" /> Я игрок — войти по коду
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="ny-card w-full max-w-3xl animate-slide-up p-5 sm:p-10">
        <div className="relative mb-6 text-center">
          <span className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-green-500/30 bg-green-500/15 px-3 py-1 text-xs font-bold text-green-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-green-400" /> КОМНАТА ОТКРЫТА
          </span>
          <h1 className="title-gold text-3xl sm:text-5xl">Подключаем команды</h1>
          <div className="divider mt-2 text-sm">{room.deckTitle}</div>
        </div>

        <div className="relative flex flex-col sm:flex-row gap-6 items-center justify-center mb-8">
          <div className="shrink-0 rounded-2xl border-4 border-[var(--gold)]/70 shadow-2xl">
            <QRCode text={link} size={130} />
          </div>
          <div className="flex-1 w-full text-center sm:text-left">
            <p className="text-[var(--cream)]/50 text-xs uppercase tracking-widest mb-2">Код комнаты</p>
            <div className="flex justify-center sm:justify-start gap-1.5 mb-4">
              {room.code.split('').map((ch, i) => (
                <span key={i} className="w-11 h-14 sm:w-12 flex items-center justify-center rounded-xl bg-[var(--surface)] border-2 border-[var(--gold)]/50 text-[var(--gold)] text-3xl font-black">
                  {ch}
                </span>
              ))}
            </div>
            {room.joinPassword && (
              <div className="mb-3 rounded-xl border border-[var(--gold)]/25 bg-[var(--surface)]/60 px-3 py-2 text-sm text-[var(--cream)]/70">
                Пароль для команд: <span className="ml-1 text-lg font-black tracking-widest text-[var(--gold)]">{room.joinPassword}</span>
              </div>
            )}
            <p className="text-[var(--cream)]/70 text-sm mb-3">
              Наведите камеру телефона на QR-код <br className="hidden sm:block" />
              или откройте ссылку и введите код
            </p>
            <div className="flex gap-2 justify-center sm:justify-start">
              <button
                onClick={copy}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--gold)]/15 border border-[var(--gold)]/30 text-[var(--gold)] text-sm font-semibold hover:bg-[var(--gold)]/25 transition"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Ссылка скопирована' : 'Скопировать ссылку'}
              </button>
            </div>
          </div>
        </div>

        <div className="relative mb-6">
          <p className="text-[var(--cream)]/50 text-xs uppercase tracking-widest mb-2 flex items-center gap-2">
            <Users className="w-4 h-4" /> Команды ({room.teams.filter((t) => t.claimed).length}/3)
          </p>
          <div className="grid grid-cols-3 gap-2.5">
            {fixedSlotOrder(room.teams).map((t) => (
              <div
                key={t.id}
                className={`rounded-xl p-3 border text-center transition-all ${
                  t.claimed
                    ? 'bg-[var(--surface)]/90 border-[var(--gold)]/35'
                    : 'bg-[var(--surface)]/35 border-dashed border-[var(--gold)]/15'
                }`}
              >
                <div className="text-2xl mb-1">{t.claimed ? t.emoji : '📱'}</div>
                <div className={`text-sm font-bold truncate ${t.claimed ? 'text-[var(--cream)]' : 'text-[var(--cream)]/30'}`}>
                  {t.claimed ? t.name : `Место ${t.slot + 1}`}
                </div>
                <div className="text-[11px] mt-1">
                  {t.claimed
                    ? t.connected
                      ? <span className="text-green-400">● на связи</span>
                      : <span className="text-[var(--gold)]/50">○ отключена</span>
                    : <span className="text-[var(--cream)]/25">ждём...</span>}
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-center text-sm font-semibold text-[var(--cream)]/65">Ведущий скоро начнёт шоу…</p>
      </div>
    </div>
  );
}
