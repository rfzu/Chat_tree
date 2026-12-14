import { path, personalOptions, privateMessage } from './paths.mjs';
import { politicalOptions, result } from './election.mjs';
import { assign, councilOptions, independentActions, rivalPlan } from './council.mjs';
import { attendance, roster, socialOptions } from './social.mjs';
import { chapter, leaders, weeks } from './stories.mjs';
import { applyPromise, debt, heard, promiseActions, settle } from './memory.mjs';
import { luckyBreak } from './luck.mjs';

export const scene = chapter;
export const stressLimit = 6;

function beginWeek(s,w) {
  Object.assign(s, { message:privateMessage(s), phase:'plan', policy:null, delegate:null, actions:[], moves:2, tasksLeft:1,
    confirmed:[], prepared:false, setup:false, deal:false });
  rivalPlan(s,w);
  s.luck = luckyBreak(w,s);
  return s;
}

export function startSeason(w,hero = '18',seed = 0) {
  if (typeof hero!=='string' || !Object.hasOwn(leaders,hero)) throw Error('Неизвестный герой');
  return beginWeek({ hero, seed, week:1, weeks, money:3, stress:0, log:[],
    trust:2, members:[], independent:false, contacts:[], changes:{}, memories:[], debts:[], credit:{}, project:null, pledges:{}, backers:[] },w);
}

export function outcome(s) {
  const q = scene(s);
  const kind = !s.setup ? 'cancel' : s.prepared && s.deal ? 'together' : 'split';
  const [title,body] = q.results[kind];
  const missing = [[s.setup,q.item],[s.prepared,q.job],[s.deal,'Согласие троих']]
    .filter(([ok])=>!ok).map(([,label])=>label);
  return { kind,title,body,missing };
}

export function options(s,w) {
  if (s.phase !== 'plan') return [];
  const list = promiseActions(s);
  const q = scene(s);
  const add = (id,cost,hint,changes) => {
    const [label,reply]=q[id];
    list.push({ id,cost,label,hint,reply,changes });
  };
  if (s.moves) {
    if (!s.actions.some(a=>a.id==='sponsor')) {
      const price = w.people[s.hero].traits.includes('sober') ? 2 : 1;
      list.push({id:'sponsor',cost:'move',label:'Продать рекламу пивоварне',
        hint:'Касса +2. '+(price===2?'Против трезвого формата. ':'')+'Стресс +'+price+'.',
        reply:'Деньги пришли. Вика, Миша и СВД просят убрать рекламу из приглашения.',
        changes:{money:s.money+2,stress:s.stress+price}});
    }
    if (!s.deal) add('deal','move','Получить согласие обоих соперников.',{deal:true});
    if (!s.setup && s.money >= 2) add('pay','move',q.item+' · 2 монеты. Без поручения.',
      {money:s.money-2,setup:true});
  }
  if (s.tasksLeft) {
    if (!s.setup) add('errand','task',q.item+' · Бесплатно. Встреча для своих состоится.',{setup:true});
    const hint = s.setup ? (s.deal ? 'Все три стороны соберутся вместе.' : 'Нужно ещё согласие троих.') :
      s.tasksLeft>1 ? 'Второе поручение можно потратить на «'+q.item+'».' : 'Для встречи понадобятся 2 монеты.';
    if (!s.prepared) add('prepare','task',q.job+' · '+hint,{prepared:true});
  }
  list.push(...personalOptions(w,s),...politicalOptions(w,s,q));
  const estimate = outcome(s);
  const broken = debt(s)?.due===s.week;
  const split = estimate.kind==='cancel' && s.log.filter(e=>e.kind==='cancel').length===2;
  const overdue = (split ? ' Третья отмена приведёт к расколу.' : '') + (broken ? ' Нарушение обещания, стресс +2.' : '') +
    (s.stress+(broken?2:0)>=stressLimit ? ' Предел стресса. Сезон закончится.' : '');
  list.push({id:'resolve',cost:'finish',label:s.week===weeks?'Подвести итоги раскола':'Завершить неделю',hint:{
    cancel:'Встреча сорвётся.', split:'Каждая сторона соберётся отдельно.', together:'Общая встреча.'
  }[estimate.kind]+overdue});
  return list;
}

function finishWeek(w,s) {
  const q = scene(s);
  const report = outcome(s);
  Object.assign(report,attendance(w,s,q,report.kind),{
    message:s.message, luck:s.luck, week:s.week, image:q.image, chapter:q.title, policy:s.policy, actions:s.actions.slice()
  });
  if (s.actions.some(a=>a.id==='trust')) {
    report.treaty=path(s).reply;
  }
  settle(s,report);
  independentActions(w,s,q,report);
  const visible = heard(s,s.hero).filter(m=>m.week===s.week);
  const lead = visible.find(m=>m.kind==='plan');
  report.news = [...new Set([lead,...visible].filter(Boolean))].slice(0,3);
  s.log.push(report);
  s.end = result(w,s,stressLimit);
  s.phase = s.end ? 'end' : 'report';
  return s;
}

// Все изменения хода проходят через список доступных решений.
export function advance(s,id,w) {
  if (id==='next' && s.phase==='report') {
    return beginWeek({...structuredClone(s), week:s.week+1, money:s.money+1},w);
  }
  const guest = id.split(':')[1];
  const choices = guest && roster.includes(guest) && s.phase==='plan' ?
    socialOptions(w,s,scene(s),guest) : [...options(s,w),...councilOptions(w,s,scene(s))];
  const action = choices.find(a=>a.id===id);
  if (!action) throw Error('Это решение сейчас недоступно');
  const next = structuredClone(s);
  if (id==='resolve') return finishWeek(w,next);
  if (action.cost==='move') next.moves--;
  if (action.cost==='task') next.tasksLeft--;
  assign(next,action);
  Object.assign(next,action.changes);
  applyPromise(next,action);
  next.actions.push({id,label:action.label,reply:action.reply,personal:!!action.personal});
  return next;
}

export function replay(w,hero,seed,ids) {
  return ids.reduce((s,id)=>advance(s,id,w),startSeason(w,hero,seed));
}
