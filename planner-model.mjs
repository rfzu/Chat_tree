// Pure planner state. No DOM, storage or changes to the ordinary map.
export const PLANNER_TYPES = Object.freeze([
  Object.freeze({ id: 'concert', label: 'Концерт' }),
  Object.freeze({ id: 'houseparty', label: 'Вписка' }),
  Object.freeze({ id: 'hike', label: 'Поход' })
]);

export function createPlannerState() {
  return {
    type: 'hike',
    tolerance: 0,
    mustIds: [],
    inspectedId: null
  };
}

export function normalizePlannerState(state, people) {
  const defaults = createPlannerState();
  const source = state && typeof state === 'object' && !Array.isArray(state) ? state : {};
  const knownIds = new Set(people.map(person => person.id));
  const selectedIds = Array.isArray(source.mustIds) ? source.mustIds : [];
  const validIds = selectedIds.filter(id => typeof id === 'string' && knownIds.has(id));
  return {
    type: PLANNER_TYPES.some(type => type.id === source.type) ? source.type : defaults.type,
    tolerance: typeof source.tolerance === 'number' && Number.isFinite(source.tolerance)
      ? Math.max(0, Math.min(5, Math.round(source.tolerance))) : defaults.tolerance,
    mustIds: [...new Set(validIds)],
    inspectedId: typeof source.inspectedId === 'string' && knownIds.has(source.inspectedId)
      ? source.inspectedId : null
  };
}

const RELATION_WEIGHTS = Object.freeze({ trait: 1, event: 1.5, pair: 1.5, bond: 1.5 });

export function getPlanningRelation(relation, fromId, toId) {
  const source = relation(fromId, toId);
  const parts = source.parts.map(part => {
    const weight = RELATION_WEIGHTS[part.kind] ?? 1;
    return { ...part, weight, weightedScore: part.score * weight };
  });
  const raw = parts.reduce((sum, part) => sum + part.weightedScore, 0);
  return { fromId, toId, raw, level: Math.max(-5, Math.min(5, raw)), parts, known: parts.length > 0 };
}

export function getPlanningPair(relation, a, b) {
  if (a === b) return null;
  const outgoing = getPlanningRelation(relation, a, b);
  const incoming = getPlanningRelation(relation, b, a);
  return { a, b, outgoing, incoming,
    complete: outgoing.known && incoming.known,
    hasUnknown: !outgoing.known || !incoming.known };
}

export function assessCandidateRelations(relation, candidateId, mustIds) {
  const pairs = [...new Set(mustIds)].filter(id => id !== candidateId)
    .map(id => getPlanningPair(relation, candidateId, id));
  const directions = pairs.flatMap(pair => [pair.outgoing, pair.incoming]);
  const known = directions.filter(direction => direction.known);
  return {
    worstKnown: known.length ? Math.min(...known.map(d => d.level)) : null,
    meanKnown: known.length ? known.reduce((sum, d) => sum + d.level, 0) / known.length : null,
    completePairs: pairs.filter(pair => pair.complete).length,
    hasUnknown: directions.some(direction => !direction.known),
    reasons: { directions: known, unknownDirections: directions.filter(d => !d.known) }
  };
}

const TYPE_SIGNALS = {
  concert: { traits: ['metal', 'trve', 'aspid', 'aspid-fan', 'goth', 'goth-king', 'offline-goth', 'raver', 'emo'], events: [] },
  houseparty: { traits: [], events: ['ment-bday', 'ment-ny', 'olegovich-bday', 'sober-movie-night'] },
  hike: { traits: ['hiker'], events: [] }
};

export function getTypeAffinity(person, type) {
  const signals = TYPE_SIGNALS[type] || { traits: [], events: [] };
  const traits = signals.traits.filter(id => (person.traits || []).includes(id));
  const events = signals.events.filter(id => (person.events || []).includes(id));
  return { score: traits.length || events.length ? 1 : 0, traits, events };
}

