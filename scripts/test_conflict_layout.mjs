import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangeConflict } from '../conflict-layout.mjs';

test('conflict reuses proximity on separate rosters and keeps candidate communities intact', () => {
  const calls = [];
  const proximity = people => {
    calls.push(people.map(person => person.id));
    return { positions: Object.fromEntries(people.map((person, i) => [person.id, { x: i * 120, y: i * 80 }])), clusters: [{ id: 'g', ids: people.map(person => person.id) }] };
  };
  const snapshot = { sides: { a: { people: [{ id: 'a' }] }, b: { people: [] } }, candidates: [{ person: { id: 'x' }, tendency: 'a' }, { person: { id: 'y' }, tendency: 'b' }] };
  const result = arrangeConflict(snapshot, () => 0, proximity);
  assert.deepEqual(calls, [['a'], [], ['x', 'y']]);
  assert.equal(result.positions.y.x - result.positions.x.x, 120);
  assert.equal(result.positions.y.y - result.positions.x.y, 80);
  assert.ok(result.areas.a.bounds.x + result.areas.a.bounds.width < result.areas.b.bounds.x);
  assert.ok(result.positions.x.y > result.areas.a.bounds.height);
  assert.equal(result.areas.a.outline.length, 96);
  assert.ok(Object.values(result.positions).every(point => Number.isFinite(point.x) && Number.isFinite(point.y)));
  const empty = arrangeConflict({ sides: { a: { people: [] }, b: { people: [] } }, candidates: [] }, () => 0, proximity);
  assert.deepEqual(empty.positions, {});
});
