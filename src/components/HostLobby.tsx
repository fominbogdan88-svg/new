import { useState } from 'react';
import { Sparkles, Copy, Check, Play, Users, Radio, ArrowLeft } from 'lucide-react';
import { DECK_LIST, allQuestions } from '../data';
import { roomShareUrl } from '../lib/connection';
import QRCode from './QRCode';
import type { Deck, RoomState } from '../types';

interface Props {
  room: RoomState | null;
  hostToken: string | null;
  onCreate: (deckId: string) => void;
  onStart: () => void;
  onChangeDeck: (deckId: string) => void;
}

export default function HostLobby({ room, onCreate, onStart, onChangeDeck }: Props) {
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
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-8">
        <div className="bg-[#1a3a2a]/90 backdrop-blur-md rounded-3xl p-6 sm:p-10 max-w-4xl w-full border-2 border-[#c9a84c]/40 shadow-2xl animate-slide-up">
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#c9a84c]/10 border border-[#c9a84c]/25 text-[#c9a84c] text-xs font-bold uppercase tracking-widest mb-4">
              <Sparkles className="w-3.5 h-3.5" /> Мультиплеер-шоу для 3 команд
            </div>
            <h1 className="text-5xl sm:text-7xl font-black text-[#c9a84c] mb-2 tracking-tight" style={{ fontFamily: "'Playfair Display', serif" }}>
              СВОЯК
            </h1>
            <p className="text-[#e8dcc8]/70 text-base sm:text-lg">
              Экран ведущего + 3 смартфона · подключение по QR-коду за 5 секунд
            </p>
          </div>

          <p className="text-[#e8dcc8]/50 text-xs uppercase tracking-widest mb-3 text-center">Выберите колоду вопросов</p>
          <div className="grid sm:grid-cols-3 gap-3 mb-8">
            {DECK_LIST.map((d) => (
              <button
                key={d.id}
                onClick={() => setSelected(d.id)}
                className={`text-left rounded-2xl p-4 border-2 transition-all ${
                  selected === d.id
                    ? 'bg-[#c9a84c]/12 border-[#c9a84c] shadow-lg shadow-[#c9a84c]/15'
                    : 'bg-[#0d2818]/60 border-[#c9a84c]/15 hover:border-[#c9a84c]/40'
                }`}
              >
                <span className="inline-block px-2 py-0.5 rounded-md bg-[#c9a84c]/20 text-[#c9a84c] text-[10px] font-bold tracking-wider mb-2">
                  {d.badge}
                </span>
                <div className="text-[#e8dcc8] font-bold text-base leading-tight mb-1">{d.title}</div>
                <div className="text-[#e8dcc8]/45 text-xs leading-snug mb-2">{d.subtitle}</div>
                <div className="text-[#c9a84c]/70 text-[11px] font-semibold">
                  {d.rounds.length} раунда · {allQuestions(d).length} вопросов
                </div>
              </button>
            ))}
          </div>

          <button
            onClick={() => onCreate(selected)}
            className="w-full flex items-center justify-center gap-3 bg-gradient-to-r from-[#c9a84c] to-[#daa520] text-[#1a3a2a] font-black text-xl py-4 rounded-xl hover:from-[#daa520] hover:to-[#e8b400] transition-all shadow-xl shadow-[#c9a84c]/20 hover:scale-[1.01] active:scale-[0.99]"
          >
            <Radio className="w-6 h-6" /> Создать комнату и показать QR
          </button>
          <p className="text-center text-[#e8dcc8]/35 text-xs mt-4">
            Откройте этот сайт на телевизоре или ноутбуке — это будет экран ведущего
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-8">
      <div className="bg-[#1a3a2a]/90 backdrop-blur-md rounded-3xl p-5 sm:p-10 max-w-3xl w-full border-2 border-[#c9a84c]/40 shadow-2xl animate-slide-up">
        <div className="text-center mb-6">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-500/15 border border-green-500/30 text-green-400 text-xs font-bold mb-3">
            <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" /> КОМНАТА ОТКРЫТА
          </span>
          <h1 className="text-3xl sm:text-5xl font-black text-[#c9a84c]" style={{ fontFamily: "'Playfair Display', serif" }}>
            Подключаем команды
          </h1>
          <p className="text-[#e8dcc8]/60 text-sm mt-1">{deck?.title}</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-6 items-center justify-center mb-8">
          <div className="bg-white rounded-2xl p-3 shadow-2xl">
            <QRCode text={link} size={190} />
          </div>
          <div className="flex-1 w-full text-center sm:text-left">
            <p className="text-[#e8dcc8]/50 text-xs uppercase tracking-widest mb-2">Код комнаты</p>
            <div className="flex justify-center sm:justify-start gap-1.5 mb-4">
              {room.code.split('').map((ch, i) => (
                <span key={i} className="w-11 h-13 sm:w-12 sm:h-14 flex items-center justify-center rounded-xl bg-[#0d2818] border-2 border-[#c9a84c]/50 text-[#c9a84c] text-3xl font-black">
                  {ch}
                </span>
              ))}
            </div>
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
          </div>
        </div>

        <div className="mb-6">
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

        <button
          onClick={onStart}
          className="w-full flex items-center justify-center gap-3 bg-gradient-to-r from-[#c9a84c] to-[#daa520] text-[#1a3a2a] font-black text-xl py-4 rounded-xl hover:from-[#daa520] hover:to-[#e8b400] transition-all shadow-xl shadow-[#c9a84c]/20 hover:scale-[1.01] active:scale-[0.99]"
        >
          <Play className="w-6 h-6 fill-current" /> НАЧАТЬ ШОУ
        </button>

        <div className="flex gap-3 justify-center mt-4 text-xs">
          <button
            onClick={() => setShowDecks((v) => !v)}
            className="inline-flex items-center gap-1 text-[#c9a84c]/70 hover:text-[#c9a84c] transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Сменить колоду
          </button>
        </div>
        {showDecks && (
          <div className="grid sm:grid-cols-3 gap-2 mt-4 pt-4 border-t border-[#c9a84c]/15">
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
                <div className="opacity-60 mt-0.5">{allQuestions(d).length} вопросов</div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
