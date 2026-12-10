export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

export function createConflictView(root) {
  root.querySelector('.conflict-main').innerHTML = `
    <header class="conflict-heading"><div><h1>Конфликт</h1><p>Кто за кого впишется</p></div><button type="button" data-conflict-reset>Сбросить</button></header>
    <div class="conflict-toolbar"><label>Найти человека<input type="search" data-conflict-person-search autocomplete="off" placeholder="Имя участника"></label><div data-conflict-person-results></div></div>
    <div class="conflict-stage" data-conflict-map>
      <div class="conflict-canvas" data-conflict-canvas></div>
      <div class="conflict-overlay" data-conflict-overlay></div>
      <div class="conflict-map-controls"><button type="button" data-conflict-zoom="in" aria-label="Приблизить карту">+</button><button type="button" data-conflict-zoom="out" aria-label="Отдалить карту">−</button><button type="button" data-conflict-fit>Вся карта</button></div>
    </div>
    <div class="conflict-legend"><span>Сплошной круг — участник</span><span>Пунктир — кандидат</span><span>Цвет — склонность к стороне</span></div>
    <div class="conflict-rosters" data-conflict-rosters><section><h2>Сторона А</h2></section><section><h2>Сторона Б</h2></section></div>
    <p class="conflict-status" data-conflict-status role="status" aria-live="polite"></p>`;
  root.querySelector('.conflict-controls').innerHTML = `
    <h2>Перки</h2><label class="conflict-perk-search">Найти перк<input type="search" data-conflict-perk-search placeholder="Название перка" autocomplete="off"></label>
    <p class="conflict-help">Перетащите человека в облако стороны, а перк — в её позицию.</p>
    <div class="conflict-perk-list" data-conflict-perks></div>
    <section class="conflict-detail" data-conflict-detail aria-label="Выбранный человек"></section>`;
  return { root };
}

export function renderPerks(root, data, state, query = '') {
  const perks = root.querySelector('[data-conflict-perks]');
  const needle = query.trim().toLocaleLowerCase('ru');
  const matching = data.traits.filter(trait => trait.label.toLocaleLowerCase('ru').includes(needle));
  perks.innerHTML = matching.map(trait => {
    const assigned = ['a', 'b'].filter(side => state.sides[side].positionTraitId === trait.id);
    return `<div class="conflict-perk" data-conflict-trait="${escapeHtml(trait.id)}">
      <span class="conflict-trait-icon" data-conflict-icon="${escapeHtml(trait.id)}"></span>
      <button type="button" data-conflict-select-trait="${escapeHtml(trait.id)}">${escapeHtml(trait.label)}</button>
      <span class="conflict-perk-assigned">${assigned.map(side => side === 'a' ? 'А' : 'Б').join(' · ')}</span>
      <span class="conflict-drag-grip" aria-hidden="true">⠿</span>
    </div>`;
  }).join('') || '<p class="conflict-help">Ничего не найдено.</p>';
  if (window.TraitIcons) perks.querySelectorAll('[data-conflict-icon]').forEach(slot => {
    slot.replaceChildren(window.TraitIcons.create(slot.dataset.conflictIcon));
  });
}
