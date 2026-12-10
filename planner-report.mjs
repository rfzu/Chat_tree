import { PLANNER_TYPES } from './planner-model.mjs';

const unique = items => [...new Set(items)];
const shortReason = text => typeof text === 'string' && text.length <= 45 && !/[\d×=→]/u.test(text);
const readableReason = text => typeof text === 'string'
  ? text.replace(/[+−-]?\d+(?:[.,]\d+)?(?:\s*[×=]\s*[+−-]?\d+(?:[.,]\d+)?)*/gu, '').replace(/[×=→]/gu, '').replace(/\s+/gu, ' ').trim().replace(/[.;]+$/u, '')
  : '';

export function describeTension(directions, people) {
  const names = new Map(people.map(person => [person.id, person.name]));
  return directions.filter(direction => direction.level < 0).map(direction => {
    const reasons = unique(direction.parts.filter(part => part.score < 0)
      .map(part => readableReason(part.reason)).filter(Boolean)).slice(0, 3);
    return 'со стороны «' + names.get(direction.fromId) + '» к «' + names.get(direction.toId) + '»: ' +
      (reasons.length ? reasons.join('; ') : 'причина в базе не указана');
  }).join('. ');
}

export function describeCandidate(candidate, people) {
  const names = new Map(people.map(person => [person.id, person.name]));
  const directions = candidate.reasons.directions;
  let tripletText = '';
  if (candidate.triplets?.length) {
    const [, a, b] = candidate.triplets[0].ids;
    tripletText = 'хорошо вписывается в компанию «' + names.get(a) + '» и «' + names.get(b) + '»: все трое положительно относятся друг к другу' +
      (candidate.triplets.length > 1 ? '; есть и другие дружеские связи внутри выбранной компании' : '');
  }
  if (candidate.bucket === 'separate' || candidate.bucket === 'caution') {
    const tension = describeTension(directions, people);
    const conflict = tension ? 'есть напряжение ' + tension : 'есть напряжение в отношениях; причина в базе не указана';
    return candidate.bucket === 'caution' && tripletText ? conflict + '. При этом ' + tripletText : conflict;
  }
  const reasons = positiveReasons(candidate, names, tripletText);
  return reasons.length ? reasons.join('; ') : 'пока мало данных о связях с компанией';
}

function positiveReasons(candidate, names, tripletText = '') {
  const directions = candidate.reasons.directions;
  const other = direction => direction.fromId === candidate.id ? direction.toId : direction.fromId;
  const pieces = [];
  if (tripletText) pieces.push(tripletText);
  if (candidate.hasUnknown && tripletText) pieces.push('о части связей с остальными выбранными участниками пока мало данных');
  const positive = directions.filter(d => d.level > 0);
  const personal = unique(positive.filter(d => d.parts.some(p => p.score > 0 && ['pair', 'bond'].includes(p.kind))).map(other));
  if (personal.length) pieces.push('хорошие личные связи: ' + personal.slice(0, 2).map(id => names.get(id)).filter(Boolean).join(', ') + (personal.length > 2 ? ' и другие участники' : ''));
  else if (positive.some(d => d.parts.some(p => p.kind === 'event' && p.score > 0))) pieces.push('хорошо проводили время на общих тусах');
  const personalReasons = unique(positive.flatMap(d => d.parts.filter(p => p.score > 0 && ['pair', 'bond', 'event'].includes(p.kind))
    .map(p => readableReason(p.reason)).filter(Boolean))).slice(0, 2);
  if (personalReasons.length) pieces.push('сближает: ' + personalReasons.join(', '));
  const interests = unique(positive.flatMap(d => d.parts.filter(p => p.kind === 'trait' && p.score > 0 && shortReason(p.reason)).map(p => p.reason.toLocaleLowerCase('ru'))));
  if (interests.length) pieces.push('общее с компанией: ' + interests.slice(0, 2).join(', '));
  else if (candidate.reasons.affinity.traits.includes('hiker')) pieces.push('любит походы');
  else if (candidate.affinity && candidate.reasons.affinity.traits.length) pieces.push('есть музыкальные интересы');
  else if (candidate.affinity) pieces.push('бывает на домашних тусах');
  return pieces;
}

export function groupCandidateReasons(candidates, people) {
  const names = new Map(people.map(person => [person.id, person.name]));
  const name = id => names.get(id) || id;
  const groups = new Map();
  function add(reason, id, context = '') {
    const key = JSON.stringify([reason, context]);
    if (!groups.has(key)) groups.set(key, { reason, context, ids: new Set() });
    groups.get(key).ids.add(id);
  }
  for (const candidate of candidates) {
    if (candidate.bucket === 'separate' || candidate.bucket === 'caution') {
      const negative = candidate.reasons.directions.filter(direction => direction.level < 0);
      if (!negative.length) add('Напряжение в компании', candidate.id);
      for (const direction of negative) {
        const fromCandidate = direction.fromId === candidate.id;
        const context = fromCandidate ? 'оценка к «' + name(direction.toId) + '»' : 'оценка от «' + name(direction.fromId) + '»';
        const reasons = unique(direction.parts.filter(part => part.score < 0)
          .map(part => readableReason(part.reason)).filter(Boolean));
        for (const reason of reasons.length ? reasons : ['Напряжение без указанной причины']) {
          add(reason, candidate.id, context);
        }
      }
      if (candidate.bucket !== 'caution') continue;
      if (candidate.triplets?.length) add('Есть взаимные симпатии внутри компании', candidate.id);
      continue;
    }
    if (candidate.triplets?.length) add('Есть взаимные симпатии внутри компании', candidate.id);
    const reasons = positiveReasons(candidate, names);
    for (const reason of reasons.length ? reasons : ['Хорошо вписываются в компанию']) add(reason, candidate.id);
  }
  return [...groups.values()].sort((a, b) => b.ids.size - a.ids.size)
    .map(({ reason, context, ids }) => ({ reason, context, names: [...ids].map(name) }));
}

export function buildPlannerReport({ state, snapshot, people }) {
  const name = id => people.find(person => person.id === id)?.name || id;
  const title = PLANNER_TYPES.find(type => type.id === state.type)?.label || 'Туса';
  if (!snapshot.ready) {
    const blocks = [{ kind: 'empty', title: '', text: 'Выберите хотя бы одного человека в «Точно идут».' }];
    return { title, blocks, plainText: title + '\n\n' + blocks[0].text };
  }
  const blocks = [{ kind: 'must', title: 'Точно идут', text: state.mustIds.map(name).join(', ') }];
  for (const [kind, label] of [['definite', 'Стоит позвать'], ['caution', 'С оговорками'], ['separate', 'Не звать']]) {
    const candidates = snapshot.groups[kind].map(id => snapshot.candidates.find(c => c.id === id));
    if (candidates.length) {
      const rows = groupCandidateReasons(candidates, people);
      const text = rows.map(row => row.reason + (row.context ? ' (' + row.context + ')' : '') + ' — ' + row.names.join(', ')).join('\n');
      blocks.push({ kind, title: label, rows, text });
    }
  }
  if (!snapshot.groups.definite.length) blocks.push({ kind: 'summary', title: 'Кого ещё позвать',
    text: 'Пока нет уверенных рекомендаций. Посмотрите кандидатов на кругах.' });
  if (snapshot.mustWarnings.length) blocks.push({ kind: 'warning', title: 'Обратите внимание',
    text: snapshot.mustWarnings.map(w => 'Есть напряжение ' + describeTension(w.directions, people) + '.').join('\n') });
  return { title, blocks, plainText: [title, ...blocks.map(b => b.title + ':\n' + b.text)].join('\n\n') };
}
