import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANNER_TYPES, createPlannerState, normalizePlannerState } from '../src/planner/planner-model.mjs';
import { getPlanningRelation } from '../src/planner/planner-model.mjs';
import { getPlanningPair } from '../src/planner/planner-model.mjs';
import { assessCandidateRelations } from '../src/planner/planner-model.mjs';
import { getTypeAffinity } from '../src/planner/planner-model.mjs';
import { classifyCandidate } from '../src/planner/planner-model.mjs';
import { recommendGuests } from '../src/planner/planner-model.mjs';
import { assessConfirmedCompany } from '../src/planner/planner-model.mjs';
import { describeCandidate, buildPlannerReport } from '../src/planner/planner-report.mjs';
import { layoutPlannerCore } from '../src/planner/planner-layout.mjs';
import { layoutPlanner } from '../src/planner/planner-layout.mjs';
import { plannerInitials, plannerFallbackPhoto } from '../src/planner/planner-portrait.mjs';

test('fallback portraits retain emoji code points and escape SVG text', () => {
  assert.equal(plannerInitials('  🌲 Лесной путешественник  '), '🌲Л');
  assert.equal(plannerInitials(''), '');
  const svg = decodeURIComponent(plannerFallbackPhoto('🌲 <имя').split(',').slice(1).join(','));
  assert.ok(svg.includes('🌲&lt;'));
  assert.ok(!svg.includes('<имя'));
});

const densePeople = Array.from({ length: 64 }, (_, i) => ({ id: String(i + 1),
  name: i % 2 ? '🌲 Участник с очень длинным именем ' + i : 'Участник ' + i,
  traits: [], events: [] }));

function assertSafeLayout(snapshot, mustIds) {
  const layout = layoutPlanner(snapshot, mustIds);
  const expected = [...mustIds, ...snapshot.groups.definite, ...snapshot.groups.possible, ...snapshot.groups.caution];
  assert.deepEqual(new Set(layout.nodes.map(n => n.id)), new Set(expected));
  assert.equal(layout.nodes.length, expected.length);
  layout.nodes.forEach((a, i) => {
    assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y));
    layout.nodes.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 127.9));
  });
}

test('64 people with twelve anchors fit even when every candidate occupies one ring', () => {
  const mustIds = densePeople.slice(0, 12).map(p => p.id);
  for (const [score, bucket] of [[2, 'definite'], [0, 'possible'], [-1, 'caution'], [-4, 'separate']]) {
    const state = { ...createPlannerState(), mustIds, tolerance: 2 };
    const snapshot = recommendGuests({ people: densePeople, state,
      relation: () => ({ parts: [{ kind: 'trait', score, reason: 'fixture' }] }) });
    assert.equal(snapshot.candidates.length, 52);
    assert.equal(snapshot.groups[bucket].length, 52);
    assertSafeLayout(snapshot, mustIds);
    const report = buildPlannerReport({ state, snapshot, people: densePeople });
    if (bucket !== 'possible') densePeople.forEach(p => assert.ok(report.plainText.includes(p.name)));
    assert.ok(!report.blocks.some(b => b.kind === 'possible'));
  }
});

