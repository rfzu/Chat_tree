import { clusterProximityPeople } from "../graph/proximity-clustering.mjs";
import { assessCandidateRelations, classifyCandidate, findCandidateTriplets, getPlanningPair, PLANNER_GROUPS } from "../planner/planner-model.mjs";
import { describeCandidate, groupCandidateReasons } from "../planner/planner-report.mjs";

const INVITE_COLORS = ["#48b58a", "#7ec8a3", "#2f8f6b", "#b7e0c8"];
const AVOID_COLORS = ["#e99764", "#d4784a", "#c46b6b", "#f0c0a0"];

const VIEW = { width: 1040, height: 780, cx: 520, cy: 390 };

function traitList(person) {
  return person.traits || [];
}

export function distinctiveTraitIds(people, attendees) {
  const frequency = {};
  people.forEach(person => traitList(person).forEach(id => { frequency[id] = (frequency[id] || 0) + 1; }));
  const among = {};
  attendees.forEach(person => traitList(person).forEach(id => { among[id] = (among[id] || 0) + 1; }));
  return Object.entries(among)
    .filter(([id, count]) => count >= 3 && frequency[id] <= people.length * 0.45)
    .map(([id]) => id);
}

function extremeScore(person, others, relation) {
  let best = 0;
  others.forEach(other => {
    [relation(person.id, other.id).level, relation(other.id, person.id).level].forEach(level => {
      if (Math.abs(level) > Math.abs(best)) best = level;
    });
  });
  return best;
}

function isDirectOpposition(rule) {
  return rule.from && rule.to && rule.from !== rule.to && rule.score < 0
    && !rule.fromLacks && !rule.fromAlso && !rule.fromAlsoLacks
    && !rule.alsoHas && !rule.alsoLacks && !rule.toWord && !rule.toAll && !rule.lacks;
}

function opposedPerkIds(traitRules, eventPerkIds) {
  const event = new Set(eventPerkIds);
  const opposed = [];
  const seen = new Set();
  eventPerkIds.forEach(perk => {
    (traitRules || []).forEach(rule => {
      if (!isDirectOpposition(rule)) return;
      const other = rule.from === perk ? rule.to : rule.to === perk ? rule.from : "";
      if (!other || event.has(other) || seen.has(other)) return;
      seen.add(other);
      opposed.push(other);
    });
  });
  return opposed;
}

function companyStance(person, insiders, relation, eventPerkIds, opposedIds) {
  let best = 0;
  let worst = 0;
  insiders.forEach(other => {
    [relation(person.id, other.id).level, relation(other.id, person.id).level].forEach(level => {
      if (level > best) best = level;
      if (level < worst) worst = level;
    });
  });
  const hasEventPerk = eventPerkIds.some(id => traitList(person).includes(id));
  const hasOpposed = opposedIds.some(id => traitList(person).includes(id));
  // A hard conflict is −3 or worse. A mild minus does not cancel a strong reason to invite.
  // An antagonist perk is a reason not to invite, unless the event itself also asks for that person.
  if (worst <= -3 && best < 3) return "avoid";
  if (hasOpposed && !hasEventPerk) return "avoid";
  if (best >= 3 && worst > -3) return "invite";
  if (hasEventPerk && worst > -3) return "invite";
  return "";
}

function primaryEventPerk(person, eventPerkIds, attendeeCounts) {
  const own = eventPerkIds.filter(id => traitList(person).includes(id));
  return own.sort((a, b) => (attendeeCounts[b] || 0) - (attendeeCounts[a] || 0) || eventPerkIds.indexOf(a) - eventPerkIds.indexOf(b))[0] || "";
}

function clusterLabel(stance, perkId, perkLabels, count) {
  const perk = perkId ? perkLabels.get(perkId) || perkId : "";
  if (stance === "invite" && perk) return `${perk}, ${count}`;
  const verb = stance === "invite" ? "Звать" : "Не звать";
  return perk ? `${verb} · ${perk}, ${count}` : `${verb}, ${count}`;
}

function dominantPerk(members) {
  const counts = new Map();
  members.forEach(item => {
    if (item.perk) counts.set(item.perk, (counts.get(item.perk) || 0) + 1);
  });
  let best = "";
  let bestCount = 1;
  counts.forEach((count, perk) => {
    if (count > bestCount) {
      best = perk;
      bestCount = count;
    }
  });
  return best;
}

function isolatePerkGroups(isolated) {
  const buckets = new Map();
  isolated.forEach(item => {
    const key = item.perk || "";
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(item);
  });
  const groups = [];
  const plain = [];
  buckets.forEach((members, perk) => {
    if (perk && members.length >= 2) groups.push({ perk, members });
    else plain.push(...members);
  });
  if (plain.length) groups.push({ perk: dominantPerk(plain), members: plain });
  return groups;
}

