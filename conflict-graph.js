import cytoscape from 'cytoscape';
import { arrangeProximity } from './proximity-layout.js';
import { arrangeConflict, CONFLICT_DIAMETER } from './conflict-layout.mjs';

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
      color: '#edf2f5', 'background-color': '#344452', 'border-color': '#a7b6c4', 'border-width': 2
    } }]
  });
  let layout = null;
  let first = true;
  const select = event => onSelect(event.target.id());
  cy.on('tap', 'node', select);
  function update(snapshot) {
    layout = arrangeConflict(snapshot, relation, arrangeProximity);
    cy.batch(() => {
      cy.elements().remove();
      cy.add(data.people.map(person => ({ data: { id: person.id, name: person.name }, position: layout.positions[person.id] })));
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