test('dense asymmetric unknown and conflicting company recomputes without losing anchors', () => {
  const mustIds = densePeople.slice(0, 12).map(p => p.id);
  const relation = (a, b) => ({ parts: a === '1' && b === '2'
    ? [{ kind: 'pair', score: -3, reason: 'Конфликт выбранных' }]
    : a === '13' && b === '1' ? [{ kind: 'pair', score: -2, reason: 'Риск кандидата' }]
    : Number(a) % 2 ? [] : [{ kind: 'trait', score: 1, reason: 'Интерес' }] });
  const state = { ...createPlannerState(), mustIds, tolerance: 0 };
  const strict = recommendGuests({ people: densePeople, relation, state });
  assert.ok(strict.groups.separate.includes('13'));
  assert.equal(strict.mustWarnings.length, 1);
  assert.equal(strict.mustWarnings[0].exceedsTolerance, true);
  assert.ok(strict.mustUnknownPairs.length > 0);
  assertSafeLayout(strict, mustIds);
  const relaxedState = { ...state, tolerance: 5 };
  const relaxed = recommendGuests({ people: densePeople, relation, state: relaxedState });
  assert.equal(relaxed.groups.separate.length, 0);
  assert.ok(relaxed.groups.caution.includes('13'));
  assert.equal(relaxed.mustWarnings[0].exceedsTolerance, false);
  assert.equal(strict.mustWarnings[0].exceedsTolerance, true);
  assert.deepEqual(state.mustIds, mustIds);
  assertSafeLayout(relaxed, mustIds);
  const report = buildPlannerReport({ state: relaxedState, snapshot: relaxed, people: densePeople });
  assert.ok(report.blocks.find(b => b.kind === 'caution').text.includes(densePeople[12].name));
  assert.ok(!report.blocks.some(b => b.kind === 'possible' || b.kind === 'tolerance'));
});

const people = Object.freeze([
  Object.freeze({ id: '1', name: 'Первый' }),
  Object.freeze({ id: '2', name: 'Второй' }),
  Object.freeze({ id: '3', name: 'Третий' })
]);

const relationFixture = records => (from, to) => ({
  level: 99, raw: 99, parts: records[from + '>' + to] || []
});

test('triplets require six positive directions, use weighted strength and prefer a cohesive candidate', () => {
  const roster = ['a', 'b', 'c', 'd'].map(id => ({ id, name: 'Участник ' + id }));
  const records = {};
  const connect = (a, b, score) => {
    records[a + '>' + b] = records[b + '>' + a] = [{ kind: 'pair', score, reason: 'друзья' }];
  };
  connect('a', 'b', 2);
  connect('c', 'a', 1); connect('c', 'b', 1);
  connect('d', 'a', 2); connect('d', 'b', 2);
  const state = { ...createPlannerState(), mustIds: ['a', 'b'] };
  const snapshot = recommendGuests({ people: roster, relation: relationFixture(records), state });
  const strong = snapshot.candidates.find(c => c.id === 'd');
  const weak = snapshot.candidates.find(c => c.id === 'c');
  assert.deepEqual(strong.triplets, [{ ids: ['d', 'a', 'b'], strength: 3 }]);
  assert.equal(weak.tripletStrength, 1.5);
  assert.equal(snapshot.candidates[0].id, 'd');
  const text = describeCandidate(strong, roster);
  assert.match(text, /хорошо вписывается в компанию «Участник a» и «Участник b»/);
  assert.doesNotMatch(text, /триплет/);
  assert.doesNotMatch(text, /[0-9×=→]/);
  delete records['a>b'];
  const open = recommendGuests({ people: roster, relation: relationFixture(records), state });
  assert.ok(open.candidates.every(c => c.triplets.length === 0));
  const single = recommendGuests({ people: roster, relation: relationFixture(records), state: { ...state, mustIds: ['a'] } });
  assert.ok(single.candidates.every(c => c.triplets.length === 0));
});

