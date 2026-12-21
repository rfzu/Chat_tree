import { path } from './paths.mjs';
import { election, factions } from './election.mjs';
import { poll, voteDetails, chronicle, finale, movesOfRivals, luckNote } from './chronicle.mjs';
import { agenda } from './agenda.mjs';
import { councilOptions } from './council.mjs';
import { debt, heard } from './memory.mjs';
import { guests, invitation, socialOptions } from './social.mjs';
import { campaign, candidates, names, leaders, rivals } from './stories.mjs';
import { options, scene } from './season.mjs';

function icon(portrait,id) {
  return portrait(id) || `<span class="g-face sk-initials" aria-hidden="true">${names[id].split(' ').map(word=>word[0]).slice(0,2).join('')}</span>`;
}

export function selectHero() {
  return `<main class="g-menu"><h1 tabindex="-1">${campaign}</h1>
    <p>За шесть недель обойдите обоих соперников на выборах или возглавьте общий совет.</p>
    <div class="sk-leaders">${candidates.map(id=>{
      const leader=leaders[id];
      return `<button data-sk-hero="${id}">
        <img alt="" src="images/game/schism/${leader.art}-start.jpg" width="1254" height="1254">
        <strong>${leader.name}</strong><small>${leader.role}</small>
        <span>${leader.intro}</span><b>Начать историю →</b></button>`;
    }).join('')}</div>
    <button data-menu>Все истории</button></main>`;
}

function guestList(w,s,q,portrait,choice,vote) {
  return `<p>Каждый гость может выбрать одну из трёх сторон. Раскройте карточку, чтобы договориться лично.</p>
    ${vote.ballots.map(({id,vote:pick})=>{
      const g = invitation(w,s,q,id);
      const buttons = socialOptions(w,s,q,id);
      const memory = heard(s,id).filter(m=>m.witnesses.includes(s.hero)).at(-1);
      return `<details class="sk-guest"><summary>${portrait(id)}<span>${names[id]}<small>${g.reason}</small><small>Голос · ${names[pick] || 'воздержание'}${buttons.some(a=>a.id==='support:'+id)?' · можно просить о поддержке':''}</small></span></summary>
        <p>${g.known ? 'Знакомы лично' : g.past ? 'Были на общей встрече' : 'Можно представиться'} · ${g.info}</p>
        <small>${agenda[id][0]} · ${agenda[id][1]}</small>
        ${memory ? `<small>Помнит · ${memory.text}</small>` : ''}${buttons.map(choice).join('')}</details>`;
    }).join('')}`;
}

