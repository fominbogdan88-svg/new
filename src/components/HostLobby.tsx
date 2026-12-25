import { useState } from 'react';
import { Copy, Check, Play, Users, Radio, Repeat, Smartphone } from 'lucide-react';
import { DECK_LIST } from '../data';
import { adminShareUrl, roomShareUrl } from '../lib/connection';
import QRCode from './QRCode';
import type { Deck, RoomAccess, RoomState } from '../types';

interface Props {
  room: RoomState | null;
  hostToken: string | null;
  access: RoomAccess | null;
  onCreate: (deckId: string) => void;
  onStart: () => void;
  onChangeDeck: (deckId: string) => void;
  onCopyAdmin: () => void;
  onJoinAsPlayer: () => void;
}

export default function HostLobby({ room, access, onCreate, onStart, onChangeDeck, onCopyAdmin, onJoinAsPlayer }: Props) {
  const [selected, setSelected] = useState('zoomer');
  const [copied, setCopied] = useState(false);
  const [showDecks, setShowDecks] = useState(false);

  const link = room ? roomShareUrl(room.code) : '';
  const deck: Deck | undefined = DECK_LIST.find((d) => d.id === (room?.deckId || selected));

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
            <h1 className="title-gold text-5xl sm:text-7xl">СВОЯ ИГРА</h1>
            <div className="divider mt-3 text-sm font-semibold uppercase tracking-[0.25em]">Новогоднее шоу</div>
          </div>

          <p className="mb-3 text-center text-xs uppercase tracking-widest text-[#e8dcc8]/55">Выберите колоду вопросов</p>
          <div className="relative mb-8 grid gap-3 sm:grid-cols-3">
            {DECK_LIST.map((d) => (
              <button
                key={d.id}
                onClick={() => setSelected(d.id)}
                aria-pressed={selected === d.id}
                className={`flex min-h-[124px] flex-col items-center justify-center gap-2 rounded-2xl border-2 p-4 text-center transition-all hover:-translate-y-1 ${
                  selected === d.id
                    ? 'border-[#f1d67f] bg-[#c9a84c]/15 shadow-[0_0_30px_-6px_rgba(201,168,76,0.6)]'
                    : 'border-[#c9a84c]/20 bg-[#0d2818]/60 hover:border-[#c9a84c]/55'
                }`}
              >
                <span className="text-base font-bold leading-tight text-[#e8dcc8] sm:text-lg">{d.title}</span>
              </button>
            ))}
          </div>

          <button onClick={() => onCreate(selected)} className="btn-gold relative flex w-full items-center justify-center gap-3 rounded-2xl py-4 text-xl font-black">
            <Radio className="h-6 w-6" /> Создать комнату
          </button>
          <button onClick={onJoinAsPlayer} className="relative mx-auto mt-4 flex items-center gap-2 text-sm font-semibold text-[#e8dcc8]/65 hover:text-[#f1d67f]">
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
          <div className="divider mt-2 text-sm">{deck?.title}</div>
        </div>

        <div className="relative flex flex-col sm:flex-row gap-6 items-center justify-center mb-8">
          <div className="shrink-0 rounded-2xl border-4 border-[#c9a84c]/70 shadow-2xl">
            <QRCode text={link} size={130} />
          </div>
          <div className="flex-1 w-full text-center sm:text-left">
            <p className="text-[#e8dcc8]/50 text-xs uppercase tracking-widest mb-2">Код комнаты</p>
            <div className="flex justify-center sm:justify-start gap-1.5 mb-4">
              {room.code.split('').map((ch, i) => (
                <span key={i} className="w-11 h-14 sm:w-12 flex items-center justify-center rounded-xl bg-[#0d2818] border-2 border-[#c9a84c]/50 text-[#c9a84c] text-3xl font-black">
                  {ch}
                </span>
              ))}
            </div>
            {access?.joinPassword && (
              <div className="mb-3 rounded-xl border border-[#c9a84c]/25 bg-[#0d2818]/60 px-3 py-2 text-sm text-[#e8dcc8]/70">
                Пароль для команд: <span className="ml-1 text-lg font-black tracking-widest text-[#c9a84c]">{access.joinPassword}</span>
              </div>
            )}
            <p className="text-[#e8dcc8]/70 text-sm mb-3">
              Наведите камеру телефона на QR-код <br className="hidden sm:block" />
              или откройте ссылку и введите код
            </p>
            <div className="flex gap-2 justify-center sm:justify-start">
              <button
                onClick={copy}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#c9a84c]/15 border border-[#c9a84c]/30 text-[#c9a84c] text-sm font-semibold hover:bg-[#c9a84c]/25 transition"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Ссылка скопирована' : 'Скопировать ссылку'}
              </button>
            </div>
            <details className="mt-3 text-left text-xs text-[#e8dcc8]/45">
              <summary className="cursor-pointer text-[#c9a84c]/60 hover:text-[#c9a84c]">Данные админ-пульта</summary>
              <div className="mt-2 rounded-lg bg-[#0d2818]/50 p-2">
                {access?.adminPassword && <div>Пароль админа: <b className="tracking-widest text-[#c9a84c]">{access.adminPassword}</b></div>}
                <a href={adminShareUrl(room.code)} target="_blank" rel="noreferrer" className="mt-1 block break-all text-[#c9a84c]/70 underline">
                  {adminShareUrl(room.code)}
                </a>
                <button onClick={onCopyAdmin} className="mt-2 text-[#c9a84c] underline">Скопировать ссылку админа</button>
              </div>
            </details>
          </div>
        </div>

        <div className="relative mb-6">
          <p className="text-[#e8dcc8]/50 text-xs uppercase tracking-widest mb-2 flex items-center gap-2">
            <Users className="w-4 h-4" /> Команды ({room.teams.filter((t) => t.claimed).length}/3)
          </p>
          <div className="grid grid-cols-3 gap-2.5">
            {room.teams.map((t) => (
              <div
                key={t.id}
                className={`rounded-xl p-3 border text-center transition-all ${
                  t.claimed
                    ? 'bg-[#0d2818]/90 border-[#c9a84c]/35'
                    : 'bg-[#0d2818]/35 border-dashed border-[#c9a84c]/15'
                }`}
              >
                <div className="text-2xl mb-1">{t.claimed ? t.emoji : '📱'}</div>
                <div className={`text-sm font-bold truncate ${t.claimed ? 'text-[#e8dcc8]' : 'text-[#e8dcc8]/30'}`}>
                  {t.claimed ? t.name : `Место ${t.slot + 1}`}
                </div>
                <div className="text-[11px] mt-1">
                  {t.claimed
                    ? t.connected
                      ? <span className="text-green-400">● на связи</span>
                      : <span className="text-[#c9a84c]/50">○ отключена</span>
                    : <span className="text-[#e8dcc8]/25">ждём...</span>}
                </div>
              </div>
            ))}
          </div>
        </div>

        <button onClick={onStart} className="btn-gold relative flex w-full items-center justify-center gap-3 rounded-2xl py-4 text-xl font-black">
          <Play className="h-6 w-6 fill-current" /> НАЧАТЬ ШОУ
        </button>

        <div className="relative mt-4 flex justify-center text-xs">
          <button onClick={() => setShowDecks((v) => !v)} className="inline-flex items-center gap-1.5 text-[#c9a84c]/80 transition hover:text-[#f1d67f]">
            <Repeat className="h-3.5 w-3.5" /> Сменить колоду
          </button>
        </div>
        {showDecks && (
          <div className="relative grid sm:grid-cols-3 gap-2 mt-4 pt-4 border-t border-[#c9a84c]/15">
            {DECK_LIST.map((d) => (
              <button
                key={d.id}
                onClick={() => { onChangeDeck(d.id); setShowDecks(false); }}
                className={`rounded-xl p-3 border text-left text-xs transition ${
                  d.id === room.deckId
                    ? 'bg-[#c9a84c]/15 border-[#c9a84c] text-[#c9a84c]'
                    : 'bg-[#0d2818]/60 border-[#c9a84c]/15 text-[#e8dcc8]/70 hover:border-[#c9a84c]/40'
                }`}
              >
                <div className="font-bold">{d.title}</div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
