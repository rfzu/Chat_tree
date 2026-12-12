import { cases, levels, findCase } from './investigation-cases.mjs';
import { confidenceLevels, createInvestigation, readTimeline } from './investigation-model.mjs';

export { findCase };

function relatedCases(item, data) {
  const links = cases.filter(other => other !== item).map(other => {
    const names = item.cast.filter(id => other.cast.includes(id))
      .map(id => data.people.find(person => person.id === id).name);
    if (!names.length) return '';
    return `<li><a href="#investigation/${other.id}">${escape(other.title)}</a> · ${escape(names.join(', '))}</li>`;
  }).join('');
  return links ? `<section class="case-related"><h2>Другие дела со знакомыми лицами</h2><ul>${links}</ul></section>` : '';
}

function escape(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function dossier(item, data) {
  const event = data.events.find(event => event.id === item.id);
  const cast = item.cast.map(id => data.people.find(person => person.id === id));
  return `<aside class="case-dossier">
    <figure><img src="${escape(event.image)}" alt=""><figcaption>${escape(event.label)}</figcaption></figure>
    <ul>${cast.map(person => `<li><img src="${escape(person.photo)}" alt="">${escape(person.name)}</li>`).join('')}</ul>
  </aside>`;
}

function evidence(item, steps) {
  return `<div class="case-evidence">${item.clues.map(([id, title, summary], i) => {
    const step = steps.get(id);
    return `<article class="case-paper" data-fact="${id}">
      <i class="case-pin"></i><small>${escape(step.dateLabel)}</small>
      <h3>${i + 1}. ${escape(title)}</h3><p>${escape(summary)}</p>
      <details><summary>Запись из хроники</summary><p>${escape(step.note)}</p></details>
    </article>`;
  }).join('')}</div>`;
}

function choices(options, field, label) {
  return `<div class="case-options" role="group" aria-label="${label}">${options.map((text, i) =>
    `<button type="button" data-field="${field}" data-value="${field === 'confidence' ? confidenceLevels[i] : i}" aria-pressed="false">${escape(text)}</button>`
  ).join('')}</div>`;
}

function forecast(item, level, q, i) {
  return `<article class="case-paper case-question" data-question="${i}">
    <i class="case-pin"></i><small>Прогноз ${i + 1}</small><h3>${escape(q.text)}</h3>
    ${choices(q.options, 'choice', 'Ответ на вопрос ' + (i + 1))}
    <select aria-label="Улика для прогноза ${i + 1}">
      <option value="">Привязать улику…</option>
      ${item.clues.map(([id, title], j) => `<option value="${id}">${j + 1}. ${escape(title)}</option>`).join('')}
    </select>
    ${level === 'expert' ? `<p>Уверенность</p>${choices(confidenceLevels.map(c => c + '%'), 'confidence', 'Уверенность в прогнозе ' + (i + 1))}` : ''}
  </article>`;
}

function outcome(item, q, i, answer, hit, steps) {
  const step = steps.get(q.step);
  const clue = item.clues.find(([id]) => id === answer.clue);
  return `<article class="case-paper case-outcome" data-question="${i}">
    <i class="case-pin"></i><small>${hit ? 'Прогноз сбылся' : 'Промах'} · ${escape(step.dateLabel)}</small>
    <h3>${escape(q.text)}</h3>
    <p>Ваш ответ — ${escape(q.options[answer.choice])}${answer.confidence ? ' (' + answer.confidence + '%)' : ''}</p>
    ${clue ? `<p>Улика — ${escape(clue[1])}</p>` : ''}
    <p><b>Итог — ${escape(q.options[q.correct])}</b></p>
    <p>${escape(q.explanation)}</p>
    <a href="events/${item.id}/#${q.step}">Проверить по хронике ↗</a>
  </article>`;
}

function drawThreads(board, answers, hints) {
  const svg = board.querySelector('svg');
  svg.replaceChildren();
  if (!svg.clientWidth) return;
  const bounds = svg.getBoundingClientRect();
  function pin(selector) {
    const box = board.querySelector(selector + ' .case-pin').getBoundingClientRect();
    return [box.left + box.width / 2 - bounds.left, box.top + box.height / 2 - bounds.top];
  }
  answers.forEach(({ clue }, i) => {
    if (!clue && !hints) return;
    const start = pin(clue ? `[data-fact="${clue}"]` : `.case-evidence article:nth-child(${3 - i * 2})`);
    const end = pin(`[data-question="${i}"]`);
    const path = document.createElementNS(svg.namespaceURI, 'path');
    const [x, y] = start;
    const [u, v] = end;
    const narrow = matchMedia('(max-width: 760px)').matches;
    const edge = bounds.width - 6 - i * 7;
    path.setAttribute('d', narrow
      ? `M${x} ${y} L${edge} ${y + 8} V${v - 8} L${u} ${v}`
      : `M${x} ${y} L${u} ${v}`);
    if (!clue) path.setAttribute('stroke-dasharray', '5 5');
    svg.append(path);
  });
}

let redraw;
export function fit() { redraw?.(); }

export function mount({ root, data }) {
  let item = cases[0];
  let level = 'basic';
  const levelKey = 'govtree-investigation-level';
  try {
    if (sessionStorage.getItem(levelKey) === 'expert') level = 'expert';
  } catch { /* Start on the basic level if session storage is blocked. */ }
  let steps;
  let game;
  let request;
  let storage;
  try { storage = window.localStorage; } catch { /* Keep the session in memory. */ }
  const games = new Map();
  const observer = new ResizeObserver(fit);
  const find = selector => root.querySelector(selector);
  root.innerHTML = `<div class="case-file">
    <header class="case-head">
      <select aria-label="Дело" data-case>${cases.map(c => `<option value="${c.id}">${escape(c.title)}</option>`).join('')}</select>
      <div class="case-levels" role="group" aria-label="Уровень прогнозирования">
        ${Object.entries(levels).map(([key, name]) => `<button data-level="${key}">${name}</button>`).join('')}
      </div>
    </header>
    <div data-case-body></div>
  </div>`;
  const body = find('[data-case-body]');

  function sync() {
    const answers = game.answers;
    body.querySelectorAll('.case-question').forEach((card, i) => {
      card.querySelector('select').value = answers[i].clue || '';
      card.querySelectorAll('[data-field]').forEach(button => {
        button.setAttribute('aria-pressed', String(answers[i][button.dataset.field] === Number(button.dataset.value)));
      });
    });
    if (!game.revealed) {
      find('[data-reveal]').disabled = !game.ready;
      const missing = answers.filter(a => a.choice === null).length;
      find('[data-progress]').textContent = game.ready ? 'Прогнозы готовы. После проверки изменить ответы нельзя.'
        : missing ? 'Ответов — ' + (answers.length - missing) + ' из ' + answers.length
        : 'К каждому ответу нужны улика и уверенность.';
    }
    find('[data-save-warning]').hidden = game.persistent;
    fit();
  }

  function render(focus = false) {
    observer.disconnect();
    const key = item.id + '/' + level;
    if (!games.has(key)) games.set(key, createInvestigation(item, level, storage));
    game = games.get(key);
    const result = game.result();
    const expert = level === 'expert';
    const instructions = expert ? 'Выберите две версии. Для каждой укажите улику и уверенность.'
      : 'Ответьте на два вопроса. При желании привяжите к ответам улики.';
    const answers = game.answers;
    body.innerHTML = `<div class="case-intro">
      <h1 tabindex="-1">${result ? 'Попаданий — ' + result.hits.filter(Boolean).length + ' из ' + answers.length : 'Пауза · ' + escape(item.pause)}</h1>
      <p>${result ? expert ? 'Оценка вероятностей — ' + result.score + ' из 100. Чем увереннее ошибка, тем больше потеря баллов.' : 'Сравните свои ответы с продолжением истории.' : instructions}</p>
    </div>
    <div class="case-board">
      ${dossier(item, data)}
      ${evidence(item, steps)}
      <div class="case-questions">${item[level].map((q, i) => result
        ? outcome(item, q, i, answers[i], result.hits[i], steps) : forecast(item, level, q, i)).join('')}</div>
      <svg aria-hidden="true"></svg>
    </div>
    <footer class="case-foot">
      <div>${result ? '' : '<span data-progress role="status"></span><small>Пунктир — пример связи. Сплошная нить — ваша улика.</small>'}
      <p data-save-warning hidden>Сохранение недоступно. Ответы останутся до перезагрузки страницы.</p></div>
      ${result ? '<button data-restart>Пройти заново</button>' : '<button data-reveal disabled>Открыть продолжение</button>'}
    </footer>
    ${result ? relatedCases(item, data) : ""}`;
    const board = find('.case-board');
    redraw = () => drawThreads(board, game.answers, !game.revealed);
    for (const node of [board, ...board.querySelectorAll('article')]) observer.observe(node);
    sync();
    root.scrollTop = 0;
    if (focus) find('h1').focus({ preventScroll: true });
  }

  async function loadCase(next) {
    item = next;
    find('[data-case]').value = item.id;
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    observer.disconnect();
    redraw = steps = null;
    body.innerHTML = '<p role="status">Собираем материалы…</p>';
    try {
      const response = await fetch('materials/events/' + item.id + '/timeline.json', { signal });
      if (!response.ok) throw new Error(String(response.status));
      const timeline = await response.json();
      if (signal.aborted) return;
      steps = readTimeline(item, timeline);
    } catch {
      if (!signal.aborted) body.innerHTML = '<p role="alert">Не удалось загрузить хронику.</p><button class="ghost" data-retry>Повторить</button>';
      return;
    }
    render();
  }

  function setLevel(next) {
    level = next;
    root.querySelectorAll('[data-level]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.level === level)));
    if (steps) render();
  }

  root.addEventListener('change', ({ target }) => {
    if (target.matches('[data-case]')) location.hash = 'investigation/' + target.value;
    if (target.matches('.case-question select')) {
      game.update(Number(target.closest('article').dataset.question), { clue: target.value || null });
      sync();
    }
  });
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { level, field, value } = button.dataset;
    if (level) {
      setLevel(level);
      try { sessionStorage.setItem(levelKey, level); } catch { /* In-memory selection still works. */ }
    }
    if (field) {
      game.update(Number(button.closest('article').dataset.question), { [field]: Number(value) });
      sync();
    }
    if (button.matches('[data-retry]')) loadCase(item);
    if (button.matches('[data-reveal]') && game.reveal()) render(true);
    if (button.matches('[data-restart]')) { game.reset(); render(true); }
  });
  setLevel(level);
  return {
    onRoute(id) {
      const next = findCase(id) || cases[0];
      if (!steps || item !== next) loadCase(next);
    }
  };
}
