import { addZoomControls } from './graph-zoom.mjs';
import { analysisEvents, buildEventAnalysis, explainEventPerson } from "./analysis-model.mjs";

const instances = new WeakMap();

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[char]));
}

function edgeColor(level) {
  if (level < 0) return "#e99764";
  if (level >= 3) return "#48b58a";
  return "#a79be0";
}

function arcBand(deg0, deg1, radius, color, center) {
  const a0 = deg0 * Math.PI / 180;
  const a1 = deg1 * Math.PI / 180;
  const span = ((deg1 - deg0) % 360 + 360) % 360;
  const r0 = radius - 34;
  const r1 = radius + 38;
  const pt = (angle, r) => [center.cx + Math.cos(angle) * r, center.cy + Math.sin(angle) * r];
  const large = span > 180 ? 1 : 0;
  const [x0, y0] = pt(a0, r1);
  const [x1, y1] = pt(a1, r1);
  const [x2, y2] = pt(a1, r0);
  const [x3, y3] = pt(a0, r0);
  return `<path d="M ${x0} ${y0} A ${r1} ${r1} 0 ${large} 1 ${x1} ${y1} L ${x2} ${y2} A ${r0} ${r0} 0 ${large} 0 ${x3} ${y3} Z" fill="${color}" fill-opacity="0.16" stroke="${color}" stroke-opacity="0.55" stroke-width="1.5"></path>`;
}

function curveControl(from, to) {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: mx - dy / len * 28, y: my + dx / len * 28 };
}

function curve(from, to) {
  const control = curveControl(from, to);
  return `M ${from.x} ${from.y} Q ${control.x} ${control.y} ${to.x} ${to.y}`;
}

function curveMid(from, to) {
  const control = curveControl(from, to);
  return { x: 0.25 * from.x + 0.5 * control.x + 0.25 * to.x, y: 0.25 * from.y + 0.5 * control.y + 0.25 * to.y };
}

function inset(from, to, dist) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: from.x + dx / len * dist, y: from.y + dy / len * dist };
}

function signed(value) {
  return (value > 0 ? "+" : "−") + Math.abs(value);
}

function personNode(person, radius, selected) {
  const side = Math.sin(person.deg * Math.PI / 180) >= 0 ? "below" : "above";
  const photo = person.photo
    ? `<img src="${escapeHtml(person.photo)}" alt="">`
    : `<span class="analysis-fallback">${escapeHtml(person.name.slice(0, 1))}</span>`;
  const badge = person.score ? `<span class="analysis-badge ${person.score < 0 ? "conflict" : "friend"}">${signed(person.score)}</span>` : "";
  return `<button type="button" class="analysis-person${person.dashed ? " dashed" : ""}" data-analysis-person="${escapeHtml(person.id)}" aria-pressed="${selected ? "true" : "false"}" aria-label="${escapeHtml(person.name)}" style="left:${person.x}px;top:${person.y}px;--ring:${person.ring || "#8eb4c9"}">
    <div class="analysis-face" style="width:${radius}px;height:${radius}px">${photo}${badge}</div>
    <span class="analysis-person-name ${side}">${escapeHtml(person.name)}</span>
  </button>`;
}

