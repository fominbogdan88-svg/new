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
export default {};
