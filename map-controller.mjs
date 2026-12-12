import { createPyramid } from './pyramid-layout.mjs';
import { createCatalog } from './map-catalog.mjs';
import { clamp, hasEvent, hasTrait } from './relations.mjs';
import { createImageViewer } from './image-viewer.mjs';
import { mountPeopleSearch } from './people-search.mjs';

export function mountMap(data, model) {
  const { imageViewer, openEventImage } = createImageViewer();
  if (!window.StageOneGraph) throw new Error("Graph library unavailable");
  var people = data.people;
  const { byId, traitById, eventById, bondPerkById, contributions, relation } = model;
  var palette = ["#2f8f86", "#3d7ec4", "#7b68d6", "#c4843a", "#3f8f6b", "#8a5cab", "#4d7cae", "#b85c6a"];
  people.forEach(function (person, index) {
    person.initials = initials(person.name);
    person.color = palette[index % palette.length];
  });
  var layoutQuery = window.matchMedia("(max-width: 800px)");

  function positionsKey() {
    return layoutQuery.matches ? "govtree-positions-mobile-v6" : "govtree-positions-v8";
  }

  function readPositions() {
    try { return JSON.parse(localStorage.getItem(positionsKey()) || "{}"); }
    catch (error) { return {}; }
  }

  var saved = readPositions();

  StageOneGraph.analyse(people, relation);
  const { arrange, metricWeight, rankWeight, strongCount, nodeSize } = createPyramid(people, model);

  arrange(saved, layoutQuery.matches);

  document.getElementById("count").textContent = people.length + " участников";

  var graph = StageOneGraph.create(document.getElementById("graph"), people, nodeOptions, relation);
  var nodes = graph.nodes;
  var edges = graph.edges;
  var network = graph.network;
  var graphElement = document.getElementById("graph");
  var lastGraphWidth = graphElement.clientWidth;
  var graphResizeFrame = null;
  network.fit({ animation: false });

  var EGO_DEFAULT_ID = "24";
  var selectedId = null;
  var view = { type: "empty" };
  var lastHighlightKey = "";
  var selectionGraphCache = {};
  const { paintCatalog, syncCatalogExpand, setTab } = createCatalog(data, model, layoutQuery, closeButton);
  let lastProfileId = null;
  let catalogOrigin = null;
  var catalogCollapsed = false;
  var catalogScrollTop = 0;
  var detailFrom = "person";
  var returnView = null;
  var edgeFilter = "all";
  var relationTab = "out";
  var showWeak = document.getElementById("show-weak");
  var popularOnly = document.getElementById("popular-only");
  var selectedOnly = document.getElementById("selected-only");
  var panelOpener = null;

  const { search, results, closeSearch } = mountPeopleSearch(people, ownerRow, id => {
    popularOnly.checked = false;
    choose(id, true);
    panelOpener = search;
  });
  selectedOnly.addEventListener("change", paintEdges);
  document.addEventListener("keydown", function (event) {
    if (!document.body.classList.contains("map-active")) return;
    if (imageViewer.open) return;
    if (event.key !== "Escape") return;
    if (!results.hidden) { closeSearch(); search.focus(); return; }
    if (!document.getElementById("layout-menu").hidden) { setLayoutOpen(false); layoutToggle.focus(); return; }
    if (document.body.classList.contains("filters-open")) { setFiltersOpen(false); mapFilters.focus(); return; }
    if (view.type !== "empty" && view.type !== "catalog" || narrow.matches && view.type === "catalog") {
      closePanel();
    }
  });
  function restorePanelFocus() {
    if (panelOpener && panelOpener.isConnected) panelOpener.focus();
    else search.focus();
  }

  network.on("click", function (params) {
    if (!params.nodes.length) return;
    choose(params.nodes[0], false);
  });
  document.getElementById("card").addEventListener("click", onCardClick);
  document.querySelectorAll(".pill[data-filter]").forEach(function (button) {
    button.addEventListener("click", function () {
      edgeFilter = button.getAttribute("data-filter");
      document.querySelectorAll(".pill[data-filter]").forEach(function (item) { item.classList.toggle("on", item === button); });
      document.querySelectorAll(".pill[data-filter]").forEach(function (item) { item.setAttribute("aria-pressed", item === button ? "true" : "false"); });
      paintEdges();
      paint();
    });
  });
  var narrow = layoutQuery;
  var mapFilters = document.getElementById("map-filters");

  function setFiltersOpen(open) {
    var show = open;
    if (show) setLayoutOpen(false);
    document.body.classList.toggle("filters-open", show);
    mapFilters.setAttribute("aria-expanded", show ? "true" : "false");
  }

  mapFilters.addEventListener("click", function () {
    setFiltersOpen(!document.body.classList.contains("filters-open"));
  });
  var layoutToggle = document.getElementById("layout-toggle");
  var layoutMenu = document.getElementById("layout-menu");
  function setLayoutOpen(open) {
    layoutMenu.hidden = !open;
    layoutToggle.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      setFiltersOpen(false);
      document.getElementById("layout-mode").focus();
    }
  }
  layoutToggle.addEventListener("click", function () { setLayoutOpen(layoutMenu.hidden); });
  document.addEventListener("click", function (event) {
    if (!event.target.closest("#layout-toggle") && !event.target.closest("#layout-menu")) setLayoutOpen(false);
  });
  document.getElementById("catalog-open").addEventListener("click", showCatalog);
  document.addEventListener("click", function (event) {
    if (!document.body.classList.contains("filters-open")) return;
    if (event.target.closest("#map-filters") || event.target.closest("#pills")) return;
    setFiltersOpen(false);
  });
  var catalogRestore = document.getElementById("catalog-restore");
  var mobileSheetOpen = true;

  function syncCatalogPanel() {
    var collapsed = catalogCollapsed && view.type === "catalog";
    var changed = document.body.classList.contains("catalog-collapsed") !== collapsed;
    document.body.classList.toggle("catalog-collapsed", collapsed);
    document.getElementById("card").hidden = collapsed;
    catalogRestore.hidden = !collapsed;
    if (changed) scheduleGraphResize();
  }

  function setCatalogCollapsed(collapsed) {
    var card = document.getElementById("card");
    if (collapsed) catalogScrollTop = card.scrollTop;
    catalogCollapsed = collapsed;
    syncCatalogPanel();
    syncMobileSheet();
    if (collapsed) catalogRestore.focus();
    else {
      var button = document.querySelector("[data-collapse-catalog]");
      if (button) button.focus({ preventScroll: true });
      requestAnimationFrame(function () { card.scrollTop = catalogScrollTop; });
    }
  }
  catalogRestore.addEventListener("click", function () { setCatalogCollapsed(false); });

  function syncMobileSheet() {
    var show = narrow.matches && mobileSheetOpen && view.type !== "empty" && !(catalogCollapsed && view.type === "catalog");
    document.body.classList.toggle("panel-open", show);
    if (!show) document.body.classList.remove("panel-expanded", "catalog-fullscreen");
    document.getElementById("catalog-open").setAttribute("aria-expanded", String(show && view.type === "catalog"));
  }

  function setPanel(open) {
    if (typeof open === "boolean") mobileSheetOpen = open;
    syncMobileSheet();
  }

  function collapseMobileSheetIfHighlight() {
    if (!narrow.matches || !groupHighlightActive()) return false;
    mobileSheetOpen = false;
    syncMobileSheet();
    restorePanelFocus();
    return true;
  }

  function showAllLinks() {
    edgeFilter = "all";
    showWeak.checked = true;
    document.querySelectorAll(".pill[data-filter]").forEach(function (item) {
      item.classList.toggle("on", item.getAttribute("data-filter") === "all");
      item.setAttribute("aria-pressed", item.getAttribute("data-filter") === "all" ? "true" : "false");
    });
  }

  narrow.addEventListener("change", function () {
    if (!narrow.matches) setFiltersOpen(false);
    if (narrow.matches) showAllLinks();
    if (!narrow.matches && view.type === "empty") view = { type: "catalog" };
    setPanel(view.type !== "empty");
    if (document.getElementById("layout-mode").value === "default") {
      saved = readPositions();
      arrange(saved, layoutQuery.matches);
      network.layout("default", selectedId);
    }
    nodes.update(people.map(function (person) { return nodeOptions(person, person.id === selectedId); }));
    if (narrow.matches) paintEdges();
    paint();
    refit();
  });
  function refit() {
    lastGraphWidth = graphElement.clientWidth;
    network.redraw();
    network.fit({ animation: false });
    if (selectedId && narrow.matches && view.type === "person") focusSelection(false);
  }

  function scheduleGraphResize() {
    if (graphResizeFrame !== null) return;
    graphResizeFrame = requestAnimationFrame(function () {
      graphResizeFrame = null;
      if (!graphElement.clientWidth || !graphElement.clientHeight) return;
      // Height-only changes (mobile browser chrome / bottom sheet) keep the pan.
      if (graphElement.clientWidth !== lastGraphWidth) refit();
      else network.redraw();
    });
  }
  var graphResizeObserver = new ResizeObserver(scheduleGraphResize);
  graphResizeObserver.observe(graphElement);

  function resetGraphToInitial() {
    try {
      localStorage.removeItem("govtree-positions-v8");
      localStorage.removeItem("govtree-positions-mobile-v6");
    } catch (error) {}
    saved = {};
    arrange(saved, layoutQuery.matches);
    var mode = document.getElementById("layout-mode").value;
    network.setMetrics(function (id) { return metricWeight(byId[id]); });
    network.layout(mode, selectedId);
    paintSelection();
    refit();
  }

  document.getElementById("graph-reset").addEventListener("click", resetGraphToInitial);
  document.querySelectorAll("[data-zoom]").forEach(button => {
    button.addEventListener("click", () => network.moveTo({
      scale: Math.max(0.08, Math.min(3, network.getScale() * Number(button.dataset.zoom)))
    }));
  });

  function syncPageZoom() {
    var scale = window.visualViewport ? window.visualViewport.scale : 1;
    var zoomed = scale > 1.15;
    var wasZoomed = document.body.classList.contains("page-zoomed");
    document.body.classList.toggle("page-zoomed", zoomed);
    if (zoomed && !wasZoomed) setFiltersOpen(false);
  }

  window.addEventListener("resize", function () {
    syncPageZoom();
    scheduleGraphResize();
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", function () {
      syncPageZoom();
      scheduleGraphResize();
    });
  }
  window.addEventListener("load", function () {
    syncPageZoom();
    refit();
  });
  requestAnimationFrame(function () {
    syncPageZoom();
    refit();
  });

  showWeak.addEventListener("change", paintEdges);
  popularOnly.addEventListener("change", function () {
    if (popularOnly.checked && selectedId && !strongCount(byId[selectedId])) {
      restView();
      network.unselectAll();
      paint();
    }
    paintEdges();
    paintSelection();
    refit();
  });

  if (narrow.matches) showAllLinks();
  if (!narrow.matches) view = { type: "catalog" };
  paintEdges();
  paint();
  function layoutModeCommunities() {
    return document.getElementById("layout-mode").value === "communities";
  }

  function applyLayout() {
    var mode = document.getElementById("layout-mode");
    document.querySelector("[data-layout-label]").textContent = mode.selectedOptions[0].textContent;
    if (document.getElementById("layout-mode").value === "default") { saved = readPositions(); arrange(saved, layoutQuery.matches); }
    paintEdges();
    network.setMetrics(function (id) { return metricWeight(byId[id]); });
    network.layout(document.getElementById("layout-mode").value, selectedId);
    paintSelection();
  }
  function ensureEgoCenterForLayout() {
    if (document.getElementById("layout-mode").value !== "ego" || selectedId) return;
    if (byId[EGO_DEFAULT_ID]) choose(EGO_DEFAULT_ID, false);
    else choose(people.slice().sort(function (a, b) { return rankWeight(b) - rankWeight(a); })[0].id, false);
  }

  document.getElementById("layout-mode").addEventListener("change", function () {
    ensureEgoCenterForLayout();
    applyLayout();
    setLayoutOpen(false);
    layoutToggle.focus();
  });
  applyLayout();
  loadPhotos();
  document.getElementById("load-state").hidden = true;
  document.querySelectorAll(".pill[data-filter]").forEach(function (item) { item.setAttribute("aria-pressed", item.classList.contains("on") ? "true" : "false"); });

  function choose(id, focus) {
    if (!document.getElementById("card").contains(document.activeElement)) panelOpener = document.activeElement;
    selectedId = id;
    returnView = null;
    view = { type: "person", id: id };
    relationTab = "out";
    paintSelection();
    paintEdges();
    network.selectNodes([id]);
    document.body.classList.remove("catalog-fullscreen");
    setPanel(true);
    paint();
    if (focus || narrow.matches) focusSelection(focus);
  }

  function focusSelection(zoom) {
    const card = document.getElementById("card");
    const graphRect = graphElement.getBoundingClientRect();
    const sheet = card.getBoundingClientRect();
    const side = narrow.matches && sheet.width < graphRect.width;
    const covered = narrow.matches && !side ? Math.max(0, graphRect.bottom - sheet.top) : 0;
    network.focus(selectedId, {
      scale: zoom ? (narrow.matches ? 0.85 : 1.15) : network.getScale(),
      offsetX: side ? -sheet.width / 2 : 0,
      offsetY: -covered / 2
    });
  }

  function nodeOptions(person, selected) {
    var communities = layoutModeCommunities();
    var group = groupHighlightActive();
    var highlighted = group && matchesHighlight(person);
    return {
      id: person.id,
      selected: selected,
      label: person.initials,
      title: person.name,
      x: person.x,
      y: person.y,
      size: highlighted || selected && !group ? Math.round(nodeSize(person) * 1.2) : nodeSize(person),
      color: { background: selected ? "#edf2f5" : person.color, border: "transparent" },
      font: { color: "#ffffff", size: selected ? 16 : 12 },
      opacity: group ? (highlighted ? 1 : 0.18) : (communities || !selectedId || selected) ? 1 : 0.55,
      hidden: !!(popularOnly && popularOnly.checked && !strongCount(person) && !highlighted)
    };
  }

  function kindOf(level) {
    if (level >= 3) return "friend";
    if (level > 0) return "like";
    return "conflict";
  }

  function passes(level) {
    if (level === 0) return false;
    if (edgeFilter === "friend") return level >= 3;
    if (edgeFilter === "like") return level > 0 && level < 3;
    if (edgeFilter === "conflict") return level < 0;
    return true;
  }

  function edgeColor(level) {
    var colors = ["#d94c68", "#e07586", "#e59982", "#d9b1a1", "#bcb0ad",
      "#8a98a2", "#acb4d7", "#8ba6cf", "#73b5bd", "#54c2b0", "#34d2a3"];
    return colors[clamp(level) + 5];
  }

  function mergePairEdges(directions, scope) {
    function pairRelation(from, to) {
      if (!scope) return relation(from, to);
      var parts = contributions(from, to, scope);
      return { parts: parts, level: clamp(parts.reduce(function (sum, p) { return sum + p.score; }, 0)) };
    }
    var pairs = {};
    directions.forEach(function (edge) {
      var ids = [edge.from, edge.to].sort();
      var key = ids.join("|");
      var pair = pairs[key] || (pairs[key] = { id: key, from: ids[0], to: ids[1], directions: [] });
      pair.directions.push(edge);
    });
    return Object.keys(pairs).map(function (key) {
      var pair = pairs[key];
      var forward = pair.directions.find(function (edge) { return edge.from === pair.from; });
      var reverse = pair.directions.find(function (edge) { return edge.from === pair.to; });
      var a = forward ? forward.score : pairRelation(pair.from, pair.to).level;
      var b = reverse ? reverse.score : pairRelation(pair.to, pair.from).level;
      var symmetric = a === b;
      var primary = pair.directions.slice().sort(function (x, y) { return Math.abs(y.score) - Math.abs(x.score); })[0];
      var touches = selectedId === pair.from || selectedId === pair.to;
      return {
        id: key, from: primary.from, to: primary.to,
        arrows: symmetric ? false : true,
        width: 0.7 + Math.max(Math.abs(a), Math.abs(b)) * 0.65,
        weight: Math.max(Math.abs(a), Math.abs(b)),
        color: primary.color,
        label: symmetric ? (touches ? signed(a) : "") :
          signed(primary.score) + " / " + signed(primary === forward ? b : a),
        title: [pair.from, pair.to].map(function (id) {
          var other = id === pair.from ? pair.to : pair.from;
          var rel = pairRelation(id, other);
          return byId[id].name + " → " + byId[other].name + ": " + signed(rel.level) +
            "\n" + rel.parts.map(function (part) { return part.reason + " " + signed(part.score); }).join("\n");
        }).join("\n\n")
      };
    });
  }

  function structural(parts) {
    return parts.some(function (part) { return part.kind === "pair" || part.kind === "bond"; });
  }

  function groupHighlightActive() {
    return !!view && (view.type === "trait" || view.type === "event") && !layoutModeCommunities();
  }

  function matchesHighlight(person) {
    if (!groupHighlightActive()) return false;
    var owns = view.type === "trait" ? hasTrait(person, view.id) : hasEvent(person, view.id);
    return owns || !!selectionGraph(view.type, view.id).people[person.id];
  }

  function selectionGraph(type, id) {
    var key = type + ":" + id;
    if (selectionGraphCache[key]) return selectionGraphCache[key];
    var graph = { edges: [], people: {} };
    people.forEach(function (from) {
      people.forEach(function (to) {
        var parts = contributions(from.id, to.id, { type: type, id: id });
        if (!parts.length) return;
        graph.people[from.id] = true;
        graph.people[to.id] = true;
        var score = parts.reduce(function (sum, part) { return sum + part.score; }, 0);
        if (!score) return;
        var color = edgeColor(score);
        graph.edges.push({
          id: from.id + ">" + to.id,
          from: from.id,
          to: to.id,
          score: clamp(score),
          width: 2.6,
          font: { size: 18 },
          scaling: { label: { drawThreshold: 0 } },
          color: { color: color, highlight: color, hover: color, opacity: 1 },
          label: signed(score),
          title: from.name + " → " + to.name + ": " + signed(score) + "\n" + parts.map(function (part) { return part.reason + " " + signed(part.score); }).join("\n")
        });
      });
    });
    graph.edges = mergePairEdges(graph.edges, { type: type, id: id });
    selectionGraphCache[key] = graph;
    return graph;
  }

  function paintEdges() {
    if (groupHighlightActive()) {
      edges.clear();
      edges.add(selectionGraph(view.type, view.id).edges);
      return;
    }
    var next = [];
    people.forEach(function (from) {
      people.forEach(function (to) {
        var rel = relation(from.id, to.id);
        if (!passes(rel.level)) return;
        if (popularOnly.checked && (!strongCount(from) || !strongCount(to))) return;
        var strong = Math.abs(rel.level) >= 3;
        var egoLink = document.getElementById("layout-mode").value === "ego" && (from.id === selectedId || to.id === selectedId);
        if (!strong && !showWeak.checked && !egoLink) return;
        var group = groupHighlightActive();
        var touches = !group && selectedId && (from.id === selectedId || to.id === selectedId);
        if (!group && selectedOnly.checked && selectedId && !touches) return;
        var solid = structural(rel.parts);
        if (!strong && !touches && !solid) return;
        var color = edgeColor(rel.level);
        next.push({
          id: from.id + ">" + to.id,
          from: from.id,
          to: to.id,
          score: rel.level,
          width: strong ? (touches ? 5 : 3.6) : (touches ? 1.3 : 0.7),
          color: { color: color, highlight: color, hover: color, opacity: group ? 0.08 : touches || !selectedId ? 1 : 0.18 },
          label: touches && (Math.abs(rel.level) >= 2 || edgeFilter !== "all") ? signed(rel.level) : "",
          title: from.name + " → " + to.name + ": " + signed(rel.level) + "\n" + rel.parts.map(function (part) { return part.reason + " " + signed(part.score); }).join("\n")
        });
      });
    });
    edges.clear();
    edges.add(mergePairEdges(next));
  }

  function paintSelection() {
    nodes.update(people.map(function (person) { return nodeOptions(person, person.id === selectedId); }));
  }

  function paint() {
    var card = document.getElementById("card");
    selectedOnly.disabled = !selectedId;
    var active = card.contains(document.activeElement) ? document.activeElement : null;
    var activeAttr = active && ["data-tab", "data-catalog-tab", "data-expand-panel", "data-workspace-panel"].find(function (attr) { return active.hasAttribute(attr); });
    var activeValue = activeAttr && active.getAttribute(activeAttr);
    card.replaceChildren();
    if (view.type === "person") lastProfileId = view.id;
    if (view.type === "trait") paintTrait(card, traitById[view.id]);
    else if (view.type === "event") paintEvent(card, eventById[view.id]);
    else if (view.type === "bond") paintBondPerk(card, bondPerkById[view.id]);
    else if (view.type === "person") paintPerson(card, byId[view.id]);
    else if (view.type === "catalog") paintCatalog(card);
    else paintEmpty(card);
    if (lastProfileId && (view.type === "catalog" || view.type === "person")) {
      const header = card.querySelector(".panel-top");
      header.firstChild.replaceWith(workspaceTabs());
    }
    syncCatalogPanel();
    mobileSheetOpen = true;
    syncMobileSheet();
    syncGroupHighlight();
    card.scrollTop = 0;
    if (active) {
      var replacement = activeAttr ? card.querySelector("[" + activeAttr + "=\"" + activeValue + "\"]") : card.querySelector("button");
      if (replacement && typeof replacement.focus === "function") {
        replacement.focus({ preventScroll: true });
      }
    }
  }

  function workspaceTabs() {
    var tabs = document.createElement("div");
    tabs.className = "workspace-panel-switch";
    tabs.setAttribute("role", "group");
    tabs.setAttribute("aria-label", "Панель карты");
    [["person", "Участник"], ["catalog", "Каталог"]].forEach(function (item) {
      var button = document.createElement("button");
      button.type = "button";
      button.textContent = item[1];
      button.dataset.workspacePanel = item[0];
      button.setAttribute("aria-pressed", String(view.type === item[0]));
      button.disabled = item[0] === "person" && !lastProfileId;
      tabs.appendChild(button);
    });
    return tabs;
  }

  function syncGroupHighlight() {
    var active = groupHighlightActive();
    var key = active ? view.type + ":" + view.id : "";
    if (key !== lastHighlightKey) {
      lastHighlightKey = key;
      paintSelection();
      paintEdges();
      network.redraw();
    }
  }

  function restView() {
    selectedId = null;
    detailFrom = "person";
    returnView = null;
    view = narrow.matches ? { type: "empty" } : { type: "catalog" };
  }

  function isDetailSubview() {
    return view.type === "event" || view.type === "trait" || view.type === "bond";
  }

  function popDetailView() {
    if (returnView) {
      view = returnView;
      returnView = null;
      paint();
      return;
    }
    view = detailFrom === "catalog" || !selectedId
      ? { type: "catalog" }
      : { type: "person", id: selectedId };
    paint();
    if (view.type === "catalog" && catalogOrigin) {
      const card = document.getElementById("card");
      card.scrollTop = catalogOrigin.top;
      card.querySelectorAll(".catalog-row")[catalogOrigin.index]?.focus({ preventScroll: true });
    }
  }

  function closePanel() {
    if ((view.type === "event" || view.type === "trait") && collapseMobileSheetIfHighlight()) return;
    if (isDetailSubview()) {
      popDetailView();
      return;
    }
    restView();
    network.unselectAll();
    paintSelection();
    paintEdges();
    paint();
    restorePanelFocus();
  }

  function showCatalog() {
    if (!document.getElementById("card").contains(document.activeElement)) panelOpener = document.activeElement;
    catalogCollapsed = false;
    selectedId = null;
    detailFrom = "catalog";
    returnView = null;
    view = { type: "catalog" };
    network.unselectAll();
    paintSelection();
    paintEdges();
    setFiltersOpen(false);
    paint();
  }

  function paintEmpty(card) {
    var top = document.createElement("div");
    top.className = "panel-top sheet-only";
    top.textContent = "КАРТОЧКА";
    var close = document.createElement("button");
    close.type = "button";
    close.className = "icon-btn";
    close.setAttribute("data-dismiss", "1");
    close.setAttribute("aria-label", "Свернуть карточку");
    close.textContent = "×";
    top.appendChild(close);
    card.appendChild(top);
    var box = document.createElement("div");
    box.className = "empty-panel";
    box.textContent = "Выберите человека на карте, чтобы увидеть профиль и оценки.";
    card.appendChild(box);
  }

  function paintPerson(card, person) {
    var top = document.createElement("div");
    top.className = "panel-top";
    top.appendChild(document.createTextNode("Участник"));
    var actions = document.createElement("div");
    actions.className = "panel-actions";
    var expand = document.createElement("button");
    expand.type = "button";
    expand.className = "icon-btn expand-panel";
    expand.setAttribute("data-expand-panel", "1");
    expand.setAttribute("aria-expanded", document.body.classList.contains("panel-expanded") ? "true" : "false");
    expand.setAttribute("aria-label", "Развернуть или свернуть карточку");
    expand.textContent = "↕";
    actions.appendChild(expand);
    actions.appendChild(closeButton());
    top.appendChild(actions);
    card.appendChild(top);

    var head = document.createElement("div");
    head.className = "profile-head";
    var avatar = document.createElement("div");
    avatar.className = "avatar";
    paintFace(avatar, person, false);
    var titles = document.createElement("div");
    var name = document.createElement("h2");
    name.textContent = person.name;
    titles.appendChild(name);
    if (person.aliases && person.aliases.length) {
      var meta = document.createElement("p");
      meta.className = "muted";
      meta.textContent = person.aliases.join(", ");
      titles.appendChild(meta);
    }
    head.appendChild(avatar);
    head.appendChild(titles);
    card.appendChild(head);
    var fullProfile = document.createElement("a");
    fullProfile.className = "character-profile-link";
    fullProfile.textContent = "Полная карточка";
    fullProfile.href = "character.html?id=" + encodeURIComponent(person.id);
    card.appendChild(fullProfile);


    var traits = document.createElement("div");
    traits.className = "block";
    var traitTitle = document.createElement("h3");
    traitTitle.textContent = "Особенности";
    traits.appendChild(traitTitle);
    var chips = document.createElement("div");
    chips.className = "chips";
    var shownTraits = person.traits;
    if (!shownTraits.length) addText(chips, "Пока не добавлены", "empty");
    shownTraits.forEach(function (traitId) {
      chips.appendChild(chip(traitById[traitId].label, { "data-trait": traitId }));
    });
    traits.appendChild(chips);
    card.appendChild(traits);

    var events = document.createElement("div");
    events.className = "block";
    var eventTitle = document.createElement("h3");
    eventTitle.textContent = "События";
    events.appendChild(eventTitle);
    var eventChips = document.createElement("div");
    eventChips.className = "chips";
    var shownEvents = person.events || [];
    if (!shownEvents.length) addText(eventChips, "Пока не добавлены", "empty");
    shownEvents.forEach(function (eventId) {
      eventChips.appendChild(chip(eventById[eventId].label, { "data-event": eventId }));
    });
    events.appendChild(eventChips);
    card.appendChild(events);

    var bonds = data.bonds.filter(function (bond) { return bond.a === person.id || bond.b === person.id; });
    var notes = (data.notes || []).filter(function (note) { return note.a === person.id || note.b === person.id || note.person === person.id; });
    if (bonds.length || notes.length) {
      var bondBlock = document.createElement("div");
      bondBlock.className = "block";
      var bondTitle = document.createElement("h3");
      bondTitle.textContent = "Отношения";
      bondBlock.appendChild(bondTitle);
      bonds.forEach(function (bond) {
        var otherId = bond.a === person.id ? bond.b : bond.a;
        var row = document.createElement("p");
        row.appendChild(personButton(otherId));
        row.appendChild(document.createTextNode(" — "));
        var button = document.createElement("button");
        button.type = "button";
        button.className = "link";
        button.setAttribute("data-bond", bond.perkId);
        button.textContent = bondPerkById[bond.perkId].label;
        row.appendChild(button);
        bondBlock.appendChild(row);
      });
      notes.forEach(function (note) {
        var otherId = note.other || (note.a === person.id ? note.b : note.a);
        var row = document.createElement("p");
        row.appendChild(personButton(otherId));
        row.appendChild(document.createTextNode(" — " + note.text));
        bondBlock.appendChild(row);
      });
      card.appendChild(bondBlock);
    }

    var tabs = document.createElement("div");
    tabs.className = "tabs";
    tabs.appendChild(tabButton("Его отношение", "out"));
    tabs.appendChild(tabButton("Отношение к нему", "in"));
    card.appendChild(tabs);
    var list = document.createElement("div");
    list.className = "rel-list";
    paintRelations(list, person, relationTab === "out");
    card.appendChild(list);
  }

  function tabButton(text, id) {
    var button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.setAttribute("data-tab", id);
    button.setAttribute("aria-pressed", relationTab === id ? "true" : "false");
    if (relationTab === id) button.className = "on";
    return button;
  }

  function paintRelations(card, person, outward) {
    var rows = [];
    people.forEach(function (other) {
      if (other.id === person.id) return;
      var rel = outward ? relation(person.id, other.id) : relation(other.id, person.id);
      if (!passes(rel.level)) return;
      rows.push({ other: other, rel: rel });
    });
    rows.sort(function (a, b) { return Math.abs(b.rel.level) - Math.abs(a.rel.level) || a.other.name.localeCompare(b.other.name, "ru"); });
    if (!rows.length) {
      addText(card, "В этом фильтре оценок нет.", "empty");
      return;
    }
    rows.forEach(function (row) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "rel";
      button.setAttribute("data-person", row.other.id);
      var mini = document.createElement("span");
      mini.className = "mini";
      paintFace(mini, row.other, true);
      var text = document.createElement("span");
      var name = document.createElement("b");
      name.textContent = row.other.name;
      var kind = document.createElement("span");
      kind.className = "kind";
      kind.textContent = kindLabel(row.rel.level);
      var reasons = document.createElement("small");
      reasons.textContent = row.rel.parts.map(function (part) { return part.reason + " " + signed(part.score); }).join(" · ");
      text.appendChild(name);
      text.appendChild(kind);
      text.appendChild(reasons);
      var score = document.createElement("span");
      score.className = "score " + kindOf(row.rel.level);
      score.textContent = signed(row.rel.level);
      button.appendChild(mini);
      button.appendChild(text);
      button.appendChild(score);
      card.appendChild(button);
    });
  }

  function paintTrait(card, trait) {
    card.appendChild(panelHeader("ОСОБЕННОСТЬ"));
    card.appendChild(backButton());
    var title = document.createElement("div");
    title.className = "trait-heading";
    title.appendChild(TraitIcons.create(trait.id));
    var heading = document.createElement("h2");
    heading.textContent = trait.label;
    title.appendChild(heading);
    card.appendChild(title);
    addText(card, trait.text);
    addHeading(card, "Как влияет");
    var rules = data.traitRules.filter(function (rule) {
      var fromAlso = rule.fromAlso ? [].concat(rule.fromAlso) : [];
      var fromAlsoLacks = rule.fromAlsoLacks ? [].concat(rule.fromAlsoLacks) : [];
      var word = rule.toWord && trait.label && trait.label.toLowerCase().indexOf(String(rule.toWord).toLowerCase()) !== -1;
      return rule.from === trait.id || rule.to === trait.id || fromAlso.indexOf(trait.id) !== -1 || fromAlsoLacks.indexOf(trait.id) !== -1 || rule.toAll && rule.from === trait.id || rule.fromAll && rule.to === trait.id || word;
    });
    var linked = data.pairs.filter(function (pair) { return pair.trait === trait.id; });
    var told = {};
    if (!rules.length && !linked.length) addText(card, "На репутацию черта пока не влияет.", "empty");
    rules.forEach(function (rule) { addText(card, ruleSentence(trait, rule)); });
    linked.forEach(function (pair) {
      var forward = pair.from + ">" + pair.to;
      if (told[forward]) return;
      var back = linked.some(function (other) {
        return other.from === pair.to && other.to === pair.from && other.score === pair.score;
      });
      if (back) told[pair.to + ">" + pair.from] = true;
      told[forward] = true;
      var sentence = back
        ? byId[pair.from].name + " и " + byId[pair.to].name + " оценивают друг друга на " + signed(pair.score) + "."
        : byId[pair.from].name + " оценивает " + byId[pair.to].name + " на " + signed(pair.score) + ".";
      addText(card, sentence);
    });
    paintOwners(card, people.filter(function (person) { return hasTrait(person, trait.id); }));
  }

  function paintEvent(card, item) {
    card.appendChild(panelHeader("СОБЫТИЕ"));
    card.appendChild(backButton());
    addHeading(card, item.label);
    var permalink = document.createElement("a");
    permalink.className = "event-permalink";
    permalink.href = "events/" + encodeURIComponent(item.id) + "/";
    permalink.textContent = "Открыть страницу события";
    card.appendChild(permalink);
    if (window.EventGallery.images(item).length) {
      var figure = window.EventGallery.create(window.EventGallery.images(item), item.label, item.id);
      figure.classList.add("event-illustration");
      card.appendChild(figure);
    }
    var eventTraits = item.traits || [];
    if (eventTraits.length) {
      var traitBlock = document.createElement("div");
      traitBlock.className = "block";
      var traitTitle = document.createElement("h3");
      traitTitle.textContent = "Особенности";
      traitBlock.appendChild(traitTitle);
      var traitChips = document.createElement("div");
      traitChips.className = "chips";
      eventTraits.forEach(function (traitId) {
        if (traitById[traitId]) traitChips.appendChild(chip(traitById[traitId].label, { "data-trait": traitId }));
      });
      traitBlock.appendChild(traitChips);
      card.appendChild(traitBlock);
    }
    addText(card, item.text);
    addHeading(card, "Как влияет");
    var rules = (data.eventRules || []).filter(function (rule) {
      var fromAlso = rule.fromAlso ? [].concat(rule.fromAlso) : [];
      return rule.from === item.id || rule.to === item.id || fromAlso.indexOf(item.id) !== -1 || rule.toAll && rule.from === item.id;
    });
    var linked = data.pairs.filter(function (pair) { return pair.event === item.id; });
    var told = {};
    if (!rules.length && !linked.length) addText(card, "На репутацию событие пока не влияет.", "empty");
    rules.forEach(function (rule) { addText(card, ruleSentence(item, rule)); });
    linked.forEach(function (pair) {
      var forward = pair.from + ">" + pair.to;
      if (told[forward]) return;
      var back = linked.some(function (other) {
        return other.from === pair.to && other.to === pair.from && other.score === pair.score;
      });
      if (back) told[pair.to + ">" + pair.from] = true;
      told[forward] = true;
      var sentence = back
        ? byId[pair.from].name + " и " + byId[pair.to].name + " оценивают друг друга на " + signed(pair.score) + "."
        : byId[pair.from].name + " оценивает " + byId[pair.to].name + " на " + signed(pair.score) + ".";
      addText(card, sentence);
    });
    paintOwners(card, people.filter(function (person) { return hasEvent(person, item.id); }));
  }

  function paintBondPerk(card, perk) {
    card.appendChild(backButton());
    addHeading(card, perk.label);
    addText(card, perk.text);
    addHeading(card, "Как влияет");
    addText(card, "В обе стороны " + signed(perk.score) + ".");
    addHeading(card, "Пары");
    data.bonds.filter(function (bond) { return bond.perkId === perk.id; }).forEach(function (bond) {
      var row = document.createElement("p");
      row.appendChild(personButton(bond.a));
      row.appendChild(document.createTextNode(" и "));
      row.appendChild(personButton(bond.b));
      card.appendChild(row);
    });
  }

  function panelHeader(label) {
    var top = document.createElement("div");
    top.className = "panel-top";
    top.appendChild(document.createTextNode(label.charAt(0) + label.slice(1).toLocaleLowerCase("ru")));
    var actions = document.createElement("div");
    actions.className = "panel-actions";
    actions.appendChild(closeButton());
    top.appendChild(actions);
    return top;
  }

  function closeButton() {
    var close = document.createElement("button");
    close.type = "button";
    close.className = "icon-btn";
    close.setAttribute("data-close", "1");
    close.setAttribute("aria-label", "Закрыть");
    close.textContent = "×";
    return close;
  }

  function paintOwners(card, owners) {
    addHeading(card, "У кого есть");
    if (!owners.length) {
      addText(card, "Ни у кого.", "empty");
      return;
    }
    var list = document.createElement("div");
    list.className = "rel-list";
    owners.forEach(function (person) { list.appendChild(ownerRow(person)); });
    card.appendChild(list);
  }

  function ownerRow(person) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "rel";
    button.setAttribute("data-person", person.id);
    var mini = document.createElement("span");
    mini.className = "mini";
    paintFace(mini, person, true);
    var text = document.createElement("span");
    var name = document.createElement("b");
    name.textContent = person.name;
    text.appendChild(name);
    button.appendChild(mini);
    button.appendChild(text);
    return button;
  }

  function backButton() {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "link back";
    button.setAttribute("data-back", "1");
    button.textContent = returnView && returnView.type === "event" ? "К событию" : detailFrom === "catalog" ? "К списку" : "К человеку";
    return button;
  }

  function traitLabel(id) {
    if (traitById[id]) return traitById[id].label;
    if (eventById[id]) return eventById[id].label;
    return id;
  }

  function ruleSentence(trait, rule) {
    var otherId = rule.from === trait.id ? rule.to : rule.from;
    var other = traitLabel(otherId);
    if (rule.toAll) return "Оценивает каждого другого человека на " + signed(rule.score) + ".";
    if (rule.fromAll) return "Каждый оценивает носителя этой черты на " + signed(rule.score) + ". Обратно это само не идёт.";
    if (rule.toWord) {
      if (rule.from === trait.id) return "Оценивает каждого основателя на " + signed(rule.score) + ". Обратно это само не идёт.";
      return "Носитель черты «" + traitLabel(rule.from) + "» оценивает носителя этой черты на " + signed(rule.score) + ". Обратно это само не идёт.";
    }
    if (rule.fromAlso) {
      var viewers = [rule.from].concat([].concat(rule.fromAlso));
      var viewerText = viewers.map(function (id) { return "«" + traitLabel(id) + "»"; }).join(" и ");
      var target = rule.to === trait.id ? "носителя этой черты" : "носителя черты «" + traitLabel(rule.to) + "»";
      return "Носитель черт " + viewerText + " оценивает " + target + " на " + signed(rule.score) + ".";
    }
    if (rule.fromAlsoLacks) {
      var missing = [].concat(rule.fromAlsoLacks).map(function (id) { return "«" + traitLabel(id) + "»"; }).join(" и ");
      var lackedTarget = rule.to === trait.id ? "носителя этой черты" : "носителя черты «" + traitLabel(rule.to) + "»";
      return "Носитель черты «" + traitLabel(rule.from) + "», у которого нет " + missing + ", оценивает " + lackedTarget + " на " + signed(rule.score) + ".";
    }
    if (rule.from === rule.to) return "Носители оценивают друг друга на " + signed(rule.score) + ".";
    if (rule.fromLacks) return "Тот, у кого нет черты «" + traitLabel(rule.from) + "», оценивает носителя черты «" + traitLabel(rule.to) + "» на " + signed(rule.score) + ".";
    if (rule.lacks) return "Носитель черты «" + traitLabel(rule.from) + "» оценивает того, у кого нет черты «" + other + "», на " + signed(rule.score) + ".";
    var conditions = [];
    if (rule.alsoHas) conditions.push("есть " + [].concat(rule.alsoHas).map(function (id) { return "«" + traitLabel(id) + "»"; }).join(" и "));
    if (rule.alsoLacks) conditions.push("нет " + [].concat(rule.alsoLacks).map(function (id) { return "«" + traitLabel(id) + "»"; }).join(" и "));
    var extra = conditions.length ? ", если у него " + conditions.join(" и ") + "," : "";
    if (rule.from === trait.id) return "Оценивает носителя черты «" + other + "»" + extra + " на " + signed(rule.score) + ".";
    return "Носитель черты «" + traitLabel(rule.from) + "» оценивает носителя этой черты" + extra + " на " + signed(rule.score) + ".";
  }

  function onCardClick(event) {
    if (event.target.closest("[data-collapse-catalog]")) {
      setCatalogCollapsed(true);
      return;
    }
    var imageButton = event.target.closest("[data-open-image]");
    if (imageButton) {
      openEventImage(eventById[imageButton.getAttribute("data-open-image")], imageButton);
      return;
    }
    var expandPanel = event.target.closest("[data-expand-panel]");
    if (expandPanel) {
      if (expandPanel.dataset.expandPanel === "catalog") {
        var fullscreen = document.body.classList.toggle("catalog-fullscreen");
        document.body.classList.remove("panel-expanded");
        syncCatalogExpand(expandPanel, fullscreen);
        return;
      }
      var expanded = document.body.classList.toggle("panel-expanded");
      expandPanel.setAttribute("aria-expanded", String(expanded));
      if (!expanded && selectedId) focusSelection(false);
      return;
    }
    if (event.target.closest("[data-dismiss]")) {
      setPanel(false);
      return;
    }
    if (event.target.closest("[data-close]")) {
      closePanel();
      return;
    }
    var workspacePanel = event.target.closest("[data-workspace-panel]");
    if (workspacePanel) {
      if (workspacePanel.dataset.workspacePanel === "catalog") showCatalog();
      else if (lastProfileId) choose(lastProfileId, false);
      return;
    }
    if (event.target.closest("[data-catalog]")) {
      showCatalog();
      return;
    }
    var catalogTabButton = event.target.closest("[data-catalog-tab]");
    if (catalogTabButton) {
      setTab(catalogTabButton.dataset.catalogTab);
      paint();
      return;
    }
    var tab = event.target.closest("[data-tab]");
    if (tab) {
      relationTab = tab.getAttribute("data-tab");
      paint();
      return;
    }
    const row = event.target.closest(".catalog-row");
    if (row) catalogOrigin = { top: row.closest("#card").scrollTop, index: Array.from(row.parentElement.children).indexOf(row) };
    var traitButton = event.target.closest("[data-trait]");
    if (traitButton) {
      returnView = view.type === "event" ? { type: "event", id: view.id } : null;
      if (!returnView) detailFrom = view.type === "catalog" ? "catalog" : "person";
      view = { type: "trait", id: traitButton.getAttribute("data-trait") };
      paint();
      return;
    }
    var eventButton = event.target.closest("[data-event]");
    if (eventButton) {
      detailFrom = view.type === "catalog" ? "catalog" : "person";
      view = { type: "event", id: eventButton.getAttribute("data-event") };
      paint();
      return;
    }
    var bondButton = event.target.closest("[data-bond]");
    if (bondButton) {
      detailFrom = "person";
      view = { type: "bond", id: bondButton.getAttribute("data-bond") };
      paint();
      return;
    }
    var personBtn = event.target.closest("[data-person]");
    if (personBtn) {
      choose(personBtn.getAttribute("data-person"), true);
      return;
    }
    if (event.target.closest("[data-back]")) {
      popDetailView();
    }
  }

  function personButton(id) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "link";
    button.setAttribute("data-person", id);
    button.textContent = byId[id].name;
    return button;
  }

  function chip(text, attrs) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    Object.keys(attrs).forEach(function (key) { button.setAttribute(key, attrs[key]); });
    if (attrs["data-trait"]) button.appendChild(TraitIcons.create(attrs["data-trait"]));
    var label = document.createElement("span");
    label.textContent = text;
    button.appendChild(label);
    return button;
  }

  function addHeading(parent, text) {
    var heading = document.createElement("h2");
    heading.textContent = text;
    heading.style.padding = "16px 18px 0";
    parent.appendChild(heading);
  }

  function addText(parent, text, className) {
    var row = document.createElement("p");
    if (className) row.className = className;
    row.style.padding = "0 18px";
    row.textContent = text;
    parent.appendChild(row);
  }

  function paintFace(el, person, useColor) {
    if (person.photo) {
      el.textContent = "";
      el.style.backgroundImage = "url(\"" + person.photo + "\")";
      el.style.backgroundSize = "cover";
      el.style.backgroundPosition = "center";
      return;
    }
    if (useColor) el.style.background = person.color;
    el.textContent = person.initials;
  }

  function loadPhotos() {
    people.forEach(function (person) {
      if (!person.photo) return;
      var image = new Image();
      image.onload = function () {
        person._image = image;
        network.redraw();
      };
      image.src = person.photo;
    });
  }

  function initials(name) {
    var clean = name.replace(/[^\p{L}\p{N}\s]/gu, " ").trim();
    var parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0] || name).slice(0, 2).toUpperCase();
  }

  function shortName(name) {
    return name.length > 18 ? name.slice(0, 16) + "…" : name;
  }

  function kindLabel(level) {
    var named = scaleName(level);
    if (named) return named.charAt(0).toUpperCase() + named.slice(1);
    if (level > 0) return "Симпатия";
    return "Неприязнь";
  }

  function signed(value) {
    if (value > 0) return "+" + String(value);
    return String(value).replace("-", "−");
  }

  function scaleName(value) {
    if (value === 5) return "любовь";
    if (value === 4 || value === 3) return "дружба";
    if (value === 0) return "нейтралитет";
    if (value === -1 || value === -2) return "неприязнь";
    if (value === -3 || value === -4) return "конфликт";
    if (value === -5) return "враги";
    return "";
  }

  return { refit, closeSearch };
}
