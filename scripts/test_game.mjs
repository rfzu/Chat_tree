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
  const king = id === '5';
  const powerFailure = king ? 'revolt' : 'miss';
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
        assert.ok(data.people.find(p => p.id === who).events.includes(king ? heroes[id].cover : event));
      }
      choices.forEach((_, i) => visit([...moves, i]));
    }
    visit([]);
    assert.deepEqual(ends, new Set(['stress','friends','power','weird', ...(king ? ['leave','revolt'] : ['miss'])]));
    assert.deepEqual(ends, new Set(Object.keys(heroes[id].ends)));
    assert.equal(JSON.stringify(data), original);
    assert.equal(run(Array(rounds).fill(0)).end, 'friends');
    assert.equal(run(Array(rounds).fill(1)).end, 'power');
    assert.equal(run([2,0,2,2,0,0,0,0,2]).end, 'weird');
    assert.equal(run([2,0,2,2,2]).end, 'stress');
    assert.equal(run([0,0,0,0,0,0,0,0,1]).end, powerFailure);
    assert.notEqual(run([0,0,0,0]).current.title, run([1,1,1,1]).current.title);
  });
  test(heroes[id].name + ' — перки и старые сохранения', () => {
    const friendly = run([0,0,0,0,0,0]);
    const boss = run([0,1,0,0,0,1]);
    assert.deepEqual(friendly.perks.map(p => p.effect), ['bond','joke']);
    assert.deepEqual(boss.perks.map(p => p.effect), ['power','order']);
    assert.equal(friendly.current.choices[2].stress, 1);
    assert.equal(boss.current.choices[1].stress, 0);
    assert.equal(boss.current.choices[1].power, 3);
    const ally = friendly.current;
    assert.equal(ally.choices[0].after, Math.min(5, ally.before + 3));
    assert.equal(run([0,1,1,1,1,1,0,0,1]).end, 'power');
    assert.equal(run([0,0,1,1,1,1,0,0,1]).end, powerFailure);
    if (king) {
      assert.equal(run([1,1,1,1,1,1,1,1,0]).end, 'leave');
      assert.deepEqual(run([0,0,0,0]).friends, heroes[id].council);
      assert.equal(run([0,0,0,0,0,0,0,0]).current.choices.length, 2);
      assert.deepEqual(Object.keys(heroes[id].labels).sort(), Object.keys(heroes[id].ends).sort());
      return;
    }
    const old = play(data, relation, { id, seed: 42, moves: Array(7).fill(0), legacy: true });
    assert.equal(old.end, 'friends');
    assert.equal(old.perks.length, 0);
  });
  if (king) continue;
  test(heroes[id].name + ' — генератор встреч и повтор партии', () => {
    const guests = new Set();
    for (let seed = 1; seed <= 120; seed++) {
      const moves = [1,0,1,0,1,0];
      const state = run(moves, seed);
      assert.deepEqual(state, run(moves, seed));
      assert.notEqual(state.log[3].who, state.current.who);
      assert.notEqual(state.log[3].title, state.current.title);
      guests.add(state.current.who);
    }
    assert.ok(guests.size > 2);
    assert.throws(() => run([5]));
  });
}
