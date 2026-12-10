export function screenToWorld(point, rect, pan, zoom) {
  return { x: (point.x - rect.left - pan.x) / zoom, y: (point.y - rect.top - pan.y) / zoom };
}

export function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    const cross = (point.x - a.x) * (b.y - a.y) - (point.y - a.y) * (b.x - a.x);
    if (Math.abs(cross) < 1e-6 && point.x >= Math.min(a.x, b.x) && point.x <= Math.max(a.x, b.x) && point.y >= Math.min(a.y, b.y) && point.y <= Math.max(a.y, b.y)) return true;
    if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function findDropTarget(point, type, areas) {
  for (const side of ['a', 'b']) {
    if (type === 'person' && pointInPolygon(point, areas[side].outline)) return side;
    if (type === 'trait') {
      const bounds = areas[side].positionSlot;
      if (point.x >= bounds.x && point.x <= bounds.x + bounds.width && point.y >= bounds.y && point.y <= bounds.y + bounds.height) return side;
    }
  }
  return null;
}
