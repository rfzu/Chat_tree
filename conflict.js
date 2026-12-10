import { createConflictView, renderPerks } from './conflict-view.js';
import { createConflictState } from './conflict-model.mjs';

const instances = new WeakMap();
let active = null;

function mount({ root, data, relation }) {
  if (instances.has(root)) return instances.get(root);
  createConflictView(root);
  let state = createConflictState();
  const search = root.querySelector('[data-conflict-perk-search]');
  function searchPerks() { renderPerks(root, data, state, search.value); }
  search.addEventListener('input', searchPerks);
  searchPerks();
  const instance = {
    fit() {},
    destroy() { search.removeEventListener('input', searchPerks); instances.delete(root); if (active === instance) active = null; }
  };
  instances.set(root, instance);
  active = instance;
  return instance;
}

window.Conflict = { mount, fit() { active?.fit(); }, destroy() { active?.destroy(); } };
