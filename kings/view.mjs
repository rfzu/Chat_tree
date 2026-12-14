import { roster, invitation, socialOptions } from './social.mjs';
import { names, leaders } from './stories.mjs';
import { options, scene } from './season.mjs';

export function selectHero(portrait) {
  return `<main class="g-menu"><h1 tabindex="-1">Битва за пятницу</h1>
    <p>Кого выберете организатором?</p>
    <div class="sk-leaders">${Object.entries(leaders).map(([id,line])=>
      `<button data-sk-hero="${id}">${portrait(id)}<strong>${names[id]}</strong><span>${line}</span></button>`).join('')}</div>
    <button data-menu>Все истории</button></main>`;
}

function guestList(w,s,q,portrait,choice) {
  return `<p>Планы гостей могут измениться до пятницы. Раскройте карточку, чтобы договориться лично.</p>
    ${roster.filter(id=>id!==s.hero).map(id=>{
      const g = invitation(w,s,q,id);
      const buttons = socialOptions(w,s,q,id);
      return `<details class="sk-guest"><summary>${portrait(id)}<span>${names[id]}<small>${g.reason}</small></span></summary>
        <p>${g.known ? 'Знакомы лично' : g.past ? 'Были на общей встрече' : 'Можно представиться'} · ${g.info}</p>
        ${buttons.map(choice).join('')}</details>`;
    }).join('')}`;
}

export function renderSeason(s, { images, portrait, escape, panel, world }) {
  const faces = ids => ids.map(id => `<span>${portrait(id)}${names[id]}</span>`).join('');
  if (s.phase === 'end') {
    const report = s.log.at(-1);
    return `<main class="g-end sk-end">
      <header><img class="g-cover" src="${images[report.image]}" alt="">
        <small>Битва за пятницу · Итоги вечера</small><h1 tabindex="-1">${report.title}</h1>
        <p>${report.body}</p>
        ${report.guests.length ? `<h3>С вами</h3><div class="sk-faces">${faces(report.guests)}</div>` : ''}
        ${report.others.length ? `<h3>В другой компании</h3><div class="sk-faces">${faces(report.others)}</div>` : ''}
      </header><button data-sk-restart>Сыграть снова</button> <button data-menu>Все истории</button>
    </main>`;
  }
  const q = scene(s);
  const choice = a => `<button data-sk="${a.id}"><span>${a.label}</span>
    <small>${a.cost === 'move' ? '1 действие' : a.cost === 'task' ? 'Поручение' : 'Итог'} · ${a.hint}</small></button>`;
  return `<div class="g-board sk">
    <main>
      <div class="g-scene"><img src="${images[q.image]}" alt=""><span>Битва за пятницу · Неделя ${s.week}</span></div>
      <div class="g-story">
        <h1 tabindex="-1">${q.title}</h1>
        <nav class="sk-tabs"><button data-sk-panel="plan" aria-pressed="${panel==='plan'}">Вечер</button>
          <button data-sk-panel="guests" aria-pressed="${panel==='guests'}">Гости · ${roster.length-1}</button></nav>
        ${panel === 'guests' ? guestList(world,s,q,portrait,choice) : `<p>${q.text}</p>
        <ol class="g-chat">${q.chat.map(([id,line]) => `<li><b>${names[id]}</b>${line}</li>`).join('')}</ol>
        ${s.actions.length ? `<p class="sk-reply" role="status">${escape(s.actions.at(-1).reply)}</p>` : ''}
        ${options(s).map(choice).join('')}`}
      </div>
    </main>
    <aside><div class="g-player">${portrait(s.hero)}<div><h2>${names[s.hero]}</h2><i>До пятницы</i></div></div>
      <div class="sk-stats">${[['Действия',s.moves],['Поручение',s.task ? 0 : 1],['Касса',s.money],['Стресс',s.stress]].map(([k,v])=>`<span>${k}<b>${v}</b></span>`).join('')}</div>
      <div class="sk-side"><h3>Условия вечера</h3><p>${q.goal}</p><small>${q.place} · ${q.otherPlace}</small>
        <div class="sk-check">${[[s.equipment,q.item],[s.keys,q.job],[s.deal,'Лина согласна']].map(([ok,label])=>`<div class="${ok?'yes':''}">${ok?'✓':'○'} ${label}</div>`).join('')}</div>
        <h3>Обещали прийти</h3><div class="sk-faces">${faces(roster.filter(id=>id!==s.hero && invitation(world,s,q,id).fixed && invitation(world,s,q,id).side==='a')) || 'Пока никто'}</div>
      </div>
      <button data-menu>Все истории</button>
    </aside>
  </div>`;
}
