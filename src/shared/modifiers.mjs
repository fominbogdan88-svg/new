/**
 * Модификаторы «Своя игра».
 * Каталог общий для Node-сервера, Cloudflare Worker и React-клиента.
 *
 * При создании комнаты каждый вопрос получает случайный модификатор своего
 * раунда. Распределение сохраняется в комнате и ведущий не выбирает его вручную.
 * Поле `event` оставлено только для совместимости со старыми сохранёнными
 * комнатами; новые отдельные события не создаются.
 */
export const MODIFIER_ROUNDS = [
  {
    index: 0,
    title: 'Раунд 1 · лёгкие',
    description: 'Иммунитет, «Подарок» и «Попроси очки» случайно закрепляются за вопросами раунда.',
  },
  {
    index: 1,
    title: 'Раунд 2 · жёсткие',
    description: 'Аукцион и «Плюс на минус» случайно закрепляются за вопросами раунда.',
  },
  {
    index: 2,
    title: 'Раунд 3 · баланс',
    description: 'Каждый вопрос получает видимую метку «Подарки» без изменения счёта самим модификатором.',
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
    instant: false,
    roundLong: true,
    description: 'Закреплён за вопросом. Первая команда, нажавшая кнопку, получает иммунитет до конца раунда: неверные ответы не отнимают очки.',
  },
  {
    id: 'gift',
    name: 'Подарок',
    emoji: '🎁',
    level: 'лёгкий',
    rounds: [0],
    target: 'first_buzz',
    event: false,
    instant: false,
    description: 'Закреплён за вопросом. Первая команда, нажавшая кнопку, автоматически получает номинал вопроса; обычные вердикты за этот вопрос не начисляются.',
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
    needsAmount: true,
    description: 'Закреплён за вопросом. Первая команда нажимает кнопку и указывает желаемую сумму. Ведущий видит запрос и сам начисляет именно её или выбирает не начислять ничего.',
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
    description: 'Закреплён за вопросом. Первая команда сама назначает ставку, а затем отвечает. Ставка заменяет номинал вопроса при верном и неверном ответе.',
  },
  {
    id: 'plus_minus',
    name: 'Плюс на минус',
    emoji: '➕➖',
    level: 'жёсткий',
    rounds: [1],
    target: 'first_buzz',
    event: false,
    instant: false,
    description: 'Закреплён за вопросом. Первая команда, нажавшая кнопку, сразу автоматически меняет знак своего текущего счёта.',
  },
  {
    id: 'gifts',
    name: 'Подарки',
    emoji: '🎁',
    level: 'баланс',
    rounds: [2],
    target: 'first_buzz',
    event: false,
    instant: false,
    labelOnly: true,
    description: 'Закреплён за вопросом. Первая команда фиксирует видимую метку «Подарки»; сам модификатор не изменяет счёт, обычные вердикты продолжаются.',
  },
];

export const MODIFIER_MAP = Object.fromEntries(MODIFIERS.map((modifier) => [modifier.id, modifier]));

export const modifiersForRound = (roundIndex) =>
  MODIFIERS.filter((modifier) => modifier.rounds.includes(roundIndex));

export const eventsForRound = (roundIndex) =>
  modifiersForRound(roundIndex).filter((modifier) => modifier.event);

export const modifierById = (id) => MODIFIER_MAP[id] || null;

export const isEventModifier = (id) => Boolean(MODIFIER_MAP[id]?.event);
