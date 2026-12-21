export const SIDE_NAMES = { a: 'А', b: 'Б' };

export function describeConflictCandidate(candidate, data) {
  if (!candidate) return null;
  const people = new Map(data.people.map(person => [person.id, person.name]));
  const traits = new Map(data.traits.map(trait => [trait.id, trait.label]));
  const lines = [];
  for (const side of ['a', 'b']) {
    const { position, relations } = candidate.sides[side];
    const name = SIDE_NAMES[side];
    for (const motive of position.motives) {
      const perks = motive.traitIds.map(id => traits.get(id) || id).join(', ');
      if (motive.kind === 'match') lines.push(`Сторона ${name} близка по позиции «${perks}».`);
      if (motive.kind === 'opposed') lines.push(`Позиция стороны ${name} противоречит перкам «${perks}».`);
    }
    for (const direction of relations.directions) {
      if (!direction.known || direction.level === 0) continue;
      const reasons = [...new Set(direction.parts.map(part => part.reason).filter(Boolean))].join(', ');
      const attitude = direction.level > 0 ? 'Симпатизирует' : 'Неприязнь к';
      lines.push(`${attitude} «${people.get(direction.personId) || direction.personId}» на стороне ${name}${reasons ? ` (${reasons})` : ''}.`);
    }
    if (relations.unknownIds.length) lines.push(`О части отношений со стороной ${name} сведений нет.`);
  }
  if (!lines.length) lines.push('Пока нет оснований выбрать сторону.');
  const label = candidate.tendency === 'neutral' ? 'Нет явного выбора' : `Скорее к ${SIDE_NAMES[candidate.tendency]}`;
  const conclusion = candidate.tendency === 'neutral'
    ? 'Основания слабые, равные или обе стороны вызывают неприязнь.'
    : `Совокупность позиции и отношений склоняет к стороне ${SIDE_NAMES[candidate.tendency]}.`;
  return { label, lines, conclusion };
}
