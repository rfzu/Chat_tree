import cytoscape from 'cytoscape';

export function createPlannerGraph({ container, data, onInspect }) {
  const canvas = document.createElement('div');
  canvas.className = 'planner-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Круги рекомендаций для тусы');
  container.append(canvas);
  const cy = cytoscape({ container: canvas, elements: [], layout: { name: 'preset' }, minZoom: 0.08, maxZoom: 3 });
  return {
    update(layout, snapshot) { canvas.hidden = !snapshot.ready; },
    resize() { if (container.clientWidth) cy.resize(); },
    destroy() { cy.destroy(); canvas.remove(); }
  };
}
