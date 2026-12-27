/**
 * Модификаторы «Своя игра».
 * Каталог общий для Node-сервера, Cloudflare Worker и React-клиента.
 *
 * В каждой комнате ровно шесть вопросов с модификаторами: по одному
 * вопросу для каждого из шести id. Остальные вопросы обычные. Модификатор
 * замещает вопросную карточку; отдельные события больше не создаются.
 * Поле `event` оставлено только для чтения старых сохранённых комнат.
 */
export const MODIFIER_ROUNDS = [
  {
    index: 0,
    title: 'Раунд 1 · лёгкие',
    description: 'Ровно по одному вопросу: иммунитет, подарок на 1000 очков и просьба очков у ведущего.',
  },
  {
    index: 1,
    title: 'Раунд 2 · жёсткие',
    description: 'Ровно по одному вопросу: аукцион и смена знака счёта.',
  },
  {
    index: 2,
    title: 'Раунд 3 · баланс',
    description: 'Ровно один вопрос с пометкой «Подарки»: ведущий выдаёт подарки вручную.',
  },
];

export const MODIFIERS = [
  {
    id: 'immunity',
    name: 'Иммунитет',
    emoji: '🛡️',
    level: 'лёгкий',
    rounds: [0],
    target: 'first_buzz',
    event: false,
    instant: true,
    roundLong: true,
    replacement: true,
    description: 'Первая команда, нажавшая кнопку, получает иммунитет до конца раунда. Модификатор замещает этот вопрос; иммунитет действует на следующих вопросах раунда.',
  },
  {
    id: 'gift',
    name: 'Подарок',
    emoji: '🎁',
    level: 'лёгкий',
    rounds: [0],
    target: 'first_buzz',
    event: false,
    instant: true,
    replacement: true,
    award: 1000,
    description: 'Первая команда, нажавшая кнопку, сразу получает 1000 очков. Обычный вопрос и его вердикты не открываются.',
  },
  {
    id: 'ask_points',
    name: 'Попроси очки',
    emoji: '🎁',
    level: 'лёгкий',
    rounds: [0],
    target: 'first_buzz',
    event: false,
    instant: false,
    replacement: true,
    hostAmount: true,
    description: 'Первая команда просит очки у ведущего. Ведущий сам вводит любую сумму и переводит её команде или отклоняет просьбу; при отклонении счёт не меняется.',
  },
  {
    id: 'auction',
    name: 'Аукцион',
    emoji: '🔨',
    level: 'жёсткий',
    rounds: [1],
    target: 'first_buzz',
    event: false,
    instant: false,
    replacement: true,
    questionAfterBet: true,
    description: 'Первая команда вводит ставку не больше своего текущего счёта. После ставки открывается вопрос; верный ответ прибавляет ставку, неверный отнимает её.',
  },
  {
    id: 'plus_minus',
    name: 'Плюс на минус',
    emoji: '➕➖',
    level: 'жёсткий',
    rounds: [1],
    target: 'first_buzz',
    event: false,
    instant: true,
    replacement: true,
    description: 'Первая команда, нажавшая кнопку, сразу меняет знак своего текущего счёта. Обычный вопрос и его вердикты не открываются.',
  },
  {
    id: 'gifts',
    name: 'Подарки',
    emoji: '🎁',
    level: 'баланс',
    rounds: [2],
    target: 'first_buzz',
    event: false,
    instant: true,
    replacement: true,
    labelOnly: true,
    description: 'Ведущий вручную выдаёт подарки участникам игры. В приложении это только пометка: счёт и обычные вердикты не изменяются.',
  },
];

export const MODIFIER_MAP = Object.fromEntries(MODIFIERS.map((modifier) => [modifier.id, modifier]));

export const modifiersForRound = (roundIndex) =>
  MODIFIERS.filter((modifier) => modifier.rounds.includes(roundIndex));

export const eventsForRound = (roundIndex) =>
  modifiersForRound(roundIndex).filter((modifier) => modifier.event);

export const modifierById = (id) => MODIFIER_MAP[id] || null;

export const isEventModifier = (id) => Boolean(MODIFIER_MAP[id]?.event);
