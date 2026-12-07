import cytoscape from "cytoscape";
import fcose from "cytoscape-fcose";
import { UndirectedGraph } from "graphology";
import louvain from "graphology-communities-louvain";

cytoscape.use(fcose);
const communityColors = ["#6eaaa4", "#b59bd3", "#d0ae71", "#859dc8", "#a3b87a", "#c58d9f"];

function communityName(members) {
  const share = trait => members.filter(person => person.traits.includes(trait)).length / members.length;
  if (share("alcoholic") >= 0.8 && share("kozlobar") >= 0.4) return "Собутыльники ASPID";
  if (share("raver") >= 0.5 && members.some(person => (person.events || []).includes("skazka"))) {
    return "Рейверы и шизы";
  }
  if (share("metal") >= 0.5 && share("grim-party") >= 0.4) return "Олдовые металлисты";
  return members.slice(0, 2).map(person => person.name).join(" и ");
}

function analyse(people, relation) {
  const graph = new UndirectedGraph();
  people.forEach(person => graph.addNode(person.id));
  people.forEach((a, i) => people.slice(i + 1).forEach(b => {
    const weight = Math.min(relation(a.id, b.id).level, relation(b.id, a.id).level);
    if (weight > 0) graph.addEdge(a.id, b.id, { weight });
  }));
  // A fixed random source makes community membership repeatable across reloads.
  let seed = 42;
  const rng = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const membership = louvain(graph, { getEdgeWeight: "weight", rng });
  const sizes = new Map();
  people.forEach(person => {
    const key = membership[person.id];
    sizes.set(key, (sizes.get(key) || 0) + 1);
  });
  const groups = new Map();
  people.forEach(person => {
    const original = membership[person.id];
    // Collect small clusters for display while preserving the original graph.
    const key = sizes.get(original) < 5 ? "separate" : original;
    if (!groups.has(key)) groups.set(key, groups.size);
    person.community = groups.get(key);
    person.degree = graph.degree(person.id);
  });
  groups.forEach((group, key) => {
    const members = people.filter(person => person.community === group);
    const label = key === "separate" ? "Другое" : communityName(members);
    members.forEach(person => { person.communityLabel = label; });
  });
  return groups.size;
}

