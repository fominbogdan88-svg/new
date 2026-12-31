interface Props {
  image?: string | null;
  audio?: string | null;
  images?: string[];
  audios?: string[];
  /** Общий экран запускает аудио сам; ведущий и телефоны — нет. */
  autoPlay?: boolean;
  /** Меняется по кнопке ведущего «Проиграть на экране». */
  replayKey?: number;
  /** На телефонах аудио не играет, чтобы не мешать общему звуку. */
  phone?: boolean;
}

const unique = (values: Array<string | null | undefined>) =>
  [...new Set(values.filter((value): value is string => Boolean(value)))];

/** Photos and audio from SIQ, including questions with more than one file. */
export default function MediaBlock({
  image,
  audio,
  images = [],
  audios = [],
  autoPlay = false,
  replayKey = 0,
  phone = false,
}: Props) {
  const imageList = unique([image, ...images]);
  const audioList = unique([audio, ...audios]);
  if (!imageList.length && !audioList.length) return null;

  const audioContent = phone
    ? <p className="text-center text-sm text-[var(--gold)]">🎵 Аудио звучит на общем экране</p>
    : audioList.map((src, index) => (
      <audio
        key={`${src}-${index}-${replayKey}`}
        src={src}
        controls
        autoPlay={autoPlay && index === 0}
        preload="auto"
        className="w-full max-w-md"
      />
    ));

  return (
    <div className="relative mt-4 flex flex-col items-center gap-3">
      {imageList.length > 0 && (
        <div className={`grid w-full gap-3 ${imageList.length > 1 ? 'sm:grid-cols-2' : ''}`}>
          {imageList.map((src, index) => (
            <img
              key={`${src}-${index}`}
              src={src}
              alt={`Фото к вопросу ${index + 1}`}
              className="mx-auto max-h-[38vh] w-auto max-w-full rounded-xl border border-[var(--gold)]/30 object-contain"
            />
          ))}
        </div>
      )}
      {audioList.length > 0 && audioContent}
    </div>
  );
}
