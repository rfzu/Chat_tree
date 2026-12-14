import { panorama, renderGoths } from './game-goths-view.mjs';
import { campaign } from './kings/stories.mjs';
import { startSeason, advance } from './kings/season.mjs';
import { createWorld } from './kings/social.mjs';
import { renderSeason, selectHero } from './kings/view.mjs';
import { heroes } from './game-stories.mjs';
import { play, limits } from './game-model.mjs';

const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const score = n => n > 0 ? '+' + n : String(n);
const crown = '<svg class="g-crown" viewBox="0 0 80 46" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 34 5 9Q29 36 40 4Q51 36 75 9L68 34Q40 29 12 34ZM13 40Q40 35 67 40M40 17l4 5-4 5-4-5z"/></svg>';
const endings = { friends: 'Победа союзом', power: 'Победа авторитетом', stress: 'Поражение от стресса', miss: 'Выборы проиграны', weird: 'Тайная концовка' };
const rules = 'Соберите 3 союзников или наберите 8 авторитета. На сходе выберите соответствующий путь. При 8 единицах стресса партия закончится досрочно.';

export function mount({ root, data, relation }) {
  const people = Object.fromEntries(data.people.map(p => [p.id, p]));
  const images = Object.fromEntries(data.events.map(e => [e.id, escape(e.image)]));
  const portrait = id => !people[id].photo ? '' : `<img class="g-face" src="${escape(people[id].photo)}" alt="">`;
  // Партия живёт только до перезагрузки страницы.
  const world = createWorld(data, relation);
  let session, state, panel;

  function show(content) {
    root.innerHTML = `<div class="g-wrap">${content}</div>`;
    root.scrollTop = 0;
    if (root.contains(document.activeElement) || document.activeElement === document.body)
      root.querySelector('h1')?.focus({ preventScroll: true });
  }

  function menu() {
    show(`<div class="g-menu">${crown}<h1 tabindex="-1">Чья история начнётся сегодня?</h1>
      <p>Станьте во главе славян или спасите готочат за одну ночь в Козлобаре.</p>
      ${state ? '<button data-back>' + (state.end || state.phase === 'end' ? 'Вернуться к финалу' : 'Продолжить') + ' · ' + (state.hero ? campaign : heroes[state.id].name) + '</button>' : ''}
      <button class="sk-entry" data-sk-open>
        <img src="images/game/schism/banner.jpg" width="2172" height="724" alt="" fetchpriority="high">
        <span><strong>${campaign}</strong>Игорь исключил Воеслава. Налари зовёт друзей в свой чат. На чьей вы стороне?
          <b>Выбрать героя →</b>
        </span>
      </button>
      <div class="g-cast">${Object.entries(heroes).map(([id,h]) =>
        `<button data-hero="${id}">${id === '5' ? panorama(0) : `<img class="g-cover" src="${images[h.cover]}" alt="">`}
        ${portrait(id)}<strong>${h.name}</strong><span>${h.intro}</span><b>Начать игру</b></button>`).join('')}</div>
      <small>${state ? 'Новая игра заменит текущую партию. ' : ''}Истории по мотивам чата. Сюжеты и реплики вымышлены.</small></div>`);
  }

  function stats(s) {
    return `<div class="g-stats">${[['Союзники','friends',s.friends.length],['Авторитет','power',s.power],
      ['Стресс','stress',s.stress],[heroes[s.id].item,'weird',s.weird]].map(([label,k,value]) =>
      `<div><span>${label}</span> <b>${value >= limits[k] && k !== 'stress' ? value + ' ✓' : value + ' / ' + limits[k]}</b><progress aria-label="${label}" value="${Math.min(value,limits[k])}" max="${limits[k]}"></progress></div>`).join('')}</div>`;
  }

  function outcome(c, s) {
    if (c.perk) return '✦ ' + c.perk.name + ' · ' + c.perk.description;
    if (c.route) {
      if (c.route === 'weird') return '???';
      const count = c.route === 'friends' ? s.friends.length : s.power;
      return count >= limits[c.route] ? 'Поддержки хватает' : 'Не хватит поддержки';
    }
    if (c.power) return 'Авторитет +' + c.power + ' · Стресс +' + c.stress + ' · Отношение ' + score(c.after);
    if (c.weird) return heroes[s.id].item + ' +1 · Стресс +' + c.stress;
    return (c.after >= 2 ? 'Союзник +1' : 'Без союза') + ' · Отношение ' + score(c.after) + (s.stress ? ' · Стресс −1' : '');
  }

  function chapter(s) {
    const h = heroes[s.id], q = s.current;
    const allies = s.friends;

    show(`<div class="g-board">
      <main>
        <div class="g-scene"><img src="${images[q.event]}" alt=""><span>Ход ${s.log.length + 1} из ${s.rounds}</span></div>
        <div class="g-story"><h1 tabindex="-1">${escape(q.title)}</h1>
        <p>${escape(q.text)}</p>
        ${q.choices[0].perk ? '<h3>Выберите перк до конца партии</h3>' : ''}
        ${q.who ? `<div class="g-speaker">${portrait(q.who)} ${escape(people[q.who].name)} · отношение к вам ${score(q.before)}</div>` : ''}
        ${q.choices.map((c,i) => `<button data-move="${i}"><span>${escape(c.label)}</span><small>${outcome(c,s)}</small></button>`).join('')}
        </div>
      </main>
      <aside><div class="g-player">${portrait(s.id)}<div><h2>${h.name}</h2><i>${h.goal}</i></div></div>
        ${stats(s)}
        ${s.perks.map(p => `<details class="g-perk" open><summary>✦ ${p.name}</summary><p>${p.description}</p></details>`).join('')}
        <details open><summary>Как победить</summary><p>${rules} Первый вариант даёт союзника, если отношение вырастет до +2 или выше. Три странных решения откроют особый финал.</p></details>
        ${allies.length ? '<h3>Вас поддерживают</h3>' + allies.map(id =>
          `<div class="g-ally">${portrait(id)}${escape(people[id].name)} <b>${score(s.links[id])}</b></div>`).join('') : ''}
        <button data-menu>Выбор героя</button>
      </aside></div>`);
  }

  function finish(s) {
    const h = heroes[s.id], [title, epilogue] = h.ends[s.end];
    const result = endings[s.end];
    const won = ['friends','power'].includes(s.end);
    show(`<main class="g-end"><header><img class="g-cover" src="${images[s.log.at(-1).event]}" alt="">
        ${won ? crown : portrait(s.id)}<div>${result} · ${won ? h.title : h.name}</div>
        <h1 tabindex="-1">${title}</h1><p>${epilogue}</p></header>
        <h2>Жизненный путь · ${h.name}</h2>${stats(s)}
        <ol>${s.log.map(q => `<li><img src="${images[q.event]}" alt=""><div><h3>${escape(q.title)}</h3>
          ${escape(q.choice.label)}<small>${q.choice.perk ? outcome(q.choice, s) : q.who ? escape(people[q.who].name) + ' ' + score(q.before) + ' → ' + score(q.choice.after) +
            ' · Союзники ' + q.votes + ' · Авторитет ' + q.power + ' · Стресс ' + q.stress : result}</small></div></li>`).join('')}</ol>
        <button data-menu>Сыграть снова</button></main>`);
  }

  function render() {
    if (!state) menu();
    else if (state.hero) show(renderSeason(state, { images, portrait, escape, panel, world }));
    else if (state.id === '5') show(renderGoths(state, { portrait, score, crown, data, escape }));
    else if (state.end) finish(state);
    else chapter(state);
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { hero, move, menu: choose, back } = button.dataset;
    if (choose !== undefined) return menu();
    if (back !== undefined) return render();
    if ('skOpen' in button.dataset) return show(selectHero(portrait, images));
    if ('skJump' in button.dataset) {
      const decisions = root.querySelector('.sk-decisions');
      decisions.focus({ preventScroll:true });
      decisions.scrollIntoView({ block:'start' });
      return;
    }
    if (button.dataset.skPanel) {
      panel = button.dataset.skPanel;
      return render();
    }
    if (button.dataset.skHero || 'skRestart' in button.dataset) {
      state = startSeason(world, button.dataset.skHero || state.hero, Math.floor(Math.random() * 2 ** 32));
      panel = 'plan';
      return render();
    }
    if (button.dataset.sk) {
      state = advance(state, button.dataset.sk, world);
      panel = 'plan';
      render();
      const reply = root.querySelector('.sk-reply');
      if (reply && reply.getBoundingClientRect().bottom > root.getBoundingClientRect().bottom) {
        reply.scrollIntoView({block:'center'});
      }
      return;
    }
    if (hero) session = { id: hero, moves: [], seed: Math.floor(Math.random() * 2 ** 32) };
    else if (move !== undefined) session.moves.push(Number(move));
    else return;
    state = play(data, relation, session);
    render();
  });
  render();
}