test('triplets can support incomplete outer ties but never override intolerance', () => {
  const roster = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id, name: id, traits: id === 'e' ? ['hiker'] : [] }));
  const records = {};
  for (const a of ['a', 'b', 'c', 'd', 'e']) for (const b of ['a', 'b', 'c', 'd', 'e']) {
    if (a !== b) records[a + '>' + b] = [{ kind: 'trait', score: 2, reason: 'общие интересы' }];
  }
  records['d>c'] = [{ kind: 'pair', score: -1, reason: 'ссора' }];
  delete records['a>e'];
  const state = { ...createPlannerState(), mustIds: ['a', 'b', 'c'] };
  const snapshot = recommendGuests({ people: roster, relation: relationFixture(records), state });
  const conflicted = snapshot.candidates.find(c => c.id === 'd');
  assert.ok(conflicted.triplets.length > 0);
  assert.equal(conflicted.bucket, 'separate');
  const hiker = snapshot.candidates.find(c => c.id === 'e');
  assert.ok(hiker.triplets.every(t => !t.ids.includes('a')));
  assert.equal(hiker.bucket, 'definite');
  assert.equal(hiker.hasUnknown, true);
  assert.match(describeCandidate(hiker, roster), /с остальными выбранными участниками пока мало данных/);
  assert.equal(snapshot.candidates[0].id, 'e');
  const relaxed = recommendGuests({ people: roster, relation: relationFixture(records), state: { ...state, tolerance: 2 } });
  assert.equal(relaxed.candidates.find(c => c.id === 'd').bucket, 'caution');
  const conflictText = describeCandidate(conflicted, roster);
  assert.match(conflictText, /ссора/);
  assert.doesNotMatch(conflictText, /триплет/);
  const cautionText = describeCandidate(relaxed.candidates.find(c => c.id === 'd'), roster);
  assert.match(cautionText, /ссора/);
  assert.match(cautionText, /хорошо вписывается в компанию/);
  assert.doesNotMatch(cautionText, /триплет/);
});

test('only a strong triplet plus type affinity promotes an otherwise possible guest', () => {
  const roster = ['a', 'b', 'c', 'strong', 'weak', 'unmatched'].map(id => ({ id, name: id,
    traits: ['strong', 'weak'].includes(id) ? ['hiker'] : [] }));
  const records = {};
  const connect = (a, b, score) => {
    records[a + '>' + b] = records[b + '>' + a] = [{ kind: 'trait', score, reason: 'общие интересы' }];
  };
  connect('a', 'b', 2);
  for (const id of ['strong', 'unmatched']) { connect(id, 'a', 2); connect(id, 'b', 2); }
  connect('weak', 'a', 1.9); connect('weak', 'b', 2);
  const state = { ...createPlannerState(), mustIds: ['a', 'b', 'c'] };
  const snapshot = recommendGuests({ people: roster, relation: relationFixture(records), state });
  const promoted = snapshot.candidates.find(c => c.id === 'strong');
  assert.equal(classifyCandidate(promoted, 3, 0, promoted.affinity), 'possible');
  assert.equal(promoted.bucket, 'definite');
  assert.ok(snapshot.groups.definite.includes('strong'));
  assert.equal(snapshot.candidates.find(c => c.id === 'weak').bucket, 'possible');
  assert.equal(snapshot.candidates.find(c => c.id === 'unmatched').bucket, 'possible');
  assert.match(buildPlannerReport({ state, snapshot, people: roster }).blocks.find(b => b.kind === 'definite').text, /strong/);
  records['strong>c'] = [{ kind: 'pair', score: -1, reason: 'ссора' }];
  const conflict = recommendGuests({ people: roster, relation: relationFixture(records), state });
  assert.equal(conflict.candidates.find(c => c.id === 'strong').bucket, 'separate');
  const relaxed = recommendGuests({ people: roster, relation: relationFixture(records), state: { ...state, tolerance: 2 } });
  assert.equal(relaxed.candidates.find(c => c.id === 'strong').bucket, 'caution');
  assert.deepEqual(state.mustIds, ['a', 'b', 'c']);
});

test('rings preserve categories and accommodate a crowded category without mutating input', () => {
  const snapshot = { ready: true, groups: { definite: Array.from({ length: 60 }, (_, i) => String(i + 10)), possible: ['3'], caution: ['4'], separate: ['5'] } };
  const original = JSON.stringify(snapshot);
  const layout = layoutPlanner(snapshot, ['1', '2']);
  assert.equal(layout.nodes.length, 64);
  assert.equal(new Set(layout.nodes.map(n => n.id)).size, 64);
  assert.equal(layout.nodes.some(n => n.id === '5'), false);
  assert.equal(JSON.stringify(snapshot), original);
  const definite = layout.nodes.filter(n => n.bucket === 'definite');
  definite.forEach((a, i) => definite.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 127.9)));
  assert.deepEqual(layoutPlanner({ ready: false }, []).nodes, []);
});

