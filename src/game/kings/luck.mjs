import { election } from './election.mjs';
import { forgivePromise } from './memory.mjs';
import { pick } from './random.mjs';
import { guests, invitation } from './social.mjs';
import { chapter, names, rivals } from './stories.mjs';

function potentialBackers(w,s) {
  if (s.project?.status==='invited') return [];
  const met = new Set(s.log.filter(r=>r.kind==='together').flatMap(r=>r.guests));
  if (!met.size) return [];
  const {ballots} = election(w,s);
  const friends = ballots.filter(b=>met.has(b.id) && b.sympathy[s.hero]>0 && !b.campaign && !s.busy.includes(b.id));
  // В первую очередь выбираем тех, чьё решение может измениться от бонуса.
  const undecided = friends.filter(b=>b.vote!==s.hero &&
    b.scores[s.hero]+2>Math.max(0,...rivals(s).map(i=>b.scores[i])));
  return (undecided.length ? undecided : friends).map(b=>b.id);
}

// Разыгрываем один раз при открытии недели, когда известны поручения соперников.
// При накопленном стрессе помогаем сразу, до возможного досрочного финала.
export function luckyBreak(w,s) {
  if (s.log.some(r=>r.luck)) return null;
  const week = pick(s.seed+1,[2,3,4]);
  if (s.week<week && !s.stress) return null;

  const q = chapter(s);
  const available = guests.filter(id=>{
    const g = invitation(w,s,q,id);
    return id!=='29' && !g.fixed && g.side!==s.hero;
  });
  const broken = s.debts.find(d=>d.status==='broken');
  const backers = potentialBackers(w,s);
  const events = ['money','task'];
  if (available.length>=2) events.push('guests');
  if (broken) events.push('peace');
  if (backers.length) events.push('support');

  const id = pick(s.seed+2,events);
  switch (id) {
    case 'money':
      s.money+=2;
      return {id,speaker:'4',title:'ТЕХ сегодня при деньгах',
        line:'Мне тут долг вернули, я уже и забыл про него. Закинул вам в общак, проверь.',
        effect:'Касса +2 монеты.'};
    case 'task':
      s.tasksLeft++;
      return {id,speaker:'5',title:'Король готов вписался',
        line:'Я сегодня свободен. Скидывай, что там ещё надо сделать, я возьму на себя.',
        effect:'+1 поручение на эту неделю. Совету можно дать одно из двух.'};
    case 'guests': {
      const first = pick(s.seed+3,available);
      const second = pick(s.seed+4,available.filter(i=>i!==first));
      s.confirmed.push(first,second);
      return {id,speaker:'29',title:'Лина всем рассказала',guests:[first,second],
        line:'я тут в баре рассказала, что ты опять всех собираешь. двое уже спросили, куда ехать. я им скинула адрес',
        effect:'Участие подтвердили ещё двое — '+names[first]+' и '+names[second]+'.'};
    }
    case 'peace':
      forgivePromise(s,broken);
      return {id,speaker:'24',title:'Ешка разрулила конфликт',
        line:'Слушай, мы тут про тот переезд поговорили. На тебя больше не злятся. Выдохни уже.',
        effect:names[broken.to]+' · Отношение +3, стресс −2. Обиду за переезд забыли.'};
    case 'support': {
      const speaker = pick(s.seed+3,backers);
      s.backers.push(speaker);
      return {id,speaker,title:'Внезапная поддержка',
        line:'Слушай, до той встречи мне казалось, что мы уже никогда все вместе не соберёмся. Если ты идёшь на выборы, я за тебя.',
        effect:names[speaker]+' · +2 к вашей оценке на выборах.'};
    }
  }
}
