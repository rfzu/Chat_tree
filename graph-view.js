import cytoscape from "cytoscape";
import { circles, memberships, arrangeEuler } from "./euler-layout.js";
import { arrangeProximity } from "./proximity-layout.js";
import { stackProximity, mobileProximityWidth } from "./mobile-proximity-layout.mjs";

const communityColors = circles.map(circle => circle.color).concat("#8f9aa6");

function analyse(people, relation) {
  people.forEach(person => {
    person.communities = memberships(person);
    person.community = person.communities[0] ?? 3;
    person.communityLabel = person.communities.map(index => circles[index].label).join(", ") || "Вне кругов";
    person.degree = people.filter(other => other.id !== person.id &&
      Math.min(relation(person.id, other.id).level, relation(other.id, person.id).level) > 0).length;
  });
  return circles.length;
}

function create(container, people, nodeOptions, relationFn) {
  let mode = "default";
  let selected = null;
  let runningLayout = null;
  let proximityLayout = null;
  let desktopProximityLayout = null;
  let mobileProximityLayout = null;
  let proximityMembership = null;
  let clusteringMethod = "relations";
  const proximityLayouts = new Map();
  const mobileQuery = matchMedia("(max-width: 800px)");
  const eulerPositions = arrangeEuler(people);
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
      { selector: "node.euler-person", style: {
        "width": 46, "height": 46, "font-size": 13, "text-max-width": 120
      }},
      { selector: "node.mobile-proximity-person", style: {
        "width": 64, "height": 64, "font-size": 20, "font-weight": 500,
        "text-wrap": "wrap", "text-max-width": 156, "text-margin-y": 8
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
      ,{ selector: "edge.euler-edge", style: { "opacity": 0.08, "label": "" }},
      { selector: "edge.proximity-edge", style: { "opacity": 0.15, "label": "" }},
      { selector: "edge.mobile-proximity-edge", style: { "opacity": 0.12, "label": "", "arrow-scale": 0.5 }},
      { selector: "edge.mobile-proximity-edge.between-sectors", style: { "opacity": 0.025 }}
    ]
  });
  const overlay = document.createElement("div");
  overlay.className = "euler-overlay";
  overlay.hidden = true;
  circles.forEach((circle, index) => {
    const area = document.createElement("div");
    area.className = "euler-circle";
    Object.assign(area.style, {
      left: (circle.x - circle.rx) + "px", top: (circle.y - circle.ry) + "px",
      width: circle.rx * 2 + "px", height: circle.ry * 2 + "px", borderColor: circle.color
    });
    const label = document.createElement("div");
    label.className = "euler-label";
    label.textContent = circle.label + " · " + people.filter(p => p.communities.includes(index)).length;
    Object.assign(label.style, { left: circle.titleX + "px", top: circle.titleY + "px", color: circle.color });
    overlay.append(area, label);
  });
  const outsideLabel = document.createElement("div");
  outsideLabel.className = "euler-label";
  outsideLabel.textContent = "Вне кругов · " + people.filter(p => !p.communities.length).length;
  Object.assign(outsideLabel.style, { left: "600px", top: "1030px", color: "#adbac6" });
  overlay.append(outsideLabel);
  container.append(overlay);
  const proximityOverlay = document.createElement("div");
  proximityOverlay.className = "proximity-overlay";
  proximityOverlay.hidden = true;
  container.append(proximityOverlay);
  const proximityHint = document.createElement("p");
  proximityHint.className = "proximity-hint";
  proximityHint.textContent = "Двигайте карту вверх и вниз";
  proximityHint.hidden = true;
  container.append(proximityHint);
  function convexHull(points) {
    const sorted = points.sort((a, b) => a.x - b.x || a.y - b.y);
    const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const half = list => {
      const hull = [];
      list.forEach(point => {
        while (hull.length > 1 && cross(hull.at(-2), hull.at(-1), point) <= 0) hull.pop();
        hull.push(point);
      });
      return hull.slice(0, -1);
    };
    return half(sorted).concat(half([...sorted].reverse()));
  }
  function drawProximityRegions() {
    if (mode !== "proximity" || !proximityLayout) return;
    const ns = "http://www.w3.org/2000/svg";
    proximityOverlay.replaceChildren();
    const svg = document.createElementNS(ns, "svg");
    svg.classList.add("proximity-regions");
    svg.setAttribute("aria-hidden", "true");
    proximityOverlay.append(svg);
    proximityLayout.clusters.forEach(cluster => {
      const members = cluster.ids.map(id => cy.getElementById(id)).filter(node => node.visible());
      if (!members.length) return;
      const points = members.flatMap(node => {
        const p = node.position();
        const mobile = mobileQuery.matches;
        const radius = mobile ? 68 : node.data("diameter") / 2 + 52;
        return Array.from({ length: 16 }, (_, i) => ({
          x: p.x + Math.cos(i * Math.PI / 8) * radius,
          y: p.y + (mobile ? 14 : 0) + Math.sin(i * Math.PI / 8) * (mobile ? 80 : radius)
        }));
      });
      const hull = convexHull(points);
      const region = document.createElementNS(ns, "path");
      region.setAttribute("d", hull.map((p, i) => (i ? "L" : "M") + p.x + "," + p.y).join(" ") + "Z");
      region.setAttribute("fill", cluster.color);
      region.setAttribute("stroke", cluster.color);
      region.classList.toggle("is-selected", cluster.ids.includes(selected));
      svg.append(region);
    });
    syncOverlay();
  }
  let regionFrame = null;
  function scheduleProximityRegions() {
    if (mode !== "proximity" || regionFrame !== null) return;
    regionFrame = requestAnimationFrame(() => { regionFrame = null; drawProximityRegions(); });
  }
  cy.on("position data", "node", scheduleProximityRegions);
  function syncOverlay() {
    const pan = cy.pan();
    const transform = "translate(" + pan.x + "px," + pan.y + "px) scale(" + cy.zoom() + ")";
    overlay.style.transform = transform;
    proximityOverlay.style.transform = transform;
  }
  cy.on("pan zoom resize", syncOverlay);
  function fitEuler() {
    cy.resize();
    cy.zoom((cy.width() - 40) / 1200);
    cy.pan({ x: (cy.width() - 1200 * cy.zoom()) / 2, y: 20 });
    syncOverlay();
  }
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
    const keep = cy.getElementById(selected).closedNeighborhood();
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
  const egoRingPull = 0.7;
  function egoTieSum(a, b) {
    if (!relationFn) return 0;
    const ab = relationFn(a, b);
    const ba = relationFn(b, a);
    return Math.abs(ab.level) + Math.abs(ba.level);
  }
  function egoDirectEdge(a, b) {
    return cy.getElementById(a).edgesWith(cy.getElementById(b))
      .filter(edge => edge.style("display") !== "none").length > 0;
  }
  function egoPullRingInward(ringScore, maxMetric) {
    const center = maxMetric * 2;
    return center - (center - ringScore) * egoRingPull;
  }
  /** Metric rings; direct ties ranked by |A→B|+|B→A|; rings pulled inward by egoRingPull. */
  function egoConcentric(nodeId, maxMetric) {
    if (nodeId === selected) return maxMetric * 2;
    const metric = cy.getElementById(nodeId).data("metric") || 0;
    let ring = metric;
    if (egoDirectEdge(selected, nodeId)) {
      const tie = egoTieSum(selected, nodeId);
      const tieRing = (tie / 10) * maxMetric;
      ring = tie > 0 ? tieRing : maxMetric * 0.2;
    }
    return egoPullRingInward(ring, maxMetric);
  }
  function fitViewToWidth(visible, padX, padY, worldPadding = 0) {
    if (!visible.length) return;
    const bounds = visible.nodes(":childless").boundingBox();
    if (!bounds.w) return;
    bounds.x1 -= worldPadding;
    bounds.y1 -= worldPadding;
    bounds.w += worldPadding * 2;
    const targetZoom = (cy.width() - padX * 2) / bounds.w;
    cy.zoom(targetZoom);
    const zoom = cy.zoom();
    cy.pan({
      x: cy.width() / 2 - (bounds.x1 + bounds.w / 2) * zoom,
      y: padY - bounds.y1 * zoom
    });
  }
  function fitView(options = {}) {
    cy.resize();
    if (mode === "proximity") syncProximityLayout();
    if (mode === "communities") { fitEuler(); return; }
    const visible = cy.elements(":visible");
    if (options.all) {
      cy.fit(visible, 60);
      if (mode === "ego" && selected) centerOnNode(selected);
      return;
    }
    if (mode === "proximity") {
      if (mobileQuery.matches) {
        cy.zoom((cy.width() - 24) / mobileProximityWidth);
        cy.pan({ x: (cy.width() - mobileProximityWidth * cy.zoom()) / 2, y: 52 });
        if (selected) centerOnNode(selected);
      } else fitViewToWidth(visible, 24, 32, 52);
      return;
    }
    if (mode === "ego") {
      fitViewToWidth(visible, 32, 32);
      if (selected) centerOnNode(selected);
      return;
    }
    const padX = container.clientWidth <= 600 ? 20 : 32;
    fitViewToWidth(visible, padX, container.clientWidth <= 600 ? 30 : 48);
  }
  function syncProximityLayout(force = false) {
    if (!desktopProximityLayout) {
      desktopProximityLayout = proximityLayouts.get(clusteringMethod) ??
        arrangeProximity(people, relationFn, id => cy.getElementById(id).data("diameter"), clusteringMethod);
      proximityLayouts.set(clusteringMethod, desktopProximityLayout);
    }
    const mobile = mobileQuery.matches;
    const next = mobile ? (mobileProximityLayout ??= stackProximity(desktopProximityLayout)) : desktopProximityLayout;
    cy.nodes().toggleClass("mobile-proximity-person", mobile);
    cy.edges().toggleClass("mobile-proximity-edge", mobile);
    if (mobile) classifyProximityEdges();
    cy.autoungrabify(mobile);
    if (mobile) cy.nodes().panify();
    else cy.nodes().unpanify();
    proximityHint.hidden = !mobile;
    if (force || next !== proximityLayout) {
      proximityLayout = next;
      cy.batch(() => people.forEach(person => cy.getElementById(person.id).position(next.positions[person.id])));
      drawProximityRegions();
    }
  }
  function classifyProximityEdges() {
    if (!desktopProximityLayout) return;
    proximityMembership ??= new Map(desktopProximityLayout.clusters.flatMap(cluster => cluster.ids.map(id => [id, cluster.id])));
    cy.edges().forEach(edge => edge.toggleClass("between-sectors",
      proximityMembership.get(edge.source().id()) !== proximityMembership.get(edge.target().id())));
  }
  function layout(nextMode = mode, center = selected) {
    if (runningLayout) runningLayout.stop();
    mode = nextMode;
    selected = center;

    cy.nodes(":childless").removeStyle("display");
    overlay.hidden = mode !== "communities";
    proximityOverlay.hidden = mode !== "proximity";
    proximityHint.hidden = mode !== "proximity" || !mobileQuery.matches;
    cy.autoungrabify(mode === "communities");
    cy.nodes().unpanify();
    cy.nodes().toggleClass("euler-person", mode === "communities");
    cy.nodes().toggleClass("mobile-proximity-person", mode === "proximity" && mobileQuery.matches);
    cy.edges().toggleClass("euler-edge", mode === "communities");
    cy.edges().toggleClass("proximity-edge", mode === "proximity");
    cy.edges().toggleClass("mobile-proximity-edge", mode === "proximity" && mobileQuery.matches);
    cy.edges().removeStyle("opacity");
    if (mode === "communities") {
      cy.batch(() => people.forEach(person => cy.getElementById(person.id).position(eulerPositions[person.id])));
      fitEuler();
      return;
    }
    updateEgo();
    const visible = cy.elements(":visible");
    if (mode === "default") {
      people.forEach(person => cy.getElementById(person.id).position({ x: person.x, y: person.y }));
      fitView();
      return;
    }
    if (mode === "proximity") {
      syncProximityLayout(true);
      fitView();
      drawProximityRegions();
      return;
    }
    const maxMetric = Math.max(1, ...visible.nodes().map(node => node.data("metric") || 0));
    const options = {
      name: "concentric",
      concentric: node => egoConcentric(node.id(), maxMetric),
      levelWidth: () => (maxMetric / 3) * egoTight,
      minNodeSpacing: 70 * egoTight
    };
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
      cy.edges().toggleClass("euler-edge", mode === "communities");
      cy.edges().toggleClass("proximity-edge", mode === "proximity");
      cy.edges().toggleClass("mobile-proximity-edge", mode === "proximity" && mobileQuery.matches);
      if (mode === "proximity" && mobileQuery.matches) classifyProximityEdges();
      if ((mode === "communities" || mode === "proximity") && selected) cy.getElementById(selected).connectedEdges().style("opacity", 0.7);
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
    selectNodes(ids) { selected = ids[0]; cy.elements().unselect(); cy.getElementById(selected).select(); if (mode === "ego") layout(mode, selected); if (mode === "communities" || mode === "proximity") { cy.edges().removeStyle("opacity"); cy.getElementById(selected).connectedEdges().style("opacity", 0.7); } scheduleProximityRegions(); },
    unselectAll() { selected = null; cy.elements().unselect(); cy.nodes().removeStyle("display"); cy.edges().removeStyle("opacity"); scheduleProximityRegions(); },
    focus(id, options) { if (mode !== "ego") cy.zoom(options.scale); centerOnNode(id); },
    layout,
    setClusteringMethod(method) {
      const next = method === "triangles" ? "triangles" : "relations";
      if (next === clusteringMethod) return;
      clusteringMethod = next;
      desktopProximityLayout = null;
      mobileProximityLayout = null;
      proximityMembership = null;
      proximityLayout = null;
    },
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
