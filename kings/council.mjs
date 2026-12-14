import { names, chapter } from './stories.mjs';
import { roster, opinion, invitation, connection } from './social.mjs';
import { meet, remember } from './memory.mjs';
import { agenda, objection } from './agenda.mjs';

const roles = {
  host: ['Организатор', ['29','4','18'], 'Соберёт двух гостей. Часть заслуги получит заместитель.'],
  bridge: ['Посредник', ['60','24','17'], 'Согласует общий план и представит вас незнакомому гостю.'],
  courier: ['Вестник', ['4','29','57'], 'Разошлёт приглашения знакомым. Придут те, кому интересна программа.'],
  ally: ['Союзник', ['28','18','60'], 'Возьмёт на себя подготовку и выбор помощника.']
};

export function councilOptions(w,s,q) {
  if (s.phase!=='plan') return [];
  const result=[];
  if (!s.task) for (const [role,[name,ids,hint]] of Object.entries(roles)) {
    if ((role==='bridge' && s.deal) || (role==='ally' && s.keys)) continue;
    const person = ids.find(i=>![s.hero,q.rival,...s.busy].includes(i));
    if (!person) continue;
    const pool=roster.filter(i=>i!==person && !invitation(w,s,q,i).fixed && !objection(s,i));
    const toward = id=>opinion(w,s,id,person).level;
    pool.sort((i,j)=>toward(j)-toward(i));
    let recruits=[];
    if (role==='host') recruits=pool.slice(0,2);
    if (role==='courier') recruits=pool.filter(i=>connection(w,s,i,person) && invitation(w,s,q,i).a.topic>0);
    if (role==='ally') recruits=pool.slice(0,1);
    const intro = role==='bridge' && roster.find(i=>i!==s.hero && i!==person && !connection(w,s,i,s.hero) && connection(w,s,i,person));
    const confirmed=[...new Set([...s.confirmed,person,...recruits])];
    const caption = recruits.length ? ' Согласны прийти · '+recruits.map(i=>names[i]).join(', ')+'.' :
      intro ? ' Новое знакомство · '+names[intro]+'.' : '';
    if (!recruits.length && role==='courier') continue;
    result.push({ id:'role-'+role, cost:'task', label:name+' · '+names[person],hint:hint+caption,
      reply:names[person]+' берёт на себя роль «'+name+'».'+caption,
      changes:{delegate:{id:person,role,name,intro},confirmed,
        deal:s.deal || role==='bridge',keys:s.keys || role==='ally'} });
  }
  if (s.moves && !s.project && s.week+1<s.weeks) {
    const mediator=['24','60','17'].find(i=>![q.rival,...s.busy].includes(i));
    if (mediator) result.push({id:'unite',cost:'move',label:'Объединить две встречи',
      hint:'Дело на две недели. Через неделю понадобятся 1 монета, действие и готовая площадка.',
      reply:names[mediator]+' · Уговорили. На следующей неделе обе стороны присылают по человеку. Решения принимаем вместе.',
      changes:{project:{mediator,first:q.rival,due:s.week+1,status:'talk'}}});
  }
  if (s.project?.status==='talk') {
    if (s.week===s.project.due && s.moves && s.money && s.equipment) result.push({
      id:'accept',cost:'move',label:'Утвердить общий бюджет',hint:'1 монета. Представители двух компаний вместе откроют вечер.',
      reply:'Обе стороны приняли смету и сами подготовят начало.',changes:{money:s.money-1,deal:true,keys:true,
        project:{...s.project,status:'signed'}}});
    result.push({id:'abandon',cost:'free',label:'Отозвать поддержку',hint:'Переговоры закончатся. Посредник потеряет доверие.',
      reply:'Участники разошлись. Придётся заново договариваться с обеими сторонами.',changes:{project:null}});
  }
  return result;
}

export function assign(s,action) {
  if (action.id==='abandon') remember(s,s.project.mediator,s.hero,-1,'Отозвана поддержка переговоров.');
  if (action.changes?.delegate?.intro) meet(s,s.hero,action.changes.delegate.intro);
}

// У соперника есть собственное поручение. Сначала он договаривается со знакомым.
export function rivalPlan(s,w) {
  const q = chapter(s);
  const candidates = roster.filter(i=>![s.hero,q.host,q.helper,q.agent,q.rival,s.project?.mediator,...s.confirmed].includes(i));
  const priority = i=>opinion(w,s,i,q.rival).level+(connection(w,s,i,q.rival)?2:0);
  candidates.sort((a,b)=>priority(b)-priority(a));
  if (s.project?.status==='united') {
    for (const id of s.project.reps) {
      const index=candidates.indexOf(id);
      if (index>=0 && candidates.length>1) candidates.splice(index,1);
    }
  }
  // Своя воспроизводимая жеребьёвка каждую неделю среди трёх близких кандидатов.
  const pool = candidates.slice(0,3);
  const recent = s.log.at(-1)?.aide;
  const fresh = pool.length>1 ? pool.filter(i=>i!==recent) : pool;
  let hash = (s.seed + Math.imul(s.week, 0x9e3779b9)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x21f0aaad);
  hash = Math.imul(hash ^ (hash >>> 15), 0x735a2d97);
  const roll = (hash ^ (hash >>> 15)) >>> 0;
  const aide = fresh[Math.floor(roll / 2**32 * fresh.length)];
  s.busy = [aide];
  s.notice = names[q.rival]+' и '+names[aide]+' уже договорились встречать гостей вместе. Место сбора — '+q.otherPlace+'.';
  return s;
}

export function independentActions(w,s,q,report) {
  const rival = q.rival;
  const aide = s.busy[0];
  const audience = report.kind==='together' ? report.guests : report.others;
  remember(s,rival,aide,1,s.notice,[...audience,s.hero]);
  meet(s,rival,aide);
  report.initiative = s.notice;
  report.aide = aide;
  report.decisions = [];
  for (const team of [report.guests,report.others]) {
    const free=team.filter(i=>![s.hero,rival,aide,s.delegate?.id].includes(i));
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
      report.treaty='Компании выбрали общий совет. Следующий вечер они попробуют собрать сами.';
      s.project.status='united';
      s.project.reps=[s.project.first,rival];
      meet(s,s.project.first,rival);
    } else {
      report.treaty='Срок переговоров истёк. Без общего бюджета компании отозвали поддержку.';
      s.project=null;
    }
  }
}
