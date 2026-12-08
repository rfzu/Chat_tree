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
