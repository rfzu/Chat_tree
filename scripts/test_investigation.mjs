import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cases, levels } from '../investigation-cases.mjs';

import { createInvestigation, readTimeline } from '../investigation-model.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const data = JSON.parse(read('data.json'));

for (const item of cases) {
  test(item.id + ' uses known people, early clues and verifiable later outcomes', () => {
    const timeline = JSON.parse(read('materials/events/' + item.id + '/timeline.json'));
    assert.ok(readTimeline(item, timeline).size);
    assert.ok(data.events.some(event => event.id === item.id));
    const page = read('events/' + item.id + '/index.html');
    const order = id => timeline.steps.findIndex(step => step.id === id);
    let cutoff = -1;
    const cast = new Set();
    for (const [step, title, summary] of item.clues) {
      assert.ok(order(step) > cutoff && title && summary);
      cutoff = order(step);
      timeline.steps[cutoff].participants.forEach(person => cast.add(person.personId));
    }
    for (const id of item.cast) {
      assert.ok(cast.has(id), id);
      assert.ok(data.people.some(person => person.id === id && person.photo));
    }
    for (const level of Object.keys(levels)) {
      assert.equal(item[level].length, 2);
      for (const q of item[level]) {
        assert.ok(order(q.step) > cutoff && page.includes('id="' + q.step + '"'));
        assert.ok(q.text && q.explanation && q.options[q.correct]);
        assert.equal(new Set(q.options).size, level === 'basic' ? 2 : 3);
      }
    }
  });
}

function memory() {
  const items = new Map();
  return { getItem: key => items.get(key), setItem: (key, value) => items.set(key, value) };
}

test('prediction is sealed only when complete, survives reload and can be reset', () => {
  const storage = memory();
  const open = () => createInvestigation(cases[0], 'basic', storage);
  const game = open();
  assert.equal(game.result(), null);
  assert.equal(game.update(0, { choice: 2 }), false);
  assert.equal(game.update(0, { clue: 'new-year' }), false);
  game.update(0, { choice: 0 });
  assert.equal(game.reveal(), false);
  const resumed = open();
  resumed.update(1, { choice: 0 });
  assert.ok(resumed.reveal());
  assert.equal(resumed.update(1, { choice: 1 }), false);
  assert.deepEqual(open().result(), { hits: [true, false], score: null });
  resumed.reset();
  assert.equal(open().answers[0].choice, null);
});

test('expert needs evidence and confidence per question and penalises confident errors', () => {
  const item = cases[0];
  function play(confidence, correct) {
    const game = createInvestigation(item, 'expert', memory());
    item.expert.forEach((q, i) => game.update(i, { choice: correct ? q.correct : 2 }));
    assert.equal(game.ready, false);
    for (const i of [0, 1]) {
      game.update(i, { clue: 'rule' });
      assert.equal(game.reveal(), false);
      game.update(i, { confidence });
    }
    assert.ok(game.reveal());
    return game.result().score;
  }
  assert.ok(play(90, false) < play(50, false));
  assert.ok(play(90, true) > play(50, true));
});

test('case, level and reset are isolated', () => {
  const storage = memory();
  const open = (i, level) => createInvestigation(cases[i], level, storage);
  open(0, 'expert').update(0, { choice: 2 });
  open(1, 'basic').update(0, { choice: 0 });
  open(0, 'basic').reset();
  assert.equal(open(0, 'expert').answers[0].choice, 2);
  assert.equal(open(1, 'basic').answers[0].choice, 0);
});

test('missing timeline, corrupt save and blocked storage are handled', () => {
  assert.throws(() => readTimeline(cases[0], { eventId: cases[0].id, steps: [] }));
  for (const raw of ['{', '{"revealed":true,"answers":[{},{}]}']) {
    assert.equal(createInvestigation(cases[0], 'basic', { getItem: () => raw }).revealed, false);
  }
  const game = createInvestigation(cases[1], 'basic', null);
  game.update(0, { choice: 1 });
  assert.equal(game.persistent, false);
  assert.equal(game.answers[0].choice, 1);
});