function sharesEventPerk(left, right, eventPerkIds) {
  return eventPerkIds.some(id => traitList(left.person).includes(id) && traitList(right.person).includes(id));
}

function stanceCommunities(members, relation, eventPerkIds, perkId = "") {
  if (!members.length) return [];
  if (members.length === 1) return [{ perk: perkId, members }];
  const byId = new Map(members.map(item => [item.person.id, item]));
  const result = clusterProximityPeople(members.map(item => item.person), relation, "triangles", edge => {
    const boost = sharesEventPerk(byId.get(edge.source), byId.get(edge.target), eventPerkIds) ? 2 : 1;
    return edge.clusterWeight * boost;
  });
  const linked = new Set(result.edges.flatMap(edge => [edge.source, edge.target]));
  const communities = [];
  result.groups.forEach(ids => {
    const group = ids.map(id => byId.get(id));
    const connected = group.filter(item => linked.has(item.person.id));
    const isolated = group.filter(item => !linked.has(item.person.id));
    if (connected.length) communities.push({ perk: perkId || dominantPerk(connected), members: connected });
    isolatePerkGroups(isolated).forEach(bucket => {
      communities.push({ perk: perkId || bucket.perk, members: bucket.members });
    });
  });
  return communities;
}

function clusterPerk(person, eventPerkIds, attendeeCounts, opposedIds) {
  const own = primaryEventPerk(person, eventPerkIds, attendeeCounts);
  if (own) return own;
  return opposedIds.find(id => traitList(person).includes(id)) || "";
}

function clusterOutsiders(items, eventPerkIds, perkLabels, relation, opposedIds = []) {
  const apart = items.filter(item => !item.stance);
  const sections = [];
  // Event perks name the groups. Relations and triangles only split a perk, they do not mix two perks.
  ["invite", "avoid"].forEach(stance => {
    const group = items.filter(item => item.stance === stance);
    const named = stance === "avoid" ? [...eventPerkIds, ...opposedIds] : eventPerkIds;
    named.forEach(perk => {
      stanceCommunities(group.filter(item => item.perk === perk), relation, eventPerkIds, perk)
        .forEach(community => sections.push({ stance, perk: community.perk, members: community.members }));
    });
    stanceCommunities(group.filter(item => !item.perk), relation, eventPerkIds)
      .forEach(community => sections.push({ stance, perk: community.perk, members: community.members }));
  });
  const used = { invite: 0, avoid: 0 };
  return {
    sections: sections.map((section, index) => {
      const palette = section.stance === "invite" ? INVITE_COLORS : AVOID_COLORS;
      const color = palette[used[section.stance] % palette.length];
      used[section.stance] += 1;
      return {
        id: section.stance + (section.perk ? "-" + section.perk : "") + "-" + index,
        color,
        stance: section.stance,
        perk: section.perk,
        members: section.members,
        label: clusterLabel(section.stance, section.perk, perkLabels, section.members.length)
      };
    }),
    apart
  };
}

function sharedTraitCount(person, traitIds) {
  const own = new Set(traitList(person));
  return traitIds.reduce((count, id) => count + (own.has(id) ? 1 : 0), 0);
}

function taggedParts(data, fromId, toId, eventId) {
  const parts = [];
  (data.pairs || []).forEach(pair => {
    if (pair.event === eventId && pair.from === fromId && pair.to === toId) parts.push(pair);
  });
  (data.notes || []).forEach(note => {
    if (note.event !== eventId || !note.score) return;
    const directed = note.from && note.to;
    const match = directed
      ? note.from === fromId && note.to === toId
      : (note.a === fromId && note.b === toId) || (note.b === fromId && note.a === toId);
    if (match) parts.push(note);
  });
  return parts;
}

function eventShift(data, fromId, toId, eventId, contributions) {
  const parts = contributions
    ? contributions(fromId, toId, { type: "event", id: eventId })
    : taggedParts(data, fromId, toId, eventId);
  if (!parts.length) return 0;
  const raw = parts.reduce((sum, part) => sum + part.score, 0);
  if (!raw) return 0;
  return Math.max(-5, Math.min(5, raw));
}

function point(cx, cy, radius, deg) {
  const rad = deg * Math.PI / 180;
  return { x: cx + Math.cos(rad) * radius, y: cy + Math.sin(rad) * radius };
}

function placeRing(items, start, span, radius, center, closed) {
  const step = items.length > 1 ? span / (closed ? items.length : items.length - 1) : 0;
  return items.map((item, index) => {
    const deg = start + (items.length === 1 ? span / 2 : index * step);
    return { ...item, deg, ...point(center.cx, center.cy, radius, deg) };
  });
}

