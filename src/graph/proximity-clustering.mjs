import { UndirectedGraph } from 'graphology';
import louvain from 'graphology-communities-louvain';

export function buildProximityTies(people, relation, method = 'triangles') {
  const neighbours = new Map(people.map(person => [person.id, new Set()]));
  const edges = [];
  people.forEach((from, index) => people.slice(index + 1).forEach(to => {
    const weight = Math.min(relation(from.id, to.id).level, relation(to.id, from.id).level);
    if (weight <= 0) return;
    edges.push({ source: from.id, target: to.id, weight });
    neighbours.get(from.id).add(to.id);
    neighbours.get(to.id).add(from.id);
  }));
  edges.forEach(edge => {
    edge.triangles = [...neighbours.get(edge.source)].filter(id => neighbours.get(edge.target).has(id)).length;
  });
  const mean = edges.length ? edges.reduce((sum, edge) => sum + edge.triangles, 0) / edges.length : 0;
  edges.forEach(edge => {
    edge.clusterWeight = method === 'triangles' && mean > 0
      ? edge.weight * (1 + edge.triangles / mean) : edge.weight;
  });
  return edges;
}

export function clusterProximityPeople(people, relation, method = 'triangles', weightOf = null) {
  const edges = buildProximityTies(people, relation, method);
  const graph = new UndirectedGraph();
  people.forEach(person => graph.addNode(person.id));
  edges.forEach(edge => graph.addEdge(edge.source, edge.target, {
    weight: weightOf ? weightOf(edge) : edge.clusterWeight
  }));
  // A fresh fixed seed makes repeated calculations reproducible.
  let seed = 42;
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const membership = louvain(graph, { getEdgeWeight: 'weight', randomWalk: false, rng });
  const groups = new Map();
  people.forEach(person => {
    const key = graph.degree(person.id) ? membership[person.id] : 'isolated';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(person.id);
  });
  return { edges, groups: [...groups.values()].sort((a, b) => b.length - a.length) };
}