test('confirmed core handles zero, one, three and twelve guests without overlap', () => {
  for (const count of [0, 1, 3, 12]) {
    const ids = Array.from({ length: count }, (_, i) => String(i));
    const layout = layoutPlannerCore(ids);
    assert.equal(layout.nodes.length, count);
    assert.deepEqual(layoutPlannerCore(ids), layout);
    layout.nodes.forEach((a, i) => {
      assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y));
      layout.nodes.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 127.9));
    });
  }
});

test('report omits possible guests, formulas and tolerance while keeping concise conflict warnings', () => {
  const state = { ...createPlannerState(), mustIds: ['1'] };
  const snapshot = recommendGuests({ people, relation: relationFixture({ '2>1': [{ kind: 'pair', score: -1, reason: 'Ссора' }, { kind: 'trait', score: 1, reason: 'Интерес' }] }), state });
  const report = buildPlannerReport({ state, snapshot, people });
  assert.ok(report.plainText.includes('Второй'));
  assert.ok(!report.plainText.includes('Третий'));
  assert.match(report.plainText, /Ссора/);
  assert.doesNotMatch(report.plainText, /[0-9×=→]|Терпимость|Можно звать/);
  assert.ok(!report.blocks.some(b => ['possible', 'tolerance', 'unknown'].includes(b.kind)));
  assert.ok(buildPlannerReport({ state: createPlannerState(), people, snapshot: { ready: false } }).plainText.includes('Выберите'));
});

test('candidate summary combines real personal connections and interests without scores', () => {
  const relation = relationFixture({
    '2>1': [{ kind: 'pair', score: 2, reason: 'друзья' }, { kind: 'trait', score: 1, reason: 'скалолазы' }],
    '1>2': [{ kind: 'trait', score: 2, reason: 'скалолазы' }]
  });
  const state = { ...createPlannerState(), mustIds: ['1'] };
  const snapshot = recommendGuests({ people, relation, state });
  const description = describeCandidate(snapshot.candidates.find(c => c.id === '2'), people);
  assert.match(description, /личные связи: Первый/);
  assert.match(description, /сближает: друзья/);
  assert.match(description, /скалолазы/);
  assert.equal(description.split('скалолазы').length, 2);
  assert.doesNotMatch(description, /[0-9×=→]/);
  assert.ok(description.length < 180);
});

test('tension explains negative causes and their direction without numerical scores', () => {
  const relation = relationFixture({
    '2>1': [{ kind: 'pair', score: -2, reason: 'расстались плохо −2' }, { kind: 'trait', score: 1, reason: 'скалолазы' }],
    '1>2': [{ kind: 'event', score: -1, reason: 'ссора на вечеринке' }]
  });
  const state = { ...createPlannerState(), mustIds: ['1'] };
  const snapshot = recommendGuests({ people, relation, state });
  const description = describeCandidate(snapshot.candidates.find(c => c.id === '2'), people);
  assert.match(description, /со стороны «Второй» к «Первый»: расстались плохо/);
  assert.match(description, /со стороны «Первый» к «Второй»: ссора на вечеринке/);
  assert.doesNotMatch(description, /скалолазы|[0-9×=→−]/);
  const confirmedState = { ...state, mustIds: ['1', '2'] };
  const confirmed = recommendGuests({ people, relation, state: confirmedState });
  const report = buildPlannerReport({ state: confirmedState, snapshot: confirmed, people });
  assert.match(report.blocks.find(b => b.kind === 'warning').text, /ссора на вечеринке/);
  const unknown = recommendGuests({ people, state, relation: relationFixture({ '2>1': [{ kind: 'pair', score: -1 }] }) });
  assert.match(describeCandidate(unknown.candidates.find(c => c.id === '2'), people), /причина в базе не указана/);
});

