import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANNER_TYPES, createPlannerState, normalizePlannerState } from '../planner-model.mjs';

const people = Object.freeze([
  Object.freeze({ id: '1', name: 'Первый' }),
  Object.freeze({ id: '2', name: 'Второй' }),
  Object.freeze({ id: '3', name: 'Третий' })
]);

test('planner offers exactly the three agreed types', () => {
  assert.deepEqual(PLANNER_TYPES, [
    { id: 'concert', label: 'Концерт' },
    { id: 'houseparty', label: 'Вписка' },
    { id: 'hike', label: 'Поход' }
  ]);
});

test('initial state has a hike, tolerance 2 and no confirmed guests', () => {
  assert.deepEqual(createPlannerState(), {
    type: 'hike', tolerance: 2, mustIds: [], inspectedId: null
  });
});

test('separate planner instances do not share their selected people', () => {
  const first = createPlannerState();
  const second = createPlannerState();
  first.mustIds.push('1');
  assert.deepEqual(second.mustIds, []);
});

test('normalization retains each valid type and replaces invalid input with defaults', () => {
  for (const { id } of PLANNER_TYPES) {
    assert.equal(normalizePlannerState({ type: id }, people).type, id);
  }
  for (const input of [undefined, null, [], 'bad', { type: 'unknown' }]) {
    assert.deepEqual(normalizePlannerState(input, people), createPlannerState());
  }
});

test('tolerance rounds to an integer, respects limits and rejects non-numbers', () => {
  for (const [input, expected] of [[0, 0], [5, 5], [-2, 0], [8, 5], [2.4, 2], [2.6, 3]]) {
    assert.equal(normalizePlannerState({ tolerance: input }, people).tolerance, expected);
  }
  for (const input of [undefined, null, '3', NaN, Infinity, -Infinity]) {
    assert.equal(normalizePlannerState({ tolerance: input }, people).tolerance, 2);
  }
});

test('confirmed IDs are unique, known strings and preserve selection order', () => {
  const state = Object.freeze({
    type: 'concert',
    tolerance: 3,
    mustIds: Object.freeze(['2', 'missing', '1', '2', 3, null, '3']),
    inspectedId: '1'
  });
  const normalized = normalizePlannerState(state, people);
  assert.deepEqual(normalized, {
    type: 'concert', tolerance: 3, mustIds: ['2', '1', '3'], inspectedId: '1'
  });
  assert.deepEqual(state.mustIds, ['2', 'missing', '1', '2', 3, null, '3']);
  normalized.mustIds.push('another');
  assert.equal(state.mustIds.length, 7);
});

test('invalid selection and unknown inspected people do not enter the state', () => {
  for (const mustIds of [undefined, null, '1', 42]) {
    assert.deepEqual(normalizePlannerState({ mustIds }, people).mustIds, []);
  }
  for (const inspectedId of ['missing', 1, null, undefined]) {
    assert.equal(normalizePlannerState({ inspectedId }, people).inspectedId, null);
  }
  assert.deepEqual(normalizePlannerState({ mustIds: ['1'], inspectedId: '1' }, []), createPlannerState());
});
