import { election, titles } from './election.mjs';
import { names } from './stories.mjs';
import { sign } from './social.mjs';

export function voteDetails(w,s) {
  const vote=election(w,s);
  const namesOf = list => list.map(id=>names[id]).join(', ') || 'пока никого';
  return `<details class="sk-votes">
    <summary>${s.end?'Результат':'Если голосовать сейчас'} · ${vote.forPlayer} за вас, ${vote.against} за соперника</summary>
    <p>Соперник · ${names[vote.runner]}. Воздержались · ${vote.abstained}. Кандидаты не голосуют. При ничьей ключи остаются у соперника.</p>
    ${vote.mandate ? '<p>Нет общей встречи или публичной поддержки. Каждый даёт вам −1. Соберите обе компании или попросите участника прошлой встречи поддержать кандидатуру.</p>' : ''}
    <p>Обещали поддержать · ${namesOf(s.backers)}. Обещание даёт +2 при сравнении кандидатов. Приглашение на вечер голоса не гарантирует.</p>
    ${vote.ballots.map(b=>`<div><b>${names[b.id]} · ${b.margin>0?'за вас':b.margin<0?'за соперника':'воздержание'}</b>
      <small>Разница симпатий ${sign(b.sympathy)} · Участие ${sign(b.track)} · Правила ${sign(b.policy)} · Поддержка ${sign(b.campaign)}${b.rival?' · Опыт соперника −1':''}${vote.mandate?' · Нет поддержки −1':''}</small></div>`).join('')}
  </details>`;
}

export function chronicle(s,images) {
  return `<ol class="sk-log">${s.log.map(r=>`<li><img src="${images[r.image]}" alt="">
    <div><small>Пятница ${r.week} · ${r.chapter}</small><h3>${r.title}</h3>
      <p>${r.body}</p>
      ${r.treaty ? `<b>${r.treaty}</b>` : ''}
      ${r.credit ? `<small>${r.credit}</small>` : ''}
      ${r.policy ? `<p>Решение совета · ${r.policy}</p>` : ''}
      <details><summary>Решения и последствия</summary>
        ${r.actions.map(a=>`<p>${a.label} · ${a.reply}</p>`).join('')}
        <p>${r.initiative}</p>
        <p>С вами · ${r.guests.map(id=>names[id]).join(', ')||'встреча отменена'}</p>
        ${r.news.map(m=>`<small>${m.text} ${names[m.from]} → ${names[m.to]} ${sign(m.change)}</small>`).join('')}
      </details></div></li>`).join('')}</ol>`;
}

export function finale(s,{images,world,portrait}) {
  const title=s.hero==='2'?'Главная славянка':'Главный славянин';
  const rival=names[election(world,s).runner];
  const body={
    elected:'Вам вручают ключи и записную книжку с долгами компании. Первым в списке стоит ваш вчерашний соперник. На следующую пятницу он просит оставить за ним два места.',
    recognized:'В календаре появляется приглашение на общий вечер. Обе компании сами нашли зал, собрали деньги и выбрали ведущего. Ведущим будете вы.',
    lost:'По итогам голосования пятницу собирает '+rival+'. Вам приходит личное приглашение. На этот раз можно просто прийти и сесть за стол.',
    split:'Как минимум трижды люди освобождали пятницу зря. Теперь бар и концертный зал ведут отдельные календари. На выборы общего организатора никто не пришёл.',
    stress:'Стресс достиг предела. Вы без звука кладёте телефон в ящик. Через час в чате впервые за сезон появляется вопрос, как вы сами себя чувствуете.'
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
