import cytoscape from 'cytoscape';
import { arrangeProximity } from './proximity-layout.js';
import { arrangeConflict, CONFLICT_DIAMETER } from './conflict-layout.mjs';
import { buildProximityTies } from './proximity-clustering.mjs';
import { plannerInitials } from './planner-portrait.mjs';
import { escapeHtml } from './conflict-view.js';
import { findDropTarget } from './conflict-drag.mjs';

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
      'font-family': 'Golos Text, sans-serif', 'font-size': 13,
      'text-wrap': 'wrap', 'text-max-width': 95,
      color: '#edf2f5', 'background-color': '#263a44', 'border-color': 'data(color)', 'border-width': 3,
      'border-style': 'data(border)', 'background-image': 'data(photo)', 'background-fit': 'cover',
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
  const proximityCache = new Map();
  function cachedProximity(people, relationFn, diameter) {
    const key = people.map(person => person.id).join(',');
    if (!proximityCache.has(key)) {
      if (proximityCache.size > 12) proximityCache.clear();
      proximityCache.set(key, arrangeProximity(people, relationFn, diameter));
    }
    return proximityCache.get(key);
  }
  let first = true;
  let resizeFrame = 0;
  let personDrag = null;
  let suppressTapUntil = 0;
  const select = event => { if (Date.now() > suppressTapUntil) onSelect(event.target.id()); };
  cy.on('tap', 'node', select);
  cy.on('grab', 'node', event => {
    personDrag = { id: event.target.id(), origin: { ...event.target.position() }, moved: false };
    const assigned = ['a', 'b'].some(side => currentSnapshot.state.sides[side].personIds.includes(personDrag.id));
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
    const target = hoveredSide;
    hoveredSide = null;
    const rendered = event.target.renderedPosition();
    const canvasRect = container.getBoundingClientRect();
    const bin = returnZone.getBoundingClientRect();
    const x = rendered.x + canvasRect.left;
    const y = rendered.y + canvasRect.top;
    const remove = !returnZone.hidden && x >= bin.left && x <= bin.right && y >= bin.top && y <= bin.bottom;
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
    const nextKey = JSON.stringify(['a', 'b'].map(side => snapshot.state.sides[side].personIds));
    const changed = nextKey !== layoutKey;
    if (changed) { layout = arrangeConflict(snapshot, relation, cachedProximity); layoutKey = nextKey; }
    cy.batch(() => {
      const candidates = new Map(snapshot.candidates.map(item => [item.person.id, item]));
      for (const person of data.people) {
        const side = ['a', 'b'].find(key => snapshot.state.sides[key].personIds.includes(person.id));
        const tendency = side || candidates.get(person.id)?.tendency;
        const color = tendency === 'a' ? '#48b58a' : tendency === 'b' ? '#e99764' : '#a7b6c4';
        const initials = plannerInitials(person.name).replace(/[&<>]/g, '');
        const fallback = 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="32" fill="#263a44"/><text x="32" y="40" text-anchor="middle" fill="${color}" font-family="sans-serif" font-size="24">${initials}</text></svg>`);
        const nodeData = { id: person.id, name: person.name, color, border: side ? 'solid' : 'dashed', photo: person.photo || fallback };
        let node = cy.getElementById(person.id);
        if (!node.length) node = cy.add({ data: nodeData, position: layout.positions[person.id] });
        else { node.data(nodeData); if (changed) node.position(layout.positions[person.id]); }
        if (person.id === snapshot.state.inspectedId) node.select(); else node.unselect();
      }
      if (!cy.edges().length) cy.add(buildProximityTies(data.people, relation).map(edge => ({ data: { id: 'conflict-tie-' + edge.source + '-' + edge.target, source: edge.source, target: edge.target } })));
      cy.edges().removeClass('revealed');
      const selected = cy.getElementById(snapshot.state.inspectedId || '');
      selected.connectedEdges().addClass('revealed');
    });
    if (first && container.clientWidth) { fit(); first = false; }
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
    const headers = ['a', 'b'].map(side => {
      const bounds = layout.areas[side].bounds;
      const centerX = (bounds.x + bounds.width / 2) * zoom + pan.x;
      const top = (bounds.y + 14) * zoom + pan.y;
      const position = currentSnapshot.sides[side].position;
      return `<div class="conflict-cloud-heading conflict-side-${side}" style="left:${centerX}px;top:${top}px">
        <b>Сторона ${side === 'a' ? 'А' : 'Б'} · ${currentSnapshot.sides[side].people.length}</b>
        <button type="button" class="conflict-position-slot${hoveredSide === side ? ' drop-ready' : ''}" data-conflict-slot="${side}" title="Перетащите сюда перк">${escapeHtml(position?.label || 'Выбрать позицию')}</button>
        ${position ? `<button type="button" data-conflict-clear-position="${side}" aria-label="Очистить позицию стороны ${side === 'a' ? 'А' : 'Б'}">×</button>` : ''}
      </div>`;
    }).join('');
    overlay.innerHTML = `<svg width="100%" height="100%" aria-hidden="true"><g transform="translate(${pan.x} ${pan.y}) scale(${zoom})">${paths}</g></svg>${headers}`;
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
  function fit() {
    cy.resize();
    if (!layout) return;
    const a = layout.areas.a.bounds;
    const b = layout.areas.b.bounds;
    const c = layout.areas.candidates.bounds;
    cy.fit({ x1: -30, y1: -30, x2: Math.max(b.x + b.width, c.x + c.width), y2: Math.max(a.height, b.height, c.y + c.height), w: Math.max(b.x + b.width, c.width) + 30, h: c.y + c.height + 30 }, 35);
    first = false;
  }
  function reveal() {
    if (!container.clientWidth) return;
    cy.resize();
    if (first) fit();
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
    highlightSide(side) { hoveredSide = side; drawClouds(); },
    zoom(factor) { cy.zoom({ level: cy.zoom() * factor, renderedPosition: { x: container.clientWidth / 2, y: container.clientHeight / 2 } }); },
    destroy() {
      resizeObserver.disconnect();
      cancelAnimationFrame(resizeFrame);
      cancelDrag();
      cy.destroy();
      overlay.replaceChildren();
    }
  };
}
