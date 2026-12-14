import { attendance, roster, socialOptions } from './social.mjs';
import { opening, concert, leaders } from './stories.mjs';

export function startSeason(hero = '2', seed = 0) {
  if (!Object.hasOwn(leaders,hero)) throw Error('Неизвестный герой');
  return {
    contacts: [], changes: {}, confirmed: hero === '5' ? ['28'] : [], busy: [],
    hero, seed, week: 1, phase: 'plan', money: 3, stress: 0, log: [],
    actions: [], moves: 2, task: null, keys: hero === '35', equipment: false, deal: false
  };
}

export const scene = s => s.hero === '5' ? concert : opening;

function personal(id, label, hint, reply, changes) {
  return { id, label, hint, reply, changes, cost: 'move' };
}

export function options(s) {
  if (s.phase !== 'plan') return [];
  const list = [];
  const q = scene(s);
  const gig = q === concert;
  if (s.moves) {
    if (gig) {
      if (!s.deal) list.push(personal('deal','Позвать Лину на второй сет','Гости из бара придут к девяти.',
        'Лина подтвердила, что успеет ко второму сету.',{deal:true}));
      if (!s.equipment && s.money >= 2) list.push(personal('rent','Арендовать пульт','Доставка за 2 монеты.',
        'Звукорежиссёр подключил новый пульт.',{equipment:true,money:s.money-2}));
    } else {
    if (!s.deal) list.push(personal('deal', 'Позвать Лину на второй сеанс',
      'Она приведёт гостей из бара, если успеем показать два фильма.',
      'Лина согласилась прийти к десяти. Просит подтвердить время до пятницы.', { deal: true }));
    if (!s.equipment && s.money >= 2) list.push(personal('rent', 'Арендовать проектор с доставкой',
      'Из кассы уйдут 2 монеты. Поручение останется свободным.',
      'Курьер оставил проектор у Вики. Технику проверили, всё работает.',
      { money: s.money - 2, equipment: true }));
    if (s.keys && s.hero !== '35') list.push(personal('recall', 'Забрать ключи у Миши',
      'Первый сеанс отменится. Вика сама откроет квартиру позднее.',
      'Миша вернул ключи. К семи теперь никто не успеет.', { keys: false }));
    }
  }
  if (!s.task && gig) {
    if (!s.equipment) list.push({ id:'drive', label:'Послать Игоря за пультом', hint:'Доставит бесплатно, хватит времени на один сет.',
      cost:'task', reply:'Игорь забрал пульт у группы.', changes:{equipment:true} });
    list.push({ id:'keys', label:'Доверить сцену Джизе', hint:'Успеет подготовить два сета. Пульт нужно арендовать.',
      cost:'task', reply:'Группа уже на сцене.', changes:{keys:true} });
  } else if (!s.task) {
    if (!s.equipment) list.push({ id: 'drive', label: 'Попросить Игоря привезти проектор',
      hint: 'Бесплатно. Понадобится свободное поручение.', cost: 'task',
      reply: 'Игорь развернул машину у метро и привёз проектор прямо к двери.', changes: { equipment: true } });
    if (!s.keys) list.push({ id: 'keys', label: 'Передать Мише ключи',
      hint: 'Он откроет к семи. Проектор придётся арендовать.', cost: 'task',
      reply: 'Миша забрал ключи. Теперь есть время на два фильма.', changes: { keys: true } });
  }
  list.push({ id: 'friday', cost: 'finish', label: 'Перейти к пятнице', hint: forecast(s) });
  return list;
}

function forecast(s) {
  if (scene(s) === concert) return !s.equipment ? 'Без пульта концерт сорвётся.' :
    s.keys && s.deal ? 'Играем два сета.' : 'Только один сет, бар гуляет отдельно.';
  if (!s.equipment) return 'Без проектора показ отменится.';
  if (!s.keys || !s.deal) return 'Один фильм у Вики. Лина остаётся в баре.';
  return 'Два сеанса. После бара гости придут на второй фильм.';
}

export function outcome(s) {
  if (scene(s) === concert) {
    if (!s.equipment) return {kind:'cancel',title:'Тишина в зале',body:'Пульт не привезли. Лина зовёт музыкантов в бар.'};
    if (!s.keys || !s.deal) return {kind:'split',title:'На бис не вышли',body:'Звук есть, но второй сет не согласован. Публика разошлась по двум адресам.'};
    return {kind:'together',title:'Ещё одну!',body:'Джиза удержал сцену до девяти. Под последние аккорды в зал вошла целая компания из Козлобара.'};
  }
  if (!s.equipment) return { kind: 'cancel', title: 'Белая стена',
    body: 'Время вышло, проектора в квартире нет. Вика складывает матрасы. Лина присылает адрес бара.' };
  if (!s.keys || !s.deal) return { kind: 'split', title: 'Два разных вечера',
    body: (s.deal ? 'Без ключей Миша не успел открыть к семи.' : 'Лина так и не получила приглашения.') +
      ' У Вики посмотрели один фильм. Лина осталась в баре.' };
  return { kind: 'together', title: 'Второй сеанс',
    body: 'Миша открыл вовремя. Когда пошли титры, в дверь позвонила Лина. К полуночи обе компании в общем чате выбирали следующий фильм.' };
}

// Все изменения хода проходят через список доступных решений.
export function advance(s, id, w) {
  const guest = id.split(':')[1];
  const choices = guest && roster.includes(guest) && s.phase === 'plan' ?
    socialOptions(w,s,scene(s),guest) : options(s);
  const action = choices.find(a => a.id === id);
  if (!action) throw Error('Это решение сейчас недоступно');
  const next = structuredClone(s);
  if (id === 'friday') {
    const report = outcome(s);
    next.log.push({ ...report, ...attendance(w,s,scene(s),report.kind), week: s.week, image: scene(s).image });
    next.phase = 'end';
    return next;
  }
  if (action.cost === 'move') next.moves--;
  if (action.cost === 'task') next.task = id;
  Object.assign(next, action.changes);
  next.actions.push({ id, reply: action.reply });
  return next;
}

export function replay(w, hero, seed, ids) {
  return ids.reduce((s,id) => advance(s,id,w), startSeason(hero, seed));
}
