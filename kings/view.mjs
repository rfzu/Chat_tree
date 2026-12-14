import { factions } from './election.mjs';
import { voteDetails, chronicle, finale } from './chronicle.mjs';
import { agenda } from './agenda.mjs';
import { councilOptions } from './council.mjs';
import { debt, heard } from './memory.mjs';
import { roster, invitation, socialOptions } from './social.mjs';
import { names, leaders } from './stories.mjs';
import { options, scene } from './season.mjs';

function icon(portrait,id) {
  return portrait(id) || `<span class="g-face sk-initials" aria-hidden="true">${names[id].split(' ').map(word=>word[0]).slice(0,2).join('')}</span>`;
}

export function selectHero(portrait, images) {
  const covers={'2':'sober-movie-night','5':'petersburg-goth-invasion','35':'sleero-hike'};
  return `<main class="g-menu"><h1 tabindex="-1">Битва за пятницу</h1>
    <p>Шесть пятниц до выборов. Победите голосами гостей или помогите двум компаниям создать общий совет.</p>
    <div class="sk-leaders">${Object.entries(leaders).map(([id,line])=>
      `<button data-sk-hero="${id}"><img class="g-cover" alt="" src="${images[covers[id]]}">
        ${icon(portrait,id)}<strong>${names[id]}</strong><span>${line}</span><b>Начать сезон</b></button>`).join('')}</div>
    <button data-menu>Все истории</button></main>`;
}

function guestList(w,s,q,portrait,choice) {
  return `<p>Планы гостей могут измениться до пятницы. Раскройте карточку, чтобы договориться лично.</p>
    ${roster.filter(id=>id!==s.hero).map(id=>{
      const g = invitation(w,s,q,id);
      const buttons = socialOptions(w,s,q,id);
      const memory = heard(s,id).filter(m=>m.witnesses.includes(s.hero)).at(-1);
      return `<details class="sk-guest"><summary>${portrait(id)}<span>${names[id]}<small>${g.reason}</small></span></summary>
        <p>${g.known ? 'Знакомы лично' : g.past ? 'Были на общей встрече' : 'Можно представиться'} · ${g.info}</p>
        <small>${agenda[id][0]} · ${agenda[id][1]}</small>
        ${memory ? `<small>Помнит · ${memory.text}</small>` : ''}${buttons.map(choice).join('')}</details>`;
    }).join('')}`;
}

