const CONDITIONS = ['fromAll', 'fromLacks', 'fromAlso', 'fromAlsoLacks', 'alsoHas', 'alsoLacks', 'toWord', 'toAll', 'lacks'];

export function assessPosition(person, positionTraitId, data) {
  const own = new Set(person.traits || []);
  if (!positionTraitId) return { score: 0, kind: 'none', traitIds: [] };
  if (own.has(positionTraitId)) return { score: 3, kind: 'match', traitIds: [positionTraitId] };
  const opposing = new Set();
  for (const rule of data.traitRules || []) {
    if (!(rule.score < 0) || !rule.from || !rule.to || rule.from === rule.to) continue;
    if (CONDITIONS.some(key => Boolean(rule[key]))) continue;
    const other = rule.from === positionTraitId ? rule.to : rule.to === positionTraitId ? rule.from : null;
    if (own.has(other)) opposing.add(other);
  }
  return opposing.size
    ? { score: -3, kind: 'opposed', traitIds: [...opposing] }
    : { score: 0, kind: 'unrelated', traitIds: [] };
}

export function assessPositions(person, positionTraitIds, data) {
  const motives = positionTraitIds.map(id => assessPosition(person, id, data));
  const total = motives.reduce((sum, motive) => sum + motive.score, 0);
  return { score: Math.max(-3, Math.min(3, total)), motives };
}