test('confirmed guests remain chosen and warnings survive a relaxed tolerance', () => {
  const relation = relationFixture({ '1>2': [{ kind: 'pair', score: -1 }], '2>1': [{ kind: 'trait', score: 1 }] });
  const relaxed = assessConfirmedCompany(relation, ['1', '2'], 5);
  assert.equal(relaxed.mustWarnings.length, 1);
  assert.equal(relaxed.mustWarnings[0].exceedsTolerance, false);
  assert.equal(assessConfirmedCompany(relation, ['1', '2'], 0).mustWarnings[0].exceedsTolerance, true);
  const snapshot = recommendGuests({ people, relation, state: { ...createPlannerState(), mustIds: ['1', '2'] } });
  assert.deepEqual(snapshot.candidates.map(p => p.id), ['3']);
  assert.equal(snapshot.mustWarnings.length, 1);
  assert.equal(assessConfirmedCompany(relation, ['1', '2', '3'], 2).mustUnknownPairs.length, 2);
});

test('one snapshot partitions candidates once and does not infer a company from an empty core', () => {
  const relation = relationFixture({ '2>1': [{ kind: 'pair', score: -3 }] });
  const state = { ...createPlannerState(), mustIds: ['1'] };
  const snapshot = recommendGuests({ people, relation, state });
  assert.equal(snapshot.ready, true);
  assert.deepEqual(snapshot.groups.separate, ['2']);
  assert.deepEqual(snapshot.groups.possible, ['3']);
  assert.deepEqual(Object.values(snapshot.groups).flat().sort(), ['2', '3']);
  assert.equal(snapshot.candidates.some(p => p.id === '1'), false);
  assert.deepEqual(recommendGuests({ people, relation, state }), snapshot);
  const empty = recommendGuests({ people, relation: () => { throw Error('unnecessary call'); }, state: createPlannerState() });
  assert.equal(empty.ready, false);
  assert.equal(empty.candidates.length, 0);
});

test('categories respect inclusive weighted tolerance and incomplete evidence', () => {
  const score = value => ({ worstKnown: value, meanKnown: value, completePairs: 1 });
  assert.equal(classifyCandidate(score(-2), 1, 2, 1), 'caution');
  for (const value of [-2.5, -3]) assert.equal(classifyCandidate(score(value), 1, 2, 1), 'separate');
  assert.equal(classifyCandidate(score(-0.5), 1, 0, 1), 'separate');
  assert.equal(classifyCandidate(score(-5), 1, 5, 1), 'caution');
  assert.equal(classifyCandidate(score(1), 1, 2, 1), 'definite');
  assert.equal(classifyCandidate(score(1), 1, 2, 0), 'possible');
  assert.equal(classifyCandidate({ worstKnown: null, meanKnown: null, completePairs: 0 }, 1, 0, 1), 'possible');
  assert.equal(classifyCandidate({ ...score(3), completePairs: 0 }, 1, 0, 1), 'possible');
});

test('type affinity uses music perks for concerts and only hiker for hikes', () => {
  assert.equal(getTypeAffinity({ traits: ['goth', 'metal', 'raver'] }, 'concert').score, 1);
  assert.equal(getTypeAffinity({ events: ['skazka'] }, 'concert').score, 0);
  assert.equal(getTypeAffinity({ traits: ['climber', 'stalker', 'gym'], events: ['sleero-hike', 'shashlik'] }, 'hike').score, 0);
  assert.deepEqual(getTypeAffinity({ traits: ['hiker'] }, 'hike'), { score: 1, traits: ['hiker'], events: [] });
  assert.equal(getTypeAffinity({ events: ['ment-bday', 'ment-ny'] }, 'houseparty').score, 1);
  assert.equal(getTypeAffinity({}, 'houseparty').score, 0);
});

