import test from 'node:test';
import assert from 'node:assert/strict';
import { createConflictState, normalizeConflictState } from '../conflict-model.mjs';

const people = [{ id: '1' }, { id: '2' }];
const traits = [{ id: 'sober' }];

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
