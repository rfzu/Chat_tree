import test from "node:test";
import assert from "node:assert/strict";
import { analysisEvents, buildEventAnalysis, distinctiveTraitIds, explainEventPerson } from "../src/analysis/analysis-model.mjs";

const traits = ["t1", "t2", "t3", "t4"];
const attendees = ["a", "b", "c"].map(id => ({
  id, name: id, events: ["party"], traits: [...traits], photo: id + ".jpg"
}));
const people = [
  ...attendees,
  { id: "d", name: "Дина", traits: [...traits] },
  { id: "e", name: "Ева", traits: [] },
  { id: "f", name: "Федя", traits: [] },
  ...Array.from({ length: 14 }, (_, index) => ({ id: "p" + index, name: "П" + index, traits: [] }))
];
const scores = { "e>a": 4, "a>e": 4, "f>b": -4, "b>f": -3, "e>f": 3, "f>e": 3, "a>b": 5, "c>a": 4 };
const relation = (from, to) => ({ level: scores[from + ">" + to] || 0 });
const data = {
  people,
  events: [{ id: "party", label: "Праздник", text: "текст", image: "cover.png" }, { id: "empty", label: "Пусто" }],
  pairs: [{ from: "a", to: "b", score: 1, event: "party", reason: "угощение" }]
};

test("distinctive traits are common among guests and uncommon overall", () => {
  assert.deepEqual(distinctiveTraitIds(people, attendees).sort(), traits);
});

test("analysis keeps guests inside and splits outsiders by score or perks", () => {
  const model = buildEventAnalysis(data, relation, "party");
  assert.deepEqual(model.inside.map(person => person.id), ["a", "b", "c"]);
  assert.deepEqual(model.outside.map(person => person.id).sort(), ["d", "e", "f"]);
  assert.equal(model.outside.find(person => person.id === "d").dashed, true);
  assert.equal(model.outside.find(person => person.id === "e").score, 4);
  assert.equal(model.edges.find(edge => edge.from === "a" && edge.to === "b").level, 1);
  assert.equal(model.edges.some(edge => edge.from === "c" && edge.to === "a"), false);
  const invite = model.clusters.find(cluster => cluster.ids.includes("e"));
  const avoid = model.clusters.find(cluster => cluster.ids.includes("f"));
  assert.equal(model.clusters.length, 2);
  assert.match(invite.label, /^Звать/);
  assert.equal(invite.ids.includes("f"), false);
  assert.match(avoid.label, /^Не звать/);
  assert.equal(model.clusters.some(cluster => cluster.ids.includes("d")), false);
  model.inside.concat(model.outside).forEach(person => {
    assert.ok(Number.isFinite(person.x) && Number.isFinite(person.y));
  });
});

test("contributions replace the pair list when the event shift is computed", () => {
  const contributions = (from, to, scope) => {
    if (scope.id !== "party" || from !== "b" || to !== "c") return [];
    return [{ score: -1 }];
  };
  const model = buildEventAnalysis(data, relation, "party", contributions);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to, edge.level]), [["b", "c", -1]]);
});

test("a person click explains company fit and the event shift", () => {
  const withParts = (from, to) => {
    const level = scores[from + ">" + to] || 0;
    return { level, parts: level ? [{ score: level, reason: "личная оценка", kind: "pair" }] : [] };
  };
  const model = buildEventAnalysis(data, withParts, "party");
  const guest = explainEventPerson({ personId: "e", data, eventId: "party", relation: withParts, model });
  assert.equal(guest.attended, false);
  assert.equal(guest.fit.bucket, "possible");
  assert.match(guest.fit.label, /звать/);
  const tension = explainEventPerson({ personId: "f", data, eventId: "party", relation: withParts, model });
  assert.equal(tension.fit.bucket, "separate");
  const host = explainEventPerson({ personId: "a", data, eventId: "party", relation: withParts, model });
  assert.equal(host.attended, true);
  assert.equal(host.shifts.some(shift => shift.to === "b" && shift.level === 1 && shift.reason === "угощение"), true);
});

