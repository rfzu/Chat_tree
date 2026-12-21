import test from 'node:test';
import assert from 'node:assert/strict';
import { stackProximity, mobileProximityWidth } from '../src/graph/mobile-proximity-layout.mjs';

test('mobile sectors keep membership, fit the width and stack without overlap', () => {
  const positions = {};
  const clusters = [25, 21, 13, 3, 2].map((size, group) => ({
    id: 'group-' + group,
    ids: Array.from({ length: size }, (_, i) => {
      const id = group + '-' + i;
      positions[id] = { x: Math.cos(i * 2.4) * (50 + i * 7), y: Math.sin(i * 2.4) * (50 + i * 7) };
      return id;
    })
  }));
  const original = JSON.stringify({ positions, clusters });
  const mobile = stackProximity({ positions, clusters });
  assert.equal(JSON.stringify({ positions, clusters }), original);
  assert.equal(mobile.clusters, clusters);
  assert.deepEqual(Object.keys(mobile.positions).sort(), Object.keys(positions).sort());
  let previousBottom = -Infinity;
  for (const cluster of clusters) {
    const nodes = cluster.ids.map(id => mobile.positions[id]);
    const top = Math.min(...nodes.map(p => p.y));
    assert.ok(top - previousBottom >= 220);
    previousBottom = Math.max(...nodes.map(p => p.y));
    nodes.forEach(p => {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
      assert.ok(p.x >= 80 && p.x <= mobileProximityWidth - 80);
    });
    nodes.forEach((a, index) => nodes.slice(index + 1).forEach(b => {
      assert.ok(Math.abs(a.x - b.x) >= 145 || Math.abs(a.y - b.y) >= 133, 'portraits/names overlap');
    }));
  }
});

test('empty sectors and coincident nodes produce finite positions', () => {
  const empty = stackProximity({ positions: {}, clusters: [] });
  assert.deepEqual(empty.positions, {});
  const mobile = stackProximity({ positions: { a: { x: 0, y: 0 }, b: { x: 0, y: 0 } },
    clusters: [{ ids: [] }, { ids: ['a', 'b'] }] });
  assert.ok(Number.isFinite(mobile.positions.a.x));
  assert.ok(Math.abs(mobile.positions.a.y - mobile.positions.b.y) >= 133);
});
