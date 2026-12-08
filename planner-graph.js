import cytoscape from 'cytoscape';
import { PLANNER_COLORS } from './planner-layout.mjs';

function portrait(person) {
  if (person.photo) return person.photo;
  const initials = person.name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#3e5863"/><text x="32" y="39" text-anchor="middle" fill="white" font-family="sans-serif" font-size="22">${initials}</text></svg>`);
}

export function createPlannerGraph({ container, data, onInspect }) {
  const canvas = document.createElement('div');
  canvas.className = 'planner-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Круги рекомендаций для тусы');
  container.append(canvas);
  const cy = cytoscape({ container: canvas, elements: [], layout: { name: 'preset' }, minZoom: 0.08, maxZoom: 3,
    autoungrabify: true,
    style: [{ selector: 'node', style: {
      width: 64, height: 64, 'background-color': '#3e5863', 'background-image': 'data(photo)',
      'background-fit': 'cover', 'border-color': 'data(color)', 'border-width': 'data(border)',
      label: 'data(label)', color: '#edf2f5', 'font-size': 20, 'font-family': 'Golos Text, sans-serif',
      'text-wrap': 'wrap', 'text-max-width': 118, 'text-valign': 'bottom', 'text-margin-y': 8,
      'text-background-color': '#111820', 'text-background-opacity': 0.9, 'text-background-padding': 3
    }}] });
  let lastLayout = null;
  let layoutKey = '';
  function resize() {
    if (!container.clientWidth || !container.clientHeight || !lastLayout) return;
    cy.resize();
    const b = lastLayout.bounds;
    cy.zoom(Math.min((cy.width() - 32) / b.w, (cy.height() - 32) / b.h));
    const zoom = cy.zoom();
    cy.pan({ x: cy.width() / 2 - (b.x1 + b.w / 2) * zoom, y: cy.height() / 2 - (b.y1 + b.h / 2) * zoom });
  }
  return {
    update(layout, snapshot) {
      canvas.hidden = !snapshot.ready;
      lastLayout = layout;
      const ids = new Set(layout.nodes.map(n => n.id));
      cy.batch(() => {
        cy.nodes().filter(n => !ids.has(n.id())).remove();
        layout.nodes.forEach(item => {
          const person = data.people.find(p => p.id === item.id);
          const nodeData = { id: item.id, label: (item.bucket === 'must' ? '📌 ' : '') + person.name,
            photo: portrait(person), color: PLANNER_COLORS[item.bucket], border: item.bucket === 'must' ? 4 : 2 };
          const existing = cy.getElementById(item.id);
          if (existing.length) { existing.data(nodeData); existing.position(item); }
          else cy.add({ data: nodeData, position: { x: item.x, y: item.y } });
        });
      });
      const key = JSON.stringify(layout.nodes);
      if (key !== layoutKey) { layoutKey = key; resize(); }
    },
    resize,
    destroy() { cy.destroy(); canvas.remove(); }
  };
}
