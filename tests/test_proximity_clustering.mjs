import test from 'node:test';
import assert from 'node:assert/strict';
import { buildProximityTies, clusterProximityPeople } from '../src/graph/proximity-clustering.mjs';

const people = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id }));
const relation = records => (a, b) => ({ level: records[a + b] ?? records[b + a] ?? 0 });

test('base ties use the weaker direction and exclude zero or negative relationships', () => {
  const edges = buildProximityTies(people, relation({ ab: 4, ba: 1, ac: 3, ca: -1, ad: 2 }));
  assert.deepEqual(edges.map(e => [e.source, e.target, e.weight, e.clusterWeight]), [['a', 'b', 1, 1], ['a', 'd', 2, 2]]);
});

test('triangle weights match the preview formula and keep an unsupported bridge', () => {
  const input = relation({ ab: 2, bc: 2, ac: 2, cd: 1 });
  const edges = buildProximityTies(people, input, 'triangles');
  assert.equal(edges.length, 4);
  for (const edge of edges.slice(0, 3)) {
    assert.equal(edge.triangles, 1);
    assert.ok(Math.abs(edge.clusterWeight - 2 * (1 + 1 / 0.75)) < 1e-10);
    assert.equal(edge.weight, 2);
  }
  const bridge = edges.find(e => e.target === 'd');
  assert.equal(bridge.triangles, 0);
  assert.equal(bridge.clusterWeight, 1);
});

test('proximity uses triplets by default', () => {
  const input = relation({ ab: 2, ac: 2, bc: 2, cd: 1 });
  assert.deepEqual(buildProximityTies(people, input), buildProximityTies(people, input, 'triangles'));
  assert.notDeepEqual(buildProximityTies(people, input), buildProximityTies(people, input, 'relations'));
  assert.deepEqual(clusterProximityPeople(people, input), clusterProximityPeople(people, input, 'triangles'));
});

test('triangle-free graphs, empty graphs and isolated people stay finite and complete', () => {
  for (const input of [relation({}), relation({ ab: 1, bc: 2 })]) {
    assert.deepEqual(buildProximityTies(people, input, 'triangles'), buildProximityTies(people, input));
    const result = clusterProximityPeople(people, input, 'triangles');
    assert.deepEqual(result.groups.flat().sort(), people.map(p => p.id));
    result.edges.forEach(e => assert.ok(Number.isFinite(e.clusterWeight)));
  }
  assert.deepEqual(clusterProximityPeople([], relation({})), { edges: [], groups: [] });
});

test('both methods are repeatable and do not change inputs or pair scores', () => {
  const frozen = Object.freeze(people.map(p => Object.freeze({ ...p })));
  const input = relation({ ab: 2, ac: 2, bc: 2, cd: 1, de: 3 });
  for (const method of ['relations', 'triangles']) {
    const first = clusterProximityPeople(frozen, input, method);
    assert.deepEqual(first, clusterProximityPeople(frozen, input, method));
    assert.equal(new Set(first.groups.flat()).size, people.length);
    assert.deepEqual(first.groups.flat().sort(), people.map(p => p.id));
  }
  assert.equal(input('a', 'b').level, 2);
});
