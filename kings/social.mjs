import { assessPositions } from '../conflict-position.mjs';
import { classifyTendency } from '../conflict-model.mjs';
import { getTypeAffinity } from '../planner-model.mjs';
import { clamp } from '../relations.mjs';
import { objection } from './agenda.mjs';
import { debt } from './memory.mjs';
import { names } from './stories.mjs';

export const roster = Object.keys(names);
export const sign = n => n > 0 ? '+' + n : String(n);
export const label = { a: 'к вам', b: 'к сопернику', neutral: 'без планов' };

export function createWorld(data, relation) {
  const people = Object.fromEntries(data.people.map(p => [p.id, p]));
  const known = (a,b) => [relation(a,b), relation(b,a)]
    .some(r => r.parts.some(p => ['pair','bond'].includes(p.kind)));
  const shared = (a,b) => people[a].events?.some(e => people[b].events?.includes(e));
  return { data, relation, people, known, shared };
}

export function opinion(w,s,a,b) {
  const base = w.relation(a,b);
  const delta = s.changes[a+'>'+b] ?? 0;
  return { level: clamp(base.level + delta), known: !!(base.parts.length || delta) };
}

export function connection(w,s,a,b) {
  return w.known(a,b) || s.contacts.includes([a,b].sort().join(':'));
}

// Сначала склонность, затем договорённости и ограничения на явку.
export function preference(w,s,guest,host,theme) {
  const relation = opinion(w,s,guest,host);
  const topic = assessPositions(w.people[guest], theme ? [theme] : [], w.data).score;
  return { ...relation, topic, score: relation.level + topic };
}

export function invitation(w,s,q,id) {
  const a = preference(w,s,id,s.hero,q.topic);
  const b = preference(w,s,id,q.rival,q.otherTopic);
  const trend = classifyTendency(a.score,b.score);
  const known = connection(w,s,s.hero,id);
  const past = w.shared(s.hero,id);
  const link = roster.find(j => j !== id && j !== s.hero && connection(w,s,s.hero,j) && connection(w,s,j,id));
  const motive = a.known ? sign(a.level) : 'нет оценки';
  const info = 'Отношение к вам ' + motive + ' · Тема ' + sign(a.topic) + ' · У соперника всего ' + sign(b.score);
  const status = (side,reason,fixed = true) => ({ a,b,trend,known,past,link,info,side,reason,fixed });
  if (id === s.hero) return status('a','Организатор');
  if (id === q.rival) return status('b','Собирает свою компанию');
  if (s.busy.includes(id)) return status('b','Уже обещана помощь другой стороне');
  if (s.confirmed.includes(id)) return status('a','Придёт по договорённости');
  if (id === q.helper && s.keys) return status('a','Отвечает за начало вечера');
  if (id === q.host) return status('a','Принимает гостей');
  return status(trend, 'Предпочтение · ' + label[trend], false);
}

export function attendance(w,s,q,kind) {
  const guests = [], others = [], away = [];
  for (const id of roster) {
    const {side} = invitation(w,s,q,id);
    if (side === 'neutral' || (kind === 'cancel' && side === 'a')) away.push(id);
    else if (side === 'b' && kind !== 'together') others.push(id);
    else guests.push(id);
  }
  return { guests, others, away };
}

export function socialOptions(w,s,q,id) {
  const g = invitation(w,s,q,id);
  const support = s.moves && id!==s.hero && !s.backers.includes(id) &&
    s.log.some(r=>r.guests.includes(id)) && g.a.level>=1 ? [{
      id:'support:'+id,label:'Попросить поддержать кандидатуру',cost:'move',person:id,
      hint:'Совместная встреча и симпатия позволяют попросить о голосе. К вашей кандидатуре +2.',
      reply:names[id]+' · Хорошо, я расскажу на выборах, кто взялся за организацию.',
      changes:{backers:[...s.backers,id]}
    }] : [];
  if (g.fixed) return support;
  const key = [s.hero,id].sort().join(':');
  const contact = { contacts: [...s.contacts,key] };
  const make = (key,label,hint,reply,changes) => ({
    id: key + ':' + id, label, hint, reply: names[id] + ' · ' + reply, cost: 'move', changes, person: id
  });
  const result = [...support];
  // Гости договариваются друг с другом. В следующую пятницу их можно позвать парой.
  const last = s.log.at(-1);
  const partner = last?.guests.includes(id) && last.decisions.find(d=>d.id===id)?.other;
  if (partner && !invitation(w,s,q,partner).fixed && !objection(s,id) && !objection(s,partner)) {
    result.push(make('pair','Позвать вместе · '+names[partner],
      'В прошлый раз они договорились встретиться. Два подтверждения за одно действие.',
      'Мы как раз собирались. Придём вместе.', { ...contact,confirmed:[...s.confirmed,id,partner] }));
  }
  if (!debt(s) && s.week<s.weeks && !s.debts.some(d=>d.to===id)) {
    result.push(make('promise','Пообещать помочь с переездом','Гость придёт. На следующей неделе надо выделить действие.',
      'Договорились. На следующей неделе поможешь мне перевезти коробки.', { ...contact, confirmed:[...s.confirmed,id] }));
  }
  if (s.debts.some(d=>d.to===id && d.status==='kept')) {
    result.push({...make('favor','Попросить ответную услугу','Придёт без траты действия. Услуга будет исчерпана.',
      'Помню, кто таскал мои коробки. Жди к семи.',{confirmed:[...s.confirmed,id]}),cost:'free'});
  }
  if (!s.moves) return result.filter(a=>a.cost==='free');
  if (!g.known) {
    result.push(make('meet','Познакомиться', g.link ? 'Представить вас может ' + names[g.link] + '.' :
      g.past ? 'Напомнить об общей встрече.' : 'Представиться в общем чате.',
      'Теперь знаю, кому писать по поводу пятницы. Кидай адрес в личку.', contact));
  } else {
    const affinity = getTypeAffinity(w.people[id],q.type).score;
    const objectionText = objection(s,id);
    const willing = !objectionText && g.a.score + 1 + affinity >= Math.max(1,g.b.score);
    const reason = objectionText || (g.a.level < 0 ? 'Сначала хочу понять, что у нас с прошлой ссорой.' :
      'У меня уже есть вариант поинтереснее. Если за меня кто-то поручится, обсудим.');
    if (!s.actions.some(x=>x.id==='ask:'+id)) result.push(make('ask','Написать лично',
      'Выяснить условие и получить +1 к отношению.', willing ? 'Пока планов нет. Пришли приглашение.' : reason,
      { changes: { ...s.changes, [id+'>'+s.hero]: (s.changes[id+'>'+s.hero] || 0) + 1 } }));
    if (!s.actions.some(x=>x.id==='invite:'+id)) result.push(make('invite','Позвать',
      willing ? 'Согласится. Место будет за вами.' : 'Откажется. '+reason,
      willing ? 'Ладно, в пятницу я с вами. Записывай.' : reason,
      willing ? { confirmed: [...s.confirmed,id] } : {}));
  }
  result.push(make('vouch','Поручиться','Личное приглашение в обход знакомства. Стресс +1.',
    'Если ты сам за это отвечаешь, приду.', { ...contact, confirmed: [...s.confirmed,id], stress:s.stress+1 }));
  return result;
}
