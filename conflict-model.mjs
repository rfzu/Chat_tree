export function createConflictState() {
  return {
    sides: {
      a: { personIds: [], positionTraitId: null },
      b: { personIds: [], positionTraitId: null }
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
    if (traitIds.has(source?.positionTraitId)) {
      result.sides[side].positionTraitId = source.positionTraitId;
    }
  }
  if (typeof state?.inspectedId === 'string' && personIds.has(state.inspectedId)) {
    result.inspectedId = state.inspectedId;
  }
  return result;
}
