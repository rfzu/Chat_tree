import { PLANNER_TYPES } from './planner-model.mjs';

export function plannerElement(tag, className = '', text = '') {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
}

export function plannerPortrait(person) {
  const fallback = () => plannerElement('span', 'planner-initials', person.name.split(/\s+/).slice(0, 2).map(word => word[0]).join(''));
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
  root.querySelector('[data-planner-must]').append(mustField);
  let currentState;
  function renderSearch(state) {
    const query = search.value.trim().toLocaleLowerCase('ru');
    const matches = data.people.filter(person => [person.name, ...(person.aliases || [])].join(' ').toLocaleLowerCase('ru').includes(query));
    results.replaceChildren();
    const shown = query ? matches : matches.slice(0, 6);
    for (const person of shown) {
      const row = plannerElement('label', 'planner-person-row');
      const checkbox = plannerElement('input'); checkbox.type = 'checkbox'; checkbox.disabled = true;
      checkbox.dataset.plannerPerson = person.id;
      checkbox.checked = state.mustIds.includes(person.id);
      row.append(checkbox, plannerPortrait(person), plannerElement('span', '', person.name));
      results.append(row);
    }
    if (!shown.length) results.append(plannerElement('p', 'planner-helper', 'Никого не нашли. Попробуйте имя или псевдоним.'));
  }
  search.addEventListener('input', () => renderSearch(currentState), { signal: controller.signal });
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-planner-type-value]');
    if (button) onAction({ type: 'set-type', value: button.dataset.plannerTypeValue });
  }, { signal: controller.signal });
  return {
    render({ state, snapshot }) {
      currentState = state;
      empty.hidden = snapshot.ready;
      root.dataset.plannerReady = String(snapshot.ready);
      typeButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.plannerTypeValue === state.type)));
      range.value = String(state.tolerance);
      toleranceOutput.textContent = state.tolerance ? `Допускаем до −${state.tolerance}` : 'Без негатива: от 0';
      range.setAttribute('aria-valuetext', toleranceOutput.textContent);
      renderSearch(state);
    },
    destroy() {
      controller.abort();
      empty.remove();
      typeField.remove();
      toleranceField.remove();
      mustField.remove();
      delete root.dataset.plannerReady;
    }
  };
}
