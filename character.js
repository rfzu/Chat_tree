const picker = document.getElementById('character-picker');
const profileNode = document.getElementById('character-profile');

function element(tag, text, className) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (className) item.className = className;
  return item;
}

async function readJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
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
  intro.append(element('h2', 'О персонаже'), element('p', profile?.description || 'Описание пока не добавлено.'));
  const hero = element('div', '', 'character-hero');
  hero.append(portrait, intro);

  const voice = element('section', '', 'character-voice');
  voice.append(element('h2', 'Стиль общения'));
  if (profile?.observations?.length) {
    const list = element('ul', '', 'character-observations');
    for (const observation of profile.observations) list.append(element('li', observation));
    voice.append(list);
  }
  if (profile?.chat) voice.append(element('p', 'Наблюдения относятся к этой переписке.', 'character-muted'));
  voice.append(element('h2', 'Реплики из чата'));
  if (profile?.chat) {
    const { messages, start, end, topics } = profile.chat;
    const date = value => new Date(value + 'T00:00:00').toLocaleDateString('ru-RU');
    voice.append(element('p', `${messages.toLocaleString('ru-RU')} сообщений в выгрузке · ${date(start)} – ${date(end)}`, 'character-muted'));
    if (topics.length) {
      voice.append(element('h3', 'Темы в переписке'));
      const tags = element('div', '', 'character-chips');
      for (const topic of topics) tags.append(element('span', topic));
      voice.append(tags);
    }
    for (const quote of profile.chat.quotes) {
      voice.append(element('blockquote', quote.text));
    }
    if (!profile.chat.quotes.length) voice.append(element('p', 'Для карточки пока не отобраны реплики.', 'character-muted'));
  } else {
    voice.append(element('p', 'Не удалось уверенно сопоставить участника с автором в этой выгрузке.', 'character-muted'));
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
  const columns = element('div', '', 'character-columns');
  columns.append(voice, details);
  profileNode.replaceChildren(hero, columns);
}

async function initCharacter() {
  const data = await readJson('data.json');
  const people = [...data.people].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const wanted = new URLSearchParams(location.search).get('id');
  const person = wanted ? people.find(item => item.id === wanted) : people[0];
  picker.replaceChildren(new Option('Выбрать участника', ''), ...people.map(item => new Option(item.name, item.id)));
  picker.value = person?.id || '';
  picker.disabled = false;
  picker.addEventListener('change', () => {
    if (picker.value) location.href = '?id=' + encodeURIComponent(picker.value);
  });
  if (!person) { profileNode.replaceChildren(element('p', 'Участник не найден. Выберите имя в списке.')); return; }
  let profile;
  try { profile = await readJson('characters/' + encodeURIComponent(person.id) + '.json'); }
  catch (error) { if (error.message !== '404') throw error; }
  renderCharacter(person, data, profile);
}

initCharacter().catch(() => {
  profileNode.replaceChildren(element('p', 'Не удалось загрузить карточку. Обновите страницу.'));
});
