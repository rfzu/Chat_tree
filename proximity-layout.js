import cytoscape from "cytoscape";
import fcose from "cytoscape-fcose";

cytoscape.use(fcose);

export function arrangeProximity(people, relation, diameter) {
  const elements = people.map((person, index) => {
    const angle = index / people.length * Math.PI * 2;
    return {
      data: { id: person.id, diameter: diameter(person.id) },
      position: { x: Math.cos(angle) * 600, y: Math.sin(angle) * 600 }
    };
  });
  people.forEach((from, index) => people.slice(index + 1).forEach(to => {
    const weight = Math.min(relation(from.id, to.id).level, relation(to.id, from.id).level);
    if (weight > 0) elements.push({
      data: { id: "tie-" + from.id + "-" + to.id, source: from.id, target: to.id, weight }
    });
  }));
  // The simulation uses every mutual positive tie, independent of display filters.
  const simulation = cytoscape({
    headless: true,
    styleEnabled: true,
    elements,
    style: [{ selector: "node", style: { width: "data(diameter)", height: "data(diameter)" } }]
  });
  try {
    const components = simulation.elements().components().sort((a, b) => b.nodes().length - a.nodes().length);
    const positions = {};
    let left = 0;
    let top = 0;
    let rowHeight = 0;
    let rowWidth = 0;
    components.forEach(component => {
      if (component.nodes().length > 1) component.layout({
        name: "fcose",
        quality: "default",
        randomize: true,
        animate: false,
        fit: false,
        nodeRepulsion: 12000,
        idealEdgeLength: edge => 70 + 250 / edge.data("weight"),
        edgeElasticity: 0.3,
        nodeSeparation: 80,
        numIter: 3000
      }).run();
      const bounds = component.nodes().boundingBox();
      if (!rowWidth) rowWidth = Math.max(400, bounds.w);
      if (left && left + bounds.w > rowWidth) {
        left = 0;
        top += rowHeight + 120;
        rowHeight = 0;
      }
      component.nodes().forEach(node => {
        positions[node.id()] = { x: node.position("x") - bounds.x1 + left, y: node.position("y") - bounds.y1 + top };
      });
      left += bounds.w + 100;
      rowHeight = Math.max(rowHeight, bounds.h);
    });
    return positions;
  } finally {
    simulation.destroy();
  }
}
