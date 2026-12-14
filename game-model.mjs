import { clamp } from './relations.mjs';
import { heroes } from './game-stories.mjs';

export const limits = { friends: 3, power: 8, stress: 8, weird: 3 };
export const rounds = 9;
const effects = {
  bond: 'Договориться даёт +3 к отношению вместо +2',
  power: 'Приказ даёт +3 авторитета вместо +2',
  joke: 'Странный выбор даёт +1 стресса вместо +2',
  order: 'Приказы больше не повышают стресс'
};

const rumors = [
  ['Непрочитанные', '«Сейчас скину 87 голосовых. Там коротко». На экране появляется восемьдесят восьмое.',
    'Выслушать всё на скамейке', 'Ввести в чате тихий час', 'Проиграть сообщения задом наперёд'],
  ['Сбор у метро', '«Я у выхода». У станции девять выходов. На вопрос «У какого?» прилетает фотография голубя.',
    'Найти того самого голубя', 'Объявить свой выход главным', 'Принять голубя в оргкомитет'],
  ['Плюс один', '«А можно с другом?» Из-за поворота показывается экскурсионный автобус. За ним второй.',
    'Подвинуться и освободить место', 'Встать у дверей со списком', 'Записать оба автобуса как близнецов'],
  ['Суд над стикером', '«А что означает твой огонёк?» В чате требуют объяснений. Похоже, реакцию оставил мой карман.',
    'Извиниться за карман', 'Учредить суд по реакциям', 'Вызвать штаны как свидетеля']
];

function encounter(data, state, random) {
  const hero = heroes[state.id];
  const pick = list => list[Math.floor(random() * list.length)];
  const player = data.people.find(p => p.id === state.id);
  const reserved = [...hero.opening, ...hero.fork, hero.last];
  const used = [...reserved.map(s => s[2]), ...state.log.map(s => s.who), state.id];
  const venues = player.events.map(id => ({
    event: data.events.find(e => e.id === id),
    guests: data.people.filter(p => !used.includes(p.id) && p.events?.includes(id))
  })).filter(v => v.guests.length && !state.log.some(s => s.event === v.event.id));
  const { event, guests } = pick(venues);
  const guest = pick(guests);
  const [title, line, ...actions] = pick(rumors.filter(([t]) => !state.log.some(s => s.title === t)));
  const tone = state.links[guest.id] >= 2 ? 'пишет в личку' : 'отмечает меня в общем чате';
  const prop = state.id === '2' ? 'Аэрогриль одобрительно пищит.' : 'Кочан в рюкзаке слегка кивает.';
  return [event.id, title, guest.id, 'Всплывает беседа «' + event.label + '». ' + guest.name + ' ' + tone + '. ' + line + ' ' + prop, ...actions];
}

function scene(data, state, random) {
  const hero = heroes[state.id];
  const step = state.log.length;
  const lesson = state.rounds === rounds && ({ 1: hero.lessons[0], 5: hero.lessons[1] })[step];
  if (lesson) {
    return { ...lesson, choices: lesson.choices.map(([label, name, effect]) =>
      ({ label, perk: { name, effect, description: effects[effect] } })) };
  }
  if (step === state.rounds - 1) {
    return { title: hero.councilTitle ?? 'Великий сход', event: hero.cover, text: hero.ballot, choices: [
      { label: hero.routes?.[0] ?? 'Позвать союзников', route: 'friends' },
      { label: hero.routes?.[1] ?? 'Потребовать корону', route: 'power' },
      ...(state.weird >= limits.weird ? [{ label: hero.secret, route: 'weird' }] : [])
    ] };
  }
  const fork = state.friends.length >= 2 ? 0 : 1;
  const fixed = [...hero.opening, hero.interludes?.[0], hero.fork[fork], hero.interludes?.[1], hero.last];
  const [event, title, who, text, bond, order, joke] = fixed[step - state.perks.length] ?? encounter(data, state, random);
  const has = effect => state.perks.some(p => p.effect === effect);
  const before = state.links[who];
  return { event, title, who, text, before, choices: [
    { label: bond, after: clamp(before + (has('bond') ? 3 : 2)), stress: -1, power: 0, weird: 0 },
    { label: order, after: clamp(before - 1), stress: has('order') ? 0 : 1, power: has('power') ? 3 : 2, weird: 0 },
    { label: joke, after: before, stress: has('joke') ? 1 : 2, power: 0, weird: 1 }
  ] };
}

// Запоминаем только зерно и номера ответов. Повторяем встречи после перезагрузки.
export function play(data, relation, { id, seed, moves, legacy = false }) {
  if (!Object.hasOwn(heroes, id) || typeof id !== 'string' || !Number.isInteger(seed) ||
      !Array.isArray(moves) || moves.length > rounds) throw Error('Неверная партия');
  let n = seed;
  const random = () => ((n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296);
  const links = Object.fromEntries(data.people.map(p => [p.id, relation(p.id, id).level]));
  const state = { id, links, log: [], friends: [], power: 0, stress: 0, weird: 0,
    rounds: legacy ? 7 : rounds, perks: [] };
  for (let turn = 0; ; turn++) {
    const current = scene(data, state, random);
    if (turn === moves.length) return { ...state, current };
    const index = moves[turn];
    const choice = current.choices[index];
    if (!Number.isInteger(index) || !choice) throw Error('Неверный выбор');
    const { who } = current;
    if (choice.perk) {
      state.perks.push(choice.perk);
    } else if (choice.route) {
      const key = choice.route;
      const score = key === 'friends' ? state.friends.length : state[key];
      state.end = score >= limits[key] ? key : (heroes[id].failures?.[key] ?? 'miss');
    } else {
      links[who] = choice.after;
      if (index === 0 && choice.after >= 2) state.friends.push(who);
      state.stress = Math.max(0, state.stress + choice.stress);
      state.power += choice.power;
      state.weird += choice.weird;
      if (state.stress >= limits.stress) state.end = 'stress';
    }
    state.log.push({ ...current, choice, stress: state.stress, power: state.power, votes: state.friends.length });
    if (state.end) {
      if (turn + 1 !== moves.length) throw Error('Партия завершена');
      return state;
    }
  }
}
