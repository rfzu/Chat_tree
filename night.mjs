import { createNight } from './night-model.mjs?v=20261216-roster';
import { makeGraph } from './night-graph.mjs?v=20261216-roster';

function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function action(className, text, onClick) {
  const button = el('button', className, text);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

function portrait(hero) {
  const monogram = hero.person.name.normalize('NFKC').split(/\s+/).slice(0, 2).map(word => word[0]).join('');
  const frame = el('span', 'night-portrait', monogram.toUpperCase());
  frame.setAttribute('aria-hidden', 'true');
  if (hero.person.photo) {
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    img.addEventListener('error', () => img.remove());
    img.src = hero.person.photo;
    frame.append(img);
  }
  return frame;
}

const normalize = s => s.normalize('NFKC').toLowerCase().replaceAll('ё', 'е');
const signed = n => n > 0 ? '+' + n : String(n).replace('-', '−');

export function mount({ root, data, relation }) {
  const { sides, heroes } = createNight(data, relation);
  const find = selector => root.querySelector(selector);
  const stage = find('.night-duel');
  const picker = find('.night-picker');
  const input = find('input');
  const results = find('.night-search-results');
  const card = find('dialog');
  const reader = find('.night-reader');
  const close = find('.night-close');

  function pickSide(side) {
    root.dataset.side = side;
    for (const button of picker.children) button.setAttribute('aria-pressed', button.dataset.camp === side);
  }

  function portraitButton(hero, className, label) {
    const button = action(className, '', () => openCard(hero));
    button.dataset.nightId = hero.id;
    button.dataset.camp = hero.side;
    button.setAttribute('aria-label', hero.person.name + ', ' + hero.group);
    button.title = hero.person.name + ' · ' + hero.group;
    button.append(portrait(hero), el('span', 'night-label', label));
    return button;
  }

  for (const side of sides) {
    const pick = action('', side.name + ' ', () => pickSide(side.id));
    pick.append(el('span', '', side.roster.length));
    pick.dataset.camp = side.id;
    picker.append(pick);

    const panel = el('section', 'night-camp');
    panel.dataset.camp = side.id;
    panel.setAttribute('aria-label', side.name);
    const heading = el('h2', '', side.name);
    heading.append(el('span', '', side.roster.length));
    const { graph, selectGroup } = makeGraph(side, portraitButton);
    const filter = el('div', 'night-groups');
    filter.setAttribute('role', 'group');
    filter.setAttribute('aria-label', side.title);
    const info = el('div', 'night-group-info');
    info.id = 'night-info-' + side.id;
    info.setAttribute('aria-live', 'polite');
    info.setAttribute('aria-atomic', 'true');
    const list = el('div', 'night-roster');
    for (const group of side.groups) {
      const members = side.roster.filter(h => h.group === group.name);
      const toggle = action('', group.name, () => {
        const on = toggle.getAttribute('aria-pressed') !== 'true';
        for (const other of filter.children) other.setAttribute('aria-pressed', on && other === toggle);
        selectGroup(on ? group.name : '');
        info.replaceChildren();
        if (on) {
          info.append(el('h3', '', group.name), el('p', '', group.description));
          info.scrollIntoView({ block: 'nearest', behavior: 'instant' });
        }
      });
      toggle.setAttribute('aria-controls', info.id);
      toggle.setAttribute('aria-pressed', 'false');
      toggle.append(el('span', '', members.length));
      filter.append(toggle);
      const section = el('section', 'night-family');
      section.append(el('h3', '', group.name), el('p', 'night-summary', group.summary || group.description));
      for (const hero of members) {
        const row = portraitButton(hero, 'night-row', hero.person.name);
        row.lastChild.append(el('small', '', hero.title));
        section.append(row);
      }
      list.append(section);
    }
    panel.append(heading, graph, filter, info, list);
    stage.append(panel);
  }
  pickSide(sides[0].id);
  // Между независимыми кругами нет рёбер. Сильнейшие из этих пар
  // остаются доступны даже без выбора конкретного героя.
  const bridges = el('section', 'night-bridges');
  for (const hero of sides[0].roster) {
    for (const link of hero.links) {
      const other = heroes.get(link.id);
      if (link.type !== 'peak' || other.side === hero.side) continue;
      const pair = el('div', 'night-pair');
      pair.append(portraitButton(hero, 'night-end', hero.label), el('span', '', '↔ +5'),
        portraitButton(other, 'night-end', other.label));
      bridges.append(pair);
    }
  }
  if (bridges.childElementCount) {
    bridges.prepend(el('h3', '', 'Связи между мирами'));
    stage.after(bridges);
  }
  for (const view of root.querySelectorAll('[data-night-view]')) {
    view.addEventListener('click', () => {
      root.classList.toggle('is-list', view.dataset.nightView === 'list');
      for (const button of root.querySelectorAll('[data-night-view]')) button.setAttribute('aria-pressed', button === view);
    });
  }

  if (new URLSearchParams(location.search).get('night') === 'list') {
    root.querySelector('[data-night-view="list"]').click();
  }

  function hideSearch() {
    results.hidden = true;
    input.setAttribute('aria-expanded', 'false');
  }

  function search() {
    const query = normalize(input.value.trim());
    if (!query) return hideSearch();
    results.replaceChildren();
    for (const hero of heroes.values()) {
      if (![hero.person.name, hero.label, ...(hero.person.aliases || [])].some(s => normalize(s).includes(query))) continue;
      const row = portraitButton(hero, 'night-row', hero.person.name);
      row.lastChild.append(el('small', '', hero.group));
      results.append(row);
    }
    if (!results.childElementCount) results.append(el('p', '', 'Герой не найден'));
    results.hidden = false;
    results.scrollTop = 0;
    input.setAttribute('aria-expanded', 'true');
  }
  results.id = 'night-matches';
  input.setAttribute('aria-controls', results.id);
  input.addEventListener('input', search);
  input.addEventListener('focus', search);
  input.addEventListener('click', search);
  root.addEventListener('keydown', e => {
    if (results.hidden) return;
    if (e.key === 'Escape') { input.focus(); hideSearch(); }
    if (e.key === 'Enter' && e.target === input) {
      e.preventDefault();
      results.querySelector('button')?.click();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (e.target === input) results.querySelector('button')?.focus();
      else if (e.key === 'ArrowUp') (e.target.previousElementSibling || input).focus();
      else e.target.nextElementSibling?.focus();
    }
  });
  document.addEventListener('pointerdown', e => {
    if (e.target !== input && !results.contains(e.target)) hideSearch();
  });
  root.addEventListener('focusout', e => {
    if (e.relatedTarget && !results.contains(e.relatedTarget) && e.relatedTarget !== input) hideSearch();
  });

  function openCard(hero) {
    if (!results.hidden) {
      input.value = '';
      input.focus({ preventScroll: true });
      hideSearch();
    }
    const side = sides.find(s => s.id === hero.side);
    card.dataset.camp = hero.side;
    const header = el('header', 'night-profile');
    const text = el('div', '');
    const name = el('h2', '', hero.person.name);
    name.id = 'night-person-name';
    text.append(el('span', '', side.name + ' · ' + hero.group), name, el('em', '', hero.title));
    header.append(portrait(hero), text);
    reader.replaceChildren(header, el('p', 'night-gift', side.gift + ' · ' + hero.gift));
    if (hero.tentative) reader.append(el('p', 'night-note', 'Условная роль — мало данных о герое'));
    reader.append(el('p', 'night-story', hero.story));
    const trial = el('div', 'night-trial');
    trial.append(el('strong', '', side.trial), document.createTextNode(hero.trial));
    reader.append(trial);
    if (hero.links.length) {
      reader.append(el('p', 'night-directions', '→ от героя · ← к герою · оценки с учётом перков'));
      for (const target of [side, sides.find(s => s !== side)]) {
        const links = hero.links.filter(l => heroes.get(l.id).side === target.id);
        if (!links.length) continue;
        const heading = el('h3', '', target.name);
        heading.append(el('small', '', ' ' + links.length));
        reader.append(heading);
        for (const link of links) {
          const other = heroes.get(link.id);
          const row = portraitButton(other, 'night-row is-' + link.type, other.person.name);
          const scores = '→ ' + signed(link.out.level) + '   ← ' + signed(link.back.level);
          row.append(el('span', 'night-score', scores));
          row.setAttribute('aria-label', other.person.name + ', от героя ' + link.out.level + ', к герою ' + link.back.level);
          reader.append(row);
          if (link.type === 'peak' || link.type === 'strong') {
            const reasons = document.createElement('details');
            reasons.append(el('summary', '', 'Из чего сложилась связь'));
            for (const [arrow, value] of [['→', link.out], ['←', link.back]]) {
              const parts = value.parts.map(p => p.reason + ' ' + signed(p.score));
              reasons.append(el('p', '', arrow + ' ' + parts.join(' · ')));
            }
            reader.append(reasons);
          }
        }
      }
    } else {
      reader.append(el('p', 'night-directions', 'Пока нет отдельных записей или сильных связей.'));
    }
    if (!card.open) card.showModal();
    close.focus({ preventScroll: true });
    card.scrollTop = 0;
  }
  close.addEventListener('click', () => card.close());
  card.addEventListener('click', e => {
    if (e.target !== card) return;
    const rect = card.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) card.close();
  });
  window.addEventListener('hashchange', () => {
    if (root.hidden) { hideSearch(); card.close(); }
  });
}
