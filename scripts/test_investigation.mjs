import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cases, levels } from '../investigation-cases.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const data = JSON.parse(read('data.json'));

for (const item of cases) {
  test(item.id + ' uses known people, early clues and verifiable later outcomes', () => {
    const timeline = JSON.parse(read('materials/events/' + item.id + '/timeline.json'));
    assert.equal(timeline.eventId, item.id);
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
