export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

export function createConflictView(root) {
  root.querySelector('.conflict-main').innerHTML = `
    <header class="conflict-heading"><div><h1>Конфликт</h1><p>Кто за кого впишется</p></div><button type="button" data-conflict-reset>Сбросить</button></header>
    <div class="conflict-rosters" data-conflict-rosters><section><h2>Сторона А</h2></section><section><h2>Сторона Б</h2></section></div>
    <div class="conflict-toolbar"><label>Найти человека<input type="search" data-conflict-person-search autocomplete="off" placeholder="Имя участника"></label><div data-conflict-person-results></div></div>
    <div class="conflict-stage" data-conflict-map>
      <div class="conflict-canvas" data-conflict-canvas></div>
      <div class="conflict-overlay" data-conflict-overlay></div>
      <div class="conflict-return" data-conflict-return hidden>Перетащите вниз, чтобы убрать со стороны</div>
    </div>
    <div class="conflict-recommendations" data-conflict-recommendations hidden></div>
    <div class="conflict-legend"><span>В облаках — участники, ниже — кандидаты</span></div>
    <p class="conflict-status" data-conflict-status role="status" aria-live="polite"></p>`;
  root.querySelector('.conflict-controls').innerHTML = `
    <h2>Перки</h2><label class="conflict-perk-search">Найти перк<input type="search" data-conflict-perk-search placeholder="Название перка" autocomplete="off"></label>
    <p class="conflict-help">Перетащите перк в нужное облако.</p>
    <div data-conflict-position-actions></div><div class="conflict-perk-list" data-conflict-perks></div>
    <section class="conflict-detail" data-conflict-detail aria-label="Выбранный человек"></section>`;
  return { root };
}

export function renderRosters(root, data, state) {
  root.querySelector('[data-conflict-rosters]').innerHTML = ['a', 'b'].map(side => {
    const roster = state.sides[side];
    const positions = data.traits.filter(trait => roster.positionTraitIds.includes(trait.id));
    return `<section class="conflict-roster conflict-side-${side}"><h2>${side === 'a' ? 'А' : 'Б'} · ${roster.personIds.length}</h2><button type="button" data-conflict-add-side="${side}">Добавить человека</button>
      <div class="conflict-position-label">${positions.map(trait => `<span class="conflict-position-chip">${escapeHtml(trait.label)}<button type="button" data-conflict-clear-position="${side}" data-conflict-remove-trait="${escapeHtml(trait.id)}" aria-label="Убрать перк ${escapeHtml(trait.label)}">×</button></span>`).join('')}</div>
      <div class="conflict-roster-people">${roster.personIds.map(id => `<button type="button" data-conflict-person="${escapeHtml(id)}">${escapeHtml(data.people.find(person => person.id === id)?.name)}</button>`).join('') || '<span class="conflict-help">Добавьте участников через поиск или карту</span>'}</div></section>`;
  }).join('');
}

export function renderPositionActions(root, trait) {
  root.querySelector('[data-conflict-position-actions]').innerHTML = trait
    ? `<div class="conflict-position-actions"><b>${escapeHtml(trait.label)}</b><div><button type="button" data-conflict-position-side="a">Позиция А</button><button type="button" data-conflict-position-side="b">Позиция Б</button></div></div>` : '';
}

export function renderPeopleSearch(root, data, state, query) {
  const needle = query.trim().toLocaleLowerCase('ru');
  const people = needle ? data.people.filter(person => person.name.toLocaleLowerCase('ru').includes(needle)) : [];
  root.querySelector('[data-conflict-person-results]').innerHTML = people.map(person => {
    const side = ['a', 'b'].find(key => state.sides[key].personIds.includes(person.id));
    return `<button type="button" data-conflict-person="${escapeHtml(person.id)}">${escapeHtml(person.name)}${side ? ` · ${side === 'a' ? 'А' : 'Б'}` : ''}</button>`;
  }).join('') || (needle ? '<span class="conflict-help">Никого не найдено</span>' : '');
}

export function renderPersonDetail(root, data, state, report = null) {
  const person = data.people.find(item => item.id === state.inspectedId);
  const node = root.querySelector('[data-conflict-detail]');
  if (!person) { node.innerHTML = '<p class="conflict-help">Выберите человека на карте или найдите по имени.</p>'; return; }
  const side = ['a', 'b'].find(key => state.sides[key].personIds.includes(person.id));
  node.innerHTML = `<header class="conflict-detail-heading"><h3>${escapeHtml(person.name)}</h3><button type="button" data-conflict-close-person aria-label="Закрыть карточку">×</button></header>
    <p class="conflict-detail-label">${side ? `Уже на стороне ${side === 'a' ? 'А' : 'Б'}` : escapeHtml(report?.label || 'Кандидат')}</p>
    ${report ? `<ul>${report.lines.map(line => `<li>${escapeHtml(line)}</li>`).join('')}</ul>${side ? '' : `<p class="conflict-help">${escapeHtml(report.conclusion)}</p>`}` : ''}
    <div class="conflict-person-actions"><button type="button" data-conflict-assign="a" ${side === 'a' ? 'disabled' : ''}>${side ? 'Перенести' : 'Добавить'} к А</button><button type="button" data-conflict-assign="b" ${side === 'b' ? 'disabled' : ''}>${side ? 'Перенести' : 'Добавить'} к Б</button>${side ? '<button type="button" data-conflict-remove>Исключить из конфликта</button>' : ''}</div>`;
}

export function renderPerks(root, data, state, query = '') {
  const perks = root.querySelector('[data-conflict-perks]');
  const needle = query.trim().toLocaleLowerCase('ru');
  const matching = data.traits.filter(trait => trait.label.toLocaleLowerCase('ru').includes(needle) || (trait.id === 'fem' && 'феминизм'.includes(needle)));
  perks.innerHTML = matching.map(trait => {
    const assigned = ['a', 'b'].filter(side => state.sides[side].positionTraitIds.includes(trait.id));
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

export function renderRecommendations(root, recommendations, ready) {
  const panel = root.querySelector('[data-conflict-recommendations]');
  panel.hidden = !ready;
  if (!ready) { panel.replaceChildren(); return; }
  panel.innerHTML = ['a', 'b'].map(side => {
    const label = side === 'a' ? 'А' : 'Б';
    return `<section class="conflict-side-${side}"><h2>Перки для ${label}</h2>
      <div class="conflict-recommendation-list">${recommendations[side].map(({ trait, own, opposing, gain }) =>
        `<button type="button" data-conflict-recommend-side="${side}" data-conflict-recommend-trait="${escapeHtml(trait.id)}" title="Свои кандидаты: ${own}; кандидаты другой стороны: ${opposing}"><span>${escapeHtml(trait.label)}</span><strong>+${gain} к перевесу</strong></button>`
      ).join('') || '<span>Нет перка, который улучшит перевес</span>'}</div></section>`;
  }).join('');
}
