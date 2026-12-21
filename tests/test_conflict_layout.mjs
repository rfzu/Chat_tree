import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangeConflict } from '../src/conflict/conflict-layout.mjs';
import { screenToWorld, pointInPolygon, findDropTarget, isCandidateDrop } from '../src/conflict/conflict-drag.mjs';
import { cloudOutline } from '../src/conflict/conflict-layout.mjs';

test('dense 64-person conflict has no overlapping circles', () => {
  const people = Array.from({ length: 64 }, (_, i) => ({ id: String(i), name: 'Участник ' + i }));
  const snapshot = { sides: { a: { people: people.slice(0, 12) }, b: { people: people.slice(12, 20) } }, candidates: people.slice(20).map((person, i) => ({ person, tendency: i < 24 ? 'a' : 'b' })) };
  const relation = (a, b) => ({ level: Math.floor(Number(a) / 4) === Math.floor(Number(b) / 4) ? 3 : 0 });
  const layout = arrangeConflict(snapshot, relation);
  assert.equal(Object.keys(layout.positions).length, 64);
  for (const side of ['a', 'b']) {
    for (const person of snapshot.sides[side].people) assert.ok(pointInPolygon(layout.positions[person.id], layout.areas[side].outline));
  }
  const positions = Object.values(layout.positions);
  for (let i = 0; i < positions.length; i++) {
    assert.ok(Number.isFinite(positions[i].x) && Number.isFinite(positions[i].y));
    for (const other of positions.slice(i + 1)) assert.ok(Math.hypot(positions[i].x - other.x, positions[i].y - other.y) >= 56);
  }
});

test('people and perks can be dropped anywhere inside the cloud after camera transform', () => {
  const bounds = { x: 100, y: 200, width: 440, height: 280 };
  const areas = { a: { outline: cloudOutline(bounds), positionSlot: { x: 150, y: 230, width: 200, height: 40 } }, b: { outline: cloudOutline({ ...bounds, x: 900 }), positionSlot: { x: 950, y: 230, width: 200, height: 40 } } };
  const point = screenToWorld({ x: 500, y: 780 }, { left: 20, top: 40 }, { x: 80, y: 140 }, 2);
  assert.deepEqual(point, { x: 200, y: 300 });
  assert.equal(findDropTarget(point, 'person', areas), 'a');
  assert.equal(findDropTarget(point, 'trait', areas), 'a');
  assert.equal(findDropTarget({ x: 170, y: 250 }, 'trait', areas), 'a');
  assert.equal(findDropTarget({ x: -100, y: -100 }, 'person', areas), null);
  assert.equal(pointInPolygon({ x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]), true);
});

test('conflict reuses proximity within sectors and moves candidates when their tendency changes', () => {
  const snapshot = {
    sides: { a: { people: [{ id: 'a' }] }, b: { people: [] } },
    candidates: [
      { person: { id: 'x' }, tendency: 'a' },
      { person: { id: 'y' }, tendency: 'b' },
      { person: { id: 'z' }, tendency: 'neutral' }
    ]
  };
  const relation = () => ({ level: 0 });
  const result = arrangeConflict(snapshot, relation);
  assert.equal(result.positions.z, undefined);
  assert.equal(result.positions.x.y, result.positions.y.y);
  assert.ok(result.positions.x.y > result.areas.a.bounds.height);
  assert.ok(result.positions.x.x < result.areas.b.bounds.x);
  assert.ok(result.positions.y.x > result.areas.b.bounds.x);
  snapshot.candidates[0].tendency = 'b';
  const moved = arrangeConflict(snapshot, relation);
  assert.ok(moved.positions.x.x > moved.areas.b.bounds.x);
});

test('empty conflict shows everyone below camps and accepts returns in that area', () => {
  const a = { people: [], positions: [] };
  const snapshot = { sides: { a, b: a }, candidates: [{ person: { id: 'x' }, tendency: 'neutral' }] };
  const relation = () => ({ level: 0 });
  const layout = arrangeConflict(snapshot, relation);
  assert.ok(isCandidateDrop(layout.positions.x, layout.areas.candidates.bounds));
  assert.equal(isCandidateDrop({ x: 20, y: 20 }, layout.areas.candidates.bounds), false);
  snapshot.sides.a = { people: [], positions: [{ id: 'perk' }] };
  assert.equal(arrangeConflict(snapshot, relation).positions.x, undefined);
});

test('center shows all eligible undecided people from the existing candidates', () => {
  const sides = { a: { people: [{ id: 'anchor' }] }, b: { people: [] } };
  const candidates = Array.from({ length: 6 }, (_, i) => ({
    person: { id: String(i) },
    tendency: 'neutral',
    sides: { a: { score: i === 1 ? -1 : i }, b: { score: i === 1 ? 0 : i } }
  }));
  const layout = arrangeConflict({ sides, candidates }, () => ({ level: 0 }));
  assert.deepEqual(Object.keys(layout.positions).sort(), ['1', '2', '3', '4', '5', 'anchor']);
  for (const id of ['1', '2', '3', '4', '5']) {
    assert.ok(layout.positions[id].x > layout.areas.a.bounds.width);
    assert.ok(layout.positions[id].x < layout.areas.b.bounds.x);
  }
});
