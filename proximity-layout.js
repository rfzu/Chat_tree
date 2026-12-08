import cytoscape from "cytoscape";
import fcose from "cytoscape-fcose";
import { UndirectedGraph } from "graphology";
import louvain from "graphology-communities-louvain";

cytoscape.use(fcose);

export function arrangeProximity(people, relation, diameter) {
  if (!people.length) return { positions: {}, clusters: [] };
  const ties = new UndirectedGraph();
  people.forEach(person => ties.addNode(person.id));
  const elements = people.map((person, index) => {
    const angle = index / people.length * Math.PI * 2;
    return {
      data: { id: person.id, diameter: diameter(person.id) },
      position: { x: Math.cos(angle) * 600, y: Math.sin(angle) * 600 }
    };
  });
  people.forEach((from, index) => people.slice(index + 1).forEach(to => {
    const weight = Math.min(relation(from.id, to.id).level, relation(to.id, from.id).level);
    if (weight > 0) {
      ties.addEdge(from.id, to.id, { weight });
      elements.push({
        data: { id: "tie-" + from.id + "-" + to.id, source: from.id, target: to.id, weight }
      });
    }
  }));
  const membership = louvain(ties, { getEdgeWeight: "weight", randomWalk: false });
  const groups = new Map();
  people.forEach(person => {
    const key = ties.degree(person.id) ? membership[person.id] : "isolated";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(person);
  });
  // The simulation uses every mutual positive tie, independent of display filters.
  const simulation = cytoscape({
    headless: true,
    styleEnabled: true,
    elements,
    style: [{ selector: "node", style: { width: "data(diameter)", height: "data(diameter)" } }]
  });
  try {
    const clusters = [...groups.values()].sort((a, b) => b.length - a.length).map((members, index) => {
      const ids = members.map(person => person.id);
      const memberIds = new Set(ids);
      const nodes = simulation.nodes().filter(node => memberIds.has(node.id()));
      const component = nodes.union(nodes.edgesWith(nodes));
      if (members.length > 1) component.layout({
        name: "fcose", quality: "default", randomize: true, animate: false, fit: false,
        nodeRepulsion: 12000,
        idealEdgeLength: edge => 65 + 180 / edge.data("weight"),
        edgeElasticity: 0.3, nodeSeparation: 80, numIter: 3000
      }).run();
      return {
        id: "proximity-" + index, ids, nodes,
        color: ["#78cdbb", "#b3a4e7", "#e0b87c", "#8ab8e0", "#d79ab4", "#a4bb83"][index % 6],
        bounds: nodes.boundingBox({ includeLabels: false })
      };
    });
    const positions = {};
    const gap = 190;
    // Keep the two largest circles side by side, including on a fresh simulation.
    const rowWidth = Math.max(700, clusters.slice(0, 2).reduce((sum, c) => sum + c.bounds.w, 0) + gap);
    let left = 0;
    let top = 0;
    let rowHeight = 0;
    clusters.forEach(cluster => {
      const bounds = cluster.bounds;
      if (left && left + bounds.w > rowWidth) {
        left = 0;
        top += rowHeight + gap;
        rowHeight = 0;
      }
      cluster.nodes.forEach(node => {
        positions[node.id()] = { x: node.position("x") - bounds.x1 + left, y: node.position("y") - bounds.y1 + top };
      });
      left += bounds.w + gap;
      rowHeight = Math.max(rowHeight, bounds.h);
    });
    return { positions, clusters: clusters.map(({ nodes, bounds, ...cluster }) => cluster) };
  } finally {
    simulation.destroy();
  }
}
