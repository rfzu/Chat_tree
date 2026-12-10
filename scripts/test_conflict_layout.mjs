import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangeConflict } from '../conflict-layout.mjs';
import { screenToWorld, pointInPolygon, findDropTarget } from '../conflict-drag.mjs';
import { cloudOutline } from '../conflict-layout.mjs';

test('drop detection follows the entire cloud and camera transform', () => {
  const bounds = { x: 100, y: 200, width: 440, height: 280 };
  const areas = { a: { outline: cloudOutline(bounds), positionSlot: { x: 150, y: 230, width: 200, height: 40 } }, b: { outline: cloudOutline({ ...bounds, x: 900 }), positionSlot: { x: 950, y: 230, width: 200, height: 40 } } };
  const point = screenToWorld({ x: 500, y: 780 }, { left: 20, top: 40 }, { x: 80, y: 140 }, 2);
  assert.deepEqual(point, { x: 200, y: 300 });
  assert.equal(findDropTarget(point, 'person', areas), 'a');
  assert.equal(findDropTarget(point, 'trait', areas), null);
  assert.equal(findDropTarget({ x: 170, y: 250 }, 'trait', areas), 'a');
  assert.equal(findDropTarget({ x: -100, y: -100 }, 'person', areas), null);
  assert.equal(pointInPolygon({ x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]), true);
});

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
