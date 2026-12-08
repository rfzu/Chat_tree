import { PLANNER_TYPES, PLANNER_GROUPS } from './planner-model.mjs';

const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
export const formatPlanningScore = value => (value > 0 ? '+' : '') + number.format(value).replace('-', '−');

export function describePlanningDirection(direction, people) {
  const names = new Map(people.map(person => [person.id, person.name]));
  const terms = direction.parts.map(part => `${part.reason || 'Связь'}: ${formatPlanningScore(part.score)} × ${number.format(part.weight)} = ${formatPlanningScore(part.weightedScore)}`).join('; ');
  return `${names.get(direction.fromId) || direction.fromId} → ${names.get(direction.toId) || direction.toId}: ${formatPlanningScore(direction.level)} (${terms})`;
}

export function describeCandidate(candidate, people) {
  const pieces = [];
  if (candidate.affinity) pieces.push(candidate.reasons.affinity.traits.includes('hiker') ? 'Есть перк «походник»' :
    candidate.reasons.affinity.traits.length ? 'Есть музыкальные перки' : 'Есть опыт домашних встреч');
  const directions = candidate.reasons.directions;
  const relevant = candidate.bucket === 'caution' || candidate.bucket === 'separate'
    ? directions.filter(d => d.level < 0)
    : [...directions].sort((a, b) => b.level - a.level).slice(0, 1);
  pieces.push(...relevant.map(d => describePlanningDirection(d, people)));
  if (candidate.hasUnknown) pieces.push('Не хватает данных о некоторых направлениях отношений');
  return pieces.length ? pieces.join('. ') : 'Нет дополнительных данных';
}

export function buildPlannerReport({ state, snapshot, people }) {
  const name = id => people.find(person => person.id === id)?.name || id;
  const type = PLANNER_TYPES.find(type => type.id === state.type)?.label || 'Туса';
  const title = type;
  if (!snapshot.ready) {
    const blocks = [{ kind: 'empty', title: '', text: 'Выберите хотя бы одного человека в «Точно идут».' }];
    return { title, blocks, plainText: `${title}\n\n${blocks[0].text}` };
  }
  const blocks = [
    { kind: 'must', title: 'Точно идут', text: state.mustIds.map(name).join(', ') },
    { kind: 'tolerance', title: 'Терпимость к негативу', text: state.tolerance ? `Допускаем оценки до −${state.tolerance}.` : 'Без негатива: оценки от 0.' }
  ];
  for (const [kind, label] of Object.entries(PLANNER_GROUPS)) {
    const candidates = snapshot.groups[kind].map(id => snapshot.candidates.find(c => c.id === id));
    blocks.push({ kind, title: kind === 'definite' ? 'Стоит позвать' : label,
      text: candidates.length ? candidates.map(c => `${name(c.id)} — ${describeCandidate(c, people)}.`).join('\n') : 'Нет таких кандидатов.' });
  }
  if (snapshot.mustWarnings.length) blocks.push({ kind: 'warning', title: 'Напряжение внутри выбранного состава',
    text: snapshot.mustWarnings.map(w => `${w.exceedsTolerance ? 'Выше выбранного порога. ' : ''}${w.directions.map(d => describePlanningDirection(d, people)).join('; ')}`).join('\n') });
  if (snapshot.mustUnknownPairs.length) blocks.push({ kind: 'unknown', title: 'Неизвестные связи внутри состава',
    text: snapshot.mustUnknownPairs.map(pair => `${name(pair.a)} ↔ ${name(pair.b)}: не хватает данных.`).join('\n') });
  if (state.type === 'hike' && !people.some(person => (person.traits || []).includes('hiker'))) blocks.push({
    kind: 'unknown', title: 'Интерес к походам', text: 'В базе пока никто не отмечен перком «походник». Рекомендации рассчитаны по отношениям.'
  });
  return { title, blocks, plainText: [title, ...blocks.map(b => `${b.title}:\n${b.text}`)].join('\n\n') };
}