export function buildEventAnalysis(data, relation, eventId, contributions) {
  const people = data.people || [];
  const event = (data.events || []).find(item => item.id === eventId) || null;
  const insidePeople = people.filter(person => (person.events || []).includes(eventId));
  const traitIds = distinctiveTraitIds(people, insidePeople);
  const eventPerkIds = event && Array.isArray(event.traits) ? event.traits : [];
  const opposedIds = opposedPerkIds(data.traitRules, eventPerkIds);
  const attendeeCounts = {};
  eventPerkIds.forEach(id => {
    attendeeCounts[id] = insidePeople.filter(person => traitList(person).includes(id)).length;
  });
  const perkLabels = new Map((data.traits || []).map(trait => [trait.id, trait.label]));
  const outsidePeople = people.filter(person => !(person.events || []).includes(eventId)).map(person => {
    const score = insidePeople.length ? extremeScore(person, insidePeople, relation) : 0;
    const shared = sharedTraitCount(person, traitIds);
    const stance = companyStance(person, insidePeople, relation, eventPerkIds, opposedIds);
    return { person, score, shared, stance, perk: clusterPerk(person, eventPerkIds, attendeeCounts, opposedIds) };
  }).filter(item => Math.abs(item.score) >= 3 || item.shared >= 4 || item.perk);

  const edges = [];
  const grouped = clusterOutsiders(outsidePeople, eventPerkIds, perkLabels, relation, opposedIds);
  const sections = grouped.sections.map(section => ({ ...section }));
  if (grouped.apart.length) sections.push({ id: "apart", color: "", members: grouped.apart });

  const innerRadius = Math.max(150, insidePeople.length * 46 / (2 * Math.PI));
  const outerCount = outsidePeople.length;
  const outerRadius = Math.max(innerRadius + 130, outerCount * 52 / (2 * Math.PI));
  const limit = Math.min(VIEW.cx, VIEW.cy) - 36;
  const scale = outerRadius > limit ? limit / outerRadius : 1;
  const center = VIEW;
  const closed = sections.length <= 1;
  const gap = closed ? 0 : 16;
  const used = 360 - gap * sections.length;
  const total = Math.max(1, outsidePeople.length);
  let cursor = -90 + gap / 2;
  const clusters = [];
  const outside = [];
  sections.forEach(section => {
    const span = used * section.members.length / total;
    const placed = placeRing(section.members.map(item => ({
      id: item.person.id,
      name: item.person.name,
      photo: item.person.photo || "",
      score: item.score,
      dashed: Math.abs(item.score) < 3
    })), cursor, closed ? 360 : span, outerRadius * scale, center, closed);
    if (section.color) clusters.push({
      id: section.id,
      color: section.color,
      label: section.label,
      stance: section.stance,
      perk: section.perk,
      count: section.members.length,
      ids: section.members.map(item => item.person.id),
      from: cursor - 4,
      to: cursor + (closed ? 360 : span) + 4
    });
    outside.push(...placed);
    cursor += span + gap;
  });

  const inside = placeRing(insidePeople.map(person => ({
    id: person.id,
    name: person.name,
    photo: person.photo || ""
  })), -90, 360, innerRadius * scale, center, true);
  const placedIds = new Map(inside.concat(outside).map(person => [person.id, person]));
  placedIds.forEach((_, fromId) => placedIds.forEach((__, toId) => {
    if (fromId === toId) return;
    const level = eventShift(data, fromId, toId, eventId, contributions);
    if (level) edges.push({ from: fromId, to: toId, level });
  }));

  return {
    event,
    view: VIEW,
    scale,
    innerRadius: innerRadius * scale,
    outerRadius: outerRadius * scale,
    inside,
    edges,
    outside,
    clusters
  };
}

function eventParts(data, fromId, toId, eventId, contributions) {
  return contributions
    ? contributions(fromId, toId, { type: "event", id: eventId })
    : taggedParts(data, fromId, toId, eventId);
}

function listedPerks(labels) {
  if (labels.length <= 1) return labels[0] || "";
  return labels.map(label => "и " + label).join(", ");
}

