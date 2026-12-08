import cytoscape from 'cytoscape';
import { PLANNER_COLORS } from './planner-layout.mjs';

function portrait(person) {
  if (person.photo) return person.photo;
  const initials = person.name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0] || '').join('').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#3e5863"/><text x="32" y="39" text-anchor="middle" fill="white" font-family="sans-serif" font-size="22">${initials}</text></svg>`);
}

export function createPlannerGraph({ container, data, onInspect }) {
  const canvas = document.createElement('div');
  canvas.className = 'planner-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Круги рекомендаций для тусы');
  container.append(canvas);
  const ns = 'http://www.w3.org/2000/svg';
  const overlay = document.createElementNS(ns, 'svg');
  overlay.classList.add('planner-orbits');
  overlay.setAttribute('aria-hidden', 'true');
  const world = document.createElementNS(ns, 'g');
  overlay.append(world);
  container.prepend(overlay);
  canvas.style.touchAction = 'none';
  const cy = cytoscape({ container: canvas, elements: [], layout: { name: 'preset' }, minZoom: 0.08, maxZoom: 3,
    userPanningEnabled: true, userZoomingEnabled: true, boxSelectionEnabled: false, autoungrabify: true,
    style: [{ selector: 'node', style: {
      width: 64, height: 64, 'background-color': '#3e5863', 'background-image': 'data(photo)',
      'background-fit': 'cover', 'border-color': 'data(color)', 'border-width': 'data(border)',
      'border-style': 'data(lineStyle)',
      label: 'data(label)', color: '#edf2f5', 'font-size': 20, 'font-family': 'Golos Text, sans-serif',
      'text-wrap': 'wrap', 'text-max-width': 118, 'text-valign': 'bottom', 'text-margin-y': 8,
      'text-background-color': '#111820', 'text-background-opacity': 0.9, 'text-background-padding': 3
    }}, { selector: 'node.planner-inspected', style: { 'border-color': '#ffffff', 'border-width': 6 } }] });
  cy.on('tap', 'node', event => onInspect(event.target.id()));
  let lastLayout = null;
  let layoutKey = '';
  function syncRings() {
    const pan = cy.pan();
    world.setAttribute('transform', `translate(${pan.x},${pan.y}) scale(${cy.zoom()})`);
    world.querySelectorAll('text').forEach(text => {
      text.style.fontSize = 14 / cy.zoom() + 'px';
      text.style.strokeWidth = 4 / cy.zoom() + 'px';
    });
  }
  cy.on('pan zoom resize', syncRings);
  function drawRings(rings) {
    world.replaceChildren();
    [...rings].reverse().forEach(ring => {
      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('r', ring.radius);
      circle.setAttribute('fill', PLANNER_COLORS[ring.bucket]);
      circle.setAttribute('stroke', PLANNER_COLORS[ring.bucket]);
      world.append(circle);
    });
    rings.forEach(ring => {
      const text = document.createElementNS(ns, 'text');
      text.textContent = ring.label;
      text.setAttribute('x', '0'); text.setAttribute('y', -ring.radius + 32);
      text.setAttribute('fill', PLANNER_COLORS[ring.bucket]);
      world.append(text);
    });
    syncRings();
  }
  function resize() {
    if (!container.clientWidth || !container.clientHeight || !lastLayout) return;
    cy.resize();
    const b = lastLayout.bounds;
    cy.zoom(Math.min((cy.width() - 32) / b.w, (cy.height() - 32) / b.h));
    const zoom = cy.zoom();
    cy.pan({ x: cy.width() / 2 - (b.x1 + b.w / 2) * zoom, y: cy.height() / 2 - (b.y1 + b.h / 2) * zoom });
  }
  let observedWidth = container.clientWidth;
  const observer = new ResizeObserver(() => {
    const width = container.clientWidth;
    if (!width || !container.clientHeight || !lastLayout) return;
    if (width !== observedWidth) { observedWidth = width; resize(); }
    else cy.resize();
  });
  observer.observe(container);
  return {
    update(layout, snapshot, state) {
      canvas.hidden = !snapshot.ready;
      overlay.hidden = !snapshot.ready;
      overlay.style.display = snapshot.ready ? '' : 'none';
      lastLayout = layout;
      drawRings(layout.rings);
      const ids = new Set(layout.nodes.map(n => n.id));
      cy.batch(() => {
        cy.nodes().filter(n => !ids.has(n.id())).remove();
        layout.nodes.forEach(item => {
          const person = data.people.find(p => p.id === item.id);
          const unknown = snapshot.candidates.find(c => c.id === item.id)?.hasUnknown;
          const nodeData = { id: item.id, label: (item.bucket === 'must' ? '📌 ' : '') + person.name + (unknown ? ' ?' : ''),
            photo: portrait(person), color: PLANNER_COLORS[item.bucket], border: item.bucket === 'must' ? 4 : 2,
            lineStyle: unknown ? 'dashed' : 'solid' };
          const existing = cy.getElementById(item.id);
          if (existing.length) { existing.data(nodeData); existing.position(item); }
          else cy.add({ data: nodeData, position: { x: item.x, y: item.y } });
        });
      });
      const key = JSON.stringify(layout.nodes);
      cy.nodes().panify().removeClass('planner-inspected');
      if (state.inspectedId) cy.getElementById(state.inspectedId).addClass('planner-inspected');
      if (key !== layoutKey) { layoutKey = key; resize(); }
    },
    resize,
    destroy() { observer.disconnect(); cy.destroy(); canvas.remove(); overlay.remove(); }
  };
}
