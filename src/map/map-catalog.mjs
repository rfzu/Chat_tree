import { hasTrait, hasEvent, clamp } from '../relations/relations.mjs';

export function createCatalog(data, { contributions }, narrow, closeButton) {
  const { people } = data;
  var catalogTab = "events";
  const queries = { events: "", traits: "" };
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
    eventCatalogMetricsById[a.id] ??= eventCatalogMetrics(a.id);
    eventCatalogMetricsById[b.id] ??= eventCatalogMetrics(b.id);
    var left = eventCatalogMetricsById[a.id];
    var right = eventCatalogMetricsById[b.id];
    if (right.maxImpact !== left.maxImpact) return right.maxImpact - left.maxImpact;
    if (right.people !== left.people) return right.people - left.people;
    return a.label.localeCompare(b.label, "ru");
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
      var query = queries[catalogTab].trim().toLocaleLowerCase("ru");
      var items = sorted.filter(function (item) {
        var category = catalogTraitCategoryById.get(item.id) || "other";
        if (traitsTab && catalogTraitCategory !== "all" && catalogTraitCategory !== category) return false;
        return !query || item.label.toLocaleLowerCase("ru").includes(query) ||
          (item.id === "fem" && "феминизм".includes(query));
      });
      list.replaceChildren();
      items.forEach(function (item) { list.appendChild(catalogRow(item)); });
      if (!items.length) {
        var empty = document.createElement("p");
        empty.className = "catalog-search-empty";
        empty.textContent = traitsTab ? "Перки не найдены" : "События не найдены";
        list.appendChild(empty);
      }
    }

    var search = document.createElement("input");
    search.type = "search";
    search.placeholder = traitsTab ? "Найти перк" : "Найти событие";
    search.setAttribute("aria-label", search.placeholder);
    search.value = queries[catalogTab];
    search.addEventListener("input", function () {
      queries[catalogTab] = search.value;
      renderList();
    });
    var searchRow = document.createElement("div");
    searchRow.className = "rel-list catalog-trait-search";
    searchRow.appendChild(search);
    card.appendChild(searchRow);
    if (traitsTab) {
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
    button.setAttribute("aria-label", button.textContent);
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

  return { paintCatalog, syncCatalogExpand, setTab(id) { catalogTab = id; } };
}
