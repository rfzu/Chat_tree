export const confidenceLevels = [50, 70, 90];

export function readTimeline(item, timeline) {
  if (timeline.eventId !== item.id) throw new Error('Wrong timeline');
  const steps = new Map(timeline.steps.map(step => [step.id, step]));
  const required = [...item.clues.map(([id]) => id), ...item.basic.map(q => q.step), ...item.expert.map(q => q.step)];
  if (!required.every(id => steps.get(id)?.note && steps.get(id).dateLabel)) {
    throw new Error('Incomplete timeline');
  }
  return steps;
}

// Normalised multiclass Brier score. Spread remaining mass evenly across the alternatives.
function accuracy(question, answer) {
  const p = answer.confidence / 100;
  const rest = (1 - p) / (question.options.length - 1);
  const loss = question.options.reduce((sum, _, index) => {
    const probability = index === answer.choice ? p : rest;
    return sum + (probability - Number(index === question.correct)) ** 2;
  }, 0);
  return 100 * (1 - loss / 2);
}

export function createInvestigation(item, level, storage) {
  const questions = item[level];
  const expert = level === 'expert';
  const key = 'govtree-investigation-v1/' + item.id + '/' + level;
  const empty = () => ({ answers: questions.map(() => ({ choice: null, clue: null, confidence: null })), revealed: false });
  const valid = (answer, i) => answer &&
    (answer.choice === null || (Number.isInteger(answer.choice) && !!questions[i].options[answer.choice])) &&
    (answer.clue === null || item.clues.some(([id]) => id === answer.clue)) &&
    (answer.confidence === null || (expert && confidenceLevels.includes(answer.confidence)));
  const complete = answers => answers.every(a => a.choice !== null && (!expert || (a.clue && a.confidence)));
  let state = empty();
  let persistent = true;
  try {
    const saved = JSON.parse(storage.getItem(key) || 'null');
    if (Array.isArray(saved?.answers) && saved.answers.length === questions.length &&
        saved.answers.every(valid) && typeof saved.revealed === 'boolean' &&
        (!saved.revealed || complete(saved.answers))) state = saved;
  } catch (error) {
    persistent = error instanceof SyntaxError;
  }

  function save() {
    try {
      storage.setItem(key, JSON.stringify(state));
      persistent = true;
    } catch { persistent = false; }
  }

  return {
    get persistent() { return persistent; },
    get answers() { return state.answers.map(answer => ({ ...answer })); },
    get ready() { return complete(state.answers); },
    get revealed() { return state.revealed; },
    update(index, patch) {
      if (state.revealed || !state.answers[index]) return false;
      const next = { ...state.answers[index], ...patch };
      if (!valid(next, index)) return false;
      state.answers[index] = next;
      save();
      return true;
    },
    reveal() {
      if (state.revealed || !complete(state.answers)) return false;
      state.revealed = true;
      save();
      return true;
    },
    result() {
      if (!state.revealed) return null;
      const hits = questions.map((q, i) => q.correct === state.answers[i].choice);
      const score = expert ? Math.round(questions.reduce((sum, q, i) =>
        sum + accuracy(q, state.answers[i]), 0) / questions.length) : null;
      return { hits, score };
    },
    reset() {
      state = empty();
      save();
    }
  };
}
