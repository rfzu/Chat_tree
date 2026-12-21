import { candidates, names } from './stories.mjs';

export const pair = (a,b) => [a,b].sort().join(':');

export function meet(s,a,b) {
  const key = pair(a,b);
  if (!s.contacts.includes(key)) s.contacts.push(key);
}

export function remember(s,from,to,change,text,witnesses = [],kind = 'personal') {
  const key = from + '>' + to;
  s.changes[key] = (s.changes[key] || 0) + change;
  s.memories.push({ kind, from, to, change, text, week:s.week, witnesses:[...new Set([from,to,...witnesses])] });
}

export function heard(s,id) {
  return s.memories.filter(m=>m.witnesses.includes(id));
}

export function debt(s) {
  return s.debts.find(d=>d.status === 'open');
}

function resolveDebt(s,status,d = debt(s)) {
  d.status = status;
  const [change, text] = {
    kept:[2,'обещание помочь с переездом выполнено'],
    broken:[-3,'в день переезда так никто и не приехал'],
    repaired:[2,'расходы на грузовое такси возмещены'],
    forgiven:[3,'после разговора с Ешкой обида за переезд прошла']
  }[status];
  remember(s,d.to,d.from,change,names[d.to] + ' · ' + text + '.',d.witnesses);
}

export function forgivePromise(s,d) {
  resolveDebt(s,'forgiven',d);
  s.stress = Math.max(0,s.stress-2);
}

export function promiseActions(s) {
  const d = debt(s);
  const options = [];
  if (d && d.due === s.week) {
    const target = names[d.to];
    if (s.moves) {
      options.push({ id:'keep', label:'Помочь с переездом · '+target, hint:'Сдержать слово. Отношение +2 и ответная услуга.',
        cost:'move', reply:target+' · Спасибо. Когда понадобится помощь, пиши.' });
      if (!d.postponed && d.due < s.weeks) options.push({id:'delay',label:'Согласовать перенос на неделю',
        hint:'Только один перенос. Долг остаётся.',cost:'move',reply:target+' · Ладно. До следующей недели коробки у меня.'});
    }
  }
  if (!d && s.moves && s.money >= 1) {
    const old = s.debts.find(d=>d.status==='broken');
    if (old) options.push({ id:'repair',label:'Возместить расходы · '+names[old.to],
      cost:'move', hint:'1 монета. Смягчить обиду, отношение +2.',reply:'Перевод принят. Об опоздании всё равно помнят.' });
  }
  return options;
}

export function applyPromise(s,action) {
  if (action.id.startsWith('promise:')) {
    s.debts.push({ from:s.hero,to:action.person,due:s.week+1,status:'open',witnesses:[s.hero,action.person] });
  }
  if (action.id==='keep') resolveDebt(s,'kept');
  if (action.id==='delay') {
    const d = debt(s);
    d.due++;
    d.postponed = true;
  }
  if (action.id==='repair') {
    s.money--;
    resolveDebt(s,'repaired',s.debts.find(d=>d.status==='broken'));
  }
  if (action.id.startsWith('favor:')) {
    s.debts.find(d=>d.to===action.person && d.status==='kept').status='returned';
  }
}

export function settle(s,report) {
  if (debt(s)?.due === s.week) {
    resolveDebt(s,'broken');
    s.stress += 2;
  }
  const guest = report.guests.find(id=>!candidates.includes(id));
  if (guest) remember(s,guest,s.hero,1,names[guest]+' ценит, что вы собрали компанию.',report.guests);
  const others = report.guests.filter(id=>!candidates.includes(id));
  if (others.length>=2) {
    const a=others[0], b=others.at(-1);
    meet(s,a,b);
    remember(s,a,b,1,names[a]+' и '+names[b]+' вместе остались на уборку.',report.guests);
  }
  for (const id of s.confirmed) {
    if (report.kind!=='cancel') meet(s,s.hero,id);
    else if (!s.luck?.guests?.includes(id)) remember(s,id,s.hero,-1,names[id]+' · планы на вечер пришлось отменить.',[s.hero]);
  }
}
