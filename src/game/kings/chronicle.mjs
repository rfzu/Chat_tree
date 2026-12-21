import { path, rivalMove } from './paths.mjs';
import { election, titles } from './election.mjs';
import { candidates, leaders, names } from './stories.mjs';
import { sign } from './social.mjs';

export const movesOfRivals = offers => offers.map(rivalMove).join('. ')+'.';

export function poll(s,vote,portrait) {
  const title=s.end ? 'Голоса участников' : s.project?.status==='invited' ? 'Если бы были выборы' : 'Прогноз голосования';
  return `<div class="sk-poll"><small>${title}</small>
    <div>${candidates.map(i=>`<div class="${i===s.hero?'sk-you':''}">
      ${portrait(i)}<b>${vote.totals[i]}</b><span>${names[i]}${s.hero===i?' · вы':''}</span>
    </div>`).join('')}</div>
    <small>Воздержались · ${vote.abstained}</small></div>`;
}

export function voteDetails(s,vote) {
  const namesOf = list => list.map(id=>names[id]).join(', ') || 'пока никого';
  const tally = scores=>candidates.map(i=>names[i]+' '+scores[i]).join(' · ');
  return `<details class="sk-votes">
    <summary>Как голосует каждый участник</summary>
    <p>Воздержались · ${vote.abstained}. Кандидаты не голосуют. Каждый выбирает наибольшую положительную оценку. При равенстве двух лучших оценок гость воздерживается. Для победы нужно обойти обоих соперников.</p>
    ${vote.mandate ? '<p>Пока нет общей встречи или публичной поддержки. Каждый даёт вам −2. Соберите всех или попросите участника прошлой встречи поддержать кандидатуру.</p>' : ''}
    <p>Обещали поддержать · ${namesOf(s.backers)}. Обещание даёт +2 при сравнении кандидатов. Кто был с вами хотя бы трижды, даёт +1. Кто ни разу не пришёл, даёт −1.</p>
    ${vote.ballots.map(b=>`<div><b>${names[b.id]} · ${names[b.vote] || 'воздержание'}</b>
      <small>${tally(b.scores)}</small>Ваша оценка · симпатия ${sign(b.sympathy[s.hero])} · участие ${sign(b.track)} · правила ${sign(b.policy)} · поддержка ${sign(b.campaign)}${b.personal?' · личный путь '+sign(b.personal):''}${b.credit?' · совет +1':''}${vote.mandate?' · нет поддержки −2':''}</div>`).join('')}
  </details>`;
}

export function luckNote(luck) {
  return luck ? `<small class="sk-luck-note">✦ ${luck.title} · ${luck.effect}</small>` : '';
}

export function chronicle(s,images) {
  return `<ol class="sk-log">${s.log.map(r=>`<li><img src="${images[r.image]}" alt="">
    <div><small>Неделя ${r.week} · ${r.chapter}</small><h3>${r.title}</h3>
      <p>${r.body}</p>
      ${luckNote(r.luck)}
      ${r.actions.filter(a=>a.personal).map(a=>`<small>Ваш выбор · ${a.label}</small>`).join('')}
      ${r.treaty ? `<b>${r.treaty}</b>` : ''}
      ${r.credit ? `<small>${r.credit}</small>` : ''}
      ${r.policy ? `<p>Решение совета · ${r.policy}</p>` : ''}
      <details><summary>Решения и последствия</summary>
        ${r.luck ? `<p>${names[r.luck.speaker]} · ${r.luck.line}</p>` : ''}
        <p>${names[r.message[0]]} · ${r.message[1]}</p>
        ${r.actions.map(a=>`<p>${a.label} · ${a.reply}</p>`).join('')}
        <p>${movesOfRivals(r.offers)}</p>
        <p>С вами · ${r.guests.map(id=>names[id]).join(', ')||'встреча отменена'}</p>
        ${r.news.map(m=>`<small>${m.text} ${names[m.from]} → ${names[m.to]} ${sign(m.change)}</small>`).join('')}
      </details></div></li>`).join('')}</ol>`;
}

export function finale(s,{images,world,portrait}) {
  const title=s.hero==='7'?'Главная славянка':'Главный славянин';
  const vote=election(world,s);
  const ending=s.end==='elected' && s.independent ? 'sole' : s.end;
  const [heading,epilogue,alt]=path(s)[ending];
  const art=`images/game/schism/${leaders[s.hero].art}-${ending}.jpg`;
  const body={
    lost:vote.forPlayer===vote.against ? 'Ничья на первом месте. Победить можно только с перевесом хотя бы в один голос.' :
      vote.ahead.length===1 ? 'Больше всех голосов получает '+names[vote.ahead[0]]+'.' :
      'Два соперника разделили первое место. Они договорились вести встречи по очереди.',
    split:'Из-за трёх сорванных встреч общие выборы отменили.',
    stress:'На неделе №'+s.week+' стресс достиг предела. Вы выбываете из борьбы.'
  };
  return `<main class="g-end sk-end">
    <img class="sk-epilogue" src="${art}" width="1881" height="836" alt="${alt}">
    <header>
      <small>${names[s.hero]} · ${titles[s.end]}${['elected','recognized'].includes(s.end)?' · '+title:''}</small>
      <h1 tabindex="-1">${heading}</h1><p>${epilogue}</p>${body[s.end]?`<p>${body[s.end]}</p>`:''}
    </header>
    ${['elected','lost'].includes(s.end)?poll(s,vote,portrait)+voteDetails(s,vote):''}
    <button data-sk-restart>Сыграть снова</button> <button data-menu>Все истории</button>
    <h2>Ваш путь · ${names[s.hero]}</h2>${chronicle(s,images)}
  </main>`;
}
