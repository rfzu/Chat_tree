import test from "node:test";
import assert from "node:assert/strict";
import { analysisEvents, buildEventAnalysis, distinctiveTraitIds } from "../analysis-model.mjs";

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
  pairs: [{ from: "a", to: "b", score: 1, event: "party" }]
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
  assert.equal(model.clusters.length, 1);
  assert.equal(model.clusters[0].count, 2);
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

test("events are ordered by how many people attended", () => {
  const events = analysisEvents(data);
  assert.deepEqual(events.map(event => event.id), ["party", "empty"]);
  assert.equal(events[0].attendees, 3);
});
