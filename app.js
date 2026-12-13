import * as game from './game.mjs';
import { createRelations } from './relations.mjs';
import { mountMap } from './map-controller.mjs?v=20261212-gestures';
import { arrangeWorkspace } from './workspace.js';
import * as investigation from './investigation.mjs';
import { mountNavigation } from './navigation.mjs';

function loadError(error) {
  console.error(error);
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
  const model = createRelations(data);
  const map = mountMap(data, model);
  const screens = { game, investigation, planner: window.PartyPlanner, analysis: window.EventAnalysis, conflict: window.Conflict };
  const mounted = new Map();
  mountNavigation((name, root, detail) => {
    map.closeSearch();
    if (name === 'map') return requestAnimationFrame(map.refit);
    const screen = screens[name];
    if (!mounted.has(name)) {
      const options = { root, data, relation: model.relation, contributions: model.contributions };
      if (name === 'analysis') options.findCase = investigation.findCase;
      mounted.set(name, screen.mount(options));
      arrangeWorkspace(name, root);
    }
    mounted.get(name)?.onRoute?.(detail);
    requestAnimationFrame(() => { if (!root.hidden) screen.fit?.(); });
  });
}