function perkMatchSentence(person, event, eventPerkIds, opposedIds, traitLabels, attended, stance) {
  const own = traitList(person);
  const labelOf = id => traitLabels.get(id) || id;
  const matched = eventPerkIds.filter(id => own.includes(id)).map(labelOf);
  const opposed = opposedIds.filter(id => own.includes(id)).map(labelOf);
  if (!matched.length && !opposed.length) return "";
  const title = event && event.label ? "«" + event.label + "»" : "это событие";
  const pronoun = own.includes("girl") ? "она" : own.includes("man") ? "он" : "";
  const because = labels => {
    if (pronoun && labels.length > 1) return pronoun + " " + listedPerks(labels);
    if (pronoun) return pronoun + " " + labels[0];
    return labels.length > 1 ? "есть " + listedPerks(labels) : "есть " + labels[0];
  };
  const list = labels => labels.length > 1 ? listedPerks(labels) : labels[0];
  if (matched.length && stance === "invite") {
    const verb = attended ? "Подходит на" : "Надо звать на";
    return verb + " " + title + ", потому что " + because(matched) + ".";
  }
  if (matched.length && stance === "avoid") {
    return "Перки события совпадают: " + list(matched) + ". Не звать на " + title + " из‑за конфликта с гостями.";
  }
  if (matched.length) {
    return "Перки события совпадают: " + list(matched) + ". Из‑за конфликта с гостями человек остаётся вне кластера.";
  }
  if (stance === "avoid" && opposed.length) {
    const eventSide = eventPerkIds.map(labelOf);
    const against = eventSide.length === 1
      ? ", а у события перк «" + eventSide[0] + "»"
      : eventSide.length > 1
        ? ", а у события перки " + eventSide.map(label => "«" + label + "»").join(", ")
        : "";
    return "Не звать на " + title + ", потому что " + because(opposed) + against + ".";
  }
  return "";
}

export function explainEventPerson({ personId, data, eventId, relation, contributions, model }) {
  const people = data.people || [];
  const person = people.find(item => item.id === personId);
  if (!person || !model) return null;
  const insideIds = model.inside.map(item => item.id);
  const attended = insideIds.includes(personId);
  const company = insideIds.filter(id => id !== personId);
  let fit = null;
  if (company.length && Array.isArray(relation(personId, company[0]).parts)) {
    const assessment = assessCandidateRelations(relation, personId, company);
    const confirmedPairs = [];
    company.forEach((a, index) => company.slice(index + 1).forEach(b => {
      const pair = getPlanningPair(relation, a, b);
      if (pair && pair.complete && pair.outgoing.level > 0 && pair.incoming.level > 0) {
        confirmedPairs.push([a, b, Math.min(pair.outgoing.level, pair.incoming.level)]);
      }
    }));
    const triplets = findCandidateTriplets(personId, assessment, confirmedPairs);
    const candidate = {
      id: personId,
      bucket: classifyCandidate(assessment, company.length, 0, 0, triplets),
      triplets,
      hasUnknown: assessment.hasUnknown,
      affinity: 0,
      reasons: { ...assessment.reasons, affinity: { score: 0, traits: [], events: [] } }
    };
    fit = { bucket: candidate.bucket, label: PLANNER_GROUPS[candidate.bucket], text: describeCandidate(candidate, people), rows: groupCandidateReasons([candidate], people) };
  }
  const attendees = people.filter(item => insideIds.includes(item.id));
  const distinctive = new Set(distinctiveTraitIds(people, attendees));
  const traitLabels = new Map((data.traits || []).map(trait => [trait.id, trait.label]));
  const sharedTraits = traitList(person).filter(id => distinctive.has(id)).map(id => traitLabels.get(id) || id);
  const outside = model.outside.find(item => item.id === personId);
  const event = model.event;
  const eventPerkIds = event && Array.isArray(event.traits) ? event.traits : [];
  const opposedIds = opposedPerkIds(data.traitRules, eventPerkIds);
  const stance = companyStance(person, attendees.filter(item => item.id !== personId), relation, eventPerkIds, opposedIds);
  const perkReason = perkMatchSentence(person, event, eventPerkIds, opposedIds, traitLabels, attended, stance);
  const shifts = model.edges.filter(edge => edge.from === personId || edge.to === personId).map(edge => {
    const reason = eventParts(data, edge.from, edge.to, eventId, contributions).map(part => part.reason).find(Boolean) || "";
    return { ...edge, reason };
  });
  return {
    id: personId,
    name: person.name,
    photo: person.photo || "",
    attended,
    score: outside ? outside.score : 0,
    dashed: outside ? outside.dashed : false,
    sharedTraits,
    perkReason,
    fit,
    shifts
  };
}

export function analysisEvents(data) {
  const counts = new Map();
  (data.people || []).forEach(person => (person.events || []).forEach(id => counts.set(id, (counts.get(id) || 0) + 1)));
  return (data.events || []).map(event => ({ ...event, attendees: counts.get(event.id) || 0 }))
    .sort((a, b) => b.attendees - a.attendees || a.label.localeCompare(b.label, "ru"));
}
