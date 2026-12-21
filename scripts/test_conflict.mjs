import { recommendConflictPerks } from '../src/conflict/conflict-recommendations.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { assessPosition } from '../src/conflict/conflict-position.mjs';
import { assessConflictCandidate } from '../src/conflict/conflict-model.mjs';
import { buildConflictSnapshot } from '../src/conflict/conflict-model.mjs';
import { describeConflictCandidate } from '../src/conflict/conflict-report.mjs';
import { assessSideRelations } from '../src/conflict/conflict-model.mjs';
import { createConflictState, normalizeConflictState, assignPerson, removePerson, setPosition, removePosition } from '../src/conflict/conflict-model.mjs';

const people = [{ id: '1' }, { id: '2' }];
const traits = [{ id: 'sober' }];

test('report explains competing motives without invented friendships or probabilities', () => {
  const data = { people: [{ id: 'c', name: 'Кандидат', traits: ['sober'] }, { id: 'f', name: 'Друг' }], traits: [{ id: 'sober', label: 'бросил пить' }], traitRules: [] };
  const state = setPosition(assignPerson(createConflictState(), 'f', 'b'), 'a', 'sober');
  const assessment = assessConflictCandidate('c', state, data, () => ({ level: 2, parts: [{ score: 2, reason: 'приятель' }] }));
  const report = describeConflictCandidate(assessment, data);
  assert.equal(report.label, 'Скорее к А');
  assert.match(report.lines.join(' '), /бросил пить/);
  assert.match(report.lines.join(' '), /Друг.*Б/);
  assert.doesNotMatch(JSON.stringify(report), /%/);
});

test('snapshot partitions people once and only explicit assignment changes rosters', () => {
  const data = { people: [...people, { id: 'c', traits: ['sober'] }], traits, traitRules: [] };
  const state = setPosition(assignPerson(createConflictState(), '1', 'a'), 'a', 'sober');
  const original = structuredClone({ state, data });
  const relation = () => ({ level: 2, parts: [{ score: 2 }] });
  const first = buildConflictSnapshot(data, state, relation);
  assert.deepEqual(first.candidates.map(item => item.person.id), ['2', 'c']);
  assert.equal(first.candidates[1].tendency, 'a');
  assert.deepEqual(buildConflictSnapshot(data, state, relation), first);
  assert.deepEqual({ state, data }, original);
  const next = buildConflictSnapshot(data, assignPerson(state, 'c', 'a'), relation);
  assert.equal(next.sides.a.people.length, 2);
  assert.deepEqual(next.candidates.map(item => item.person.id), ['2']);
});

test('position can outweigh friendship and weak or negative alternatives stay neutral', () => {
  const data = { people: [{ id: 'c', traits: ['sober'] }], traitRules: [{ from: 'sober', to: 'alcoholic', score: -1 }] };
  let state = assignPerson(createConflictState(), 'friend', 'b');
  state = setPosition(setPosition(state, 'a', 'sober'), 'b', 'alcoholic');
  const relation = () => ({ level: 2, parts: [{ score: 2 }] });
  const result = assessConflictCandidate('c', state, data, relation);
  assert.equal(result.tendency, 'a');
  assert.equal(result.sides.b.relations.score, 2);
  assert.equal(result.sides.b.position.score, -3);
  state = assignPerson(assignPerson(createConflictState(), 'x', 'a'), 'y', 'b');
  assert.equal(assessConflictCandidate('c', state, data, relation).tendency, 'neutral');
  assert.equal(assessConflictCandidate('c', state, data, () => ({ level: -2, parts: [] })).tendency, 'neutral');
  assert.equal(assessConflictCandidate('c', state, data, (from, to) => ({ level: to === 'x' ? 0.5 : 0, parts: [] })).tendency, 'neutral');
  assert.equal(assessConflictCandidate('missing', state, data, relation), null);
});

test('position matches take priority and only unconditional opposition counts', () => {
  const data = { traitRules: [
    { from: 'sober', to: 'alcoholic', score: -1 },
    { from: 'alcoholic', to: 'sober', score: -1 },
    { from: 'sober', to: 'conditional', score: -1, alsoHas: 'extra' }
  ] };
  assert.equal(assessPosition({ traits: ['alcoholic'] }, 'sober', data).score, -3);
  assert.deepEqual(assessPosition({ traits: ['alcoholic'] }, 'sober', data).traitIds, ['alcoholic']);
  assert.equal(assessPosition({ traits: ['sober', 'alcoholic'] }, 'sober', data).score, 3);
  assert.equal(assessPosition({ traits: ['conditional'] }, 'sober', data).score, 0);
  assert.equal(assessPosition({ traits: ['sober'] }, null, data).score, 0);
});

