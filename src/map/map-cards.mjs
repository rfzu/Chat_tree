import { hasEvent, hasTrait } from '../relations/relations.mjs';
import { kindLabel, kindOf, signed, ruleSentence } from '../relations/relation-labels.mjs';

export function createCards(data, model, passes, backLabel) {
  const { people } = data;
  const { byId, traitById, eventById, bondPerkById, relation, rulesFor } = model;

  function paintImpact(card, item, type, emptyMessage) {
    const rules = rulesFor(type, { id: item.id });
    const pairs = data.pairs.filter(pair => pair[type] === item.id);
    if (!rules.length && !pairs.length) addText(card, emptyMessage, "empty");
    for (const rule of rules) addText(card, ruleSentence(rule, type, type === "event" ? eventById : traitById));
    for (const pair of pairs) {
      const direction = byId[pair.from].name + " → " + byId[pair.to].name;
      addText(card, direction + " " + signed(pair.score) + (pair.reason ? " · " + pair.reason : ""));
    }
  }

  function paintChips(card, label, ids, index, attribute) {
    const block = document.createElement("div");
    block.className = "block";
    const heading = document.createElement("h3");
    heading.textContent = label;
    block.append(heading);
    const chips = document.createElement("div");
    chips.className = "chips";
    if (!ids.length) addText(chips, "Пока не добавлены", "empty");
    for (const id of ids) {
      if (index[id]) chips.append(chip(index[id].label, { [attribute]: id }));
    }
    block.append(chips);
    card.append(block);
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

  function paintPerson(card, person, relationTab) {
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


    paintChips(card, "Особенности", person.traits, traitById, "data-trait");
    paintChips(card, "События", person.events || [], eventById, "data-event");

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
    tabs.appendChild(tabButton("Его отношение", "out", relationTab));
    tabs.appendChild(tabButton("Отношение к нему", "in", relationTab));
    card.appendChild(tabs);
    var list = document.createElement("div");
    list.className = "rel-list";
    paintRelations(list, person, relationTab === "out");
    card.appendChild(list);
  }

  function tabButton(text, id, relationTab) {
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
    card.appendChild(panelHeader("Особенность"));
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
    paintImpact(card, trait, "trait", "На репутацию черта пока не влияет.");
    paintOwners(card, people.filter(function (person) { return hasTrait(person, trait.id); }));
  }

  function paintEvent(card, item) {
    card.appendChild(panelHeader("Событие"));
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
    if (item.traits?.length) paintChips(card, "Особенности", item.traits, traitById, "data-trait");
    addText(card, item.text);
    addHeading(card, "Как влияет");
    paintImpact(card, item, "event", "На репутацию событие пока не влияет.");
    paintOwners(card, people.filter(function (person) { return hasEvent(person, item.id); }));
  }

  function paintBondPerk(card, perk) {
    card.appendChild(panelHeader("Связь"));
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
    top.appendChild(document.createTextNode(label));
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
    button.textContent = backLabel();
    return button;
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
    parent.appendChild(heading);
  }

  function addText(parent, text, className) {
    var row = document.createElement("p");
    if (className) row.className = className;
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

  return { paintPerson, paintEvent, paintTrait, paintBondPerk, paintEmpty, closeButton, ownerRow };
}
