import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangeConflict } from '../conflict-layout.mjs';
import { screenToWorld, pointInPolygon, findDropTarget } from '../conflict-drag.mjs';
import { cloudOutline } from '../conflict-layout.mjs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

test('real proximity handles a dense 64-person conflict without overlapping circles', () => {
  const require = createRequire(import.meta.url);
  const { buildSync } = require('esbuild');
  const code = buildSync({ stdin: { contents: "export { arrangeProximity } from './proximity-layout.js';", resolveDir: fileURLToPath(new URL('..', import.meta.url)) }, bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', code)(require, module, module.exports);
  const people = Array.from({ length: 64 }, (_, i) => ({ id: String(i), name: 'Участник ' + i }));
  const snapshot = { sides: { a: { people: people.slice(0, 12) }, b: { people: people.slice(12, 20) } }, candidates: people.slice(20).map(person => ({ person })) };
  const relation = (a, b) => ({ level: Math.floor(Number(a) / 4) === Math.floor(Number(b) / 4) ? 3 : 0 });
  const layout = arrangeConflict(snapshot, relation, module.exports.arrangeProximity);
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