test("event perks name separate invite and avoid clusters", () => {
  const guests = ["a", "b", "c"].map(id => ({ id, name: id, events: ["party"], traits: ["hiker"] }));
  const outsiders = [
    { id: "h1", name: "Нина", traits: ["hiker"] },
    { id: "h2", name: "Нина2", traits: ["hiker"] },
    { id: "m1", name: "Митя", traits: ["metal"] },
    { id: "m2", name: "Митя2", traits: ["metal"] },
    { id: "plain", name: "Петя", traits: [] },
    { id: "clash", name: "Кира", traits: ["hiker"] },
    { id: "mixed", name: "Миша", traits: ["hiker"] }
  ];
  const levels = {
    "h1>a": 4, "a>h1": 4, "h2>a": 3, "a>h2": 1,
    "m1>b": -4, "b>m1": -3, "m2>b": -5,
    "plain>a": 4, "a>plain": 2,
    "clash>a": -4,
    "mixed>a": 4, "a>mixed": -3
  };
  const local = {
    people: [...guests, ...outsiders],
    traits: [{ id: "hiker", label: "походник" }, { id: "metal", label: "металлист" }],
    events: [{ id: "party", label: "Праздник", traits: ["hiker", "metal"] }],
    pairs: []
  };
  const model = buildEventAnalysis(local, (from, to) => ({ level: levels[from + ">" + to] || 0 }), "party");
  const hike = model.clusters.find(cluster => cluster.perk === "hiker" && cluster.stance === "invite");
  const metal = model.clusters.find(cluster => cluster.perk === "metal" && cluster.stance === "avoid");
  const called = model.clusters.find(cluster => cluster.stance === "invite" && !cluster.perk);
  assert.deepEqual(hike.ids.sort(), ["h1", "h2"]);
  assert.match(hike.label, /^походник,/);
  assert.deepEqual(metal.ids.sort(), ["m1", "m2"]);
  assert.match(metal.label, /Не звать · металлист/);
  assert.deepEqual(called.ids, ["plain"]);
  const rejected = model.clusters.find(cluster => cluster.ids.includes("clash"));
  assert.equal(rejected.stance, "avoid");
  assert.equal(rejected.perk, "hiker");
  assert.match(rejected.label, /Не звать · походник/);
  assert.equal(model.clusters.some(cluster => cluster.ids.includes("mixed")), false);
  assert.ok(model.clusters.indexOf(hike) < model.clusters.indexOf(called));
  assert.ok(model.clusters.indexOf(called) < model.clusters.indexOf(metal));
});

test("a closed triplet stays inside its perk and apart from another pair", () => {
  const guests = ["g"].map(id => ({ id, name: id, events: ["party"], traits: ["hiker"] }));
  const outsiders = ["a", "b", "c", "d", "e", "f"].map(id => ({
    id,
    name: id,
    traits: id === "f" ? [] : ["hiker"]
  }));
  const mutual = { ab: 2, ba: 2, bc: 2, cb: 2, ac: 2, ca: 2, de: 2, ed: 2 };
  outsiders.forEach(person => { mutual[person.id + "g"] = 4; mutual["g" + person.id] = 4; });
  const local = {
    people: [...guests, ...outsiders],
    traits: [{ id: "hiker", label: "походник" }],
    events: [{ id: "party", label: "Праздник", traits: ["hiker"] }],
    pairs: []
  };
  const model = buildEventAnalysis(local, (from, to) => ({ level: mutual[from + to] || 0 }), "party");
  const triangle = model.clusters.find(cluster => cluster.ids.includes("c"));
  assert.deepEqual(triangle.ids.sort(), ["a", "b", "c"]);
  assert.match(triangle.label, /^походник,/);
  const pair = model.clusters.find(cluster => cluster.ids.includes("d"));
  assert.deepEqual(pair.ids.sort(), ["d", "e"]);
  assert.notEqual(pair, triangle);
  const plain = model.clusters.find(cluster => cluster.ids.includes("f"));
  assert.equal(plain.perk, "");
  assert.match(plain.label, /^Звать/);
  assert.equal(plain.ids.includes("a"), false);
});

