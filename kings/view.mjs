import { names } from './stories.mjs';
import { options, scene } from './season.mjs';

export function renderSeason(s, { images, portrait, escape }) {
  const faces = ids => ids.map(id => `<span>${portrait(id)}${names[id]}</span>`).join('');
  if (s.phase === 'end') {
    const report = s.log.at(-1);
    return `<main class="g-end sk-end">
      <header><img class="g-cover" src="${images[report.image]}" alt="">
        <small>Битва за пятницу · Итоги вечера</small><h1 tabindex="-1">${report.title}</h1>
        <p>${report.body}</p><div class="sk-faces">${faces(report.guests)}</div>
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
        <h1 tabindex="-1">${q.title}</h1><p>${q.text}</p>
        <ol class="g-chat">${q.chat.map(([id,line]) => `<li><b>${names[id]}</b>${line}</li>`).join('')}</ol>
        ${s.actions.length ? `<p class="sk-reply" role="status">${escape(s.actions.at(-1).reply)}</p>` : ''}
        ${options(s).map(choice).join('')}
      </div>
    </main>
    <aside><div class="g-player">${portrait(s.hero)}<div><h2>${names[s.hero]}</h2><i>До пятницы</i></div></div>
      <div class="sk-stats">${[['Действия',s.moves],['Поручение',s.task ? 0 : 1],['Касса',s.money],['Стресс',s.stress]].map(([k,v])=>`<span>${k}<b>${v}</b></span>`).join('')}</div>
      <div class="sk-side"><h3>Условия вечера</h3><p>${q.goal}</p>
        <div class="sk-check">${[[s.equipment,'Проектор'],[s.keys,'Миша с ключами'],[s.deal,'Лина согласна']].map(([ok,label])=>`<div class="${ok?'yes':''}">${ok?'✓':'○'} ${label}</div>`).join('')}</div>
        <h3>За столом</h3><div class="sk-faces">${faces(Object.keys(names).filter(id=>id!==s.hero))}</div>
      </div>
      <button data-menu>Все истории</button>
    </aside>
  </div>`;
}
