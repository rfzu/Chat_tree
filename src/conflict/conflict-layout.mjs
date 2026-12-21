import { clusterProximityPeople } from '../graph/proximity-clustering.mjs';

export const CONFLICT_DIAMETER = 54;
const COLUMN_GAP = 96;
const ROW_GAP = 91;

export function cloudOutline(bounds) {
  const points = [];
  for (let i = 0; i < 96; i++) {
    const angle = i * Math.PI * 2 / 96;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const ripple = 1 + 0.025 * Math.sin(angle * 7);
    points.push({
      x: bounds.x + bounds.width / 2 + Math.sign(cos) * Math.sqrt(Math.abs(cos)) * bounds.width / 2 * ripple,
      y: bounds.y + bounds.height / 2 + Math.sign(sin) * Math.sqrt(Math.abs(sin)) * bounds.height / 2 * ripple
    });
  }
  return points;
}

export function isEmptyConflict(snapshot) {
  return ['a', 'b'].every(side => !snapshot.sides[side].people.length && !snapshot.sides[side].positions?.length);
}

export function undecidedCandidates(snapshot) {
  if (isEmptyConflict(snapshot)) return [];
  return snapshot.candidates
    .filter(item => item.tendency === 'neutral' && item.sides &&
      (item.sides.a.score !== 0 || item.sides.b.score !== 0))
    .map(item => ({
      person: item.person,
      support: Math.max(item.sides.a.score, item.sides.b.score)
    }))
    .sort((a, b) => b.support - a.support)
    .map(item => item.person);
}

export function arrangeConflict(snapshot, relation, undecided = undecidedCandidates(snapshot)) {
  const positions = {};
  const areas = {};
  const candidates = {
    a: snapshot.candidates.filter(item => item.tendency === 'a').map(item => item.person),
    b: snapshot.candidates.filter(item => item.tendency === 'b').map(item => item.person)
  };
  const rosters = { a: snapshot.sides.a.people, b: snapshot.sides.b.people };
  const initial = isEmptyConflict(snapshot);
  const largest = Math.max(initial ? Math.ceil(snapshot.candidates.length / 2) : 0, rosters.a.length, rosters.b.length, candidates.a.length, candidates.b.length);
  const columns = Math.max(3, Math.min(6, Math.ceil(Math.sqrt(largest * 1.4))));
  const width = columns * COLUMN_GAP + 44;
  const gap = initial ? 20 : 206;
  const campRows = Math.max(1, Math.ceil(Math.max(rosters.a.length, rosters.b.length) / columns));
  const campHeight = 72 + campRows * ROW_GAP;
  const candidateTop = campHeight + 14;

  function place(people, x, top, span = width, slots = columns) {
    if (!people.length) return;
    const ordered = clusterProximityPeople(people, relation).groups.flat();
    for (let start = 0; start < ordered.length; start += slots) {
      const row = ordered.slice(start, start + slots);
      const left = x + (span - (row.length - 1) * COLUMN_GAP) / 2;
      row.forEach((id, i) => {
        positions[id] = { x: left + i * COLUMN_GAP, y: top + 68 + Math.floor(start / slots) * ROW_GAP };
      });
    }
  }

  for (const side of ['a', 'b']) {
    const x = side === 'a' ? 0 : width + gap;
    const bounds = { x, y: 0, width, height: campHeight };
    areas[side] = { bounds, outline: cloudOutline(bounds) };
    areas['candidate-' + side] = { bounds: { x, y: candidateTop, width } };
    place(rosters[side], x, 0);
    if (!initial) place(candidates[side], x, candidateTop);
  }
  const totalWidth = width * 2 + gap;
  if (!initial) {
    const bounds = { x: width + 6, y: 0, width: gap - 12, height: Math.ceil(undecided.length / 2) * ROW_GAP + 18 };
    areas.undecided = { bounds };
    place(undecided, bounds.x, bounds.y - 12, bounds.width, 2);
  }
  if (initial) place(snapshot.candidates.map(item => item.person), 0, candidateTop, totalWidth, columns * 2);
  areas.candidates = { bounds: { x: 0, y: candidateTop, width: totalWidth } };
  return { positions, areas };
}