test('whole-company assessment preserves one negative among positives and ignores unknown zeros', () => {
  const relation = relationFixture({
    '3>1': [{ kind: 'pair', score: 3 }], '1>3': [{ kind: 'pair', score: 3 }],
    '3>2': [{ kind: 'pair', score: -3 }]
  });
  const result = assessCandidateRelations(relation, '3', ['1', '2', '1', '3']);
  assert.equal(result.worstKnown, -4.5);
  assert.equal(result.meanKnown, 1.5);
  assert.equal(result.completePairs, 1);
  assert.equal(result.hasUnknown, true);
  assert.equal(result.reasons.unknownDirections.length, 1);
  const unknown = assessCandidateRelations(relationFixture({}), '3', ['1']);
  assert.equal(unknown.worstKnown, null);
  assert.equal(unknown.meanKnown, null);
});

test('pairs retain different weighted directions and missing data', () => {
  const fixture = relationFixture({
    '1>2': [{ kind: 'pair', score: 2 }], '2>1': [{ kind: 'pair', score: -2 }]
  });
  const pair = getPlanningPair(fixture, '1', '2');
  assert.equal(pair.outgoing.level, 3);
  assert.equal(pair.incoming.level, -3);
  assert.equal(pair.complete, true);
  assert.equal(pair.hasUnknown, false);
  assert.equal(getPlanningPair(fixture, '1', '3').hasUnknown, true);
  const partial = getPlanningPair(relationFixture({ '1>2': [{ kind: 'trait', score: 1 }] }), '1', '2');
  assert.equal(partial.complete, false);
  assert.equal(partial.outgoing.known, true);
  assert.equal(partial.incoming.known, false);
  assert.equal(getPlanningPair(() => { throw Error('self called'); }, '1', '1'), null);
});

test('planning weights apply to original contributions before clamping', () => {
  for (const kind of ['event', 'pair', 'bond']) {
    const relation = relationFixture({ '1>2': [{ kind, score: 2, reason: 'Личное' }, { kind: 'trait', score: 1, reason: 'Перк' }] });
    const result = getPlanningRelation(relation, '1', '2');
    assert.equal(result.level, 4);
    assert.equal(result.parts[0].weight, 1.5);
    assert.equal(result.parts[1].weight, 1);
    assert.equal(result.parts[0].reason, 'Личное');
  }
});

test('negative and fractional weighted scores retain their precision', () => {
  const result = getPlanningRelation(relationFixture({ '1>2': [
    { kind: 'pair', score: -1 }, { kind: 'trait', score: 1 }
  ] }), '1', '2');
  assert.equal(result.raw, -0.5);
  assert.equal(result.level, -0.5);
  for (const sign of [-1, 1]) {
    const extreme = getPlanningRelation(relationFixture({ '1>2': [
      { kind: 'pair', score: sign * 4 }, { kind: 'event', score: sign * 4 }
    ] }), '1', '2');
    assert.equal(extreme.raw, sign * 12);
    assert.equal(extreme.level, sign * 5);
  }
});

test('weighted relations distinguish unknown from known zero and do not mutate parts', () => {
  assert.equal(getPlanningRelation(relationFixture({}), '1', '2').known, false);
  const part = Object.freeze({ kind: 'trait', score: 0, reason: 'Ноль' });
  const result = getPlanningRelation(() => ({ parts: Object.freeze([part]) }), '1', '2');
  assert.equal(result.known, true);
  assert.equal(result.level, 0);
  assert.equal(part.weight, undefined);
});

test('planner offers exactly the three agreed types', () => {
  assert.deepEqual(PLANNER_TYPES, [
    { id: 'concert', label: 'Концерт' },
    { id: 'houseparty', label: 'Вписка' },
    { id: 'hike', label: 'Поход' }
  ]);
});

