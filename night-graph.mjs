import { nightPositions } from './night-model.mjs?v=20261216-roster';

const center = 320;
const TAU = 2 * Math.PI;
const polar = (angle, distance) => [
  center + distance * Math.cos(angle), center + distance * Math.sin(angle),
];

// Натягиваем каждую нить между портретами. На каждом шаге сглаживаем
// ломаную и выталкиваем её из-под печати и чужих портретов.
export function linkPath(a, b, positions) {
  const lane = Math.round(Math.abs(a.x + b.y)) % 7;
  const obstacles = [...positions.values()].filter(p => p !== a && p !== b)
    .map(p => ({ x: p.x, y: p.y + 5, radius: 36 + lane }));
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 12);
  const points = Array.from({ length: steps + 1 }, (_, i) => ({
    x: a.x + (b.x - a.x) * i / steps,
    y: a.y + (b.y - a.y) * i / steps,
  }));
  // Сначала обходим центральную печать в одну сторону даже для диаметров.
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const normal = { x: -Math.sin(angle), y: Math.cos(angle) };
  const distance = (a.x - center) * normal.x + (a.y - center) * normal.y;
  const bend = Math.sign(distance || 1) * Math.max(0, 100 - Math.abs(distance));
  points.forEach((point, i) => {
    const offset = bend * Math.sin(Math.PI * i / steps);
    point.x += normal.x * offset;
    point.y += normal.y * offset;
  });
  obstacles.unshift({ x: center, y: center, radius: 92 + lane * 2 });
  for (let pass = 0; pass < 48; pass++) {
    for (let i = 1; i < steps; i++) {
      const p = points[i];
      p.x = (points[i-1].x + points[i+1].x) / 2;
      p.y = (points[i-1].y + points[i+1].y) / 2;
      for (const obstacle of obstacles) {
        const x = p.x - obstacle.x;
        const y = p.y - obstacle.y;
        if (x*x + y*y >= obstacle.radius ** 2) continue;
        const scale = obstacle.radius / (Math.hypot(x, y) || 1);
        p.x = obstacle.x + x * scale;
        p.y = obstacle.y + y * scale;
      }
    }
  }
  return 'M' + points.map(p => p.x.toFixed(1) + ',' + p.y.toFixed(1)).join('L');
}

function engraving() {
  const rings = [80, 85, 165, 266, 306, 313].map(r => `<circle cx="320" cy="320" r="${r}"/>`);
  const marks = Array.from({ length: 160 }, (_, i) => {
    const angle = TAU * i / 160;
    const length = i % 4 === 0 ? 9 : 3;
    return `M${polar(angle, 305)}L${polar(angle, 305 - length)}`;
  });
  const facets = Array.from({ length: 20 }, (_, i) => {
    const a = i * 18;
    return `<path transform="rotate(${a} 320 320)" d="M320 1l4 9-4 9-4-9Z"/>`;
  });
  return `<g class="night-engraving">${rings.join('')}<path d="${marks.join('')}"/>
    <g class="night-facets">${facets.join('')}</g></g>`;
}

export function makeGraph(side, portraitButton) {
  const positions = nightPositions(side.roster);
  const graph = document.createElement('div');
  graph.className = 'night-graph';
  const order = ['rift', 'story', 'strong', 'peak'];
  const edges = [...side.edges].sort((a,b) => order.indexOf(a.type) - order.indexOf(b.type));
  const lines = edges.map(({a,b,type}) =>
    `<path class="night-edge is-${type}" d="${linkPath(positions.get(a), positions.get(b), positions)}"/>`);
  graph.innerHTML = `<svg viewBox="0 0 640 640" preserveAspectRatio="none" aria-hidden="true">${engraving()}${lines.join('')}</svg>
    <div class="night-seal" aria-hidden="true"></div>`;
  const paths = [...graph.querySelectorAll('.night-edge')];
  const buttons = new Map();
  let selectedGroup = '';
  function highlight(id) {
    const active = new Set(side.roster.filter(h => id ? id === h.id : h.group === selectedGroup).map(h => h.id));
    const neighbors = new Set();
    edges.forEach(({a,b}, i) => {
      const match = active.has(a) || active.has(b);
      if (match) { neighbors.add(a); neighbors.add(b); }
      paths[i].classList.toggle('is-muted', active.size > 0 && !match);
      paths[i].classList.toggle('is-lit', match);
    });
    for (const [key, button] of buttons) {
      button.classList.toggle('is-muted', active.size > 0 && !active.has(key) && !(id && neighbors.has(key)));
      button.classList.toggle('is-lit', active.has(key));
    }
  }
  for (const hero of side.roster) {
    const { x, y } = positions.get(hero.id);
    const button = portraitButton(hero, 'night-node', hero.label);
    button.style.left = x / 6.4 + '%';
    button.style.top = y / 6.4 + '%';
    if (Math.abs(x - center) > 60 && Math.abs(y - center) > 100 && y > 75) {
      button.style.setProperty('--shift', Math.sign((x - center) * (y - center)) * 2.8 + 'cqw');
    }
    button.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') highlight(hero.id); });
    button.addEventListener('pointerleave', () => highlight());
    button.addEventListener('focus', () => highlight(hero.id));
    button.addEventListener('blur', () => highlight());
    buttons.set(hero.id, button);
    graph.append(button);
  }
  return { graph, selectGroup(group) { selectedGroup = group; highlight(); } };
}
