import { createPlannerState, normalizePlannerState, recommendGuests } from './planner-model.mjs';
import { buildPlannerReport } from './planner-report.mjs';
import { createPlannerView } from './planner-view.mjs';
import { createPlannerGraph } from './planner-graph.mjs';
import { layoutPlanner } from './planner-layout.mjs';

const instances = new WeakMap();

function mount({ root, data, relation }) {
  if (instances.has(root)) return instances.get(root);
  let state = createPlannerState();
  let destroyed = false;
  let snapshot;
  let report;
  const view = createPlannerView(root, { data, onAction });
  const scene = createPlannerGraph({ container: root.querySelector('[data-planner-scene]'), data,
    onInspect: id => onAction({ type: 'inspect', id }) });
  function update(patch = {}) {
    if (destroyed) return;
    state = normalizePlannerState({ ...state, ...patch }, data.people);
    snapshot = recommendGuests({ people: data.people, relation, state });
    report = buildPlannerReport({ state, snapshot, people: data.people });
    view.render({ state, snapshot, report });
    scene.update(layoutPlanner(snapshot, state.mustIds), snapshot, state);
    return snapshot;
  }
  function onAction(action) {
    if (action.type === 'set-type') update({ type: action.value });
    if (action.type === 'set-tolerance') update({ tolerance: Number(action.value) });
    if (action.type === 'toggle-must') update({ mustIds: state.mustIds.includes(action.id)
      ? state.mustIds.filter(id => id !== action.id) : [...state.mustIds, action.id] });
    if (action.type === 'remove-must') update({ mustIds: state.mustIds.filter(id => id !== action.id) });
    if (action.type === 'add-must' && !state.mustIds.includes(action.id)) update({ mustIds: [...state.mustIds, action.id] });
    if (action.type === 'inspect') update({ inspectedId: action.id });
  }
  const instance = { update, destroy() {
    destroyed = true;
    view.destroy();
    scene.destroy();
    instances.delete(root);
  } };
  instances.set(root, instance);
  update();
  return instance;
}

window.PartyPlanner = { mount };
