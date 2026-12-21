const peopleNav = document.getElementById('character-people');
const searchInput = document.getElementById('character-search');
const menuToggle = document.querySelector('.character-menu-toggle');
const mobileMenu = matchMedia("(max-width:800px)");
const menu = document.getElementById("character-menu");
const menuBackdrop = document.querySelector('.character-menu-backdrop');
const profileNode = document.getElementById('character-profile');
const contentNode = document.querySelector('.character-content');
let people = [];
let catalog = null;
let currentId = '';
let request;

function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

async function readJson(url, signal) {
  const response = await fetch(url, { signal, cache: 'no-cache' });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

const vectorDescriptions = {
  'айтишный': 'точность, внимание к деталям и опора на накопленный опыт.',
  'говорительный': 'умение увлечь компанию рассказом, шуткой или меткой репликой.',
  'кожный': 'расчёт времени, денег и усилий, интерес к правилам и выгоде.',
  'зрительный': 'чуткость к настроению, яркие образы и эмоциональные связи.',
  'звуковой': 'поиск смысла, интерес к абстрактным идеям и внутреннему миру.',
  'мышечный': 'практическое действие, привычный ритм и работа сообща.',
  'обонятельный': 'внимание к скрытым мотивам, рискам и возможным последствиям.',
  'уретральный': 'инициатива, готовность вести за собой и делиться с группой.'
};

function renderSvp({ vectors, text, basis }) {
  const section = element('section', '', 'character-svp');
  section.append(element('h2', 'СВП типаж'));
  if (!vectors.length) {
    section.append(element('p', text, 'character-muted'));
    return section;
  }
  const tags = element('div', '', 'character-chips');
  for (const vector of vectors) tags.append(element('span', vector));
  section.append(tags);
  if (basis === 'quotes' || basis === 'brief') {
    section.append(element('p', basis === 'quotes'
      ? 'Набросок по цитатам из карточки'
      : 'Набросок по нескольким репликам', 'character-muted'));
  }
  section.append(element('p', text, 'character-style-text'));

  const help = element('details');
  help.append(element('summary', 'Как читать типаж'));
  help.append(element('p', 'Это игровая интерпретация речи по мотивам системно-векторной психологии. Первым указан самый заметный в переписке вектор.', 'character-muted'));
  for (const vector of vectors) {
    const line = element('p');
    line.append(element('strong', vector), ' — ', vectorDescriptions[vector]);
    help.append(line);
  }
  section.append(help);
  return section;
}

function renderCharacter(person, data, profile) {
  document.title = person.name + ' · Słowiańy';
  const traits = (person.traits || []).map(id => data.traits.find(trait => trait.id === id)).filter(Boolean);
  const events = (person.events || []).map(id => data.events.find(event => event.id === id)).filter(Boolean);
  const portrait = element('div', '', 'character-portrait');
  const initials = person.name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('');
  portrait.append(element('span', initials));
  if (person.photo && person.photo !== 'none') {
    const img = element('img');
    img.alt = person.name;
    img.addEventListener('error', () => img.remove());
    img.src = person.photo;
    portrait.append(img);
  }
  const intro = element('div', '', 'character-intro');
  intro.append(element('h1', person.name));
  if (person.aliases?.length) intro.append(element('p', person.aliases.join(' · '), 'character-muted'));
  const chips = element('div', '', 'character-chips');
  for (const trait of traits.slice(0, 6)) chips.append(element('span', trait.label));
  if (chips.childElementCount) intro.append(chips);
  const hero = element('div', '', 'character-hero');
  hero.append(portrait, intro);

  const description = element('section', '', 'character-description');
  description.append(element('h2', 'О персонаже'));
  description.append(element('p', profile?.verdict || 'Описание пока не добавлено.', 'character-verdict'));
  if (profile?.svp) description.append(renderSvp(profile.svp));
  if (profile?.portrait) {
    description.append(element('h2', 'Портрет'));
    if (profile.portrait.label) description.append(element('p', profile.portrait.label, 'character-style-label'));
    for (const paragraph of profile.portrait.paragraphs || []) {
      description.append(element('p', paragraph, 'character-style-text'));
    }
  } else if (profile?.style) {
    description.append(element('h2', 'Стиль общения'));
    description.append(element('p', profile.style.label, 'character-style-label'));
    if (profile.style.text) description.append(element('p', profile.style.text, 'character-style-text'));
  }
  if (profile?.chat?.topics?.length) {
    description.append(element('h2', 'Темы'));
    const tags = element('div', '', 'character-chips');
    for (const topic of profile.chat.topics) tags.append(element('span', topic));
    description.append(tags);
  }

  const details = element('section', '', 'character-details');
  details.append(element('h2', 'Особенности'));
  if (profile?.catalogSummary) details.append(element('p', profile.catalogSummary, 'character-muted'));
  if (!traits.length) details.append(element('p', 'Особенности пока не добавлены.', 'character-muted'));
  for (const trait of traits) {
    const row = element('div', '', 'character-trait');
    row.append(window.TraitIcons.create(trait.id));
    const content = element('div');
    content.append(element('strong', trait.label));
    if (trait.text) content.append(element('p', trait.text, 'character-muted'));
    row.append(content);
    details.append(row);
  }
  details.append(element('h2', 'События'));
  if (!events.length) details.append(element('p', 'События пока не добавлены.', 'character-muted'));
  for (const event of events) {
    const link = element('a', event.label, 'character-event-link');
    link.href = 'events/' + encodeURIComponent(event.id) + '/';
    details.append(link);
  }

  const quotes = element('section', '', 'character-voice');
  quotes.append(element('h2', 'Реплики'));
  if (profile?.chat?.quotes?.length) {
    for (const quote of profile.chat.quotes) quotes.append(element('blockquote', quote.text));
  } else {
    quotes.append(element('p', 'Цитаты в карточку пока не добавлены.', 'character-muted'));
  }
  const columns = element('div', '', 'character-columns');
  columns.append(details, quotes);
  profileNode.replaceChildren(hero, description, columns);
}

function renderPeople(query) {
  const needle = query.trim().toLocaleLowerCase('ru');
  const visible = people.filter(person => !needle || [person.name, ...(person.aliases || [])].join(' ').toLocaleLowerCase('ru').includes(needle));
  peopleNav.replaceChildren();
  if (!visible.length) {
    peopleNav.append(element('p', 'Никого не нашли.', 'character-muted'));
    return;
  }
  for (const person of visible) {
    const link = element('a', '', 'character-person');
    link.href = '?id=' + encodeURIComponent(person.id);
    link.dataset.id = person.id;
    if (person.id === currentId) link.setAttribute('aria-current', 'page');
    const mark = element('span', '', 'character-person-mark');
    if (person.photo && person.photo !== 'none') {
      const img = element('img');
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', () => img.remove());
      img.src = person.photo;
      mark.append(img);
    }
    link.append(mark, element('span', person.name));
    peopleNav.append(link);
  }
  const current = peopleNav.querySelector('[aria-current="page"]');
  if (current && !menu.inert) {
    const list = peopleNav.getBoundingClientRect();
    const row = current.getBoundingClientRect();
    if (row.top < list.top) peopleNav.scrollTop += row.top - list.top;
    else if (row.bottom > list.bottom) peopleNav.scrollTop += row.bottom - list.bottom;
  }
}

function closeMenu() {
  document.body.classList.remove('character-menu-open');
  contentNode.inert = false;
  const focusWasInMenu = menu.contains(document.activeElement);
  menuToggle.setAttribute('aria-expanded', 'false');
  menu.inert = mobileMenu.matches;
  if (focusWasInMenu && mobileMenu.matches) menuToggle.focus({ preventScroll: true });
}

async function selectPerson(person, { push = true } = {}) {
  request?.abort();
  request = new AbortController();
  const { signal } = request;
  closeMenu();
  currentId = person?.id || '';
  renderPeople(searchInput.value);
  if (!person) {
    profileNode.removeAttribute('aria-busy');
    profileNode.replaceChildren(element('p', 'Участник не найден. Выберите имя в списке.'));
    return;
  }
  if (push) history.pushState(null, '', '?id=' + encodeURIComponent(person.id));
  profileNode.setAttribute('aria-busy', 'true');
  try {
    let profile;
    try {
      profile = await readJson('characters/' + encodeURIComponent(person.id) + '.json', signal);
    } catch (error) {
      if (error.message !== '404') throw error;
    }
    if (!signal.aborted) renderCharacter(person, catalog, profile);
  } catch (error) {
    if (!signal.aborted) profileNode.replaceChildren(element('p', 'Не удалось загрузить карточку. Выберите участника ещё раз.'));
  } finally {
    if (!signal.aborted) profileNode.removeAttribute('aria-busy');
  }
  if (signal.aborted) return;
  contentNode.scrollTop = 0;
}

async function initCharacter() {
  catalog = await readJson('data.json');
  people = [...catalog.people].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const wanted = new URLSearchParams(location.search).get('id');
  const person = (wanted && people.find(item => item.id === wanted)) || (!wanted && people[0]) || null;
  if (person && !wanted) history.replaceState(null, '', '?id=' + encodeURIComponent(person.id));
  searchInput.addEventListener('input', () => renderPeople(searchInput.value));
  peopleNav.addEventListener('click', event => {
    const link = event.target.closest('a[data-id]');
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    selectPerson(people.find(item => item.id === link.dataset.id));
  });
  menuToggle.addEventListener('click', () => {
    if (!menu.inert) return closeMenu();
    document.body.classList.add('character-menu-open');
    menuToggle.setAttribute('aria-expanded', 'true');
    menu.inert = false;
    contentNode.inert = true;
    searchInput.focus({ preventScroll: true });
  });
  document.getElementById('character-menu-close').addEventListener('click', closeMenu);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && mobileMenu.matches && !menu.inert) closeMenu();
  });
  menuBackdrop.addEventListener('click', closeMenu);
  mobileMenu.addEventListener('change', closeMenu);
  closeMenu();
  window.addEventListener('popstate', () => {
    const id = new URLSearchParams(location.search).get('id');
    selectPerson(people.find(item => item.id === id) || null, { push: false });
  });
  await selectPerson(person, { push: false });
}

initCharacter().catch(() => {
  profileNode.replaceChildren(element('p', 'Не удалось загрузить карточку. Обновите страницу.'));
});
