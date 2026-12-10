import cytoscape from 'cytoscape';
import { arrangeProximity } from './proximity-layout.js';
import { arrangeConflict, CONFLICT_DIAMETER } from './conflict-layout.mjs';
import { buildProximityTies } from './proximity-clustering.mjs';
import { plannerInitials } from './planner-portrait.mjs';

export function createConflictGraph({ container, overlay, data, relation, onSelect }) {
  const cy = cytoscape({
    container,
    elements: [],
    minZoom: 0.08,
    maxZoom: 3,
    wheelSensitivity: 0.2,
    style: [{ selector: 'node', style: {
      width: CONFLICT_DIAMETER, height: CONFLICT_DIAMETER,
      label: 'data(name)', 'text-valign': 'bottom', 'text-margin-y': 8,
      'font-family': 'Golos Text, sans-serif', 'font-size': 13,
      color: '#edf2f5', 'background-color': '#263a44', 'border-color': 'data(color)', 'border-width': 3,
      'border-style': 'data(border)', 'background-image': 'data(photo)', 'background-fit': 'cover',
      'text-background-color': '#111820', 'text-background-opacity': 0.85, 'text-background-padding': 3
    } },
    { selector: 'node:selected', style: { 'border-width': 5, 'overlay-opacity': 0.08, 'overlay-color': '#edf2f5' } },
    { selector: 'edge', style: { width: 1, 'line-color': '#7a999b', opacity: 0, 'curve-style': 'bezier' } },
    { selector: 'edge.revealed', style: { opacity: 0.55 } }]
  });
  let layout = null;
  let first = true;
  const select = event => onSelect(event.target.id());
  cy.on('tap', 'node', select);
  function update(snapshot) {
    layout = arrangeConflict(snapshot, relation, arrangeProximity);
    cy.batch(() => {
      cy.elements().remove();
      const candidates = new Map(snapshot.candidates.map(item => [item.person.id, item]));
      cy.add(data.people.map(person => {
        const side = ['a', 'b'].find(key => snapshot.state.sides[key].personIds.includes(person.id));
        const tendency = side || candidates.get(person.id)?.tendency;
        const color = tendency === 'a' ? '#48b58a' : tendency === 'b' ? '#e99764' : '#a7b6c4';
        const initials = plannerInitials(person.name).replace(/[&<>]/g, '');
        const fallback = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="32" fill="#263a44"/><text x="32" y="40" text-anchor="middle" fill="${color}" font-family="sans-serif" font-size="24">${initials}</text></svg>`);
        return { data: { id: person.id, name: person.name, color, border: side ? 'solid' : 'dashed', photo: person.photo || fallback }, position: layout.positions[person.id], selected: person.id === snapshot.state.inspectedId };
      }));
      cy.add(buildProximityTies(data.people, relation).map(edge => ({ data: { id: 'conflict-tie-' + edge.source + '-' + edge.target, source: edge.source, target: edge.target } })));
      const selected = cy.getElementById(snapshot.state.inspectedId || '');
      selected.connectedEdges().addClass('revealed');
    });
    if (first && container.clientWidth) { fit(); first = false; }
  }
  function fit() { cy.resize(); cy.fit(cy.nodes(), 90); }
  return {
    cy, update, fit,
    getLayout: () => layout,
    zoom(factor) { cy.zoom({ level: cy.zoom() * factor, renderedPosition: { x: container.clientWidth / 2, y: container.clientHeight / 2 } }); },
    destroy() { cy.destroy(); overlay.replaceChildren(); }
  };
}