function create(container, people, nodeOptions) {
  let mode = "default";
  let selected = null;
  let runningLayout = null;
  let stacked = false;
  const cy = cytoscape({
    container,
    elements: [],
    minZoom: 0.08,
    maxZoom: 3,
    style: [
      { selector: "node:childless", style: {
        "z-index": 20, "z-compound-depth": "top",
        "width": "data(diameter)", "height": "data(diameter)",
        "background-color": "data(fill)", "background-image": "data(photo)",
        "background-fit": "cover", "background-image-crossorigin": "anonymous",
        "border-color": "data(ring)", "border-width": "data(border)",
        "label": "data(name)", "color": "#e5edf2", "font-size": 12,
        "text-valign": "bottom", "text-margin-y": 7,
        "text-background-color": "#111820", "text-background-opacity": 0.85,
        "text-background-padding": 2, "text-wrap": "ellipsis", "text-max-width": 125,
        "opacity": "data(opacity)", "display": "data(display)"
      }},
      { selector: ":parent", style: {
        "z-index": 10, "z-compound-depth": "top",
        "background-opacity": 0,
        "border-color": "data(color)", "border-width": 2, "border-opacity": 0.65,
        "padding": 38, "label": "data(label)", "color": "data(color)",
        "font-size": 28, "font-weight": 700, "text-valign": "top",
        "text-halign": "center", "text-margin-y": -14,
        "text-wrap": "wrap", "text-max-width": 390,
        "text-background-color": "#1b2631", "text-background-opacity": 1,
        "text-background-padding": 9, "text-background-shape": "roundrectangle"
      }},
      { selector: "edge", style: {
        "z-index": 1, "z-compound-depth": "bottom",
        "curve-style": "bezier", "width": "data(width)", "line-color": "data(color)",
        "target-arrow-color": "data(color)", "target-arrow-shape": "data(arrow)",
        "opacity": "data(opacity)", "label": "data(label)", "font-size": 11,
        "color": "#edf2f5", "text-background-color": "#111820",
        "text-background-opacity": 0.95, "text-background-padding": 3,
        "text-rotation": "autorotate", "arrow-scale": 0.7
      }}
    ]
  });
  function updateNodes(items) {
    cy.batch(() => items.forEach(item => {
      const person = people.find(p => p.id === item.id);
      const data = {
        id: item.id, name: person.name, photo: person.photo || "none",
        diameter: item.size * 2, fill: person.color,
        ring: item.selected ? "#ffffff" : communityColors[person.community % communityColors.length],
        border: item.selected ? 4 : Math.max(1, item.size / 12),
        opacity: item.opacity, display: item.hidden ? "none" : "element"
      };
      const node = cy.getElementById(item.id);
      if (node.length) node.data(data);
      else cy.add({ data, position: { x: item.x || 0, y: item.y || 0 } });
    }));
    updateEgo();
  }
  function updateEgo() {
    if (mode !== "ego" || !selected) return;
    const center = cy.getElementById(selected);
    const keep = center.closedNeighborhood();
    cy.nodes(":childless").forEach(node => {
      if (!keep.contains(node)) node.style("display", "none");
    });
  }
  function centerOnNode(id) {
    const position = cy.getElementById(id).position();
    cy.pan({
      x: cy.width() / 2 - position.x * cy.zoom(),
      y: cy.height() / 2 - position.y * cy.zoom()
    });
  }
  const egoTight = 0.7;
  function narrowCommunities() {
    return mode === "communities" && container.clientWidth <= 600;
  }
  function stackCommunities() {
    let top = 60;
    cy.nodes(":parent").forEach(group => {
      const members = group.children(":visible").sort((a, b) => b.data("metric") - a.data("metric"));
      if (!members.length) return;
      const columns = Math.min(3, members.length);
      cy.batch(() => members.forEach((node, index) => {
        node.position({
          x: (index % columns - (columns - 1) / 2) * 145,
          y: top + Math.floor(index / columns) * 155
        });
      }));
      top = group.boundingBox().y2 + 240;
    });
  }
  function fitViewToWidth(visible, padX, padY) {
    if (!visible.length) return;
    const bounds = visible.boundingBox();
    if (!bounds.w) return;
    const narrow = container.clientWidth <= 600;
    const targetZoom = (cy.width() - padX * 2) / bounds.w;
    cy.zoom(narrow ? Math.min(1, targetZoom) : targetZoom);
    const zoom = cy.zoom();
    cy.pan({
      x: cy.width() / 2 - (bounds.x1 + bounds.w / 2) * zoom,
      y: padY - bounds.y1 * zoom
    });
  }
  function fitView(options = {}) {
    cy.resize();
    if (mode === "communities" && stacked !== narrowCommunities()) {
      layout();
      return;
    }
    const visible = cy.elements(":visible");
    if (options.all) {
      cy.fit(visible, 60);
      if (mode === "ego" && selected) centerOnNode(selected);
      return;
    }
    if (mode === "ego") {
      cy.fit(visible, 60);
      if (selected) centerOnNode(selected);
      return;
    }
    const padX = container.clientWidth <= 600 ? 20 : 32;
    fitViewToWidth(visible, padX, container.clientWidth <= 600 ? 30 : 48);
  }
  function layout(nextMode = mode, center = selected) {
    if (runningLayout) runningLayout.stop();
    mode = nextMode;
    selected = center;
    stacked = narrowCommunities();
    cy.nodes(":childless").removeStyle("display");
    cy.batch(() => {
      const parents = cy.nodes(":parent");
      cy.nodes(":childless").move({ parent: null });
      parents.remove();
      if (mode === "communities") {
        const groups = new Set(people.map(p => p.community));
        groups.forEach(group => cy.add({ data: {
          id: "community-" + group, label: people.find(person => person.community === group).communityLabel,
          color: communityColors[group % communityColors.length]
        }, selectable: false, grabbable: false }));
        people.forEach(p => cy.getElementById(p.id).move({ parent: "community-" + p.community }));
      }
    });
    updateEgo();
    const visible = cy.elements(":visible");
    if (mode === "default") {
      people.forEach(person => cy.getElementById(person.id).position({ x: person.x, y: person.y }));
      fitView();
      return;
    }
    if (narrowCommunities()) {
      stackCommunities();
      fitView();
      return;
    }
    const maxMetric = Math.max(1, ...visible.nodes().map(node => node.data("metric") || 0));
    const options = mode === "ego"
      ? { name: "concentric",
          concentric: node => node.id() === selected ? maxMetric * 2 : node.data("metric") || 0,
          levelWidth: () => (maxMetric / 3) * egoTight,
          minNodeSpacing: 70 * egoTight }
      : { name: "fcose", quality: "default", randomize: true, animate: false,
          nodeRepulsion: 5000, idealEdgeLength: edge => 110 / Math.sqrt(edge.data("weight") || 1),
          nodeSeparation: 45, packComponents: true };
    runningLayout = visible.layout({
      ...options,
      padding: mode === "ego" ? 60 * egoTight : 60,
      animate: false
    });
    runningLayout.run();
    if (mode === "ego" && selected) centerOnNode(selected);
  }
  const nodes = { update: updateNodes };
  const edges = {
    clear() { cy.edges().remove(); },
    add(items) {
      cy.batch(() => items.forEach(item => cy.add({ data: {
        id: "edge-" + item.id, source: item.from, target: item.to,
        color: item.color.color, opacity: item.color.opacity, width: item.width,
        label: item.label || "", arrow: item.arrows === false ? "none" : "triangle",
        weight: item.weight || 1, explanation: item.title
      }})));
      cy.nodes(":childless").removeStyle("display");
      updateEgo();
    }
  };
  const network = {
    on(name, callback) {
      if (name === "click") cy.on("tap", "node:childless", e => callback({ nodes: [e.target.id()] }));
      if (name === "dragEnd") cy.on("dragfree", "node:childless", e => callback({ nodes: [e.target.id()] }));
    },
    getPositions(ids) { return Object.fromEntries(ids.map(id => [id, { ...cy.getElementById(id).position() }])); },
    fit: fitView,
    redraw() { cy.resize(); },
    getScale() { return cy.zoom(); },
    moveTo(options) { cy.zoom({ level: options.scale, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } }); },
    selectNodes(ids) { selected = ids[0]; cy.elements().unselect(); cy.getElementById(selected).select(); if (mode === "ego") layout(mode, selected); },
    unselectAll() { selected = null; cy.elements().unselect(); cy.nodes().removeStyle("display"); },
    focus(id, options) { if (mode !== "ego") cy.zoom(options.scale); centerOnNode(id); },
    layout,
    setMetrics(metric) { cy.nodes(":childless").forEach(n => n.data("metric", metric(n.id()))); }
  };
  cy.on("dragfree", "node:childless", () => {
    if (mode === "default") {
      const key = matchMedia("(max-width: 800px)").matches
        ? "govtree-positions-mobile-v6" : "govtree-positions-v8";
      const positions = Object.fromEntries(cy.nodes(":childless").map(n => [n.id(), { ...n.position() }]));
      try { localStorage.setItem(key, JSON.stringify(positions)); } catch {}
    }

  });
  updateNodes(people.map(p => nodeOptions(p, false)));
  // Hover reveals both directional scores and their contributing reasons.
  const tooltip = document.getElementById("graph-tooltip");
  cy.on("mouseover", "edge", e => { tooltip.textContent = e.target.data("explanation"); tooltip.hidden = false; });
  cy.on("mouseout", "edge", () => { tooltip.hidden = true; });
  return { nodes, edges, network };
}

window.StageOneGraph = { analyse, create };
