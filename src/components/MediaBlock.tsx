import type { Media } from '../types';

interface Props extends Media {
  /** Общий экран запускает аудио сам; ведущий и телефоны — нет. */
  autoPlay?: boolean;
  /** Меняется по кнопке ведущего «Проиграть на экране». */
  replayKey?: number;
  /** На телефонах аудио не играет, чтобы не мешать общему звуку. */
  phone?: boolean;
}

export default function MediaBlock({ image, audio, autoPlay = false, replayKey = 0, phone = false }: Props) {
  if (!image && !audio) return null;
  return (
    <div className="relative mt-4 flex flex-col items-center gap-3">
      {image && (
        <img
          key={image}
          src={image}
          alt="Фото к вопросу"
          className="max-h-[38vh] w-auto max-w-full rounded-xl border border-[#c9a84c]/30 object-contain"
        />
      )}
      {audio && (phone
        ? <p className="text-center text-sm text-[#c9a84c]">🎵 Аудио звучит на общем экране</p>
        : <audio key={`${audio}-${replayKey}`} src={audio} controls autoPlay={autoPlay} preload="auto" className="w-full max-w-md" />
      )}
    </div>
  );
}
