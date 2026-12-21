import { assessPositions } from './conflict-position.mjs';

export function createConflictState() {
  return {
    sides: {
      a: { personIds: [], positionTraitIds: [] },
      b: { personIds: [], positionTraitIds: [] }
    },
    inspectedId: null
  };
}

export function normalizeConflictState(state, people, traits) {
  const result = createConflictState();
  const personIds = new Set(people.map(person => person.id));
  const traitIds = new Set(traits.map(trait => trait.id));
  const assigned = new Set();
  for (const side of ['a', 'b']) {
    const source = state?.sides?.[side];
    const ids = Array.isArray(source?.personIds) ? source.personIds : [];
    result.sides[side].personIds = ids.filter(id => {
      if (typeof id !== 'string' || !personIds.has(id) || assigned.has(id)) return false;
      assigned.add(id);
      return true;
    });
    const positions = Array.isArray(source?.positionTraitIds) ? source.positionTraitIds : [source?.positionTraitId];
    result.sides[side].positionTraitIds = [...new Set(positions.filter(id => traitIds.has(id)))];
  }
  if (typeof state?.inspectedId === 'string' && personIds.has(state.inspectedId)) {
    result.inspectedId = state.inspectedId;
  }
  return result;
}

export function assignPerson(state, personId, side) {
  if (!['a', 'b'].includes(side)) return state;
  const result = removePerson(state, personId);
  result.sides[side].personIds.push(personId);
  return result;
}

export function removePerson(state, personId) {
  const result = structuredClone(state);
  for (const side of ['a', 'b']) {
    result.sides[side].personIds = result.sides[side].personIds.filter(id => id !== personId);
  }
  return result;
}

export function setPosition(state, side, traitId) {
  if (!['a', 'b'].includes(side)) return state;
  const result = structuredClone(state);
  const positions = result.sides[side].positionTraitIds;
  if (traitId === null) result.sides[side].positionTraitIds = [];
  else if (!positions.includes(traitId)) positions.push(traitId);
  return result;
}

export function removePosition(state, side, traitId) {
  if (!['a', 'b'].includes(side)) return state;
  const roster = state.sides[side];
  return { ...state, sides: { ...state.sides, [side]: {
    ...roster, positionTraitIds: roster.positionTraitIds.filter(id => id !== traitId)
  } } };
}

export function assessSideRelations(personId, memberIds, relation) {
  const members = [...new Set(memberIds)].filter(id => id !== personId);
  const directions = members.map(id => {
    const value = relation(personId, id);
    return { personId: id, level: value.level, parts: value.parts || [], known: Boolean(value.parts?.length) };
  });
  return {
    score: directions.reduce((sum, item) => sum + item.level, 0) / (members.length || 1),
    directions,
    unknownIds: directions.filter(item => !item.known).map(item => item.personId)
  };
}

export function assessConflictCandidate(personId, state, data, relation) {
  const person = data.people.find(item => item.id === personId);
  if (!person) return null;
  const sides = {};
  for (const side of ['a', 'b']) {
    const roster = state.sides[side];
    const relations = assessSideRelations(personId, roster.personIds, relation);
    const position = assessPositions(person, roster.positionTraitIds, data);
    sides[side] = { relations, position, score: relations.score + position.score };
  }
  return { person, sides, tendency: classifyTendency(sides.a.score, sides.b.score) };
}

export function classifyTendency(a, b) {
  if (a > 0 && a - b >= 1) return 'a';
  if (b > 0 && b - a >= 1) return 'b';
  return 'neutral';
}

export function buildConflictSnapshot(data, state, relation) {
  const normalized = normalizeConflictState(state, data.people, data.traits);
  const byId = new Map(data.people.map(person => [person.id, person]));
  const assigned = new Set([...normalized.sides.a.personIds, ...normalized.sides.b.personIds]);
  const sides = {};
  for (const side of ['a', 'b']) {
    sides[side] = {
      people: normalized.sides[side].personIds.map(id => byId.get(id)),
      positions: data.traits.filter(trait => normalized.sides[side].positionTraitIds.includes(trait.id))
    };
  }
  const candidates = data.people.filter(person => !assigned.has(person.id))
    .map(person => assessConflictCandidate(person.id, normalized, data, relation));
  const selectedPerson = byId.get(normalized.inspectedId);
  const inspected = selectedPerson ? assessConflictCandidate(selectedPerson.id, normalized, data, relation) : null;
  const inspectedSide = ['a', 'b'].find(side => normalized.sides[side].personIds.includes(normalized.inspectedId)) || null;
  return { state: normalized, sides, candidates, inspected, inspectedSide };
}
