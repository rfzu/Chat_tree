import { election, titles } from './election.mjs';
import { candidates, names } from './stories.mjs';
import { sign } from './social.mjs';

export const movesOfRivals = offers => offers.map(o=>names[o.leader]+' · помощник — '+names[o.aide]).join(' / ');

export function voteDetails(w,s) {
  const vote=election(w,s);
  const namesOf = list => list.map(id=>names[id]).join(', ') || 'пока никого';
  const tally = scores=>candidates.map(i=>names[i]+' '+scores[i]).join(' · ');
  return `<details class="sk-votes">
    <summary>${s.end?'Результат':'Прогноз'} · ${tally(vote.totals)}</summary>
    <p>Воздержались · ${vote.abstained}. Кандидаты не голосуют. Каждый выбирает наибольшую положительную оценку. При равенстве двух лучших оценок гость воздерживается. Для победы нужно обойти обоих соперников.</p>
    ${vote.mandate ? '<p>Пока нет общей встречи или публичной поддержки. Каждый даёт вам −2. Соберите всех или попросите участника прошлой встречи поддержать кандидатуру.</p>' : ''}
    <p>Обещали поддержать · ${namesOf(s.backers)}. Обещание даёт +2 при сравнении кандидатов. Приглашение на вечер голоса не гарантирует.</p>
    ${vote.ballots.map(b=>`<div><b>${names[b.id]} · ${names[b.vote] || 'воздержание'}</b>
      <small>${tally(b.scores)}</small>Ваша оценка · симпатия ${sign(b.sympathy[s.hero])} · участие ${sign(b.track)} · правила ${sign(b.policy)} · поддержка ${sign(b.campaign)}${b.credit?' · совет +1':''}${vote.mandate?' · нет поддержки −2':''}</div>`).join('')}
  </details>`;
}

export function chronicle(s,images) {
  return `<ol class="sk-log">${s.log.map(r=>`<li><img src="${images[r.image]}" alt="">
    <div><small>Неделя ${r.week} · ${r.chapter}</small><h3>${r.title}</h3>
      <p>${r.body}</p>
      ${r.treaty ? `<b>${r.treaty}</b>` : ''}
      ${r.credit ? `<small>${r.credit}</small>` : ''}
      ${r.policy ? `<p>Решение совета · ${r.policy}</p>` : ''}
      <details><summary>Решения и последствия</summary>
        ${r.actions.map(a=>`<p>${a.label} · ${a.reply}</p>`).join('')}
        <p>${movesOfRivals(r.offers)}</p>
        <p>С вами · ${r.guests.map(id=>names[id]).join(', ')||'встреча отменена'}</p>
        ${r.news.map(m=>`<small>${m.text} ${names[m.from]} → ${names[m.to]} ${sign(m.change)}</small>`).join('')}
      </details></div></li>`).join('')}</ol>`;
}

export function finale(s,{images,world,portrait}) {
  const title=s.hero==='7'?'Главная славянка':'Главный славянин';
  const vote=election(world,s);
  const body={
    elected:'Вам вручают ключи от клуба. На первой странице нового списка четырнадцать имён. Лина убирает телефон и идёт за ещё одним стулом.',
    recognized:'В закрепе появляются три подписи под одним решением. Теперь у каждого есть право на ответ, а вести общий совет будете вы.',
    lost:vote.forPlayer===vote.against ? 'Первые места поделили поровну. Без перевеса вы не получили права вести собрания.' :
      vote.ahead.length===1 ? 'Больше всех голосов получает '+names[vote.ahead[0]]+'. Вам приходит личное приглашение. На этот раз можно просто прийти и сесть за стол.' :
      'Два соперника разделили первое место. Они договорились вести встречи по очереди.',
    split:'Трижды люди откладывали дела зря. Общие выборы отменили. На годовщину у Лины теперь три приглашения на одно и то же время.',
    stress:'Стресс достиг предела. Вы кладёте телефон в ящик. Через час в чате впервые за сезон появляется вопрос, как вы сами себя чувствуете.'
  };
  return `<main class="g-end sk-end">
    <header><img class="g-cover" src="${images[s.log.at(-1).image]}" alt="">${portrait(s.hero)}
      <small>${names[s.hero]} · ${['elected','recognized'].includes(s.end)?title:'Сезон окончен'}</small>
      <h1 tabindex="-1">${titles[s.end]}</h1><p>${body[s.end]}</p>
    </header>
    ${['elected','lost'].includes(s.end)?voteDetails(world,s):''}
    <button data-sk-restart>Сыграть снова</button> <button data-menu>Все истории</button>
    <h2>Путь за сезон</h2>${chronicle(s,images)}
  </main>`;
}
