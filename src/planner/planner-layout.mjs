const spacing = 128;
const orbitRadius = (count, minimum) => count <= 1 ? minimum : Math.max(minimum, spacing / (2 * Math.sin(Math.PI / count)));

export function layoutPlannerCore(mustIds) {
  const ids = [...new Set(mustIds)];
  const orbit = ids.length <= 1 ? 0 : orbitRadius(ids.length, 90);
  const nodes = ids.map((id, index) => {
    const angle = -Math.PI / 2 + index * 2 * Math.PI / ids.length;
    return { id, bucket: 'must', x: Math.cos(angle) * orbit, y: Math.sin(angle) * orbit };
  });
  return { nodes, radius: Math.max(90, orbit + 74) };
}

export const PLANNER_COLORS = Object.freeze({ must: '#8de3cb', definite: '#70d4be', possible: '#b7a4e5', caution: '#e3bd7e', separate: '#8f9aa6' });

export function layoutPlanner(snapshot, mustIds) {
  if (!snapshot.ready) return { nodes: [], rings: [], bounds: { x1: -600, y1: -600, w: 1200, h: 1200 } };
  const core = layoutPlannerCore(mustIds);
  const nodes = [...core.nodes];
  const rings = [{ bucket: 'must', label: 'Точно идут', radius: core.radius }];
  let previousRadius = core.radius;
  for (const [bucket, label, minimum] of [
    ['definite', 'Точно звать', 230], ['possible', 'Можно звать', 370], ['caution', 'С оговорками', 510]
  ]) {
    const ids = snapshot.groups[bucket];
    const orbit = orbitRadius(ids.length, Math.max(minimum, previousRadius + 140));
    ids.forEach((id, index) => {
      const angle = -Math.PI / 2 + (index + 0.5) * 2 * Math.PI / Math.max(1, ids.length);
      nodes.push({ id, bucket, x: Math.cos(angle) * orbit, y: Math.sin(angle) * orbit });
    });
    previousRadius = orbit + 74;
    rings.push({ bucket, label, radius: previousRadius });
  }
  const radius = previousRadius + 40;
  return { nodes, rings, bounds: { x1: -radius, y1: -radius, w: radius * 2, h: radius * 2 } };
}
