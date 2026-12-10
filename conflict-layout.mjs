export const CONFLICT_DIAMETER = 54;
const PERSON_FOOTPRINT = 100;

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

function measure(layout, people) {
  const points = people.map(person => layout.positions[person.id]);
  if (!points.length) return { x: 0, y: 0, width: 0, height: 0 };
  const x = Math.min(...points.map(point => point.x));
  const y = Math.min(...points.map(point => point.y));
  return { x, y, width: Math.max(...points.map(point => point.x)) - x, height: Math.max(...points.map(point => point.y)) - y };
}

// The caller supplies the existing arrangeProximity from the browser entry.
// Keeping the dependency injectable also permits deterministic geometry tests.
export function arrangeConflict(snapshot, relation, arrangeProximity) {
  const positions = {};
  const groups = [];
  const areas = {};
  const sources = { a: snapshot.sides.a.people, b: snapshot.sides.b.people, candidates: snapshot.candidates.map(item => item.person) };
  const layouts = {};
  for (const [key, people] of Object.entries(sources)) {
    const layout = arrangeProximity(people, relation, () => PERSON_FOOTPRINT);
    const content = measure(layout, people);
    layouts[key] = { layout, content, width: Math.max(440, content.width + 220), height: Math.max(280, content.height + 240) };
  }
  const starts = {
    a: { x: 0, y: 0 },
    b: { x: layouts.a.width + 180, y: 0 },
    candidates: { x: 0, y: Math.max(layouts.a.height, layouts.b.height) + 140 }
  };
  for (const key of Object.keys(sources)) {
    const { layout, content, width, height } = layouts[key];
    const start = starts[key];
    for (const person of sources[key]) {
      positions[person.id] = {
        x: layout.positions[person.id].x - content.x + start.x + 110,
        y: layout.positions[person.id].y - content.y + start.y + 145
      };
    }
    groups.push(...layout.clusters.map(group => ({ ...group, id: key + '-' + group.id, area: key })));
    const bounds = { ...start, width, height };
    areas[key] = {
      bounds,
      outline: cloudOutline(bounds),
      positionSlot: { x: start.x + 70, y: start.y + 45, width: width - 140, height: 36 }
    };
  }
  return { positions, groups, areas };
}
