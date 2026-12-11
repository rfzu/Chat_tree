(function () {
  var imageViewer = document.getElementById("image-viewer");
  var viewerPhoto = document.getElementById("image-viewer-photo");
  var imageOpener = null;
  var viewerImages = [];
  var viewerIndex = 0;
  var viewerControls = document.createElement("nav");
  viewerControls.className = "event-gallery-controls image-viewer-controls";
  viewerControls.setAttribute("aria-label", "Перелистывание картинок");
  var viewerPrevious = document.createElement("button"); viewerPrevious.type = "button"; viewerPrevious.textContent = "←";
  viewerPrevious.setAttribute("aria-label", "Предыдущая картинка");
  var viewerCounter = document.createElement("span"); viewerCounter.setAttribute("role", "status");
  var viewerNext = document.createElement("button"); viewerNext.type = "button"; viewerNext.textContent = "→";
  viewerNext.setAttribute("aria-label", "Следующая картинка");
  viewerControls.append(viewerPrevious, viewerCounter, viewerNext); imageViewer.append(viewerControls);
  function showViewerImage(delta) {
    if (!viewerImages.length) return;
    viewerIndex = (viewerIndex + delta + viewerImages.length) % viewerImages.length;
    viewerPhoto.src = viewerImages[viewerIndex].src;
    viewerPhoto.alt = viewerImages[viewerIndex].alt || document.getElementById("image-viewer-title").textContent;
    viewerCounter.textContent = (viewerIndex + 1) + " / " + viewerImages.length;
    viewerControls.hidden = viewerImages.length < 2;
  }
  viewerPrevious.addEventListener("click", function () { showViewerImage(-1); });
  viewerNext.addEventListener("click", function () { showViewerImage(1); });
  imageViewer.addEventListener("keydown", function (event) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); event.stopPropagation(); showViewerImage(event.key === "ArrowRight" ? 1 : -1); }
  });
  window.EventGallery.swipe(viewerPhoto, showViewerImage);

  function openEventImage(item, opener) {
    imageOpener = opener;
    document.getElementById("image-viewer-title").textContent = item.label;
    viewerImages = window.EventGallery.images(item);
    viewerIndex = Number(opener.dataset.imageIndex || 0);
    showViewerImage(0);
    imageViewer.showModal();
  }
  document.getElementById("image-viewer-close").addEventListener("click", function () { imageViewer.close(); });
  imageViewer.addEventListener("click", function (event) {
    if (event.target === imageViewer || event.target.id === "image-viewer-stage") imageViewer.close();
  });
  imageViewer.addEventListener("close", function () {
    viewerPhoto.removeAttribute("src");
    viewerImages = [];
    if (imageOpener && imageOpener.isConnected) imageOpener.focus({ preventScroll: true });
    imageOpener = null;
  });

  function loadError() {
    var status = document.getElementById("load-state");
    status.replaceChildren(document.createTextNode("Не удалось загрузить карту. "));
    var retry = document.createElement("button");
    retry.type = "button";
    retry.className = "ghost";
    retry.textContent = "Повторить";
    retry.addEventListener("click", function () { window.location.reload(); });
    status.appendChild(retry);
    status.hidden = false;
  }
  fetch("data.json", { cache: "no-cache" }).then(function (response) {
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
  }).then(boot).catch(loadError);

  function boot(data) {
  if (!window.StageOneGraph) throw new Error("Graph library unavailable");
  var people = data.people;
  var byId = {};
  var traitById = {};
  var eventById = {};
  var bondPerkById = {};
  var palette = ["#2f8f86", "#3d7ec4", "#7b68d6", "#c4843a", "#3f8f6b", "#8a5cab", "#4d7cae", "#b85c6a"];
  people.forEach(function (person, index) {
    byId[person.id] = person;
    person.initials = initials(person.name);
    person.color = palette[index % palette.length];
  });
  data.traits.forEach(function (trait) { traitById[trait.id] = trait; });
  (data.events || []).forEach(function (item) { eventById[item.id] = item; });
  data.bondPerks.forEach(function (perk) { bondPerkById[perk.id] = perk; });

  var layoutQuery = window.matchMedia("(max-width: 800px)");

  function positionsKey() {
    return layoutQuery.matches ? "govtree-positions-mobile-v6" : "govtree-positions-v8";
  }

  function readPositions() {
    try { return JSON.parse(localStorage.getItem(positionsKey()) || "{}"); }
    catch (error) { return {}; }
  }

  var saved = readPositions();

  var relationCache = {};
  StageOneGraph.analyse(people, relation);

  arrange();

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
  var catalogTab = "events";
  var catalogTraitQuery = "";
  var lastProfileId = null;
  var catalogTraitCategory = "all";
  var catalogTraitCategories = [
    { id: "all", label: "Все" },
    { id: "culture", label: "Культура", ids: new Set(("metal trve aspid aspid-song aspid-fan alt emo anime alt-fan goth goth-king " +
      "offline-goth sd raver cabbage kabinka slav-core slav-founder slav-expelled grim-founder grim-party rot-founder kozlobar dungeon-master gamer").split(" ")) },
    { id: "daily", label: "Быт", ids: new Set(("fisher gym gym-boss stalker climber bulk snow boxer fencer photographer cook dacha sber " +
      "alcoholic sober airfryer unemployed astrologer astronomer psychologist scooter driver unwashed perfumer belyashi hiker").split(" ")) },
    { id: "views", label: "Взгляды", ids: new Set("fem patriarch censorship liberal patriot orthodox satanist anarchist philosopher mens-state".split(" ")) },
    { id: "other", label: "Другое" }
  ];
  var catalogTraitCategoryById = new Map();
  catalogTraitCategories.forEach(function (category) {
    if (category.ids) category.ids.forEach(function (id) { catalogTraitCategoryById.set(id, category.id); });
  });
  var catalogCollapsed = false;
  var catalogScrollTop = 0;
  var detailFrom = "person";
  var returnView = null;
  var edgeFilter = "all";
  var relationTab = "out";
  var showWeak = document.getElementById("show-weak");
  var popularOnly = document.getElementById("popular-only");
  var selectedOnly = document.getElementById("selected-only");
  var search = document.getElementById("people-search");
  var results = document.getElementById("search-results");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var panelOpener = null;

  function closeSearch() {
    results.hidden = true;
    search.setAttribute("aria-expanded", "false");
  }
  function searchPeople() {
    var query = search.value.trim().toLocaleLowerCase("ru");
    results.replaceChildren();
    if (!query) { closeSearch(); return; }
    var matches = people.filter(function (person) {
      return [person.name].concat(person.aliases || []).join(" ").toLocaleLowerCase("ru").includes(query);
    });
    matches.slice(0, 8).forEach(function (person) {
      var button = ownerRow(person);
      button.addEventListener("click", function () {
        // A search result must remain visible even with the popularity filter on.
        popularOnly.checked = false;
        choose(person.id, true);
        search.value = person.name;
        closeSearch();
        document.querySelector("#card [data-close]").focus();
      });
      results.appendChild(button);
    });
    if (!matches.length) addText(results, "Никого не нашли. Попробуйте имя или псевдоним.", "empty");
    results.hidden = false;
    search.setAttribute("aria-expanded", "true");
  }
  search.addEventListener("input", searchPeople);
  search.addEventListener("click", searchPeople);
  search.addEventListener("keydown", function (event) {
    if (event.key === "ArrowDown") {
      if (results.hidden) searchPeople();
      var first = results.querySelector("button");
      if (first) { event.preventDefault(); first.focus(); }
    }
    if (event.key === "Enter") {
      var match = results.querySelector("button");
      if (match) { event.preventDefault(); match.click(); }
    }
  });
  results.addEventListener("keydown", function (event) {
    var buttons = Array.from(results.querySelectorAll("button"));
    var index = buttons.indexOf(document.activeElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      var next = index + (event.key === "ArrowDown" ? 1 : -1);
      if (next < 0) search.focus();
      else buttons[Math.min(next, buttons.length - 1)].focus();
    }
  });
  document.addEventListener("click", function (event) {
    if (!event.target.closest(".people-search")) closeSearch();
  });
  selectedOnly.addEventListener("change", paintEdges);
  document.addEventListener("keydown", function (event) {
    if (document.body.classList.contains("planner-active")) return;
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
  var panelToggle = document.getElementById("panel-toggle");
  var panelScrim = document.getElementById("panel-scrim");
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
    panelToggle.setAttribute("aria-expanded", show ? "true" : "false");
    panelScrim.hidden = true;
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

  panelScrim.addEventListener("click", function () {
    if (!collapseMobileSheetIfHighlight()) setPanel(false);
  });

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
      arrange();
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
    arrange();
    var mode = document.getElementById("layout-mode").value;
    network.setMetrics(function (id) { return metricWeight(byId[id]); });
    network.layout(mode, selectedId);
    paintSelection();
    refit();
  }

  document.getElementById("graph-reset").addEventListener("click", resetGraphToInitial);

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

  var eventCatalogMetricsById = {};
  function eventCatalogMetrics(eventId) {
    var maxImpact = 0;
    var affected = {};
    people.forEach(function (from) {
      if (hasEvent(from, eventId)) affected[from.id] = true;
      people.forEach(function (to) {
        var parts = contributions(from.id, to.id, { type: "event", id: eventId });
        if (!parts.length) return;
        affected[from.id] = true;
        affected[to.id] = true;
        parts.forEach(function (part) {
          maxImpact = Math.max(maxImpact, Math.abs(part.score));
        });
        var sum = parts.reduce(function (total, part) { return total + part.score; }, 0);
        if (sum) maxImpact = Math.max(maxImpact, Math.abs(clamp(sum)));
      });
    });
    return { maxImpact: maxImpact, people: Object.keys(affected).length };
  }
  function compareCatalogEvents(a, b) {
    var left = eventCatalogMetricsById[a.id];
    var right = eventCatalogMetricsById[b.id];
    if (right.maxImpact !== left.maxImpact) return right.maxImpact - left.maxImpact;
    if (right.people !== left.people) return right.people - left.people;
    return a.label.localeCompare(b.label, "ru");
  }
  (data.events || []).forEach(function (event) {
    eventCatalogMetricsById[event.id] = eventCatalogMetrics(event.id);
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
    if (document.getElementById("layout-mode").value === "default") { saved = readPositions(); arrange(); }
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
  window.PartyPlanner.mount({ root: document.getElementById("planner-screen"), data: data, relation: relation });
  window.EventAnalysis.mount({ root: document.getElementById("analysis-screen"), data: data, relation: relation, contributions: contributions });
  window.Conflict.mount({ root: document.getElementById("conflict-screen"), data: data, relation: relation });
  var screenNav = document.querySelector(".screen-nav");
  function screenFromLocation() {
    var name = (location.hash || "#map").replace(/^#/, "");
    return name === "analysis" || name === "planner" || name === "conflict" ? name : "map";
  }
  function switchScreen(name) {
    closeSearch();
    document.getElementById("map-screen").hidden = name !== "map";
    document.getElementById("planner-screen").hidden = name !== "planner";
    document.getElementById("analysis-screen").hidden = name !== "analysis";
    document.getElementById("conflict-screen").hidden = name !== "conflict";
    document.body.classList.toggle("map-active", name === "map");
    document.body.classList.toggle("planner-active", name === "planner");
    document.body.classList.toggle("analysis-active", name === "analysis");
    document.body.classList.toggle("conflict-active", name === "conflict");
    screenNav.querySelectorAll("[data-screen]").forEach(function (link) {
      var selected = link.dataset.screen === name;
      link.setAttribute("aria-selected", String(selected));
      link.tabIndex = selected ? 0 : -1;
    });
    if (name === "map") requestAnimationFrame(refit);
    if (name === "analysis") requestAnimationFrame(function () { window.EventAnalysis.fit(); });
    if (name === "conflict") requestAnimationFrame(function () { window.Conflict.fit(); });
  }
  function openScreen(name) {
    var hash = "#" + name;
    if (location.hash !== hash) history.pushState(null, "", hash);
    switchScreen(name);
  }
  screenNav.addEventListener("click", function (event) {
    var link = event.target.closest("[data-screen]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    openScreen(link.dataset.screen);
  });
  screenNav.addEventListener("keydown", function (event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    var links = Array.prototype.slice.call(screenNav.querySelectorAll("[data-screen]"));
    var index = links.findIndex(function (link) { return link.getAttribute("aria-selected") === "true"; });
    var step = event.key === "ArrowRight" ? 1 : -1;
    var next = links[(index + step + links.length) % links.length];
    openScreen(next.dataset.screen);
    next.focus();
  });
  window.addEventListener("hashchange", function () { switchScreen(screenFromLocation()); });
  switchScreen(screenFromLocation());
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
    if (focus) network.focus(id, {
      scale: narrow.matches ? 0.85 : 1.15,
      offset: { x: 0, y: narrow.matches ? -window.innerHeight * 0.275 : 0 },
      animation: reduceMotion.matches ? false : { duration: 180 }
    });
    setPanel(true);
    paint();
    document.getElementById("card").scrollTop = 0;
  }

  function hasTrait(person, traitId) {
    return person.traits.indexOf(traitId) !== -1;
  }

  function hasEvent(person, eventId) {
    return (person.events || []).indexOf(eventId) !== -1;
  }

  function visibleTraits(person) {
    return person.traits.slice();
  }

  function contributions(fromId, toId, scope) {
    if (fromId === toId) return [];
    var list = [];
    var viewer = byId[fromId];
    var subject = byId[toId];
    if (!scope || scope.type === "trait") applyRules(data.traitRules, hasTrait, "trait");
    if (!scope || scope.type === "event") applyRules(data.eventRules || [], hasEvent, "event");
    data.pairs.forEach(function (pair) {
      if ((!scope || pair[scope.type] === scope.id) && pair.from === fromId && pair.to === toId) list.push({ score: pair.score, reason: pair.reason, kind: "pair" });
    });
    data.bonds.forEach(function (bond) {
      if (scope) return;
      var match = (bond.a === fromId && bond.b === toId) || (bond.b === fromId && bond.a === toId);
      if (!match) return;
      list.push({ score: bondPerkById[bond.perkId].score, reason: bondPerkById[bond.perkId].label, kind: "bond" });
    });
    (data.notes || []).forEach(function (note) {
      if (scope && note[scope.type] !== scope.id) return;
      var directed = note.from && note.to;
      var match = directed ? note.from === fromId && note.to === toId : (note.a === fromId && note.b === toId) || (note.b === fromId && note.a === toId);
      if (!match || !note.score) return;
      list.push({ score: note.score, reason: note.text, kind: "pair" });
    });
    return list;

    function applyRules(rules, has, kind) {
      rules.forEach(function (rule) {
        if (scope) {
          var involved = [rule.from, rule.to].concat(rule.fromAlso || [], rule.fromAlsoLacks || [], rule.alsoHas || [], rule.alsoLacks || []);
          var trait = scope.type === "trait" && traitById[scope.id];
          var named = trait && rule.toWord && trait.label.toLowerCase().indexOf(String(rule.toWord).toLowerCase()) !== -1;
          if (involved.indexOf(scope.id) === -1 && !named) return;
        }
        if (rule.fromAll) {
          if (!has(subject, rule.to)) return;
          list.push({ score: rule.score, reason: rule.reason, kind: kind });
          return;
        }
        var viewerHas = has(viewer, rule.from);
        if (rule.fromLacks ? viewerHas : !viewerHas) return;
        var fromAlso = rule.fromAlso ? [].concat(rule.fromAlso) : [];
        if (fromAlso.some(function (id) { return !has(viewer, id); })) return;
        var fromAlsoLacks = rule.fromAlsoLacks ? [].concat(rule.fromAlsoLacks) : [];
        if (fromAlsoLacks.some(function (id) { return has(viewer, id); })) return;
        if (rule.toWord) {
          var word = String(rule.toWord).toLowerCase();
          var named = (subject.traits || []).some(function (id) {
            var label = traitById[id] && traitById[id].label;
            return label && label.toLowerCase().indexOf(word) !== -1;
          });
          if (!named) return;
          list.push({ score: rule.score, reason: rule.reason, kind: kind });
          return;
        }
        if (!rule.toAll) {
          var subjectHas = has(subject, rule.to);
          if (rule.lacks ? subjectHas : !subjectHas) return;
          if (rule.alsoHas && !has(subject, rule.alsoHas)) return;
          var lacks = rule.alsoLacks ? [].concat(rule.alsoLacks) : [];
          if (lacks.some(function (id) { return has(subject, id); })) return;
        }
        list.push({ score: rule.score, reason: rule.reason, kind: kind });
      });
    }
  }

  function relation(fromId, toId) {
    var key = fromId + ">" + toId;
    if (relationCache[key]) return relationCache[key];
    var parts = contributions(fromId, toId);
    var raw = parts.reduce(function (sum, part) { return sum + part.score; }, 0);
    return relationCache[key] = { parts: parts, raw: raw, level: parts.length ? clamp(raw) : 0 };
  }

  function clamp(value) { return Math.max(-5, Math.min(5, value)); }

  function metricWeight(person) {
    return rankWeight(person) + Math.sqrt(person.degree);
  }

  function nodeSize(person) {
    var maxWeight = 0;
    people.forEach(function (item) { maxWeight = Math.max(maxWeight, metricWeight(item)); });
    if (!maxWeight) return 16;
    return Math.round(14 + (metricWeight(person) / maxWeight) * 32);
  }

  function strongCount(person) {
    if (person._strong != null) return person._strong;
    var count = 0;
    people.forEach(function (other) {
      if (other.id === person.id) return;
      var out = relation(person.id, other.id).level;
      var back = relation(other.id, person.id).level;
      if (Math.abs(out) >= 3 || Math.abs(back) >= 3) count += 1;
    });
    person._strong = count;
    return count;
  }

  function rankWeight(person) {
    var traits = visibleTraits(person).reduce(function (sum, id) {
      var trait = traitById[id];
      var label = trait && trait.label ? trait.label.toLowerCase() : "";
      if (label === "король готов" || label.indexOf("основатель") !== -1) return sum + 7;
      return sum + 1;
    }, 0);
    return traits + strongCount(person);
  }

  function placeRow(row, y, gapX) {
    row.forEach(function (person, column) {
      var stored = saved[person.id];
      if (stored && Number.isFinite(stored.x) && Number.isFinite(stored.y)) {
        person.x = stored.x;
        person.y = stored.y;
        return;
      }
      person.x = (column - (row.length - 1) / 2) * gapX;
      person.y = y;
    });
  }

  function arrangeNarrow() {
    var maxWeight = 0;
    people.forEach(function (person) { maxWeight = Math.max(maxWeight, rankWeight(person)); });
    var bands = [[], [], [], [], [], []];
    people.forEach(function (person) {
      var score = rankWeight(person);
      var band = !score || !maxWeight ? 0 : 1 + Math.min(4, Math.floor(((score - 1) / maxWeight) * 5));
      bands[band].push(person);
    });
    // Keep a shared top row even when the highest weight band has one person.
    var topBand = bands.length - 1;
    while (topBand > 0 && !bands[topBand].length) topBand -= 1;
    for (var lower = topBand - 1; lower >= 0 && bands[topBand].length < 4; lower -= 1) {
      bands[lower].sort(function (a, b) {
        return rankWeight(b) - rankWeight(a) || a.name.localeCompare(b.name, "ru");
      });
      while (bands[lower].length && bands[topBand].length < 4) {
        bands[topBand].push(bands[lower].shift());
      }
    }
    var y = 0;
    var placed = false;
    for (var band = bands.length - 1; band >= 0; band -= 1) {
      var group = bands[band].sort(function (a, b) {
        return rankWeight(b) - rankWeight(a) || a.name.localeCompare(b.name, "ru");
      });
      if (!group.length) continue;
      if (placed && band === 0) y += 160;
      placed = true;
      for (var start = 0; start < group.length; start += 4) {
        placeRow(group.slice(start, start + 4), y, 128);
        y += 150;
      }
    }
  }

  function arrange() {
    if (layoutQuery.matches) {
      arrangeNarrow();
      return;
    }
    var ordered = people.slice().sort(function (a, b) {
      return rankWeight(b) - rankWeight(a) || a.name.localeCompare(b.name, "ru");
    });
    var y = 0;
    var index = 0;
    var rowSize = 4;
    while (index < ordered.length) {
      var row = ordered.slice(index, index + rowSize);
      placeRow(row, y, 168);
      y += 210;
      index += row.length;
      rowSize += 1;
    }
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
    if (view.type === "catalog" || view.type === "person") paintWorkspaceTabs(card);
    if (view.type === "trait") paintTrait(card, traitById[view.id]);
    else if (view.type === "event") paintEvent(card, eventById[view.id]);
    else if (view.type === "bond") paintBondPerk(card, bondPerkById[view.id]);
    else if (view.type === "person") paintPerson(card, byId[view.id]);
    else if (view.type === "catalog") paintCatalog(card);
    else paintEmpty(card);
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

  function paintWorkspaceTabs(card) {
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
    card.appendChild(tabs);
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
    actions.appendChild(catalogButton());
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
    var shownTraits = visibleTraits(person);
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

  function catalogButton() {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "icon-btn";
    button.setAttribute("data-catalog", "1");
    button.setAttribute("aria-label", "Особенности и события");
    button.appendChild(document.querySelector("#catalog-open svg").cloneNode(true));
    return button;
  }

  function paintCatalog(card) {
    var top = document.createElement("div");
    top.className = "panel-top";
    top.appendChild(document.createTextNode("Каталог"));
    var actions = document.createElement("div");
    actions.className = "panel-actions";
    var collapse = document.createElement("button");
    collapse.type = "button";
    collapse.className = "icon-btn catalog-collapse";
    collapse.setAttribute("data-collapse-catalog", "1");
    collapse.setAttribute("aria-label", "Свернуть каталог");
    collapse.setAttribute("aria-controls", "card");
    collapse.setAttribute("aria-expanded", "true");
    collapse.innerHTML = '<span>Свернуть</span><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    if (narrow.matches) {
      var expand = document.createElement("button");
      expand.type = "button";
      expand.className = "icon-btn catalog-collapse";
      expand.setAttribute("data-expand-panel", "catalog");
      expand.setAttribute("aria-controls", "card");
      syncCatalogExpand(expand, document.body.classList.contains("catalog-fullscreen"));
      actions.appendChild(expand);
      actions.appendChild(closeButton());
    } else {
      actions.appendChild(collapse);
    }
    top.appendChild(actions);
    card.appendChild(top);
    var tabs = document.createElement("div");
    tabs.className = "tabs";
    tabs.appendChild(catalogTabButton("Особенности", "traits"));
    tabs.appendChild(catalogTabButton("События", "events"));
    card.appendChild(tabs);
    var list = document.createElement("div");
    list.className = "rel-list";
    var source = catalogTab === "events" ? (data.events || []) : data.traits;
    var traitsTab = catalogTab === "traits";
    var sorted = source.slice().sort(traitsTab ? function (a, b) {
      return a.label.localeCompare(b.label, "ru");
    } : compareCatalogEvents);

    function renderList() {
      var query = traitsTab ? catalogTraitQuery.trim().toLocaleLowerCase("ru") : "";
      var items = traitsTab ? sorted.filter(function (item) {
        var category = catalogTraitCategoryById.get(item.id) || "other";
        if (catalogTraitCategory !== "all" && catalogTraitCategory !== category) return false;
        return !query || item.label.toLocaleLowerCase("ru").includes(query) ||
          (item.id === "fem" && "феминизм".includes(query));
      }) : sorted;
      list.replaceChildren();
      items.forEach(function (item) { list.appendChild(catalogRow(item)); });
      if (traitsTab && !items.length) {
        var empty = document.createElement("p");
        empty.className = "catalog-search-empty";
        empty.textContent = "Перки не найдены";
        list.appendChild(empty);
      }
    }

    if (traitsTab) {
      var search = document.createElement("input");
      search.type = "search";
      search.placeholder = "Найти перк по названию";
      search.setAttribute("aria-label", search.placeholder);
      search.value = catalogTraitQuery;
      search.addEventListener("input", function () {
        catalogTraitQuery = search.value;
        renderList();
      });
      var searchRow = document.createElement("div");
      searchRow.className = "rel-list catalog-trait-search";
      searchRow.appendChild(search);
      card.appendChild(searchRow);
      var filters = document.createElement("div");
      filters.className = "rel-list catalog-category-filters";
      filters.setAttribute("role", "group");
      filters.setAttribute("aria-label", "Категория перков");
      catalogTraitCategories.forEach(function (category) {
        var button = document.createElement("button");
        button.type = "button";
        button.textContent = category.label;
        button.dataset.catalogCategory = category.id;
        button.setAttribute("aria-pressed", String(catalogTraitCategory === category.id));
        button.addEventListener("click", function () {
          catalogTraitCategory = category.id;
          filters.querySelectorAll("button").forEach(function (filter) {
            filter.setAttribute("aria-pressed", String(filter === button));
          });
          renderList();
        });
        filters.appendChild(button);
      });
      card.appendChild(filters);
    }
    renderList();
    card.appendChild(list);
  }

  function syncCatalogExpand(button, fullscreen) {
    button.setAttribute("aria-expanded", String(fullscreen));
    button.textContent = fullscreen ? "Уменьшить" : "На весь экран";
  }

  function catalogTabButton(text, id) {
    var button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.setAttribute("data-catalog-tab", id);
    button.setAttribute("aria-pressed", catalogTab === id ? "true" : "false");
    if (catalogTab === id) button.className = "on";
    return button;
  }

  function catalogRow(item) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "rel catalog-row";
    button.setAttribute(catalogTab === "events" ? "data-event" : "data-trait", item.id);
    if (catalogTab === "traits") {
      button.classList.add("has-trait-icon");
      button.appendChild(TraitIcons.create(item.id));
    }
    if (catalogTab === "events" && item.image) {
      button.classList.add("catalog-row--event");
      var thumbWrap = document.createElement("span");
      thumbWrap.className = "catalog-event-thumb-wrap";
      thumbWrap.setAttribute("aria-hidden", "true");
      var thumb = document.createElement("img");
      thumb.className = "catalog-event-thumb";
      thumb.src = item.image;
      thumb.alt = "";
      thumb.loading = "lazy";
      thumb.decoding = "async";
      thumbWrap.appendChild(thumb);
      var perks = (item.traits || []).filter(function (id) { return traitById[id]; });
      if (perks.length) {
        var badges = document.createElement("span");
        badges.className = "catalog-event-perks";
        perks.forEach(function (id) {
          var icon = TraitIcons.create(id);
          icon.title = traitById[id].label;
          badges.appendChild(icon);
        });
        thumbWrap.appendChild(badges);
      }
      button.appendChild(thumbWrap);
    }
    var name = document.createElement("b");
    name.textContent = item.label;
    var count = document.createElement("span");
    count.className = "catalog-count";
    var owners = catalogTab === "events"
      ? people.filter(function (person) { return hasEvent(person, item.id); }).length
      : people.filter(function (person) { return hasTrait(person, item.id); }).length;
    count.textContent = String(owners);
    button.appendChild(name);
    button.appendChild(count);
    return button;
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
      event.target.closest("button").setAttribute("aria-expanded", expanded ? "true" : "false");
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
      catalogTab = catalogTabButton.getAttribute("data-catalog-tab");
      paint();
      return;
    }
    var tab = event.target.closest("[data-tab]");
    if (tab) {
      relationTab = tab.getAttribute("data-tab");
      paint();
      return;
    }
    var traitButton = event.target.closest("[data-trait]");
    if (traitButton) {
      returnView = view.type === "event" ? { type: "event", id: view.id } : null;
      detailFrom = view.type === "catalog" ? "catalog" : "person";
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

  }
}());
