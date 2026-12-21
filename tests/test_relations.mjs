import { ruleSentence } from '../src/relations/relation-labels.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRelations } from '../src/relations/relations.mjs';

function fixture() {
  return createRelations({
    people: [{ id: 'a', traits: ['x'], events: ['party'] }, { id: 'b', traits: ['y'] }],
    traits: [{ id: 'x', label: 'Икс' }, { id: 'y', label: 'Игрек' }],
    traitRules: [
      { from: 'x', toWord: 'ГРЕК', score: 3, reason: 'word' },
      { from: 'x', fromAlsoLacks: 'y', to: 'y', alsoLacks: ['x'], score: 1, reason: 'rule' }
    ],
    eventRules: [{ fromAll: true, to: 'party', score: -5, reason: 'event' }],
    pairs: [
      { from: 'a', to: 'b', score: 4, reason: 'one', event: 'party' },
      { from: 'a', to: 'b', score: -1, reason: 'two', trait: 'x' }
    ],
    bonds: [{ a: 'a', b: 'b', perkId: 'bond' }],
    bondPerks: [{ id: 'bond', score: 1, label: 'bond' }],
    notes: [{ a: 'a', b: 'b', score: 1, text: 'both' }, { from: 'b', to: 'a', score: -4, text: 'single' }]
  });
}

test('directed scores retain raw sums and ordered reasons before clamping', () => {
  const { relation } = fixture();
  const out = relation('a', 'b');
  assert.deepEqual(out.parts.map(p => p.reason), ['word', 'rule', 'one', 'two', 'bond', 'both']);
  assert.deepEqual([out.raw, out.level], [9, 5]);
  const back = relation('b', 'a');
  assert.deepEqual(back.parts.map(p => p.reason), ['event', 'bond', 'both', 'single']);
  assert.deepEqual([back.raw, back.level], [-7, -5]);
  assert.deepEqual(relation('a', 'a'), { raw: 0, level: 0, parts: [] });
});

test('scopes include relevant rules and explicit pairs without unrelated bonds', () => {
  const { contributions } = fixture();
  const reasons = (type, id) => contributions('a', 'b', { type, id }).map(p => p.reason);
  assert.deepEqual(reasons('trait', 'y'), ['word', 'rule']);
  assert.deepEqual(reasons('event', 'party'), ['one']);
  assert.deepEqual(reasons('trait', 'x'), ['word', 'rule', 'two']);
});

test('a condition in a rule is not confused with its actual target', () => {
  const rule = { from: 'x', to: 'y', alsoHas: 'z', alsoLacks: 'w', score: -2 };
  const labels = { x: { label: 'X' }, y: { label: 'Y' }, z: { label: 'Z' }, w: { label: 'W' } };
  assert.equal(ruleSentence(rule, 'trait', labels),
    'Человек с чертой «X» оценивает человека с чертами «Y» и «Z» и без черты «W» на −2.');
});
