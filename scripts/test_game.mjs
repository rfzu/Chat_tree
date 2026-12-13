import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRelations } from '../relations.mjs';
import { play, rounds } from '../game-model.mjs';
import { heroes } from '../game-stories.mjs';

const data = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const original = JSON.stringify(data);
const { relation } = createRelations(data);

for (const id of Object.keys(heroes)) {
  const run = (moves, seed = 42) => play(data, relation, { id, seed, moves });
  test(heroes[id].name + ' — все маршруты и финалы', () => {
    const ends = new Set();
    function visit(moves) {
      const state = run(moves);
      if (state.end) {
        ends.add(state.end);
        if (state.end !== 'stress') assert.equal(state.log.length, rounds);
        assert.throws(() => run([...moves, 0]));
        return;
      }
      const { who, event, choices, before } = state.current;
      assert.ok(data.events.find(e => e.id === event)?.image);
      if (who) {
        assert.equal(before, relation(who, id).level);
        assert.ok(data.people.find(p => p.id === who).events.includes(event));
      }
      choices.forEach((_, i) => visit([...moves, i]));
    }
    visit([]);
    assert.deepEqual(ends, new Set(['stress','friends','power','miss','weird']));
    assert.deepEqual(ends, new Set(Object.keys(heroes[id].ends)));
    assert.equal(JSON.stringify(data), original);
    assert.equal(run([0,0,0,0,0,0,0]).end, 'friends');
    assert.equal(run([1,1,1,1,1,1,1]).end, 'power');
    assert.equal(run([2,2,2,0,0,0,2]).end, 'weird');
    assert.equal(run([2,2,2,2]).end, 'stress');
    assert.equal(run([0,0,0,0,0,0,1]).end, 'miss');
    assert.notEqual(run([0,0,0]).current.title, run([1,1,1]).current.title);
  });
  test(heroes[id].name + ' — генератор встреч и повтор партии', () => {
    const guests = new Set();
    for (let seed = 1; seed <= 120; seed++) {
      const moves = [1,0,1,0];
      const state = run(moves, seed);
      assert.deepEqual(state, run(moves, seed));
      assert.notEqual(state.log[2].who, state.current.who);
      assert.notEqual(state.log[2].title, state.current.title);
      guests.add(state.current.who);
    }
    assert.ok(guests.size > 2);
    assert.throws(() => run([5]));
  });
}
