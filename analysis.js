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
    : `Не был.${info.dashed ? " На кольце из-за общих особенностей, без оценки от ±3." : ` Крайняя оценка к тем, кто был: ${signed(info.score)}.`}`;
  const shared = !info.attended && info.sharedTraits.length
    ? `<p>Общее с гостями: ${escapeHtml(info.sharedTraits.join(", "))}.</p>`
    : "";
  const fitText = info.fit
    ? info.fit.text.replace(/(^|[.]\s+)(\p{Ll})/gu, (lead, boundary, letter) => boundary + letter.toLocaleUpperCase("ru"))
    : "";
  const fit = info.fit
    ? `<h4>${info.attended ? "Как вписывается в компанию" : "Зачем звать"}</h4><p><b>${escapeHtml(info.fit.label)}.</b> ${escapeHtml(fitText)}</p>`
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
  node.innerHTML = `<div class="analysis-inspect-head">${photo}<div><h3>${escapeHtml(info.name)}</h3><p>${escapeHtml(place)}</p></div><button type="button" class="ghost" data-analysis-close>Закрыть</button></div>${shared}${fit}<h4>Что изменило событие</h4>${shifts}`;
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
  aside.innerHTML = `<h2>События</h2><div class="rel-list analysis-event-list" data-analysis-events role="group" aria-label="События"></div>`;
  const list = aside.querySelector("[data-analysis-events]");
  list.innerHTML = events.map(item => eventChoice(item, item.id === eventId, traitsById)).join("");
  if (window.TraitIcons) {
    list.querySelectorAll("[data-event-perk]").forEach(slot => {
      const icon = TraitIcons.create(slot.getAttribute("data-event-perk"));
      icon.title = slot.getAttribute("title") || "";
      slot.replaceWith(icon);
    });
  }
  function fit() {
    const stage = scene.querySelector(".analysis-stage");
    if (!stage) return;
    const box = scene.getBoundingClientRect();
    const scale = Math.min(box.width / 1040, box.height / 780);
    stage.style.transform = `translate(-50%, -50%) scale(${scale || 1})`;
  }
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
    fit();
    if (info) inspect.scrollIntoView({ block: "nearest" });
  }
  function onAsideClick(event) {
    const button = event.target.closest("[data-analysis-event]");
    if (button) update(button.getAttribute("data-analysis-event"));
  }
  function onSceneClick(event) {
    const button = event.target.closest("[data-analysis-person]");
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
  aside.addEventListener("click", onAsideClick);
  scene.addEventListener("click", onSceneClick);
  inspect.addEventListener("click", onInspectClick);
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fit);
  });
  observer.observe(scene);
  const instance = { update, fit, destroy() {
    observer.disconnect();
    aside.removeEventListener("click", onAsideClick);
    scene.removeEventListener("click", onSceneClick);
    inspect.removeEventListener("click", onInspectClick);
    instances.delete(root);
  } };
  instances.set(root, instance);
  update();
  return instance;
}

window.EventAnalysis = { mount };