test('side relations use outgoing scores and normalize by entire roster', () => {
  const relation = (from, to) => ({ level: from === 'c' && to !== 'unknown' ? 2 : -4, parts: to === 'unknown' ? [] : [{ score: 2 }] });
  assert.equal(assessSideRelations('c', ['1'], relation).score, 2);
  assert.equal(assessSideRelations('c', ['1', '2'], relation).score, 2);
  assert.equal(assessSideRelations('c', [], relation).score, 0);
  const missing = assessSideRelations('c', ['unknown'], () => ({ level: 0, parts: [] }));
  assert.deepEqual(missing.unknownIds, ['unknown']);
  assert.equal(missing.score, 0);
  assert.deepEqual(assessSideRelations('c', ['1'], () => ({ level: 0, parts: [{ score: 0 }] })).unknownIds, []);
  assert.equal(assessSideRelations('c', ['1', '2'], (from, to) => ({ level: to === '1' ? 3 : -5, parts: [{ score: 1 }] })).score, -1);
});

test('assignment transfers people once and position changes preserve source', () => {
  const original = createConflictState();
  const a = assignPerson(original, '1', 'a');
  const repeated = assignPerson(a, '1', 'a');
  assert.deepEqual(repeated.sides.a.personIds, ['1']);
  const b = assignPerson(repeated, '1', 'b');
  assert.deepEqual(b.sides.a.personIds, []);
  assert.deepEqual(b.sides.b.personIds, ['1']);
  assert.deepEqual(removePerson(b, '1'), original);
  const positioned = setPosition(b, 'a', 'sober');
  assert.equal(positioned.sides.a.positionTraitIds[0], 'sober');
  assert.deepEqual(setPosition(positioned, 'a', null), b);
  assert.deepEqual(original, createConflictState());
});

test('conflict normalizes malformed input and keeps instances independent', () => {
  const first = createConflictState();
  first.sides.a.personIds.push('1');
  assert.deepEqual(createConflictState().sides.a.personIds, []);
  for (const input of [null, undefined, 42, [], { sides: { a: { personIds: '1' } } }]) {
    assert.deepEqual(normalizeConflictState(input, people, traits), createConflictState());
  }
});

test('conflict removes unknown and duplicate IDs without mutating input', () => {
  const source = {
    sides: {
      a: { personIds: ['1', '1', 2, 'unknown'], positionTraitId: 'sober' },
      b: { personIds: ['1', '2'], positionTraitId: 'unknown' }
    },
    inspectedId: '2'
  };
  const original = structuredClone(source);
  const result = normalizeConflictState(source, people, traits);
  assert.deepEqual(result.sides.a, { personIds: ['1'], positionTraitIds: ['sober'] });
  assert.deepEqual(result.sides.b, { personIds: ['2'], positionTraitIds: [] });
  assert.equal(result.inspectedId, '2');
  assert.deepEqual(source, original);
  assert.equal(normalizeConflictState({ inspectedId: 'missing' }, people, traits).inspectedId, null);
});

test('multiple position perks remain unique, cancel conflicting motives and can be removed individually', () => {
  const data = { people: [{ id: 'c', traits: ['sober'] }], traitRules: [{ from: 'sober', to: 'alcoholic', score: -1 }] };
  let state = createConflictState();
  for (const id of ['sober', 'alcoholic', 'sober']) state = setPosition(state, 'a', id);
  assert.deepEqual(state.sides.a.positionTraitIds, ['sober', 'alcoholic']);
  const assess = input => assessConflictCandidate('c', input, data, () => ({ level: 0, parts: [] }));
  assert.equal(assess(state).tendency, 'neutral');
  const reduced = removePosition(state, 'a', 'alcoholic');
  assert.deepEqual(reduced.sides.a.positionTraitIds, ['sober']);
  assert.equal(assess(reduced).tendency, 'a');
});

test('perk recommendations rank shared perks of current members and skip active positions', () => {
  const data = {
    people: [
      { id: 'a1', traits: ['sober', 'books', 'books'] },
      { id: 'a2', traits: ['sober'] },
      { id: 'b1', traits: ['music'] },
      { id: 'candidate', traits: ['outside'] }
    ],
    traits: [
      { id: 'books', label: 'Книги' },
      { id: 'sober', label: 'Трезвость' },
      { id: 'music', label: 'Музыка' },
      { id: 'outside', label: 'Спорт' }
    ],
    traitRules: []
  };
  const relation = () => ({ level: 0, parts: [] });
  const recommend = state => recommendConflictPerks(buildConflictSnapshot(data, state, relation), data);
  const sideA = assignPerson(assignPerson(createConflictState(), 'a1', 'a'), 'a2', 'a');
  assert.deepEqual(recommend(sideA), {
    a: [{ trait: data.traits[1], count: 2, total: 2 }, { trait: data.traits[0], count: 1, total: 2 }],
    b: []
  });

  const bothSides = assignPerson(setPosition(sideA, 'a', 'sober'), 'b1', 'b');
  assert.deepEqual(recommend(bothSides), {
    a: [{ trait: data.traits[0], count: 1, total: 2 }],
    b: [{ trait: data.traits[2], count: 1, total: 1 }]
  });
});
