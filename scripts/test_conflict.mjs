import test from 'node:test';
import assert from 'node:assert/strict';
import { createConflictState, normalizeConflictState, assignPerson, removePerson, setPosition } from '../conflict-model.mjs';

const people = [{ id: '1' }, { id: '2' }];
const traits = [{ id: 'sober' }];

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
  assert.equal(positioned.sides.a.positionTraitId, 'sober');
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
  assert.deepEqual(result.sides.a, { personIds: ['1'], positionTraitId: 'sober' });
  assert.deepEqual(result.sides.b, { personIds: ['2'], positionTraitId: null });
  assert.equal(result.inspectedId, '2');
  assert.deepEqual(source, original);
  assert.equal(normalizeConflictState({ inspectedId: 'missing' }, people, traits).inspectedId, null);
});
