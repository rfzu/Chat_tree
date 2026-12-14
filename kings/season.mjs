import { opening } from './stories.mjs';

export function startSeason(hero = '2', seed = 0) {
  return {
    hero, seed, week: 1, phase: 'plan', money: 3, stress: 0, log: [],
    actions: [], moves: 2, task: null, keys: false, equipment: false, deal: false
  };
}

export const scene = () => opening;

function personal(id, label, hint, reply, changes) {
  return { id, label, hint, reply, changes, cost: 'move' };
}

export function options(s) {
  if (s.phase !== 'plan') return [];
  const list = [];
  if (s.moves) {
    if (!s.deal) list.push(personal('deal', 'Позвать Лину на второй сеанс',
      'Она приведёт гостей из бара, если успеем показать два фильма.',
      'Лина согласилась прийти к десяти. Просит подтвердить время до пятницы.', { deal: true }));
    if (!s.equipment && s.money >= 2) list.push(personal('rent', 'Арендовать проектор с доставкой',
      'Из кассы уйдут 2 монеты. Поручение останется свободным.',
      'Курьер оставил проектор у Вики. Технику проверили, всё работает.',
      { money: s.money - 2, equipment: true }));
    if (s.keys) list.push(personal('recall', 'Забрать ключи у Миши',
      'Первый сеанс отменится. Вика сама откроет квартиру позднее.',
      'Миша вернул ключи. К семи теперь никто не успеет.', { keys: false }));
  }
  if (!s.task) {
    if (!s.equipment) list.push({ id: 'drive', label: 'Попросить Игоря привезти проектор',
      hint: 'Бесплатно. Вика сама откроет квартиру на один сеанс.', cost: 'task',
      reply: 'Игорь развернул машину у метро и привёз проектор прямо к двери.', changes: { equipment: true } });
    list.push({ id: 'keys', label: 'Передать Мише ключи',
      hint: 'Он откроет к семи. Проектор придётся арендовать.', cost: 'task',
      reply: 'Миша забрал ключи. Теперь есть время на два фильма.', changes: { keys: true } });
  }
  list.push({ id: 'friday', cost: 'finish', label: 'Перейти к пятнице', hint: forecast(s) });
  return list;
}

function forecast(s) {
  if (!s.equipment) return 'Без проектора показ отменится.';
  if (!s.keys || !s.deal) return 'Один фильм у Вики. Лина остаётся в баре.';
  return 'Два сеанса. После бара гости придут на второй фильм.';
}

export function outcome(s) {
  if (!s.equipment) return { kind: 'cancel', title: 'Белая стена', guests: [],
    body: 'Время вышло, проектора в квартире нет. Вика складывает матрасы. Лина присылает адрес бара.' };
  if (!s.keys || !s.deal) return { kind: 'split', title: 'Два разных вечера', guests: ['2', '35', '24'],
    body: (s.deal ? 'Без ключей Миша не успел открыть к семи.' : 'Лина так и не получила приглашения.') +
      ' У Вики посмотрели один фильм. Джиза с Линой остались в баре.' };
  return { kind: 'together', title: 'Второй сеанс', guests: ['2', '35', '24', '29', '28'],
    body: 'Миша открыл вовремя. Когда пошли титры, в дверь позвонила Лина. К полуночи Джиза уже учил Ешку сворачивать экран, а в чате выбирали следующий фильм.' };
}

// Все изменения хода проходят через список доступных решений.
export function advance(s, id) {
  const action = options(s).find(a => a.id === id);
  if (!action) throw Error('Это решение сейчас недоступно');
  const next = structuredClone(s);
  if (id === 'friday') {
    next.log.push({ ...outcome(s), week: s.week, image: scene(s).image });
    next.phase = 'end';
    return next;
  }
  if (action.cost === 'move') next.moves--;
  if (action.cost === 'task') next.task = id;
  Object.assign(next, action.changes);
  next.actions.push({ id, reply: action.reply });
  return next;
}

export function replay(hero, seed, ids) {
  return ids.reduce(advance, startSeason(hero, seed));
}
