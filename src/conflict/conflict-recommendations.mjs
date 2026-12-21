export function recommendConflictPerks(snapshot, data) {
  const result = { a: [], b: [] };
  for (const side of ['a', 'b']) {
    const { people, positions } = snapshot.sides[side];
    const active = new Set(positions.map(trait => trait.id));
    const counts = new Map();
    for (const person of people) {
      for (const id of new Set(person.traits)) {
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
    result[side] = data.traits
      .filter(trait => counts.has(trait.id) && !active.has(trait.id))
      .map(trait => ({ trait, count: counts.get(trait.id), total: people.length }))
      .sort((a, b) => b.count - a.count || a.trait.label.localeCompare(b.trait.label, 'ru'))
      .slice(0, 3);
  }
  return result;
}
