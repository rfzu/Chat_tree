import { createConflictView } from './conflict-view.js';

const instances = new WeakMap();
let active = null;

function mount({ root, data, relation }) {
  if (instances.has(root)) return instances.get(root);
  createConflictView(root);
  const instance = {
    fit() {},
    destroy() { instances.delete(root); if (active === instance) active = null; }
  };
  instances.set(root, instance);
  active = instance;
  return instance;
}

window.Conflict = { mount, fit() { active?.fit(); }, destroy() { active?.destroy(); } };
