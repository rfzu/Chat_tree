import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRelations } from '../src/relations/relations.mjs';
import { createNight, linkType, nightPositions } from '../src/night/night-model.mjs';

const data = JSON.parse(readFileSync(new URL('../data.json', import.meta.url), 'utf8'));
const { relation } = createRelations(data);
const { sides, heroes } = createNight(data, relation);

test('В обоих составах только участники графа и каждый указан один раз', () => {
  const members = sides.flatMap(side => side.groups.flatMap(group => group.members));
  assert.deepEqual(sides.map(side => side.roster.length), [32, 32]);
  const peopleIds = new Set(data.people.map(person => person.id));
  assert.ok(members.every(([id]) => peopleIds.has(id)));
  assert.equal(heroes.size, members.length);
  assert.ok(members.every(row => row.length >= 6 && row.every(Boolean)));
  assert.deepEqual(sides.map(s => s.id), ['vampires', 'mages']);
  const allowed = new Set(['Вентру','Тореадор','Бруха','Тремер','Малкавиан','Гангрел','Носферату']);
  assert.ok(sides[0].groups.every(group => allowed.has(group.name)));
  assert.ok(heroes.get('44').tentative);
  assert.deepEqual(sides[1].roster.filter(h => h.group === 'Вербена').map(h => h.id).sort(), ['24','58','7']);
  assert.equal(new Set(members.map(row => row[1])).size, members.length);
});

test('У каждого клана и школы есть своё описание', () => {
  const groups = sides.flatMap(side => side.groups);
  assert.ok(groups.every(group => group.description?.trim()));
  assert.equal(new Set(groups.map(group => group.description)).size, groups.length);
  assert.ok(groups.every(group => group.summary?.trim()));
  assert.equal(new Set(groups.map(group => group.summary)).size, groups.length);
});

test('Отдельные круги без повторных рёбер, наложений и связей с чужим графом', () => {
  for (const { roster, edges } of sides) {
    const points = nightPositions(roster);
    assert.equal(points.size, 32);
    for (const [id, p] of points) {
      for (const [other, q] of points) {
        if (id !== other) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 80);
      }
    }
    const seen = new Set();
    for (const { a, b } of edges) {
      assert.ok(points.has(a) && points.has(b) && a !== b);
      const key = [a, b].sort().join(':');
      assert.ok(!seen.has(key));
      seen.add(key);
    }
  }
});

test('Взаимные +5 видны даже без личной записи, в том числе в разных лагерях', () => {
  const peaks = sides.flatMap(s => s.edges.filter(edge => edge.type === 'peak'));
  assert.ok(peaks.some(({ a, b }) => [a,b].includes('4') && [a,b].includes('24')));
  assert.notEqual(heroes.get('8').side, heroes.get('10').side);
  for (const a of heroes.values()) {
    for (const b of heroes.values()) {
      if (relation(a.id, b.id).level !== 5 || relation(b.id, a.id).level !== 5) continue;
      assert.ok(a.links.some(link => link.id === b.id && link.type === 'peak'));
      if (a.side === b.side) assert.ok(peaks.some(e => [e.a,e.b].includes(a.id) && [e.a,e.b].includes(b.id)));
    }
  }
});

test('Итоги направлены, порог сильной связи применяется в обе стороны', () => {
  const score = level => ({ level, parts: [] });
  assert.equal(linkType(score(5), score(2)), null);
  assert.equal(linkType(score(3), score(4)), 'strong');
  assert.equal(linkType(score(-2), score(1)), 'rift');
  assert.equal(linkType({ level: 0, parts: [{kind:'pair', score:1}] }, score(0)), 'detail');
  const link = heroes.get('1').links.find(l => l.id === '15');
  assert.deepEqual([link.out.level, link.back.level], [5,4]);
  assert.deepEqual(heroes.get('15').links.find(l => l.id === '1').out, link.back);
});
