export function createPyramid(people, { relation, traitById }) {
  const counts = new Map();
  const maxMetric = Math.max(0, ...people.map(metricWeight));
  let saved;

  function metricWeight(person) {
    return rankWeight(person) + Math.sqrt(person.degree);
  }

  function nodeSize(person) {
    const maxWeight = maxMetric;
    if (!maxWeight) return 16;
    return Math.round(14 + (metricWeight(person) / maxWeight) * 32);
  }

  function strongCount(person) {
    if (counts.has(person)) return counts.get(person);
    var count = 0;
    people.forEach(function (other) {
      if (other.id === person.id) return;
      var out = relation(person.id, other.id).level;
      var back = relation(other.id, person.id).level;
      if (Math.abs(out) >= 3 || Math.abs(back) >= 3) count += 1;
    });
    counts.set(person, count);
    return count;
  }

  function rankWeight(person) {
    var traits = person.traits.reduce(function (sum, id) {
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

  function arrange(positions, mobile) {
    saved = positions;
    if (mobile) {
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

  return { arrange, metricWeight, rankWeight, strongCount, nodeSize };
}