test('initial state has a hike, zero default tolerance and no confirmed guests', () => {
  assert.deepEqual(createPlannerState(), {
    type: 'hike', tolerance: 0, mustIds: [], inspectedId: null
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

test('tolerance normalizes the slider range and defaults to zero', () => {
  for (const [input, expected] of [[0, 0], [2, 2], [5, 5], [-2, 0], [8, 5], [2.4, 2], [2.6, 3]]) {
    assert.equal(normalizePlannerState({ tolerance: input }, people).tolerance, expected);
  }
  for (const input of [undefined, null, '3', NaN, Infinity]) {
    assert.equal(normalizePlannerState({ tolerance: input }, people).tolerance, 0);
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

test('dense contradictory company stays finite, spaced and explicit when tolerance changes', () => {
  const crowd = Array.from({ length: 64 }, (_, index) => ({
    id: `p${index}`,
    name: `Участник с очень длинным именем номер ${index} ${'ы'.repeat(24)}`,
    photo: index % 5 === 0 ? undefined : ''
  }));
  const mustIds = crowd.slice(0, 12).map(person => person.id);
  const records = {
    'p0>p1': [{ kind: 'pair', score: -2, reason: 'Ссора в составе' }]
  };
  for (const person of crowd.slice(12)) records[`${person.id}>p0`] = [{ kind: 'pair', score: -1, reason: 'Напряжение' }];
  const relation = relationFixture(records);
  const state = { ...createPlannerState(), mustIds, tolerance: 2 };
  const snapshot = recommendGuests({ people: crowd, relation, state });
  assert.equal(snapshot.ready, true);
  assert.deepEqual(snapshot.groups.caution, crowd.slice(12).map(person => person.id));
  assert.deepEqual([...snapshot.groups.definite, ...snapshot.groups.possible, ...snapshot.groups.separate], []);
  assert.equal(new Set(snapshot.candidates.map(candidate => candidate.id)).size, 52);
  mustIds.forEach(id => assert.equal(snapshot.candidates.some(candidate => candidate.id === id), false));
  assert.equal(snapshot.mustWarnings.length, 1);
  assert.equal(snapshot.mustWarnings[0].exceedsTolerance, true);
  assert.ok(snapshot.mustUnknownPairs.length > 0);
  const layout = layoutPlanner(snapshot, mustIds);
  assert.equal(layout.nodes.length, 64);
  assert.equal(new Set(layout.nodes.map(node => node.id)).size, 64);
  layout.nodes.forEach(node => assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y)));
  for (const bucket of ['must', 'caution']) {
    const placed = layout.nodes.filter(node => node.bucket === bucket);
    placed.forEach((a, index) => placed.slice(index + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 127.9)));
  }
  const open = buildPlannerReport({ state, snapshot, people: crowd });
  const strictSnapshot = recommendGuests({ people: crowd, relation, state: { ...state, tolerance: 0 } });
  const strict = buildPlannerReport({ state: { ...state, tolerance: 0 }, snapshot: strictSnapshot, people: crowd });
  assert.equal(strictSnapshot.groups.separate.length, 52);
  assert.ok(!open.blocks.some(block => block.kind === 'tolerance'));
  assert.ok(open.plainText.includes(crowd[20].name));
  assert.ok(!strict.blocks.some(block => block.kind === 'caution' || block.kind === 'tolerance'));
  assert.ok(strict.blocks.find(block => block.kind === 'separate').text.includes(crowd[20].name));
  assert.deepEqual(state.mustIds, mustIds);
});

test('report groups shared reasons while keeping opposite directions separate', () => {
  const relation = relationFixture({
    '1>2': [{ kind: 'pair', score: -2, reason: 'не нравятся шутки' }],
    '1>3': [{ kind: 'pair', score: -2, reason: 'не нравятся шутки' }],
    '3>1': [{ kind: 'pair', score: -2, reason: 'не нравятся шутки' }]
  });
  const state = { ...createPlannerState(), mustIds: ['1'] };
  const snapshot = recommendGuests({ people, state, relation });
  const report = buildPlannerReport({ state, snapshot, people });
  const block = report.blocks.find(block => block.kind === 'separate');
  assert.deepEqual(block.rows, [
    { reason: 'не нравятся шутки', context: 'оценка от «Первый»', names: ['Второй', 'Третий'] },
    { reason: 'не нравятся шутки', context: 'оценка к «Первый»', names: ['Третий'] }
  ]);
  assert.match(report.plainText, /не нравятся шутки \(оценка от «Первый»\) — Второй, Третий/);
});
