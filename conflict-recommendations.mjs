import { classifyTendency } from './conflict-model.mjs';
import { assessPosition } from './conflict-position.mjs';

export function recommendConflictPerks(snapshot, data) {
  const result = { a: [], b: [] };
  if (['a', 'b'].every(side => !snapshot.sides[side].people.length && !snapshot.sides[side].positions.length)) return result;

  const candidates = snapshot.candidates.map(candidate => ({
    ...candidate,
    raw: Object.fromEntries(['a', 'b'].map(side => [
      side, candidate.sides[side].position.motives.reduce((sum, motive) => sum + motive.score, 0)
    ]))
  }));
  const active = Object.fromEntries(['a', 'b'].map(side => [side, new Set(snapshot.state.sides[side].positionTraitIds)]));
  for (const trait of data.traits) {
    if (active.a.has(trait.id) && active.b.has(trait.id)) continue;
    const changes = { a: { own: 0, opposing: 0 }, b: { own: 0, opposing: 0 } };
    for (const candidate of candidates) {
      const effect = assessPosition(candidate.person, trait.id, data).score;
      if (!effect) continue;
      for (const side of ['a', 'b']) {
        if (active[side].has(trait.id)) continue;
        const opponent = side === 'a' ? 'b' : 'a';
        const position = Math.max(-3, Math.min(3, candidate.raw[side] + effect));
        const score = candidate.sides[side].relations.score + position;
        const other = candidate.sides[opponent].score;
        const next = side === 'a' ? classifyTendency(score, other) : classifyTendency(other, score);
        changes[side].own += Number(next === side) - Number(candidate.tendency === side);
        changes[side].opposing += Number(next === opponent) - Number(candidate.tendency === opponent);
      }
    }
    for (const side of ['a', 'b']) {
      const { own, opposing } = changes[side];
      const gain = own - opposing;
      if (gain > 0) result[side].push({ trait, own, opposing, gain });
    }
  }
  for (const side of ['a', 'b']) {
    result[side] = result[side].sort((a, b) => b.gain - a.gain || b.own - a.own ||
      a.trait.label.localeCompare(b.trait.label, 'ru')).slice(0, 3);
  }
  return result;
}
