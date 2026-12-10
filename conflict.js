import { createConflictView, renderPerks, renderRosters, renderPositionActions } from './conflict-view.js';
import { createConflictState, setPosition } from './conflict-model.mjs';

const instances = new WeakMap();
let active = null;

function mount({ root, data, relation }) {
  if (instances.has(root)) return instances.get(root);
  createConflictView(root);
  let state = createConflictState();
  let selectedTrait = null;
  const search = root.querySelector('[data-conflict-perk-search]');
  function searchPerks() { renderPerks(root, data, state, search.value); }
  search.addEventListener('input', searchPerks);
  searchPerks();
  function update() {
    searchPerks();
    renderRosters(root, data, state);
  }
  function onClick(event) {
    const select = event.target.closest('[data-conflict-select-trait]');
    if (select) {
      selectedTrait = data.traits.find(trait => trait.id === select.dataset.conflictSelectTrait);
      renderPositionActions(root, selectedTrait);
    }
    const assign = event.target.closest('[data-conflict-position-side]');
    if (assign && selectedTrait) {
      state = setPosition(state, assign.dataset.conflictPositionSide, selectedTrait.id);
      update();
    }
    const clear = event.target.closest('[data-conflict-clear-position]');
    if (clear) { state = setPosition(state, clear.dataset.conflictClearPosition, null); update(); }
  }
  root.addEventListener('click', onClick);
  update();
  const instance = {
    fit() {},
    destroy() { root.removeEventListener('click', onClick); search.removeEventListener('input', searchPerks); instances.delete(root); if (active === instance) active = null; }
  };
  instances.set(root, instance);
  active = instance;
  return instance;
}

window.Conflict = { mount, fit() { active?.fit(); }, destroy() { active?.destroy(); } };
