import { PLANNER_TYPES, PLANNER_GROUPS } from './planner-model.mjs';
import { describeCandidate } from './planner-report.mjs';
import { personInitials } from '../components/portrait.mjs';

export function plannerElement(tag, className = '', text = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

export function plannerPortrait(person) {
  const fallback = () => plannerElement('span', 'planner-initials', personInitials(person.name));
  if (!person.photo) return fallback();
  const img = plannerElement('img', 'planner-portrait');
  img.src = person.photo; img.alt = ''; img.width = 32; img.height = 32; img.loading = 'lazy';
  img.addEventListener('error', () => img.replaceWith(fallback()), { once: true });
  return img;
}

export function createPlannerView(root, { data, onAction }) {
  const scene = root.querySelector('[data-planner-scene]');
  const empty = document.createElement('p');
  empty.className = 'planner-empty';
  empty.textContent = 'Выберите хотя бы одного человека в «Точно идут».';
  scene.append(empty);
  const controller = new AbortController();
  const detail = root.querySelector('[data-planner-detail]');
  const separate = root.querySelector('[data-planner-separate]');
  const reportSlot = root.querySelector('[data-planner-report]');
  const reportToggle = root.querySelector('.planner-report-toggle');
  function showReport(open) {
    reportToggle.setAttribute('aria-expanded', String(open));
    reportToggle.textContent = open ? 'К списку гостей' : 'Отчёт';
  }
  reportToggle.addEventListener('click', () => {
    showReport(reportToggle.getAttribute('aria-expanded') !== 'true');
  }, { signal: controller.signal });
  const reportHeading = plannerElement('div', 'planner-report-heading');
  reportHeading.append(plannerElement('h2', '', 'Отчёт'));
  const reportBody = plannerElement('div', 'planner-report-body');
  reportSlot.append(reportHeading, reportBody);
  let latestReport = '';
  const copy = plannerElement('button', 'planner-action', 'Скопировать'); copy.type = 'button';
  const copyStatus = plannerElement('p', 'planner-helper'); copyStatus.setAttribute('role', 'status');
  const fallback = plannerElement('textarea', 'planner-copy-fallback');
  fallback.readOnly = true; fallback.hidden = true;
  fallback.setAttribute('aria-label', 'Текст для ручного копирования');
  reportHeading.append(copy);
  reportSlot.append(copyStatus, fallback);
  copy.addEventListener('click', async () => {
    const text = latestReport;
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      copyStatus.textContent = 'Текст скопирован';
    } catch {
      fallback.value = text;
      fallback.hidden = false;
      fallback.focus(); fallback.select();
      copyStatus.textContent = 'Выделите и скопируйте текст из поля ниже.';
    }
  }, { signal: controller.signal });
  const typeField = plannerElement('fieldset', 'planner-field');
  typeField.append(plannerElement('legend', '', 'Тип тусы'));
  const typeButtons = PLANNER_TYPES.map(type => {
    const button = plannerElement('button', 'planner-type-choice', type.label);
    button.type = 'button';
    button.dataset.plannerTypeValue = type.id;
    typeField.append(button);
    return button;
  });
  root.querySelector('[data-planner-type]').append(typeField);
  const toleranceField = plannerElement('fieldset', 'planner-field');
  toleranceField.append(plannerElement('legend', '', 'Терпимость к негативу'));
  const toleranceOutput = plannerElement('output', 'planner-tolerance-caption');
  toleranceOutput.id = 'planner-tolerance-caption';
  const range = plannerElement('input', 'planner-range');
  range.type = 'range'; range.min = '0'; range.max = '5'; range.step = '1';
  range.id = 'planner-tolerance';
  range.setAttribute('aria-label', 'Терпимость к негативу');
  range.setAttribute('aria-describedby', toleranceOutput.id);
  const endpoints = plannerElement('div', 'planner-range-labels');
  endpoints.append(plannerElement('span', '', 'Без негатива'), plannerElement('span', '', 'Любой движ'));
  toleranceField.append(toleranceOutput, range, endpoints);
  root.querySelector('[data-planner-tolerance]').append(toleranceField);
  range.addEventListener('input', () => onAction({ type: 'set-tolerance', value: range.value }), { signal: controller.signal });
  const mustField = plannerElement('fieldset', 'planner-field');
  mustField.append(plannerElement('legend', '', 'Точно идут'));
  const search = plannerElement('input', 'planner-search');
  search.type = 'search'; search.placeholder = 'Найти и добавить человека…';
  search.setAttribute('aria-label', 'Найти человека для тусы');
  search.autocomplete = 'off';
  const results = plannerElement('div', 'planner-search-results');
  results.setAttribute('role', 'group'); results.setAttribute('aria-label', 'Результаты поиска');
  mustField.append(search, results);
  const selected = plannerElement('div', 'planner-selected');
  search.after(selected);
  mustField.append(plannerElement('p', 'planner-helper', 'Можно выбрать нескольких. Рекомендации учитывают каждого.'));
  root.querySelector('[data-planner-must]').append(mustField);
  let currentState;
  const jumps = plannerElement('div', 'planner-jumps');
  function jump(label, target, parent) {
    const button = plannerElement('button', 'planner-action', label);
    button.type = 'button';
    button.addEventListener('click', () => {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      target.scrollIntoView({ block: 'start' });
    }, { signal: controller.signal });
    parent.append(button);
  }
  jump('К кругам', scene, jumps);
  jump('К отчёту', reportSlot, jumps);
  mustField.after(jumps);
  const back = plannerElement('div', 'planner-back');
  jump('Изменить состав', mustField, back);
  reportSlot.append(back);

  let renderedQuery = null;
  function renderSearch(state) {
    const query = search.value.trim().toLocaleLowerCase('ru');
    if (renderedQuery === query) {
      results.querySelectorAll('[data-planner-person]').forEach(input => { input.checked = state.mustIds.includes(input.dataset.plannerPerson); });
      return;
    }
    renderedQuery = query;
    const matches = data.people.filter(person => [person.name, ...(person.aliases || [])].join(' ').toLocaleLowerCase('ru').includes(query));
    results.replaceChildren();
    for (const person of matches) {
      const row = plannerElement('label', 'planner-person-row');
      const checkbox = plannerElement('input'); checkbox.type = 'checkbox';
      checkbox.dataset.plannerPerson = person.id;
      checkbox.checked = state.mustIds.includes(person.id);
      row.append(checkbox, plannerPortrait(person), plannerElement('span', '', person.name));
      results.append(row);
    }
    if (!matches.length) results.append(plannerElement('p', 'planner-helper', 'Никого не нашли. Попробуйте имя или псевдоним.'));
  }
  search.addEventListener('input', () => renderSearch(currentState), { signal: controller.signal });
  root.addEventListener('change', event => {
    if (event.target.matches('[data-planner-person]')) onAction({ type: 'toggle-must', id: event.target.dataset.plannerPerson });
  }, { signal: controller.signal });
  root.addEventListener('click', event => {
    const inspect = event.target.closest('[data-planner-inspect]');
    if (inspect) onAction({ type: 'inspect', id: inspect.dataset.plannerInspect });
    const add = event.target.closest('[data-planner-add]');
    if (add) onAction({ type: 'add-must', id: add.dataset.plannerAdd });
    const remove = event.target.closest('[data-planner-remove]');
    if (remove) {
      onAction({ type: 'remove-must', id: remove.dataset.plannerRemove });
      search.focus({ preventScroll: true });
    }
  }, { signal: controller.signal });
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-planner-type-value]');
    if (button) onAction({ type: 'set-type', value: button.dataset.plannerTypeValue });
  }, { signal: controller.signal });
  return {
    render({ state, snapshot, report }) {
      latestReport = report.plainText;
      copy.disabled = !snapshot.ready;
      copyStatus.textContent = '';
      fallback.hidden = true;
      const inspected = state.inspectedId && state.inspectedId !== currentState?.inspectedId;
      currentState = state;
      empty.hidden = snapshot.ready;
      root.dataset.plannerReady = String(snapshot.ready);
      typeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.plannerTypeValue === state.type)));
      range.value = String(state.tolerance);
      toleranceOutput.textContent = state.tolerance ? `Допускаем до −${state.tolerance}` : 'Без негатива';
      range.setAttribute('aria-valuetext', toleranceOutput.textContent);
      renderSearch(state);
      selected.replaceChildren();
      state.mustIds.forEach(id => {
        const person = data.people.find(person => person.id === id);
        const chip = plannerElement('span', 'planner-selected-chip');
        const remove = plannerElement('button', '', '×'); remove.type = 'button';
        remove.dataset.plannerRemove = id;
        remove.setAttribute('aria-label', `Убрать ${person.name} из «Точно идут»`);
        chip.append(plannerPortrait(person), plannerElement('span', '', person.name), remove);
        selected.append(chip);
      });
      detail.replaceChildren();
      if (inspected && matchMedia('(max-width:800px)').matches) {
        requestAnimationFrame(() => { if (!root.hidden) detail.scrollIntoView({ block: 'nearest' }); });
      }
      separate.hidden = !snapshot.ready;
      separate.replaceChildren();
      if (snapshot.ready) {
        separate.append(plannerElement('h2', '', PLANNER_GROUPS.separate));
        const tray = plannerElement('div', 'planner-separate-list');
        snapshot.groups.separate.forEach(id => {
          const person = data.people.find(p => p.id === id);
          const button = plannerElement('button', 'planner-separate-person'); button.type = 'button';
          button.dataset.plannerInspect = id;
          button.append(plannerPortrait(person), plannerElement('span', '', person.name));
          tray.append(button);
        });
        separate.append(tray, plannerElement('p', 'planner-helper', snapshot.groups.separate.length
          ? 'Нажмите на человека: покажем, с кем может возникнуть напряжение.' : 'Нет таких кандидатов.'));
        separate.append(plannerElement('p', 'planner-helper', '? и пунктирная рамка — не хватает данных об отношениях.'));
      }
      const person = data.people.find(p => p.id === state.inspectedId);
      if (person) {
        const head = plannerElement('div', 'planner-detail-head');
        head.append(plannerPortrait(person), plannerElement('h3', '', person.name));
        detail.append(head);
        const candidate = snapshot.candidates.find(c => c.id === person.id);
        detail.append(plannerElement('p', 'planner-helper', candidate ? PLANNER_GROUPS[candidate.bucket] : 'Уже в «Точно идут»'));
        if (candidate) {
          const reasons = plannerElement('section', 'planner-reasons');
          reasons.append(plannerElement('h4', '', 'Почему здесь?'), plannerElement('p', '', describeCandidate(candidate, data.people)));
          const add = plannerElement('button', 'planner-action', 'Добавить в «Точно идут»');
          add.type = 'button'; add.dataset.plannerAdd = person.id;
          detail.append(reasons, add);
        }
      } else detail.append(plannerElement('p', 'planner-helper', 'Нажмите на человека в круге, чтобы увидеть рекомендации.'));
      reportSlot.hidden = !snapshot.ready;
      reportToggle.hidden = !snapshot.ready;
      if (!snapshot.ready || inspected) showReport(false);
      reportBody.replaceChildren();
      reportBody.append(plannerElement('h3', 'planner-report-title', report.title));
      report.blocks.forEach(block => {
        const section = plannerElement('section', `planner-report-block planner-report-block--${block.kind}`);
        if (block.title) section.append(plannerElement('h3', '', block.title));
        if (block.rows) {
          const list = plannerElement('ul', 'planner-reason-groups');
          for (const row of block.rows) {
            const item = plannerElement('li');
            item.append(plannerElement('strong', '', row.reason));
            if (row.context) item.append(plannerElement('span', 'planner-reason-context', row.context));
            item.append(plannerElement('span', 'planner-reason-people', row.names.join(', ')));
            list.append(item);
          }
          section.append(list);
        } else section.append(plannerElement('p', '', block.text));
        reportBody.append(section);
      });
    },
    destroy() {
      controller.abort();
      empty.remove();
      typeField.remove();
      toleranceField.remove();
      mustField.remove();
      jumps.remove();
      back.remove();
      detail.replaceChildren();
      separate.replaceChildren();
      reportSlot.replaceChildren();
      showReport(false);
      reportToggle.hidden = true;
      delete root.dataset.plannerReady;
    }
  };
}
