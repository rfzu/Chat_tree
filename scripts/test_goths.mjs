import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRelations } from '../relations.mjs';
import { play } from '../game-model.mjs';
import { gothKing, acts, endings, failedConcert, paths, breakingPoint } from '../game-goths.mjs';

const data = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const original = JSON.stringify(data);
const { relation } = createRelations(data);
const run = path => play(data, relation, { id: '5', moves: [...path].map(Number), seed: 1 });

test('До первого поезда — прохождение всех ветвей, последствия и целостность графа', () => {
  const found = new Set();
  function visit(path) {
    const s = run(path);
    assert.equal(s.log.length, path.length);
    assert.ok(Object.values(s.trust).every(t => Number.isInteger(t) && Math.abs(t) <= 5));
    if (s.end) {
      assert.ok(endings[s.end]);
      assert.equal(s.end === 'stress', s.stress >= breakingPoint);
      if (s.end !== 'stress') assert.equal(path.length, acts);
      assert.throws(() => run(path + '0'));
      found.add(s.end);
      return;
    }
    assert.ok(s.current.choices.length >= 2);
    assert.ok(s.current.lines.length >= 2);
    assert.ok(s.current.art >= 0 && s.current.art < 4);
    s.current.choices.forEach((c, i) => {
      const after = run(path + i);
      assert.equal(after.log.at(-1).label, c.label);
      if (after.end === 'stress') assert.match(c.warning, /Срыв/);
      if (c.flags.chair && !after.end) {
        const p = paths(after);
        assert.equal(!!c.warning, !!(p.power.length && p.friends.length && !p.secret));
      }
      visit(path + i);
    });
  }
  visit('');
  assert.deepEqual(found, new Set(['power', 'friends', 'leave', 'revolt', 'stress', 'secret']));
  assert.equal(JSON.stringify(data), original);
});

test('Совет, три клятвы, разные сцены и цена нарушенного слова', () => {
  const { trust } = run('');
  for (const [member, [id]] of Object.entries(gothKing.council)) {
    assert.equal(trust[member], relation(id, '5').level);
    const person = data.people.find(p => p.id === id);
    assert.ok(person.traits.includes(gothKing.traits[member]));
  }
  for (const branches of [['0','1','2'], ['000','001','002'], ['0000','1000','2000']]) {
    assert.equal(new Set(branches.map(path => run(path).current.title)).size, 3);
  }
  assert.equal(run('00000').current.choices.length, 3);
  assert.equal(run('00001').current.choices.length, 2);
  assert.equal(run('11001').current.choices.length, 3); // Независимое питание даже после нарушения клятвы.
  assert.ok(run('00001').trust.esha < run('00000').trust.esha);
  assert.ok(run('00001').stress > run('00000').stress);
  assert.deepEqual(run('111112'), run('111112'));
});

test('Роль Ская, репетиция и доступ к аппаратуре меняют результат того же приказа', () => {
  assert.equal(run('000201').current.choices.length, 2);
  assert.equal(run('00020101').end, 'leave');
  assert.equal(run('01020101').end, 'friends');
  assert.equal(run('00000000').end, 'power');
  assert.equal(run('00000100').end, 'revolt');
  assert.equal(run('00000220').end, 'power');
  assert.equal(run('00000221').end, 'friends');
  assert.equal(run('0020101').end, 'stress');
});

test('У восьмого кресла есть своя история', () => {
  assert.equal(run('00000202').end, 'secret');
  assert.throws(() => run('00000002'));
  assert.throws(() => run('00000212'));
  assert.throws(() => run('00100202'));
  assert.throws(() => run('00010202'));
  assert.throws(() => run('11001202'));
  assert.throws(() => run('9'));
});

test('Причина ухода девушек соответствует решению игрока', () => {
  for (const [path, reason] of [['00000001', /усилитель/], ['00020101', /репетиции/], ['00121101', /Ешка прямо сказала/]]) {
    const state = run(path);
    assert.equal(state.end, 'leave');
    assert.match(failedConcert(state), reason);
  }
});