export function classifyCandidate(assessment, mustCount, tolerance, affinity, triplets = []) {
  if (assessment.worstKnown !== null && assessment.worstKnown < -tolerance) return 'separate';
  if (assessment.worstKnown !== null && assessment.worstKnown < 0) return 'caution';
  // A strong core can support a guest despite unknown ties to the rest.
  if (affinity >= 1 && triplets.some(triplet => triplet.strength >= 2)) return 'definite';
  if (mustCount > 0 && assessment.completePairs === mustCount && assessment.worstKnown >= 1 &&
      (assessment.meanKnown >= 2 || affinity >= 1)) return 'definite';
  return 'possible';
}

export const PLANNER_GROUPS = Object.freeze({
  definite: 'Точно звать', possible: 'Можно звать', caution: 'С оговорками', separate: 'Лучше отдельно'
});

export function findCandidateTriplets(candidateId, assessment, confirmedPairs) {
  const positive = new Map(assessment.reasons.directions.filter(direction => direction.level > 0)
    .map(direction => [direction.fromId + '>' + direction.toId, direction.level]));
  const connected = id => positive.has(candidateId + '>' + id) && positive.has(id + '>' + candidateId);
  return confirmedPairs.filter(([a, b]) => connected(a) && connected(b))
    .map(([a, b, strength]) => ({ ids: [candidateId, a, b], strength: Math.min(strength,
      positive.get(candidateId + '>' + a), positive.get(a + '>' + candidateId),
      positive.get(candidateId + '>' + b), positive.get(b + '>' + candidateId)) }))
    .sort((a, b) => b.strength - a.strength);
}

export function recommendGuests({ people, relation, state }) {
  const normalized = normalizePlannerState(state, people);
  const groups = Object.fromEntries(Object.keys(PLANNER_GROUPS).map(key => [key, []]));
  const snapshot = { ready: normalized.mustIds.length > 0, candidates: [], groups, mustWarnings: [], mustUnknownPairs: [] };
  if (!snapshot.ready) return snapshot;
  Object.assign(snapshot, assessConfirmedCompany(relation, normalized.mustIds, normalized.tolerance));
  const confirmedPairs = [];
  normalized.mustIds.forEach((a, index) => normalized.mustIds.slice(index + 1).forEach(b => {
    const pair = getPlanningPair(relation, a, b);
    if (pair.complete && pair.outgoing.level > 0 && pair.incoming.level > 0)
      confirmedPairs.push([a, b, Math.min(pair.outgoing.level, pair.incoming.level)]);
  }));
  const compareKnown = (a, b) => a === b ? 0 : a === null ? 1 : b === null ? -1 : b - a;
  snapshot.candidates = people.filter(person => !normalized.mustIds.includes(person.id)).map(person => {
    const assessment = assessCandidateRelations(relation, person.id, normalized.mustIds);
    const affinity = getTypeAffinity(person, normalized.type);
    const triplets = findCandidateTriplets(person.id, assessment, confirmedPairs);
    return { id: person.id, ...assessment, affinity: affinity.score,
      triplets,
      tripletStrength: triplets.reduce((sum, triplet) => sum + triplet.strength, 0),
      bucket: classifyCandidate(assessment, normalized.mustIds.length, normalized.tolerance, affinity.score, triplets),
      reasons: { ...assessment.reasons, affinity } };
  }).sort((a, b) => b.affinity - a.affinity || b.triplets.length - a.triplets.length || b.tripletStrength - a.tripletStrength || compareKnown(a.worstKnown, b.worstKnown) ||
    compareKnown(a.meanKnown, b.meanKnown) || a.id.localeCompare(b.id, 'en', { numeric: true }));
  snapshot.candidates.forEach(candidate => groups[candidate.bucket].push(candidate.id));
  return snapshot;
}

export function assessConfirmedCompany(relation, mustIds, tolerance) {
  const mustWarnings = [];
  const mustUnknownPairs = [];
  mustIds.forEach((a, index) => mustIds.slice(index + 1).forEach(b => {
    const pair = getPlanningPair(relation, a, b);
    const directions = [pair.outgoing, pair.incoming];
    const negative = directions.filter(d => d.known && d.level < 0);
    if (negative.length) mustWarnings.push({ a, b, directions: negative,
      exceedsTolerance: negative.some(d => d.level < -tolerance) });
    if (pair.hasUnknown) mustUnknownPairs.push({ a, b,
      directions: directions.filter(d => !d.known) });
  }));
  return { mustWarnings, mustUnknownPairs };
}
