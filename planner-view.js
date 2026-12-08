export function createPlannerView(root, { data, onAction }) {
  const scene = root.querySelector('[data-planner-scene]');
  const empty = document.createElement('p');
  empty.className = 'planner-empty';
  empty.textContent = 'Выберите хотя бы одного человека в «Точно идут».';
  scene.append(empty);
  const controller = new AbortController();
  return {
    render({ snapshot }) {
      empty.hidden = snapshot.ready;
      root.dataset.plannerReady = String(snapshot.ready);
    },
    destroy() {
      controller.abort();
      empty.remove();
      delete root.dataset.plannerReady;
    }
  };
}
