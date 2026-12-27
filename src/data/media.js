/**
 * Постоянные фото и аудио к вопросам (не перезаписываются `npm run decks`).
 * Файлы положите в public/media/, затем добавьте строку:
 *
 *   'z1c1q1': { image: '/media/photo.jpg' },
 *   'z1c1q2': { audio: '/media/track.mp3' },
 *   'final-zoomer-0': { image: '/media/final.jpg', audio: '/media/final.mp3' },
 *
 * ID вопросов смотрите в src/data/decks/*.js. Файлы, загруженные ведущим
 * через админ-пульт, имеют приоритет над этим списком.
 */
export default {
  z1c6q1: { image: '/media/memology-chimeras.png' },
  z1c6q2: { image: '/media/memology-owl-jump-rope.png' },
  z1c6q3: { image: '/media/memology-chill-guy.png' },
  z1c6q4: { image: '/media/memology-polar-bear-2026.png' },
  z1c6q5: { image: '/media/memology-khaby-lame.png' },
};