function renderScene(scene, model, selectedId) {
  const byId = new Map(model.inside.concat(model.outside).map(person => [person.id, person]));
  const bands = model.clusters.map(cluster => arcBand(cluster.from, cluster.to, model.outerRadius, cluster.color, model.view)).join("");
  const arrows = model.edges.map(edge => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) return "";
    const color = edgeColor(edge.level);
    const start = inset(from, to, 28);
    const end = inset(to, from, 30);
    const mid = curveMid(start, end);
    const dim = selectedId && edge.from !== selectedId && edge.to !== selectedId;
    return `<path d="${curve(start, end)}" fill="none" stroke="${color}" stroke-width="${Math.abs(edge.level) >= 3 ? 2.4 : 1.6}" stroke-opacity="${dim ? 0.15 : 1}" marker-end="url(#analysis-arrow-${color.slice(1)})"></path><text x="${mid.x}" y="${mid.y}" text-anchor="middle" dominant-baseline="central" fill="${color}" font-size="12" font-weight="700" stroke="#111820" stroke-width="3" paint-order="stroke" opacity="${dim ? 0.2 : 1}">${signed(edge.level)}</text>`;
  }).join("");
  const markers = ["48b58a", "a79be0", "e99764"].map(hex => `<marker id="analysis-arrow-${hex}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 1.2 L 9 5 L 0 8.8 Z" fill="#${hex}"></path></marker>`).join("");
  const event = model.event;
  const cover = event && event.image
    ? `<img class="analysis-cover" src="${escapeHtml(event.image)}" alt="">`
    : "";
  scene.innerHTML = `<div class="analysis-stage">
    <svg class="analysis-svg" viewBox="0 0 ${model.view.width} ${model.view.height}" aria-hidden="true">
      <defs>${markers}</defs>
      <circle cx="${model.view.cx}" cy="${model.view.cy}" r="${model.innerRadius}" fill="none" stroke="#5d7386" stroke-dasharray="2 7"></circle>
      ${bands}${arrows}
    </svg>
    <div class="analysis-event" style="left:${model.view.cx}px;top:${model.view.cy}px">${cover}</div>
    ${model.inside.map(person => personNode(person, 52, person.id === selectedId)).join("")}
    ${model.outside.map(person => personNode({ ...person, ring: model.clusters.find(cluster => person.deg >= cluster.from && person.deg <= cluster.to)?.color || "#8f9aa6" }, 36, person.id === selectedId)).join("")}
  </div>`;
}

function eventChoice(item, selected, traitsById) {
  const perks = (item.traits || []).filter(id => traitsById[id]);
  const badges = item.image && perks.length
    ? `<span class="catalog-event-perks">${perks.map(id => `<span data-event-perk="${escapeHtml(id)}" title="${escapeHtml(traitsById[id].label)}"></span>`).join("")}</span>`
    : "";
  const thumb = item.image
    ? `<span class="catalog-event-thumb-wrap" aria-hidden="true"><img class="catalog-event-thumb" src="${escapeHtml(item.image)}" alt="" loading="lazy" decoding="async">${badges}</span>`
    : "";
  return `<button type="button" class="rel catalog-row${item.image ? " catalog-row--event" : ""}" data-analysis-event="${escapeHtml(item.id)}" aria-pressed="${selected ? "true" : "false"}">${thumb}<b>${escapeHtml(item.label)}</b><span class="catalog-count">${item.attendees}</span></button>`;
}

function renderMeta(meta, model) {
  const legend = model.clusters.map(cluster => `<li><span class="analysis-swatch" style="background:${cluster.color}"></span>${escapeHtml(cluster.label || cluster.count + " человек")}</li>`).join("");
  const apart = model.outside.length - model.clusters.reduce((sum, cluster) => sum + cluster.count, 0);
  meta.innerHTML = `<ul class="analysis-legend">
      ${legend}
      <li><span class="analysis-swatch dashed"></span>Нет оценки от ±3</li>
      ${apart ? `<li><span class="analysis-swatch"></span>Вне кластера: ${apart}</li>` : ""}
    </ul>
    <p class="analysis-count">На событии ${model.inside.length}. Снаружи ${model.outside.length}. Нажмите на человека в круге.</p>`;
}

function renderInspect(node, info) {
  if (!info) {
    node.hidden = true;
    node.innerHTML = "";
    return;
  }
  const photo = info.photo
    ? `<img src="${escapeHtml(info.photo)}" alt="">`
    : `<span class="analysis-fallback">${escapeHtml(info.name.slice(0, 1))}</span>`;
  const place = info.attended
    ? "Был на событии."
    : info.dashed
      ? "Не был." + (info.perkReason ? " Оценки с гостями слабее ±3." : " На кольце из-за общих особенностей, без оценки от ±3.")
      : `Не был. Крайняя оценка к тем, кто был: ${signed(info.score)}.`;
  const shared = !info.attended && info.sharedTraits.length
    ? `<p>Общее с гостями: ${escapeHtml(info.sharedTraits.join(", "))}.</p>`
    : "";
  const perkReason = info.perkReason ? `<p>${escapeHtml(info.perkReason)}</p>` : "";
  const fitHeading = info.attended ? "Как вписывается в компанию" : "Звать?";
  const fit = info.fit
    ? `<h4>${fitHeading}</h4><p><b>${escapeHtml(info.fit.label)}</b></p>
       <ul class="analysis-fit-reasons">${info.fit.rows.map(row =>
         `<li><strong>${escapeHtml(row.reason)}</strong>${row.context ? ` <span>${escapeHtml(row.context)}</span>` : ""}</li>`
       ).join("")}</ul>`
    : "";
  const shifts = info.shifts.length
    ? `<ul>${info.shifts.map(shift => {
      const line = shift.from === info.id
        ? `Оценивает «${shift.toName}» на ${signed(shift.level)}`
        : `«${shift.fromName}» оценивает на ${signed(shift.level)}`;
      return `<li>${escapeHtml(shift.reason ? `${line}: ${shift.reason}` : line)}</li>`;
    }).join("")}</ul>`
    : "<p>Это событие не изменило отношений с людьми на схеме.</p>";
  node.hidden = false;
  node.innerHTML = `<div class="analysis-inspect-head">${photo}<div><h3>${escapeHtml(info.name)}</h3><p>${escapeHtml(place)}</p></div><button type="button" class="ghost" data-analysis-close>Закрыть</button></div>${perkReason}${shared}${fit}<h4>Что изменило событие</h4>${shifts}`;
}

