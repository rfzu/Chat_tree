import { PLANNER_TYPES } from './planner-model.mjs';

const unique = items => [...new Set(items)];
const shortReason = text => typeof text === 'string' && text.length <= 45 && !/[\d×=→]/u.test(text);

export function describeCandidate(candidate, people) {
  const names = new Map(people.map(person => [person.id, person.name]));
  const other = direction => direction.fromId === candidate.id ? direction.toId : direction.fromId;
  const directions = candidate.reasons.directions;
  if (candidate.bucket === 'separate' || candidate.bucket === 'caution') {
    const conflicts = unique(directions.filter(d => d.level < 0).map(other)).map(id => names.get(id)).filter(Boolean);
    return conflicts.length ? 'есть напряжение с участниками: ' + conflicts.slice(0, 2).join(', ') + (conflicts.length > 2 ? ' и другими' : '') : 'есть напряжение в отношениях';
  }
  const pieces = [];
  const positive = directions.filter(d => d.level > 0);
  const personal = unique(positive.filter(d => d.parts.some(p => p.score > 0 && ['pair', 'bond'].includes(p.kind))).map(other));
  if (personal.length) pieces.push('хорошие личные связи: ' + personal.slice(0, 2).map(id => names.get(id)).filter(Boolean).join(', ') + (personal.length > 2 ? ' и другие участники' : ''));
  else if (positive.some(d => d.parts.some(p => p.kind === 'event' && p.score > 0))) pieces.push('хорошо проводили время на общих тусах');
  const interests = unique(positive.flatMap(d => d.parts.filter(p => p.kind === 'trait' && p.score > 0 && shortReason(p.reason)).map(p => p.reason.toLocaleLowerCase('ru'))));
  if (interests.length) pieces.push('общее с компанией: ' + interests.slice(0, 2).join(', '));
  else if (candidate.reasons.affinity.traits.includes('hiker')) pieces.push('любит походы');
  else if (candidate.affinity && candidate.reasons.affinity.traits.length) pieces.push('есть музыкальные интересы');
  else if (candidate.affinity) pieces.push('бывает на домашних тусах');
  return pieces.length ? pieces.join('; ') : 'пока мало данных о связях с компанией';
}

export function buildPlannerReport({ state, snapshot, people }) {
  const name = id => people.find(person => person.id === id)?.name || id;
  const title = PLANNER_TYPES.find(type => type.id === state.type)?.label || 'Туса';
  if (!snapshot.ready) {
    const blocks = [{ kind: 'empty', title: '', text: 'Выберите хотя бы одного человека в «Точно идут».' }];
    return { title, blocks, plainText: title + '\n\n' + blocks[0].text };
  }
  const blocks = [{ kind: 'must', title: 'Точно идут', text: state.mustIds.map(name).join(', ') }];
  for (const [kind, label] of [['definite', 'Стоит позвать'], ['separate', 'Лучше отдельно']]) {
    const candidates = snapshot.groups[kind].map(id => snapshot.candidates.find(c => c.id === id));
    if (candidates.length) blocks.push({ kind, title: label,
      text: candidates.map(candidate => name(candidate.id) + ' — ' + describeCandidate(candidate, people) + '.').join('\n') });
  }
  if (!snapshot.groups.definite.length) blocks.push({ kind: 'summary', title: 'Кого ещё позвать',
    text: 'Пока нет уверенных рекомендаций. Посмотрите кандидатов на кругах.' });
  if (snapshot.mustWarnings.length) blocks.push({ kind: 'warning', title: 'Обратите внимание',
    text: snapshot.mustWarnings.map(w => name(w.a) + ' и ' + name(w.b) + ' — есть напряжение в отношениях.').join('\n') });
  return { title, blocks, plainText: [title, ...blocks.map(b => b.title + ':\n' + b.text)].join('\n\n') };
}
