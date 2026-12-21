import { recommendConflictPerks } from './conflict-recommendations.mjs';
import { isEmptyConflict } from './conflict-layout.mjs';
import { createConflictView, renderPerks, renderRosters, renderPositionActions, renderPeopleSearch, renderPersonDetail, renderRecommendations } from './conflict-view.mjs';
import { createConflictState, setPosition, removePosition, assignPerson, removePerson, buildConflictSnapshot } from './conflict-model.mjs';
import { describeConflictCandidate } from './conflict-report.mjs';
import { createConflictGraph } from './conflict-graph.mjs';

const instances = new WeakMap();
let active = null;

function mount({ root, data, relation }) {
  if (instances.has(root)) return instances.get(root);
  createConflictView(root);
  let state = createConflictState();
  let selectedTrait = null;
  let personTarget = null;
  let snapshot = null;
  let recommendationKey = null;
  let graph = null;
  let traitDrag = null;
  let suppressClickUntil = 0;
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
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const focusAttribute = focused?.getAttributeNames().find(name => name.startsWith('data-conflict-'));
    const focusValue = focusAttribute ? focused.getAttribute(focusAttribute) : null;
    snapshot = buildConflictSnapshot(data, state, relation);
    state = snapshot.state;
    const nextRecommendationKey = JSON.stringify(state.sides);
    if (nextRecommendationKey !== recommendationKey) {
      recommendationKey = nextRecommendationKey;
      renderRecommendations(root, recommendConflictPerks(snapshot, data), !isEmptyConflict(snapshot));
    }
    searchPerks();
    renderRosters(root, data, state);
    renderPersonDetail(root, data, state, describeConflictCandidate(snapshot.inspected, data));
    searchPeople();
    graph.update(snapshot);
    if (focusAttribute && focused && !focused.isConnected) {
      const replacement = root.querySelector(`[${focusAttribute}="${CSS.escape(focusValue)}"]`);
      const fallback = root.querySelector('[data-conflict-detail] button:not(:disabled)') || peopleSearch;
      (replacement && !replacement.disabled ? replacement : fallback).focus({ preventScroll: true });
    }
  }
  function onClick(event) {
    if (Date.now() < suppressClickUntil) return;
    if (event.target.closest('[data-conflict-reset]')) {
      cancelDrags();
      state = createConflictState();
      selectedTrait = null;
      personTarget = null;
      peopleSearch.placeholder = 'Имя участника';
      search.value = '';
      peopleSearch.value = '';
      renderPositionActions(root, null);
      update();
      graph.fit();
      root.querySelector('[data-conflict-status]').textContent = 'Конфликт сброшен.';
      return;
    }
    const add = event.target.closest('[data-conflict-add-side]');
    if (add) {
      personTarget = add.dataset.conflictAddSide;
      peopleSearch.placeholder = 'Добавить к ' + (personTarget === 'a' ? 'А' : 'Б') + ' по имени';
      peopleSearch.focus();
    }
    const perk = event.target.closest('[data-conflict-recommend-trait]');
    if (perk) {
      state = setPosition(state, perk.dataset.conflictRecommendSide, perk.dataset.conflictRecommendTrait);
      update();
      return;
    }
    const personButton = event.target.closest('[data-conflict-person]');
    if (personButton) {
      const id = personButton.dataset.conflictPerson;
      state = { ...state, inspectedId: id };
      if (personTarget && personButton.closest('[data-conflict-person-results]')) {
        state = assignPerson(state, id, personTarget);
      }
      personTarget = null;
      peopleSearch.placeholder = 'Имя участника';
      peopleSearch.value = '';
      update();
    }
    const personSide = event.target.closest('[data-conflict-assign]');
    if (personSide && state.inspectedId) { state = assignPerson(state, state.inspectedId, personSide.dataset.conflictAssign); update(); }
    if (event.target.closest('[data-conflict-remove]') && state.inspectedId) { state = removePerson(state, state.inspectedId); update(); }
    if (event.target.closest('[data-conflict-close-person]')) { state = { ...state, inspectedId: null }; update(); }
    const select = event.target.closest('[data-conflict-select-trait]');
    if (select) {
      selectedTrait = data.traits.find(trait => trait.id === select.dataset.conflictSelectTrait);
      renderPositionActions(root, selectedTrait);
      if (event.detail === 0) root.querySelector('[data-conflict-position-side]')?.focus();
    }
    const assign = event.target.closest('[data-conflict-position-side]');
    if (assign && selectedTrait) {
      state = setPosition(state, assign.dataset.conflictPositionSide, selectedTrait.id);
      update();
    }
    const clear = event.target.closest('[data-conflict-clear-position]');
    if (clear) { state = removePosition(state, clear.dataset.conflictClearPosition, clear.dataset.conflictRemoveTrait); update(); }
  }
  function finishTraitDrag() {
    if (!traitDrag) return;
    traitDrag.ghost?.remove();
    if (root.hasPointerCapture(traitDrag.pointerId)) root.releasePointerCapture(traitDrag.pointerId);
    traitDrag = null;
    graph.highlightSide(null);
    root.classList.remove('conflict-dragging');
  }
  function onPointerDown(event) {
    const row = event.target.closest('[data-conflict-trait]');
    if (!row || traitDrag || (event.pointerType === 'mouse' && event.button !== 0)) return;
    traitDrag = { pointerId: event.pointerId, traitId: row.dataset.conflictTrait, x: event.clientX, y: event.clientY, active: false, target: null, ghost: null };
  }
  function onPointerMove(event) {
    if (!traitDrag || traitDrag.pointerId !== event.pointerId) return;
    if (!traitDrag.active) {
      if (Math.hypot(event.clientX - traitDrag.x, event.clientY - traitDrag.y) < 8) return;
      traitDrag.active = true;
      root.setPointerCapture(event.pointerId);
      const ghost = document.createElement('div');
      ghost.className = 'conflict-trait-ghost';
      ghost.textContent = data.traits.find(trait => trait.id === traitDrag.traitId)?.label || '';
      document.body.append(ghost);
      traitDrag.ghost = ghost;
      root.classList.add('conflict-dragging');
    }
    event.preventDefault();
    traitDrag.ghost.style.left = event.clientX + 14 + 'px';
    traitDrag.ghost.style.top = event.clientY + 14 + 'px';
    traitDrag.target = graph.traitDropTarget(event.clientX, event.clientY);
    graph.highlightSide(traitDrag.target);
  }
  function onPointerUp(event) {
    if (!traitDrag || event.pointerId !== traitDrag.pointerId) return;
    const { active: moved, traitId } = traitDrag;
    const target = moved ? graph.traitDropTarget(event.clientX, event.clientY) : null;
    finishTraitDrag();
    if (!moved) return;
    suppressClickUntil = Date.now() + 250;
    if (target) {
      state = setPosition(state, target, traitId);
      update();
      root.querySelector('[data-conflict-status]').textContent = `Позиция стороны ${target === 'a' ? 'А' : 'Б'} обновлена.`;
    }
  }
  root.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUp);
  function cancelDrags() {
    if (traitDrag?.active) suppressClickUntil = Date.now() + 250;
    finishTraitDrag();
    graph.cancelDrag();
  }
  function onKeyDown(event) { if (event.key === 'Escape') cancelDrags(); }
  window.addEventListener('pointercancel', cancelDrags);
  window.addEventListener('blur', cancelDrags);
  window.addEventListener('keydown', onKeyDown);
  const visibilityObserver = new MutationObserver(() => { if (root.hidden) cancelDrags(); });
  visibilityObserver.observe(root, { attributes: true, attributeFilter: ['hidden'] });
  root.addEventListener('click', onClick);
  update();
  const instance = {
    fit() { graph.reveal(); },
    destroy() {
      cancelDrags();
      visibilityObserver.disconnect();
      window.removeEventListener('pointercancel', cancelDrags);
      window.removeEventListener('blur', cancelDrags);
      window.removeEventListener('keydown', onKeyDown);
      root.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      graph.destroy();
      root.removeEventListener('click', onClick);
      peopleSearch.removeEventListener('input', searchPeople);
      search.removeEventListener('input', searchPerks);
      instances.delete(root);
      if (active === instance) active = null;
    }
  };
  instances.set(root, instance);
  active = instance;
  return instance;
}

window.Conflict = { mount, fit() { active?.fit(); }, destroy() { active?.destroy(); } };
