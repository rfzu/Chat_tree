import { addCanvasZoom } from './graph-zoom.mjs';
import cytoscape from 'cytoscape';
import { arrangeConflict, CONFLICT_DIAMETER, isEmptyConflict, undecidedCandidates } from './conflict-layout.mjs';
import { buildProximityTies } from './proximity-clustering.mjs';
import { plannerInitials } from './planner-portrait.mjs';
import { findDropTarget, isCandidateDrop, screenToWorld } from './conflict-drag.mjs';

export function createConflictGraph({ container, overlay, data, relation, onSelect, onAssign, onRemove }) {
  const returnZone = container.parentElement.querySelector('[data-conflict-return]');
  const cy = cytoscape({
    container,
    elements: [],
    minZoom: 0.08,
    maxZoom: 3,
    wheelSensitivity: 0.2,
    style: [{ selector: 'node', style: {
      width: CONFLICT_DIAMETER, height: CONFLICT_DIAMETER,
      label: 'data(name)', 'text-valign': 'bottom', 'text-margin-y': 8,
      'font-family': 'Segoe UI, system-ui, sans-serif', 'font-size': 13,
      'text-wrap': 'wrap', 'text-max-width': 95,
      color: '#edf2f5', 'background-color': '#263a44', 'border-color': 'data(color)',
      'border-width': 'data(borderWidth)', 'background-image': 'data(photo)', 'background-fit': 'cover',
      'text-background-color': '#111820', 'text-background-opacity': 0.85, 'text-background-padding': 3
    } },
    { selector: 'node:selected', style: { 'border-width': 5, 'overlay-opacity': 0.08, 'overlay-color': '#edf2f5' } },
    { selector: 'edge', style: { width: 1, 'line-color': '#7a999b', opacity: 0, 'curve-style': 'bezier' } },
    { selector: 'edge.revealed', style: { opacity: 0.55 } }]
  });
  let layout = null;
  let currentSnapshot = null;
  let hoveredSide = null;
  let layoutKey = null;
  let first = true;
  let fittedCamera = null;
  let resizeFrame = 0;
  let personDrag = null;
  let suppressTapUntil = 0;
  const select = event => { if (Date.now() > suppressTapUntil) onSelect(event.target.id()); };
  cy.on('tap', 'node', select);
  cy.on('grab', 'node', event => {
    personDrag = { id: event.target.id(), origin: { ...event.target.position() }, moved: false };
    const assigned = ['a', 'b'].some(side => currentSnapshot.state.sides[side].personIds.includes(personDrag.id));
    personDrag.assigned = assigned;
    returnZone.hidden = !assigned;
  });
  cy.on('drag', 'node', event => {
    if (!personDrag) return;
    personDrag.moved = true;
    hoveredSide = findDropTarget(event.target.position(), 'person', layout.areas);
    drawClouds();
  });
  cy.on('free', 'node', event => {
    if (!personDrag) return;
    const drag = personDrag;
    personDrag = null;
    const target = findDropTarget(event.target.position(), 'person', layout.areas);
    hoveredSide = null;
    const rendered = event.target.renderedPosition();
    const canvasRect = container.getBoundingClientRect();
    const bin = returnZone.getBoundingClientRect();
    const x = rendered.x + canvasRect.left;
    const y = rendered.y + canvasRect.top;
    const onMap = x >= canvasRect.left && x <= canvasRect.right && y >= canvasRect.top && y <= canvasRect.bottom;
    const inCandidates = onMap && isCandidateDrop(event.target.position(), layout.areas.candidates.bounds);
    const inBin = x >= bin.left && x <= bin.right && y >= bin.top && y <= bin.bottom;
    const remove = drag.assigned && !target && (inCandidates || inBin);
    returnZone.hidden = true;
    if (drag.moved) {
      suppressTapUntil = Date.now() + 250;
      if (remove) onRemove(drag.id);
      else if (target) onAssign(drag.id, target);
      else event.target.position(drag.origin);
    }
    drawClouds();
  });
  function update(snapshot) {
    currentSnapshot = snapshot;
    const undecided = undecidedCandidates(snapshot);
    const nextKey = JSON.stringify([isEmptyConflict(snapshot), undecided.map(person => person.id), snapshot.state.sides.a.personIds, snapshot.state.sides.b.personIds, snapshot.candidates.map(item => item.tendency)]);
    const changed = nextKey !== layoutKey;
    const refit = changed && followsFit();
    if (changed) { layout = arrangeConflict(snapshot, relation, undecided); layoutKey = nextKey; }
    cy.batch(() => {
      const candidates = new Map(snapshot.candidates.map(item => [item.person.id, item]));
      if (changed) cy.nodes().filter(node => !Object.hasOwn(layout.positions, node.id())).remove();
      for (const person of data.people) {
        if (!Object.hasOwn(layout.positions, person.id)) continue;
        const side = ['a', 'b'].find(key => snapshot.state.sides[key].personIds.includes(person.id));
        const tendency = side || candidates.get(person.id)?.tendency;
        const color = tendency === 'a' ? '#48b58a' : tendency === 'b' ? '#e99764' : '#a7b6c4';
        const initials = plannerInitials(person.name).replace(/[&<>]/g, '');
        const fallback = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="32" fill="#263a44"/><text x="32" y="40" text-anchor="middle" fill="${color}" font-family="sans-serif" font-size="24">${initials}</text></svg>`);
        const nodeData = { id: person.id, name: person.name, color, borderWidth: side ? 4 : 1.5, photo: person.photo || fallback };
        let node = cy.getElementById(person.id);
        if (!node.length) node = cy.add({ data: nodeData, position: layout.positions[person.id] });
        else { node.data(nodeData); if (changed) node.position(layout.positions[person.id]); }
        if (person.id === snapshot.state.inspectedId) node.select(); else node.unselect();
      }
      if (changed) {
        cy.edges().remove();
        cy.add(buildProximityTies(data.people.filter(person => Object.hasOwn(layout.positions, person.id)), relation).map(edge => ({ data: { id: 'conflict-tie-' + edge.source + '-' + edge.target, source: edge.source, target: edge.target } })));
      }
      cy.edges().removeClass('revealed');
      const selected = cy.getElementById(snapshot.state.inspectedId || '');
      selected.connectedEdges().addClass('revealed');
    });
    if ((first || refit) && container.clientWidth) fit();
    drawClouds();
  }
  function drawClouds() {
    if (!layout || !currentSnapshot) return;
    const zoom = cy.zoom();
    const pan = cy.pan();
    const paths = ['a', 'b'].map(side => {
      const area = layout.areas[side];
      const color = side === 'a' ? '#48b58a' : '#e99764';
      const path = area.outline.map((point, i) => `${i ? 'L' : 'M'}${point.x},${point.y}`).join(' ') + ' Z';
      return `<path d="${path}" fill="${color}" fill-opacity="${hoveredSide === side ? '.2' : '.055'}" stroke="${color}" stroke-opacity="${hoveredSide === side ? '1' : '.65'}" stroke-width="${hoveredSide === side ? 3 : 1.5}" vector-effect="non-scaling-stroke"/>`;
    }).join('');
    const labels = [];
    if (isEmptyConflict(currentSnapshot)) labels.push(['candidates', 'Все участники']);
    else labels.push(['undecided', 'Не определились'], ['candidate-a', 'Скорее к А'], ['candidate-b', 'Скорее к Б']);
    const headings = labels.map(([key, label]) => {
      const { x, y, width } = layout.areas[key].bounds;
      const count = key.startsWith('candidate-')
        ? currentSnapshot.candidates.filter(item => item.tendency === key.slice(10)).length : null;
      if (count === 0) return '';
      const groupCount = count === null ? '' : ` · ${count}`;
      return `<text x="${x + width / 2}" y="${y + 24}" text-anchor="middle" class="conflict-map-label">${label}${groupCount}</text>`;
    }).join('');
    overlay.innerHTML = `<svg width="100%" height="100%" aria-hidden="true"><g transform="translate(${pan.x} ${pan.y}) scale(${zoom})">${paths}${headings}</g></svg>`;
  }
  cy.on('pan zoom resize', drawClouds);
  function cancelDrag() {
    if (personDrag) {
      const drag = personDrag;
      personDrag = null;
      cy.getElementById(drag.id).position(drag.origin);
      suppressTapUntil = Date.now() + 250;
    }
    returnZone.hidden = true;
    hoveredSide = null;
    drawClouds();
  }
  function followsFit() {
    if (!fittedCamera) return false;
    const pan = cy.pan();
    return cy.zoom() === fittedCamera.zoom && pan.x === fittedCamera.x && pan.y === fittedCamera.y;
  }
  function fit() {
    cy.resize();
    if (!layout) return;
    const width = layout.areas.candidates.bounds.width;
    const inset = 16;
    const scale = Math.min(cy.maxZoom(), Math.max(cy.minZoom(), (container.clientWidth - 2 * inset) / width));
    cy.viewport({ zoom: scale, pan: { x: (container.clientWidth - width * scale) / 2, y: inset } });
    fittedCamera = { zoom: cy.zoom(), ...cy.pan() };
    first = false;
  }
  const controls = addCanvasZoom(container.parentElement, cy, fit);
  function reveal() {
    if (!container.clientWidth) return;
    cy.resize();
    if (first || followsFit()) fit();
    drawClouds();
  }
  const resizeObserver = new ResizeObserver(() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(reveal);
  });
  resizeObserver.observe(container);
  return {
    cy, update, fit, reveal,
    getLayout: () => layout,
    cancelDrag,
    traitDropTarget(x, y) {
      const rect = container.getBoundingClientRect();
      if (!layout || x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) return null;
      return findDropTarget(screenToWorld({ x, y }, rect, cy.pan(), cy.zoom()), 'trait', layout.areas);
    },
    highlightSide(side) { hoveredSide = side; drawClouds(); },
    destroy() {
      resizeObserver.disconnect();
      cancelAnimationFrame(resizeFrame);
      cancelDrag();
      controls.remove();
      cy.destroy();
      overlay.replaceChildren();
    }
  };
}