export function renderSeason(s, { images:events, portrait, escape, panel, world }) {
  const images={...events,opening:'images/game/schism/opening.jpg'};
  const face = id => icon(portrait,id);
  const faces = ids => ids.map(id => `<span>${face(id)}${names[id]}</span>`).join('');
  if (s.end) return finale(s,{images,world,portrait:face});
  const vote=election(world,s);
  const forecast=poll(s,vote,face);
  if (s.phase === 'report') {
    const report = s.log.at(-1);
    return `<main class="g-end sk-end">
      ${report.image==='opening' ? `<img class="sk-epilogue" src="${images.opening}" width="2098" height="749" alt="">` : ''}
      <header>${report.image==='opening' ? '' : `<img class="g-cover" src="${images[report.image]}" alt="">`}
        <small>${campaign} · Неделя ${s.week}</small><h1 tabindex="-1">${report.title}</h1>
        <p>${report.body}</p>
        ${luckNote(report.luck)}
        ${report.missing.length ? `<small>Не хватило · ${report.missing.join(' · ')}</small>` : ''}
        ${report.credit ? `<small>${report.credit}</small>` : ''}
        ${report.treaty ? `<p>${report.treaty}</p>` : ''}
        ${forecast}
        ${report.news.map(m=>`<p>${m.text}</p>`).join('')}
        ${report.guests.length ? `<h3>С вами</h3><div class="sk-faces">${faces(report.guests)}</div>` : ''}
        ${report.others.length ? rivals(s).map(i=>`<h3>${leaders[i].camp}</h3><div class="sk-faces">${faces(report.camps[i])}</div>`).join('') : ''}
        ${report.away.length ? `<small>Без встречи · ${report.away.map(id=>names[id]).join(', ')}</small>` : ''}
      </header><button data-sk="next">Следующая неделя · +1 монета</button> <button data-menu>Все истории</button>
    </main>`;
  }
  const q = scene(s);
  const actions = options(s,world);
  const goal = s.setup ? (s.prepared && s.deal ? 'Встреча всех трёх сторон готова.' : 'Сбор для своих готов. Соберите все три отметки для общей встречи.') :
    'Сначала обеспечьте условие «'+q.item+'». Для общей встречи нужны все три отметки.';
  const track=path(s);
  const checks = [[s.setup,q.item],[s.prepared,q.job],[s.deal,'Согласие троих']];
  const attending = guests.filter(id=>{
    const g=invitation(world,s,q,id);
    return g.fixed && g.side===s.hero;
  });
  const assessment = checks.map(([ok,label])=>`<div class="${ok?'yes':''}">${ok?'✓':'○'} ${label}</div>`).join('');
  const choice = a => `<button data-sk="${a.id}"><span>${a.label}</span>
    <small>${a.cost === 'move' ? '1 действие' : a.cost === 'task' ? 'Поручение' : a.cost === 'free' ? 'Бесплатно' : a.cost === 'mandate' ? 'Вся неделя' : 'Итог'} · ${a.hint}</small></button>`;
  return `<div class="g-board sk">
    <main>
      <div class="g-scene${q.image==='opening'?' sk-opening':''}">
        <span>${campaign} · Неделя ${s.week} из ${s.weeks}</span>
        <img src="${images[q.image]}" alt="${q.image==='opening'?'Воеслав и Лина спорят с Игорем и Налари у свободного стула.':''}">
      </div>
      <div class="g-story">
        <h1 tabindex="-1">${q.title}</h1>
        <nav class="sk-tabs"><button data-sk-panel="plan" aria-pressed="${panel==='plan'}">Событие</button>
          <button data-sk-panel="guests" aria-pressed="${panel==='guests'}">Гости · ${guests.length}</button>
          <button data-sk-panel="council" aria-pressed="${panel==='council'}">Совет</button>
          <button data-sk-panel="log" aria-pressed="${panel==='log'}">Выборы</button></nav>
        ${s.project?.status==='united' ? `<p class="sk-debt">Бюджет принят. ${track.ready ? 'В начале любой недели до первого хода выберите «'+track.concede+'» в разделе «Событие».' : track.goal}</p>` : ''}
        ${s.project?.status==='invited' ? '<small>Общий совет поддержал вас. Избегайте срывов до конца сезона.</small>' : ''}
        ${s.project?.status==='talk' ? `<p class="sk-debt">Совет трёх · ${names[s.project.mediator]} ждёт до конца недели №${s.project.due}. ${s.week===s.project.due ? 'Выполните условие «'+q.item+'», затем в совете утвердите бюджет за 1 монету и 1 действие.' : 'На следующей неделе понадобится 1 монета и 1 действие.'}</p>` : ''}
        ${panel === 'log' ? `${forecast}${voteDetails(s,vote)}${s.log.length ? chronicle(s,images) : '<p>Здесь появятся итоги встреч.</p>'}` :
          panel === 'guests' ? guestList(world,s,q,face,choice,vote) :
          panel === 'council' ? `<p>В совет можно назначить одного помощника на неделю. После двух успешных поручений он даст вам +1 на выборах.</p>
            <p class="sk-reply">${movesOfRivals(s.offers)}</p>
            ${councilOptions(world,s,q).map(choice).join('') || '<p>Все задачи на эту неделю распределены.</p>'}` :
          eventPanel(s,q,{actions,choice,track,face,goal,assessment,escape})}
      </div>
    </main>
    <aside><div class="g-player">${face(s.hero)}<div><h2>${names[s.hero]}</h2><i>${q.place} · ${s.log.filter(e=>e.kind==="cancel").length} из 3 отмен</i></div></div>
      <div class="sk-stats">${[['Действия',s.moves],['Поручения',s.tasksLeft],['Касса',s.money],['Стресс',s.stress+'/6']].map(([k,v])=>`<span>${k}<b>${v}</b></span>`).join('')}</div>
      <div class="sk-side"><h3>Условия встречи</h3><p>${goal}</p>
        <div class="sk-check">${assessment}</div>
        <p>${movesOfRivals(s.offers)}</p>
        ${panel!=='log' ? `<div class="sk-desktop">${forecast}</div>` : ''}
        ${s.delegate ? `<small>${s.delegate.name} · ${names[s.delegate.id]}</small>` : ''}
        <details><summary>Как победить</summary>
          <p>Обойдите обоих соперников по голосам. Прогноз — в разделе «Выборы». Без общей встречи или публичной поддержки каждый голосующий даёт вам −2. После удачной встречи попросите гостя поддержать вас.</p>
          ${s.independent ? '<p>Вы отказались от общего совета.</p>' : '<p>Для союза начните переговоры в совете до конца четвёртой недели. Утвердите бюджет, выполните личное условие и посвятите неделю договору.</p>'}
          <p>В конце недели стресс 6 завершит партию. Три отмены за сезон приведут к расколу даже при поддержке совета.</p>
          <p>Один раз за партию кто-то из знакомых поможет вам бесплатно. Помощь сработает в начале недели.</p>
        </details>
         ${q.motion ? `<h3>Требования сторон</h3>${factions(world,s,q).map(f=>
          `<p><b>${names[f.speaker]}</b> · ${f.request} <small>Участников · ${f.members.length}</small></p>`).join('')}` : ''}
        <h3>Обещали прийти</h3><div class="sk-faces">${faces(attending) || 'Пока никто'}</div>
      </div>
      <button data-menu>Все истории</button>
    </aside>
  </div>`;
}

