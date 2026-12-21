export const circles = [
  { label: "Собутыльники", color: "#70d4be", traits: ["alcoholic"], x: 400, y: 340, rx: 360, ry: 300, titleX: 280, titleY: 100 },
  { label: "Рейверы и шизы", color: "#baacf3", traits: ["raver", "shiz"], x: 800, y: 340, rx: 360, ry: 300, titleX: 930, titleY: 100 },
  { label: "Металлисты", color: "#eac184", traits: ["metal"], x: 600, y: 660, rx: 390, ry: 315, titleX: 600, titleY: 920 }
];

export function memberships(person) {
  return circles.flatMap((circle, index) => circle.traits.some(trait => person.traits.includes(trait)) ? [index] : []);
}

export function arrangeEuler(people) {
  const groups = new Map();
  people.forEach(person => {
    const key = person.communities.join(",");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(person);
  });
  const occupied = [];
  const positions = {};
  [...groups.entries()].filter(([key]) => key).sort((a, b) => b[0].length - a[0].length).forEach(([key, members]) => {
    const candidates = [];
    for (let y = 145; y < 880; y += 10) {
      for (let x = 90; x < 1120; x += 10) {
        const distances = circles.map(c => Math.hypot((x - c.x) / c.rx, (y - c.y) / c.ry) - 1);
        const zone = distances.flatMap((distance, index) => distance < 0 ? [index] : []).join(",");
        if (zone === key && Math.min(...distances.map(Math.abs)) > 0.09) candidates.push({ x, y });
      }
    }
    const centroid = {
      x: candidates.reduce((sum, p) => sum + p.x, 0) / candidates.length,
      y: candidates.reduce((sum, p) => sum + p.y, 0) / candidates.length
    };
    members.forEach(person => {
      let best = candidates[0];
      let bestScore = -Infinity;
      candidates.forEach(point => {
        const score = occupied.length
          ? Math.min(...occupied.map(other => Math.hypot(point.x - other.x, (point.y - other.y) * 0.85)))
          : -Math.hypot(point.x - centroid.x, point.y - centroid.y);
        if (score > bestScore) { best = point; bestScore = score; }
      });
      positions[person.id] = best;
      occupied.push(best);
      candidates.splice(candidates.indexOf(best), 1);
    });
  });
  (groups.get("") || []).forEach((person, index) => {
    positions[person.id] = { x: 100 + index % 8 * 142, y: 1100 + Math.floor(index / 8) * 115 };
  });
  return positions;
}
