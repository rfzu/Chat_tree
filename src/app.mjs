import * as game from './game/game.mjs';
import * as tarot from './tarot/tarot.mjs';
import * as night from './night/night.mjs?v=20261216-hobbit';
import { createRelations } from './relations/relations.mjs';
import { mountMap } from './map/map-controller.mjs?v=20261212-gestures';
import { arrangeWorkspace } from './core/workspace.mjs';
import { mountNavigation } from './core/navigation.mjs?v=20261214-tabs';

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
  const screens = { game, tarot, night, planner: window.PartyPlanner, analysis: window.EventAnalysis, conflict: window.Conflict };
  const mounted = new Set();
  mountNavigation((name, root) => {
    map.closeSearch();
    if (name === 'map') return requestAnimationFrame(map.refit);
    const screen = screens[name];
    if (!mounted.has(name)) {
      const options = { root, data, relation: model.relation, contributions: model.contributions };
      screen.mount(options);
      mounted.add(name);
      arrangeWorkspace(name, root);
    }
    requestAnimationFrame(() => { if (!root.hidden) screen.fit?.(); });
  });
}
