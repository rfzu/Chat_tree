import test from 'node:test';
import assert from 'node:assert/strict';
import { mergePairEdges } from '../src/map/map-edges.mjs';
import { escapeHtml } from '../src/core/html.mjs';

const byId = { a: { name: 'A' }, b: { name: 'B' } };

test('asymmetric edges keep the stronger direction and both reasons', () => {
  const edges = [{ from: 'a', to: 'b', score: 2 }, { from: 'b', to: 'a', score: -4 }];
  const relation = from => {
    const level = from === 'a' ? 2 : -4;
    return { level, parts: [{ reason: from, score: level }] };
  };
  const result = mergePairEdges(edges, { byId, relation }, null);
  assert.equal(result.length, 1);
  const [edge] = result;
  assert.equal(edge.from, 'b');
  assert.equal(edge.arrows, true);
  assert.equal(edge.label, '−4 / +2');
  assert.equal(edge.title, 'A → B: +2\na +2\n\nB → A: −4\nb −4');
});

test('scoped edges clamp the reverse score and label only selected symmetric pairs', () => {
  const scope = { type: 'event', id: 'one' };
  const contributions = (from, to, filter) => {
    assert.equal(filter, scope);
    return [{ reason: 'one', score: 7 }];
  };
  const edges = [{ from: 'a', to: 'b', score: 5 }];
  const model = { byId, contributions };
  const [edge] = mergePairEdges(edges, model, 'b', scope);
  assert.equal(edge.arrows, false);
  assert.equal(edge.label, '+5');
  assert.equal(mergePairEdges(edges, model, null, scope)[0].label, '');
});

test('HTML escaping handles missing values, quotes and markup', () => {
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(`<&"'>`), '&lt;&amp;&quot;&#39;&gt;');
});
