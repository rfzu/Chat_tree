import { createConflictView, renderPerks, renderRosters, renderPositionActions, renderPeopleSearch, renderPersonDetail } from './conflict-view.js';
import { createConflictState, setPosition, assignPerson, removePerson, buildConflictSnapshot } from './conflict-model.mjs';
import { describeConflictCandidate } from './conflict-report.mjs';
import { createConflictGraph } from './conflict-graph.js';

const instances = new WeakMap();
let active = null;

function mount({ root, data, relation }) {
  if (instances.has(root)) return instances.get(root);
  createConflictView(root);
  let state = createConflictState();
  let selectedTrait = null;
  let snapshot = null;
  let graph = null;
  function selectPerson(id) { state = { ...state, inspectedId: id }; update(); }
  function assign(id, side) {
    if (!data.people.some(person => person.id === id)) return;
    state = assignPerson(state, id, side);
    update();
    root.querySelector('[data-conflict-status]').textContent = `Участник добавлен на сторону ${side === 'a' ? 'А' : 'Б'}.`;
  }
  function remove(id) {
    state = removePerson(state, id);
    update();
    root.querySelector('[data-conflict-status]').textContent = 'Участник возвращён в кандидаты.';
  }
  graph = createConflictGraph({ container: root.querySelector('[data-conflict-canvas]'), overlay: root.querySelector('[data-conflict-overlay]'), data, relation, onSelect: selectPerson, onAssign: assign, onRemove: remove });
  const search = root.querySelector('[data-conflict-perk-search]');
  const peopleSearch = root.querySelector('[data-conflict-person-search]');
  function searchPeople() { renderPeopleSearch(root, data, state, peopleSearch.value); }
  peopleSearch.addEventListener('input', searchPeople);
  function searchPerks() { renderPerks(root, data, state, search.value); }
  search.addEventListener('input', searchPerks);
  searchPerks();
  function update() {
    snapshot = buildConflictSnapshot(data, state, relation);
    state = snapshot.state;
    searchPerks();
    renderRosters(root, data, state);
    renderPersonDetail(root, data, state, describeConflictCandidate(snapshot.inspected, data));
    searchPeople();
    graph.update(snapshot);
  }
  function onClick(event) {
    if (event.target.closest('[data-conflict-fit]')) graph.fit();
    const zoom = event.target.closest('[data-conflict-zoom]');
    if (zoom) graph.zoom(zoom.dataset.conflictZoom === 'in' ? 1.3 : 1 / 1.3);
    const personButton = event.target.closest('[data-conflict-person]');
    if (personButton) { state = { ...state, inspectedId: personButton.dataset.conflictPerson }; peopleSearch.value = ''; update(); }
    const personSide = event.target.closest('[data-conflict-assign]');
    if (personSide && state.inspectedId) { state = assignPerson(state, state.inspectedId, personSide.dataset.conflictAssign); update(); }
    if (event.target.closest('[data-conflict-remove]') && state.inspectedId) { state = removePerson(state, state.inspectedId); update(); }
    if (event.target.closest('[data-conflict-close-person]')) { state = { ...state, inspectedId: null }; update(); }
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
    fit() { graph.fit(); },
    destroy() { graph.destroy(); root.removeEventListener('click', onClick); peopleSearch.removeEventListener('input', searchPeople); search.removeEventListener('input', searchPerks); instances.delete(root); if (active === instance) active = null; }
  };
  instances.set(root, instance);
  active = instance;
  return instance;
}

window.Conflict = { mount, fit() { active?.fit(); }, destroy() { active?.destroy(); } };
