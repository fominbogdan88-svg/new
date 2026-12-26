/** Проверка и отдача загруженных фото/аудио (Node, Cloudflare, любые серверы). */
export const MAX_MEDIA_BYTES = 8 * 1024 * 1024;

const TYPES = {
  image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  audio: ['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/webm'],
};

export const cleanType = (value) => String(value || '').split(';')[0].trim().toLowerCase();

/** Возвращает текст ошибки или null. SVG и HTML намеренно запрещены. */
export function mediaError(type, size) {
  if (![...TYPES.image, ...TYPES.audio].includes(cleanType(type))) return 'Поддерживаются фото (JPG, PNG, WEBP, GIF) и аудио (MP3, M4A, OGG, WAV)';
  if (!size) return 'Пустой файл';
  if (size > MAX_MEDIA_BYTES) return 'Файл больше 8 МБ';
  return null;
}

/** Ответ с поддержкой Range: без него Safari не проигрывает и не перематывает аудио. */
export function mediaParts(bytes, type, range) {
  const size = bytes.byteLength;
  const headers = {
    'content-type': cleanType(type),
    'accept-ranges': 'bytes',
    'x-content-type-options': 'nosniff',
    'cache-control': 'private, max-age=31536000, immutable',
  };
  const match = /^bytes=(\d*)-(\d*)$/.exec(range || '');
  if (match && (match[1] || match[2])) {
    const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start >= size || start > end) {
      return { status: 416, headers: { ...headers, 'content-range': `bytes */${size}` }, body: null };
    }
    const body = bytes.subarray(start, end + 1);
    return { status: 206, headers: { ...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(body.byteLength) }, body };
  }
  return { status: 200, headers: { ...headers, 'content-length': String(size) }, body: bytes };
}
