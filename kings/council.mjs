import { path, rivalMove } from './paths.mjs';
import { chapter, names, rivals } from './stories.mjs';
import { guests, opinion, invitation, connection } from './social.mjs';
import { meet, remember } from './memory.mjs';
import { agenda, objection } from './agenda.mjs';

const roles = {
  host: ['Организатор', ['29','4','35'], 'Позовёт до двух гостей, которые к нему расположены.'],
  bridge: ['Посредник', ['60','24','17'], 'Согласует общий план и представит вас незнакомому гостю.'],
  courier: ['Вестник', ['4','29','57'], 'Разошлёт приглашения знакомым. Придут те, кому интересна программа.'],
  ally: ['Союзник', ['28','35','60'], 'Возьмёт на себя подготовку и выбор помощника.']
};

export function councilOptions(w,s,q) {
  if (s.phase!=='plan') return [];
  const result=[];
  if (!s.task) for (const [role,[name,ids,hint]] of Object.entries(roles)) {
    if ((role==='bridge' && s.deal) || (role==='ally' && s.prepared)) continue;
    const person = ids.find(i=>!s.busy.includes(i));
    if (!person) continue;
    const pool=guests.filter(i=>i!==person && !invitation(w,s,q,i).fixed && !objection(s,i));
    const toward = id=>opinion(w,s,id,person).level;
    pool.sort((i,j)=>toward(j)-toward(i));
    let recruits=[];
    if (role==='host') recruits=pool.slice(0,2);
    if (role==='courier') recruits=pool.filter(i=>connection(w,s,i,person) && invitation(w,s,q,i).a.topic>0);
    if (role==='ally') recruits=pool.slice(0,1);
    const intro = role==='bridge' && guests.find(i=>i!==s.hero && i!==person && !connection(w,s,i,s.hero) && connection(w,s,i,person));
    const confirmed=[...new Set([...s.confirmed,person,...recruits])];
    const caption = recruits.length ? ' Согласны прийти · '+recruits.map(i=>names[i]).join(', ')+'.' :
      intro ? ' Новое знакомство · '+names[intro]+'.' : '';
    if (!recruits.length && role==='courier') continue;
    result.push({ id:'role-'+role, cost:'task', label:name+' · '+names[person],hint:hint+caption,
      reply:names[person]+' берёт на себя роль «'+name+'».'+caption,
      changes:{delegate:{id:person,role,name,intro},confirmed,
        deal:s.deal || role==='bridge',prepared:s.prepared || role==='ally'} });
  }
  if (s.moves && !s.independent && !s.project && s.week+1<s.weeks) {
    const mediator=['24','60','17'].find(i=>!s.busy.includes(i));
    if (mediator) result.push({id:'unite',cost:'move',label:'Созвать совет трёх сторон',
      hint:'Переговоры займут две недели. Через неделю понадобятся 1 монета, действие и подтверждённая встреча. После этого для договора нужно выполнить личное условие героя.',
      reply:names[mediator]+' · Уговорили. На следующей неделе все трое присылают по человеку. Решения принимаем вместе.',
      changes:{project:{mediator,due:s.week+1,status:'talk'}}});
  }
  if (s.project?.status==='talk') {
    if (s.week===s.project.due && s.moves && s.money && s.setup) result.push({
      id:'accept',cost:'move',label:'Утвердить общий бюджет',hint:'1 монета. Участники всех трёх чатов подготовят общую встречу.',
      reply:'Все трое приняли смету и сами подготовят начало.',changes:{money:s.money-1,deal:true,prepared:true,
        project:{...s.project,status:'signed'}}});
    result.push({id:'abandon',cost:'free',label:'Отозвать поддержку',hint:'Переговоры закончатся. Посредник потеряет доверие.',
      reply:'Участники разошлись. Придётся заново договариваться с обоими соперниками.',changes:{project:null}});
  }
  return result;
}

export function assign(s,action) {
  if (action.id==='abandon') remember(s,s.project.mediator,s.hero,-1,'Отозвана поддержка переговоров.');
  if (action.changes?.delegate?.intro) meet(s,s.hero,action.changes.delegate.intro);
}

// Каждый кандидат занимает одного помощника. Очерёдность меняется, чтобы при
// общих знакомых первая договорённость не всегда доставалась одному и тому же.
export function rivalPlan(s,w) {
  const order = rivals(s);
  if (s.week%2===0) order.reverse();
  s.offers = [];
  s.busy = [];
  for (const leader of order) {
    const pool = guests.filter(i=>!chapter(s).helpers.includes(i) && !s.busy.includes(i) && i!==s.project?.mediator && !s.confirmed.includes(i));
    const priority = i=>opinion(w,s,i,leader).level+(connection(w,s,i,leader)?2:0);
    pool.sort((a,b)=>priority(b)-priority(a));
    const recent = s.log.at(-1)?.offers.find(o=>o.leader===leader)?.aide;
    const fresh = pool.filter(i=>i!==recent).slice(0,3);
    let hash = (s.seed + Math.imul(s.week, 0x9e3779b9) + Number(leader)) >>> 0;
    hash = Math.imul(hash ^ (hash >>> 16), 0x21f0aaad);
    hash = Math.imul(hash ^ (hash >>> 15), 0x735a2d97);
    const roll = (hash ^ (hash >>> 15)) >>> 0;
    const aide = fresh[Math.floor(roll / 2**32 * fresh.length)];
    s.busy.push(aide);
    s.offers.push({leader,aide});
  }
  return s;
}

export function independentActions(w,s,q,report) {
  report.offers = s.offers;
  for (const offer of s.offers) {
    if (offer.veto) continue;
    const {leader,aide}=offer;
    const team = report.kind==='together' ? report.guests : report.camps[leader];
    remember(s,aide,leader,1,rivalMove(offer)+'.',[...team,s.hero]);
    meet(s,leader,aide);
  }
  report.decisions = [];
  const meetings = report.kind==='together' ? [report.guests] : Object.values(report.camps);
  for (const team of meetings) {
    const free=team.filter(i=>guests.includes(i) && !s.busy.includes(i) && i!==s.delegate?.id);
    for (const id of free) {
      const other = free.filter(j=>j!==id).sort((a,b)=>opinion(w,s,id,b).level-opinion(w,s,id,a).level)[0];
      if (!other || objection(s,id) || opinion(w,s,id,other).level<0) continue;
      const goal=agenda[id][0];
      const text=names[id]+' и '+names[other]+' хотят вместе '+goal.toLowerCase()+'.';
      meet(s,id,other);
      remember(s,id,other,1,text,team,'plan');
      report.decisions.push({id,other,goal});
    }
  }
  if (s.delegate && report.kind!=='cancel') {
    const id=s.delegate.id;
    s.credit[id]=(s.credit[id] || 0)+1;
    report.credit=names[id]+' получает признание за помощь. Успешных поручений · '+s.credit[id]+'.';
  }
  if (s.project?.due===s.week) {
    if (s.project.status==='signed' && report.kind==='together') {
      report.treaty='Все трое подписали смету. '+(path(s).ready ? 'В начале следующей недели можно заключить договор.' : path(s).goal);
      s.project.status='united';
      meet(s,...rivals(s));
    } else {
      report.treaty='Срок переговоров истёк. Без общего бюджета компании отозвали поддержку.';
      s.project=null;
    }
  }
}
