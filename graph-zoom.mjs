export function addZoomControls(container, zoom, reset) {
  const group = document.createElement('div');
  group.className = 'graph-zoom';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Масштаб графика');
  for (const [label, text, action] of [
    ['Приблизить', '+', () => zoom(1.5)],
    ['Отдалить', '−', () => zoom(1 / 1.5)],
    ['Показать весь график', '⤢', reset]
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.textContent = text;
    button.addEventListener('click', action);
    group.append(button);
  }
  container.append(group);
  return group;
}

export function addCanvasZoom(container, cy, reset) {
  return addZoomControls(container, factor => {
    const level = Math.max(cy.minZoom(), Math.min(cy.maxZoom(), cy.zoom() * factor));
    cy.zoom({ level, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  }, reset);
}
