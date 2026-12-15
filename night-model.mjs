import { clans, schools } from './night-roster.mjs?v=20261216-roster';

export const factions = [
  { id: 'vampires', name: 'Вампиры', title: 'Клан', gift: 'Дисциплина', trial: 'Искушение', groups: clans },
  { id: 'mages', name: 'Маги', title: 'Школа', gift: 'Сфера', trial: 'Искание', groups: schools },
];

// Порог относится к итогам в обе стороны. Личная запись может быть важна
// даже при нулевом итоге, поэтому она остаётся доступна в карточке.
export function linkType(out, back) {
  const lower = Math.min(out.level, back.level);
  if (lower === 5) return 'peak';
  if (lower >= 3) return 'strong';
  if (lower <= -2) return 'rift';
  const personal = [...out.parts, ...back.parts].filter(part => part.kind === 'pair' || part.kind === 'bond' || part.kind === 'note');
  if (personal.some(part => part.kind === 'bond' || Math.abs(part.score) >= 2)) return 'story';
  return personal.length ? 'detail' : null;
}

export function createNight(data, relation) {
  const people = new Map(data.people.map(person => [person.id, person]));
  const heroes = new Map();
  const sides = factions.map(side => {
    const roster = [];
    for (const group of side.groups) {
      for (const [id, label, title, gift, story, trial, tentative = false] of group.members) {
        const person = people.get(id);
        if (!person) continue;
        const hero = { id, person, side: side.id, group: group.name, label, title, gift, story, trial, tentative, links: [] };
        heroes.set(id, hero);
        roster.push(hero);
      }
    }
    return { ...side, roster, edges: [] };
  });

  const all = [...heroes.values()];
  for (const [i, a] of all.entries()) {
    for (const b of all.slice(i + 1)) {
      const out = relation(a.id, b.id);
      const back = relation(b.id, a.id);
      const type = linkType(out, back);
      if (!type) continue;
      a.links.push({ id: b.id, out, back, type });
      b.links.push({ id: a.id, out: back, back: out, type });
      if (a.side === b.side && type !== 'detail') {
        sides.find(side => side.id === a.side).edges.push({ a: a.id, b: b.id, type });
      }
    }
  }
  for (const hero of all) {
    hero.links.sort((a, b) => Math.min(b.out.level, b.back.level) - Math.min(a.out.level, a.back.level)
      || b.out.level + b.back.level - a.out.level - a.back.level);
  }
  return { heroes, sides };
}

// Два кольца. Соседи по клану или школе занимают общий сектор.
export function nightPositions(roster) {
  const positions = new Map();
  const inner = roster.filter((_, i) => i % 8 === 0 || i % 8 === 3 || i % 8 === 6);
  const outer = roster.filter(hero => !inner.includes(hero));
  for (const ring of [inner, outer]) {
    const radius = ring === inner ? 165 : 266;
    ring.forEach(({ id }, index) => {
      const angle = 2 * Math.PI * index / ring.length - Math.PI / 2;
      positions.set(id, {
        x: 320 + radius * Math.cos(angle),
        y: 320 + radius * Math.sin(angle),
      });
    });
  }
  return positions;
}