export function renderSeason(s, { images, portrait, escape, panel, world }) {
  const face = id => icon(portrait,id);
  const faces = ids => ids.map(id => `<span>${face(id)}${names[id]}</span>`).join('');
  if (s.end) return finale(s,{images,world,portrait:face});
  if (s.phase === 'report') {
    const report = s.log.at(-1);
    return `<main class="g-end sk-end">
      <header><img class="g-cover" src="${images[report.image]}" alt="">
        <small>Битва за пятницу · Итоги вечера</small><h1 tabindex="-1">${report.title}</h1>
        <p>${report.body}</p>
        ${report.missing.length ? `<small>Не хватило · ${report.missing.join(' · ')}</small>` : ''}
        ${report.credit ? `<small>${report.credit}</small>` : ''}
        ${report.treaty ? `<p>${report.treaty}</p>` : ''}
        ${report.news.map(m=>`<p>${m.text}</p>`).join('')}
        ${report.guests.length ? `<h3>С вами</h3><div class="sk-faces">${faces(report.guests)}</div>` : ''}
        ${report.others.length ? `<h3>В другой компании</h3><div class="sk-faces">${faces(report.others)}</div>` : ''}
      </header><button data-sk="next">Следующая неделя · +1 монета</button> <button data-menu>Все истории</button>
    </main>`;
  }
  const q = scene(s);
  const actions = options(s,world);
  const checks = [[s.equipment,q.item],[s.keys,q.job],[s.deal,'Общий план']];
  const attending = roster.filter(id=>id!==s.hero).filter(id=>{
    const g=invitation(world,s,q,id);
    return g.fixed && g.side==='a';
  });
  const assessment = checks.map(([ok,label])=>`<div class="${ok?'yes':''}">${ok?'✓':'○'} ${label}</div>`).join('');
  const choice = a => `<button data-sk="${a.id}"><span>${a.label}</span>
    <small>${a.cost === 'move' ? '1 действие' : a.cost === 'task' ? 'Поручение' : a.cost === 'free' ? 'Бесплатно' : a.cost === 'mandate' ? 'Вся неделя' : 'Итог'} · ${a.hint}</small></button>`;
  return `<div class="g-board sk">
    <main>
      <div class="g-scene"><img src="${images[q.image]}" alt=""><span>Битва за пятницу · Неделя ${s.week} из ${s.weeks}</span></div>
      <div class="g-story">
        <h1 tabindex="-1">${q.title}</h1>
        <nav class="sk-tabs"><button data-sk-panel="plan" aria-pressed="${panel==='plan'}">Вечер</button>
          <button data-sk-panel="guests" aria-pressed="${panel==='guests'}">Гости · ${roster.length-1}</button>
          <button data-sk-panel="council" aria-pressed="${panel==='council'}">Совет</button>
          <button data-sk-panel="log" aria-pressed="${panel==='log'}">Сезон</button></nav>
        ${s.project?.status==='united' ? '<p class="sk-debt">Общий совет готов собрать пятницу. В начале любой недели передайте ему вечер до первого хода.</p>' : ''}
        ${s.project?.status==='invited' ? '<small>Общий совет поддержал вас. Избегайте срывов до конца сезона.</small>' : ''}
        ${s.project?.status==='talk' ? `<p class="sk-debt">Объединить встречи · ${names[s.project.mediator]} ждёт до пятницы №${s.project.due}. Сначала закрепите площадку, затем в совете утвердите бюджет за 1 монету и 1 действие.</p>` : ''}
        ${panel === 'log' ? `${voteDetails(world,s)}${s.log.length ? chronicle(s,images) : '<p>Здесь появятся итоги пятниц.</p>'}` :
          panel === 'guests' ? guestList(world,s,q,face,choice) :
          panel === 'council' ? `<p>Поручение на вечер одно. Делегат разделит с вами признание и сможет выдвинуться на выборах.</p>
            <p class="sk-reply">${s.notice}</p>
            ${councilOptions(world,s,q).map(choice).join('') || '<p>Все задачи на эту неделю распределены.</p>'}` :
          `<p>${q.text}</p>
        <div class="sk-compact"><small>${q.goal}</small><div class="sk-check">${assessment}</div></div>
        <ol class="g-chat">${q.chat.map(([id,line]) => `<li><b>${names[id]}</b>${line}</li>`).join('')}</ol>
        ${debt(s) ? `<p class="sk-debt">Обещание помочь с переездом · ${names[debt(s).to]} · неделя ${debt(s).due}</p>` : ''}
        ${s.actions.length ? `<p class="sk-reply" role="status">${escape(s.actions.at(-1).reply)}</p>` : ''}
        ${actions.filter(a=>!a.id.startsWith('motion') && a.id!=='friday').map(choice).join('')}
        ${q.motion && !s.policy && s.moves ? `<h3>${q.motion[0]}</h3><small>До пятницы внесите одно предложение на выборы. Если воздержаться, прежние договорённости останутся.</small>${actions.filter(a=>a.id.startsWith('motion')).map(choice).join('')}` : ''}
        ${choice(actions.at(-1))}`}
      </div>
    </main>
    <aside><div class="g-player">${face(s.hero)}<div><h2>${names[s.hero]}</h2><i>${q.place} · ${s.log.filter(e=>e.kind==="cancel").length} из 3 отмен</i></div></div>
      <div class="sk-stats">${[['Действия',s.moves],['Поручение',s.task ? 0 : 1],['Касса',s.money],['Стресс',s.stress+'/6']].map(([k,v])=>`<span>${k}<b>${v}</b></span>`).join('')}</div>
      <div class="sk-side"><h3>Условия вечера</h3><p>${q.goal}</p><small>${q.place} · ${q.otherPlace}</small>
        <div class="sk-check">${assessment}</div>
        <p>${s.notice}</p>
        ${s.delegate ? `<small>${s.delegate.name} · ${names[s.delegate.id]}</small>` : ''}
        <details open><summary>Как победить</summary>
          <p>Получите больше голосов, чем соперник. Прогноз — в разделе «Сезон». Без общей встречи или публичной поддержки каждый голосующий даёт вам −1. После удачной встречи попросите гостя поддержать вас.</p>
          <p>Или до конца четвёртой недели начните переговоры в совете, профинансируйте встречу и доверьте компаниям следующую пятницу.</p>
          <p>В конце недели стресс 6 завершит партию. Три отмены за сезон приведут к расколу даже при поддержке совета.</p>
        </details>
         ${q.motion ? `<h3>Требования сторон</h3>${factions(world,s,q).map(f=>
          `<p><b>${names[f.speaker]}</b> · ${f.request} <small>Участников · ${f.members.length}</small></p>`).join('')}` : ''}
        <h3>Обещали прийти</h3><div class="sk-faces">${faces(attending) || 'Пока никто'}</div>
      </div>
      <button data-menu>Все истории</button>
    </aside>
  </div>`;
}
