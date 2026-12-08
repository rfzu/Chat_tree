// Repack existing communities for a narrow screen without changing membership.
export const mobileProximityWidth = 640;

export function stackProximity(layout) {
  const positions = {};
  let top = 0;
  for (const cluster of layout.clusters) {
    const points = cluster.ids.map(id => ({ id, ...layout.positions[id] }));
    if (!points.length) continue;
    const minX = Math.min(...points.map(p => p.x));
    const minY = Math.min(...points.map(p => p.y));
    const width = Math.max(...points.map(p => p.x)) - minX;
    const height = Math.max(...points.map(p => p.y)) - minY;
    const targetWidth = Math.min(480, (points.length - 1) * 148);
    const targetHeight = Math.max(0, Math.ceil(points.length / 4) - 1) * 134;
    points.forEach((point, index) => {
      point.x = 320 - targetWidth / 2 + (width ? (point.x - minX) / width : 0.5) * targetWidth;
      point.y = height ? (point.y - minY) / height * targetHeight : Math.floor(index / 4) * 134;
    });
    // Keep portrait and name footprints apart while retaining the original order.
    for (let iteration = 0; iteration < 320; iteration++) {
      let overlaps = false;
      points.forEach((a, index) => points.slice(index + 1).forEach(b => {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const overlapX = 146 - Math.abs(dx);
        const overlapY = 134 - Math.abs(dy);
        if (overlapX <= 0.1 || overlapY <= 0.1) return;
        overlaps = true;
        const pushX = (dx < 0 ? -1 : 1) * overlapX * 0.51;
        if (overlapX < overlapY && a.x + pushX >= 80 && a.x + pushX <= 560 &&
            b.x - pushX >= 80 && b.x - pushX <= 560) {
          a.x += pushX;
          b.x -= pushX;
        } else {
          const pushY = (dy < 0 ? -1 : 1) * overlapY * 0.51;
          a.y += pushY;
          b.y -= pushY;
        }
      }));
      if (!overlaps) break;
    }
    const firstY = Math.min(...points.map(p => p.y));
    const lastY = Math.max(...points.map(p => p.y));
    points.forEach(point => {
      positions[point.id] = { x: point.x, y: point.y - firstY + top + 80 };
    });
    top += lastY - firstY + 230;
  }
  return { positions, clusters: layout.clusters };
}