function eventPanel(s,q,{actions,choice,track,face,goal,assessment,escape}) {
  const [sender,message]=s.message;
  const personal=actions.filter(a=>a.personal);
  const preparation=actions.filter(a=>!a.personal && !a.id.startsWith('motion') && !['trust','resolve'].includes(a.id));
  const order=['keep','delay','repair','errand','pay','prepare','deal','sponsor'];
  preparation.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
  const advice=s.independent ? track.advantage+' Договор больше недоступен.' :
    s.project?.status==='invited' ? 'Вы возглавите совет, если доведёте сезон до конца.' :
    track.goal+(s.hero==='7' && !s.money && !track.ready ? ' Нужна монета на гостевой билет.' : '');
  const luck = s.luck;
  const story=`<p>${q.text}</p>${luck ? `<div class="sk-luck">${face(luck.speaker)}
      <div><strong>✦ ${luck.title}</strong>${luck.line}<small>${luck.effect}</small></div>
    </div>` : ''}`;
  const thread=`<ol class="g-chat">${q.chat.map(([id,line])=>
    `<li><b>${names[id]}</b>${line}</li>`).join('')}</ol>
    <div class="sk-message">${face(sender)}<div><small>${names[sender]} · Личное сообщение</small>${message}</div></div>`;
  const last=s.actions.at(-1);
  const confirm=actions.find(a=>a.id==='trust');
  return `${last ? `<details class="sk-thread"><summary>Что случилось · Переписка</summary>${story}${thread}</details>` :
    `${story}<button data-sk-jump>К решениям ↓</button>${thread}`}
    <div class="sk-decisions" tabindex="-1">
      <div class="sk-compact"><small>${goal}</small><div class="sk-check">${assessment}</div></div>
      ${debt(s) ? `<p class="sk-debt">Обещание помочь с переездом · ${names[debt(s).to]} · неделя ${debt(s).due}</p>` : ''}
      ${last ? `<p class="sk-reply" role="status">${escape(last.reply)}</p>` : ''}
      <small class="sk-remaining">Действий · ${s.moves}　 Поручений · ${s.tasksLeft}　 Касса · ${s.money}</small>
      ${confirm ? choice(confirm) : ''}
      ${personal.length || !last ? `<div class="sk-path">
        <h3>${track.resource} · ${track.count}${track.ready?' ✓':' из '+track.needed}</h3>
        ${s.members.length ? `<small>${s.members.map(id=>names[id]).join(' · ')}</small>` : ''}
        <p>${advice}</p>${personal.map(choice).join('')}
      </div>` : `<small>${track.resource} · ${track.count} ${track.ready?'✓':''}</small>`}
      ${preparation.length ? '<h3>Подготовка встречи</h3>'+preparation.map(choice).join('') : ''}
      ${q.motion && !s.policy && s.moves ? `<h3>${q.motion[0]}</h3><small>Можно оставить прежние договорённости в силе и пропустить этот вопрос.</small>${actions.filter(a=>a.id.startsWith('motion')).map(choice).join('')}` : ''}
      ${choice(actions.at(-1))}
    </div>`;
}
