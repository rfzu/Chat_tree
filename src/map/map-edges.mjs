import { signed } from '../relations/relation-labels.mjs';
import { clamp } from '../relations/relations.mjs';

export function edgeColor(level) {
  var colors = ["#d94c68", "#e07586", "#e59982", "#d9b1a1", "#bcb0ad",
    "#8a98a2", "#acb4d7", "#8ba6cf", "#73b5bd", "#54c2b0", "#34d2a3"];
  return colors[clamp(level) + 5];
}

export function mergePairEdges(directions, { byId, relation, contributions }, selectedId, scope) {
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
      arrows: !symmetric,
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
