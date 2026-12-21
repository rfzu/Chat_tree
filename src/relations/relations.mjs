const indexById = items => Object.fromEntries(items.map(item => [item.id, item]));
export const hasTrait = (person, id) => person.traits.includes(id);
export const hasEvent = (person, id) => person.events?.includes(id) ?? false;
export const clamp = value => Math.max(-5, Math.min(5, value));

function matchesRule(rule, viewer, subject, has, named) {
  if (rule.fromAll) return has(subject, rule.to);
  if (has(viewer, rule.from) === Boolean(rule.fromLacks)) return false;
  if ([].concat(rule.fromAlso || []).some(id => !has(viewer, id))) return false;
  if ([].concat(rule.fromAlsoLacks || []).some(id => has(viewer, id))) return false;
  if (rule.toWord) return subject.traits.some(id => named(id, rule.toWord));
  if (rule.toAll) return true;
  if (has(subject, rule.to) === Boolean(rule.lacks)) return false;
  if (rule.alsoHas && !has(subject, rule.alsoHas)) return false;
  return ![].concat(rule.alsoLacks || []).some(id => has(subject, id));
}

// Index explicit records in display order. A bond or symmetric note contributes once per direction.
function indexRecords(data, bondPerkById) {
  const records = new Map();
  function add(from, to, source, score, reason, kind = 'pair') {
    const key = from + '>' + to;
    if (!records.has(key)) records.set(key, []);
    records.get(key).push({ source, score, reason, kind });
  }
  for (const pair of data.pairs) add(pair.from, pair.to, pair, pair.score, pair.reason);
  for (const bond of data.bonds) {
    const perk = bondPerkById[bond.perkId];
    add(bond.a, bond.b, bond, perk.score, perk.label, 'bond');
    add(bond.b, bond.a, bond, perk.score, perk.label, 'bond');
  }
  for (const note of data.notes || []) {
    if (!note.score) continue;
    if (note.from && note.to) add(note.from, note.to, note, note.score, note.text);
    else {
      add(note.a, note.b, note, note.score, note.text);
      add(note.b, note.a, note, note.score, note.text);
    }
  }
  return records;
}

export function createRelations(data) {
  const byId = indexById(data.people);
  const traitById = indexById(data.traits);
  const eventById = indexById(data.events || []);
  const bondPerkById = indexById(data.bondPerks);
  const records = indexRecords(data, bondPerkById);
  const cache = new Map();
  const scopedRules = new Map();
  const named = (id, word) => traitById[id]?.label.toLowerCase().includes(String(word).toLowerCase());

  function rulesFor(kind, scope) {
    const rules = kind === 'trait' ? data.traitRules : data.eventRules || [];
    if (!scope) return rules;
    const key = kind + ':' + scope.id;
    if (!scopedRules.has(key)) {
      scopedRules.set(key, rules.filter(rule => {
        const ids = [rule.from, rule.to].concat(rule.fromAlso || [], rule.fromAlsoLacks || [],
          rule.alsoHas || [], rule.alsoLacks || []);
        return ids.includes(scope.id) || (kind === 'trait' && rule.toWord && named(scope.id, rule.toWord));
      }));
    }
    return scopedRules.get(key);
  }

  function contributions(from, to, scope) {
    if (from === to) return [];
    const parts = [];
    function applyRules(kind, has) {
      if (scope && scope.type !== kind) return;
      for (const rule of rulesFor(kind, scope)) {
        if (matchesRule(rule, byId[from], byId[to], has, named)) {
          parts.push({ score: rule.score, reason: rule.reason, kind });
        }
      }
    }
    applyRules('trait', hasTrait);
    applyRules('event', hasEvent);
    for (const { source, score, reason, kind } of records.get(from + '>' + to) || []) {
      if (scope && (kind === 'bond' || source[scope.type] !== scope.id)) continue;
      parts.push({ score, reason, kind });
    }
    return parts;
  }

  function relation(from, to) {
    const key = from + '>' + to;
    if (!cache.has(key)) {
      const parts = contributions(from, to);
      const raw = parts.reduce((sum, part) => sum + part.score, 0);
      cache.set(key, { parts, raw, level: clamp(raw) });
    }
    return cache.get(key);
  }

  return { byId, traitById, eventById, bondPerkById, contributions, relation, rulesFor };
}