function renderCopy(copy, model, traitsById) {
  const event = model.event;
  const traits = (event && event.traits || []).filter(id => traitsById[id]);
  const chips = traits.map(id => `<span class="chip"><span>${escapeHtml(traitsById[id].label)}</span></span>`).join("");
  const traitsBlock = chips
    ? `<section class="analysis-traits" aria-label="Особенности"><h3>Особенности</h3><div class="chips">${chips}</div></section>`
    : "";
  copy.innerHTML = `${traitsBlock}
    ${event ? `<a class="event-permalink" href="events/${encodeURIComponent(event.id)}/">Открыть страницу события</a>` : ""}
    <p class="analysis-text">${escapeHtml(event && event.text ? event.text : "")}</p>`;
  if (window.TraitIcons) {
    copy.querySelectorAll(".analysis-traits .chip").forEach((chip, index) => {
      chip.prepend(TraitIcons.create(traits[index]));
    });
  }
}

function mount({ root, data, relation, contributions }) {
  if (instances.has(root)) return instances.get(root);
  const scene = root.querySelector("[data-analysis-scene]");
  const aside = root.querySelector("[data-analysis-controls]");
  const title = root.querySelector("[data-analysis-title]");
  const meta = root.querySelector("[data-analysis-meta]");
  const copy = root.querySelector("[data-analysis-copy]");
  const inspect = root.querySelector("[data-analysis-inspect]");
  const traitsById = Object.fromEntries((data.traits || []).map(trait => [trait.id, trait]));
  const events = analysisEvents(data);
  let eventId = events[0] ? events[0].id : "";
  let inspectedId = "";
  let model = null;
  let frame = 0;
  let userZoom = 1;
  let panX = 0;
  let panY = 0;
  let drag = null;
  let pinch = null;
  let suppressClick = false;
  const pointers = new Map();
  aside.innerHTML = `<h2>События</h2><input class="analysis-event-search" type="search" placeholder="Найти событие…" aria-label="Найти событие" autocomplete="off"><p data-analysis-empty hidden>События не найдены.</p><div class="rel-list analysis-event-list" data-analysis-events role="group" aria-label="События"></div>`;
  const picker = document.createElement("button");
  picker.type = "button";
  picker.className = "analysis-picker";
  picker.setAttribute("aria-controls", "analysis-options");
  aside.id = "analysis-options";
  aside.before(picker);
  const list = aside.querySelector("[data-analysis-events]");
  list.innerHTML = events.map(item => eventChoice(item, item.id === eventId, traitsById)).join("");
  if (window.TraitIcons) {
    list.querySelectorAll("[data-event-perk]").forEach(slot => {
      const icon = TraitIcons.create(slot.getAttribute("data-event-perk"));
      icon.title = slot.getAttribute("title") || "";
      slot.replaceWith(icon);
    });
  }
  const eventSearch = aside.querySelector(".analysis-event-search");
  const noEvents = aside.querySelector("[data-analysis-empty]");
  function filterEvents() {
    const query = eventSearch.value.trim().toLocaleLowerCase("ru");
    let count = 0;
    list.querySelectorAll("[data-analysis-event]").forEach(button => {
      const title = button.querySelector("b").textContent.toLocaleLowerCase("ru");
      button.hidden = !title.includes(query);
      if (!button.hidden) count++;
    });
    noEvents.hidden = count > 0;
  }
  const desktop = matchMedia("(min-width: 801px)");
  const inspectHome = document.createComment("Mobile position for the event inspector");
  inspect.before(inspectHome);
  function showOptions(open) {
    picker.hidden = desktop.matches;
    picker.textContent = open ? "Закрыть список" : "Выбрать событие";
    picker.setAttribute("aria-expanded", String(open));
    aside.hidden = !desktop.matches && !open;
    if (open) eventSearch.focus();
  }
  function toggleOptions() { showOptions(aside.hidden); }
  function onOptionsKey(event) {
    if (event.key === "Escape" && !desktop.matches && !aside.hidden) {
      showOptions(false);
      picker.focus();
    }
  }
  picker.addEventListener("click", toggleOptions);
  aside.addEventListener("keydown", onOptionsKey);
  function onAnalysisResize() {
    showOptions(false);
    if (desktop.matches) {
      aside.prepend(inspect);
    } else {
      inspectHome.after(inspect);
      eventSearch.value = "";
      filterEvents();
    }
  }
  eventSearch.addEventListener("input", filterEvents);
  desktop.addEventListener("change", onAnalysisResize);
  onAnalysisResize();
  function baseScale() {
    const box = scene.getBoundingClientRect();
    return Math.min(box.width / 1040, box.height / 780) || 1;
  }
  function clampPan() {
    const box = scene.getBoundingClientRect();
    const scale = baseScale() * userZoom;
    const limitX = Math.max(0, 1040 * scale / 2 - box.width * 0.2);
    const limitY = Math.max(0, 780 * scale / 2 - box.height * 0.2);
    panX = Math.min(limitX, Math.max(-limitX, panX));
    panY = Math.min(limitY, Math.max(-limitY, panY));
  }
  function apply() {
    const stage = scene.querySelector(".analysis-stage");
    if (!stage) return;
    clampPan();
    stage.style.transform = `translate(calc(-50% + ${panX}px), calc(-50% + ${panY}px)) scale(${baseScale() * userZoom})`;
  }
  function zoomAt(factor, clientX, clientY) {
    const next = Math.min(4, Math.max(0.6, userZoom * factor));
    if (next === userZoom) return;
    const box = scene.getBoundingClientRect();
    const ratio = next / userZoom;
    const dx = clientX - box.left - box.width / 2;
    const dy = clientY - box.top - box.height / 2;
    panX = dx - (dx - panX) * ratio;
    panY = dy - (dy - panY) * ratio;
    userZoom = next;
    apply();
  }
  function resetZoom() {
    userZoom = desktop.matches ? 1 : 1.25;
    panX = 0;
    panY = 0;
    apply();
  }
  const zoomControls = addZoomControls(scene.parentElement, factor => {
    const box = scene.getBoundingClientRect();
    zoomAt(factor, box.left + box.width / 2, box.top + box.height / 2);
  }, resetZoom);

  function update(nextId = eventId) {
    const eventChanged = nextId !== eventId || !model;
    eventId = nextId;
    if (eventChanged) {
      model = buildEventAnalysis(data, relation, eventId, contributions);
      if (!model.inside.concat(model.outside).some(person => person.id === inspectedId)) inspectedId = "";
    }
    if (title) title.textContent = model.event ? model.event.label : "Анализ";
    list.querySelectorAll("[data-analysis-event]").forEach(button => {
      button.setAttribute("aria-pressed", button.getAttribute("data-analysis-event") === eventId ? "true" : "false");
    });
    renderScene(scene, model, inspectedId);
    renderMeta(meta, model);
    renderCopy(copy, model, traitsById);
    const names = new Map((data.people || []).map(person => [person.id, person.name]));
    const info = explainEventPerson({ personId: inspectedId, data, eventId, relation, contributions, model });
    if (info) info.shifts.forEach(shift => {
      shift.fromName = names.get(shift.from) || shift.from;
      shift.toName = names.get(shift.to) || shift.to;
    });
    renderInspect(inspect, info);
    if (eventChanged) resetZoom();
    else apply();
    if (info) inspect.scrollIntoView({ block: "nearest" });
  }
  function onAsideClick(event) {
    const button = event.target.closest("[data-analysis-event]");
    if (!button) return;
    if (!desktop.matches) {
      showOptions(false);
      picker.focus({ preventScroll: true });
      root.scrollTop = 0;
    }
    update(button.getAttribute("data-analysis-event"));
  }
  function personFromPoint(event) {
    const direct = event.target.closest && event.target.closest("[data-analysis-person]");
    if (direct) return direct;
    const under = document.elementFromPoint(event.clientX, event.clientY);
    return under && under.closest ? under.closest("[data-analysis-person]") : null;
  }
  function onSceneClick(event) {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    const button = personFromPoint(event);
    if (!button) return;
    const id = button.getAttribute("data-analysis-person");
    inspectedId = inspectedId === id ? "" : id;
    update(eventId);
  }
  function onInspectClick(event) {
    if (!event.target.closest("[data-analysis-close]")) return;
    inspectedId = "";
    update(eventId);
  }
  function onWheel(event) {
    event.preventDefault();
    const line = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    zoomAt(Math.exp(-event.deltaY * line * 0.0016), event.clientX, event.clientY);
  }
  function capturePointers() {
    pointers.forEach((point, id) => {
      if (!scene.hasPointerCapture(id)) scene.setPointerCapture(id);
    });
  }
  function onPointerDown(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1) {
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, panX, panY, moved: false };
      pinch = null;
      return;
    }
    drag = null;
    capturePointers();
    pinch = pinchState();
    suppressClick = true;
  }
  function pinchState() {
    const [a, b] = [...pointers.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  function onPointerMove(event) {
    const point = pointers.get(event.pointerId);
    if (!point) return;
    point.x = event.clientX;
    point.y = event.clientY;
    if (pointers.size >= 2) {
      const next = pinchState();
      if (pinch) {
        panX += next.x - pinch.x;
        panY += next.y - pinch.y;
        const before = userZoom;
        zoomAt(next.dist / pinch.dist, next.x, next.y);
        if (userZoom === before) apply();
      }
      pinch = next;
      suppressClick = true;
      return;
    }
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 8) return;
      drag.moved = true;
      scene.setPointerCapture(event.pointerId);
      scene.classList.add("is-panning");
    }
    panX = drag.panX + dx;
    panY = drag.panY + dy;
    apply();
  }
  function onPointerEnd(event) {
    const active = pointers.has(event.pointerId);
    pointers.delete(event.pointerId);
    if (drag && event.pointerId === drag.id) {
      if (drag.moved) suppressClick = true;
      drag = null;
      scene.classList.remove("is-panning");
    }
    pinch = pointers.size >= 2 ? pinchState() : null;
    if (active && scene.hasPointerCapture(event.pointerId)) scene.releasePointerCapture(event.pointerId);
  }
  aside.addEventListener("click", onAsideClick);
  scene.addEventListener("click", onSceneClick);
  inspect.addEventListener("click", onInspectClick);
  scene.addEventListener("wheel", onWheel, { passive: false });
  scene.addEventListener("pointerdown", onPointerDown);
  scene.addEventListener("pointermove", onPointerMove);
  scene.addEventListener("pointerup", onPointerEnd);
  scene.addEventListener("pointercancel", onPointerEnd);
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(apply);
  });
  observer.observe(scene);
  const instance = { update, fit: apply, destroy() {
    observer.disconnect();
    picker.remove();
    zoomControls.remove();
    aside.hidden = false;
    aside.removeEventListener("keydown", onOptionsKey);
    eventSearch.removeEventListener("input", filterEvents);
    desktop.removeEventListener("change", onAnalysisResize);
    inspectHome.replaceWith(inspect);
    aside.removeEventListener("click", onAsideClick);
    scene.removeEventListener("click", onSceneClick);
    inspect.removeEventListener("click", onInspectClick);
    scene.removeEventListener("wheel", onWheel);
    scene.removeEventListener("pointerdown", onPointerDown);
    scene.removeEventListener("pointermove", onPointerMove);
    scene.removeEventListener("pointerup", onPointerEnd);
    scene.removeEventListener("pointercancel", onPointerEnd);
    instances.delete(root);
  } };
  api.fit = apply;
  instances.set(root, instance);
  update();
  return instance;
}

const api = { mount, fit() {} };
window.EventAnalysis = api;