test("each event perk is its own cluster until a hard conflict leaves it", () => {
  const guests = ["a", "b"].map(id => ({ id, name: id, events: ["party"], traits: ["girl"] }));
  const outsiders = [
    { id: "w1", name: "Нина", traits: ["girl"] },
    { id: "w2", name: "Катя", traits: ["girl"] },
    { id: "w3", name: "Оля", traits: ["girl"] },
    { id: "bx", name: "Гриша", traits: ["boxer"] },
    { id: "bad", name: "Кира", traits: ["girl"] }
  ];
  const levels = {
    "bad>a": -4,
    "w1>w2": 2, "w2>w1": 2, "w2>w3": 2, "w3>w2": 2, "w1>w3": 2, "w3>w1": 2
  };
  const local = {
    people: [...guests, ...outsiders],
    traits: [{ id: "girl", label: "девушка" }, { id: "boxer", label: "боксер" }],
    events: [{ id: "party", label: "Драка", traits: ["girl", "boxer"] }],
    pairs: []
  };
  const model = buildEventAnalysis(local, (from, to) => ({ level: levels[from + ">" + to] || 0 }), "party");
  const girls = model.clusters.find(cluster => cluster.ids.includes("w1"));
  assert.deepEqual(girls.ids.sort(), ["w1", "w2", "w3"]);
  assert.equal(girls.perk, "girl");
  assert.match(girls.label, /^девушка,/);
  const boxers = model.clusters.find(cluster => cluster.perk === "boxer");
  assert.deepEqual(boxers.ids, ["bx"]);
  assert.match(boxers.label, /^боксер,/);
  const rejected = model.clusters.find(cluster => cluster.ids.includes("bad"));
  assert.equal(rejected.stance, "avoid");
  assert.equal(rejected.perk, "girl");
  assert.ok(model.clusters.indexOf(girls) < model.clusters.indexOf(boxers));
  assert.ok(model.clusters.indexOf(boxers) < model.clusters.indexOf(rejected));
});

test("an antagonist of an event perk is a separate don't-invite cluster", () => {
  const guests = ["a"].map(id => ({ id, name: id, events: ["party"], traits: ["alcoholic"] }));
  const outsiders = [
    { id: "d1", name: "Дима", traits: ["alcoholic"] },
    { id: "d2", name: "Денис", traits: ["alcoholic", "sober"] },
    { id: "s1", name: "Сева", traits: ["sober"] },
    { id: "s2", name: "Соня", traits: ["sober"] }
  ];
  const local = {
    people: [...guests, ...outsiders],
    traits: [{ id: "alcoholic", label: "алкоголик" }, { id: "sober", label: "бросил пить" }],
    events: [{ id: "party", label: "Дегустация", traits: ["alcoholic"] }],
    traitRules: [
      { from: "alcoholic", to: "sober", score: -1 },
      { from: "sober", to: "alcoholic", score: -1 },
      { from: "girl", fromAlso: "goth", to: "fisher", score: -1 }
    ],
    pairs: []
  };
  const levels = { "s2>a": 4, "a>s2": 4 };
  const model = buildEventAnalysis(local, (from, to) => ({ level: levels[from + ">" + to] || 0 }), "party");
  const drinkers = model.clusters.find(cluster => cluster.perk === "alcoholic" && cluster.stance === "invite");
  assert.deepEqual(drinkers.ids.sort(), ["d1", "d2"]);
  assert.match(drinkers.label, /^алкоголик,/);
  const quit = model.clusters.find(cluster => cluster.perk === "sober");
  assert.equal(quit.stance, "avoid");
  assert.deepEqual(quit.ids.sort(), ["s1", "s2"]);
  assert.match(quit.label, /Не звать · бросил пить/);
  assert.ok(model.clusters.indexOf(drinkers) < model.clusters.indexOf(quit));
});

