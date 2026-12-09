import { clusterProximityPeople } from "./proximity-clustering.mjs";

export const CLUSTER_COLORS = ["#78cdbb", "#b3a4e7", "#e0b87c", "#8ab8e0", "#d79ab4", "#a4bb83"];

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
  const outsidePeople = people.filter(person => !(person.events || []).includes(eventId)).map(person => {
    const score = insidePeople.length ? extremeScore(person, insidePeople, relation) : 0;
    const shared = sharedTraitCount(person, traitIds);
    return { person, score, shared };
  }).filter(item => Math.abs(item.score) >= 3 || item.shared >= 4);

  const edges = [];

  const connected = [];
  const unclustered = [];
  outsidePeople.forEach(item => {
    const linked = outsidePeople.some(other => other !== item
      && Math.min(relation(item.person.id, other.person.id).level, relation(other.person.id, item.person.id).level) > 0);
    (linked ? connected : unclustered).push(item);
  });
  const grouped = connected.length ? clusterProximityPeople(connected.map(item => item.person), relation).groups : [];
  const byId = new Map(outsidePeople.map(item => [item.person.id, item]));
  const clusterPeople = grouped.map(ids => ids.map(id => byId.get(id)).filter(Boolean));
  const sections = clusterPeople.map((members, index) => ({
    id: "cluster-" + index,
    color: CLUSTER_COLORS[index % CLUSTER_COLORS.length],
    members
  }));
  if (unclustered.length) sections.push({ id: "apart", color: "", members: unclustered });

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
      count: section.members.length,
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

export function analysisEvents(data) {
  const counts = new Map();
  (data.people || []).forEach(person => (person.events || []).forEach(id => counts.set(id, (counts.get(id) || 0) + 1)));
  return (data.events || []).map(event => ({ ...event, attendees: counts.get(event.id) || 0 }))
    .sort((a, b) => b.attendees - a.attendees || a.label.localeCompare(b.label, "ru"));
}