test("a perk listed on the event stays an invite even if it opposes another", () => {
  const guests = ["a"].map(id => ({ id, name: id, events: ["party"], traits: ["sober"] }));
  const outsiders = [
    { id: "d1", name: "Дима", traits: ["alcoholic"] },
    { id: "s1", name: "Сева", traits: ["sober"] }
  ];
  const local = {
    people: [...guests, ...outsiders],
    traits: [{ id: "alcoholic", label: "алкоголик" }, { id: "sober", label: "бросил пить" }],
    events: [{ id: "party", label: "Кино", traits: ["alcoholic", "sober"] }],
    traitRules: [
      { from: "alcoholic", to: "sober", score: -1 },
      { from: "sober", to: "alcoholic", score: -1 }
    ],
    pairs: []
  };
  const model = buildEventAnalysis(local, () => ({ level: 0 }), "party");
  const drinkers = model.clusters.find(cluster => cluster.perk === "alcoholic");
  const quit = model.clusters.find(cluster => cluster.perk === "sober");
  assert.equal(drinkers.stance, "invite");
  assert.deepEqual(drinkers.ids, ["d1"]);
  assert.equal(quit.stance, "invite");
  assert.deepEqual(quit.ids, ["s1"]);
});

test("the card names the event perks that invite or exclude a person", () => {
  const local = {
    people: [
      { id: "host", name: "Эля", events: ["fight"], traits: ["girl"] },
      { id: "anya", name: "Аня Катана", traits: ["girl", "boxer"] },
      { id: "clash", name: "Кира", traits: ["girl", "boxer"] },
      { id: "guest", name: "Вика", events: ["movie"], traits: ["sober"] },
      { id: "drinker", name: "Игорь", traits: ["man", "alcoholic"] }
    ],
    traits: [
      { id: "girl", label: "девушка" },
      { id: "boxer", label: "боксер" },
      { id: "man", label: "мужчина" },
      { id: "sober", label: "бросил пить" },
      { id: "alcoholic", label: "алкоголик" }
    ],
    events: [
      { id: "fight", label: "Женская драка в баре", traits: ["girl", "boxer"] },
      { id: "movie", label: "Трезвый Кинопоказ", traits: ["sober"] }
    ],
    traitRules: [
      { from: "alcoholic", to: "sober", score: -1 },
      { from: "sober", to: "alcoholic", score: -1 }
    ],
    pairs: []
  };
  const relation = (from, to) => {
    const level = from === "clash" && to === "host" ? -4 : 0;
    return { level, parts: level ? [{ score: level, reason: "личная оценка", kind: "pair" }] : [] };
  };
  const fight = buildEventAnalysis(local, relation, "fight");
  const anya = explainEventPerson({ personId: "anya", data: local, eventId: "fight", relation, model: fight });
  assert.equal(anya.perkReason, "Надо звать на «Женская драка в баре», потому что она и девушка, и боксер.");
  const clash = explainEventPerson({ personId: "clash", data: local, eventId: "fight", relation, model: fight });
  assert.match(clash.perkReason, /Не звать/);
  assert.equal(clash.perkReason.includes("Надо звать"), false);
  const movie = buildEventAnalysis(local, relation, "movie");
  const drinker = explainEventPerson({ personId: "drinker", data: local, eventId: "movie", relation, model: movie });
  assert.match(drinker.perkReason, /Не звать на «Трезвый Кинопоказ»/);
  assert.match(drinker.perkReason, /алкоголик/);
  assert.match(drinker.perkReason, /бросил пить/);
});

test("events are ordered by how many people attended", () => {
  const events = analysisEvents(data);
  assert.deepEqual(events.map(event => event.id), ["party", "empty"]);
  assert.equal(events[0].attendees, 3);
});
