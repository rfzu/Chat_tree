import { politicalOptions, result } from './election.mjs';
import { assign, councilOptions, independentActions, rivalPlan } from './council.mjs';
import { attendance, roster, socialOptions } from './social.mjs';
import { chapter, leaders, names, weeks } from './stories.mjs';
import { applyPromise, debt, heard, promiseActions, settle } from './memory.mjs';

export const scene = chapter;
export const stressLimit = 6;

function beginWeek(s,w) {
  Object.assign(s, { phase:'plan', policy:null, delegate:null, actions:[], moves:2, task:null, busy:[],
    confirmed:s.week===1 && s.hero==='5' ? ['28'] : [],
    keys:s.week===1 && s.hero==='35', equipment:false, deal:false });
  return rivalPlan(s,w);
}

export function startSeason(w,hero = '2',seed = 0) {
  if (!Object.hasOwn(leaders,hero)) throw Error('Неизвестный герой');
  return beginWeek({ hero, seed, week:1, weeks, money:3, stress:0, log:[],
    contacts:[], changes:{}, memories:[], debts:[], credit:{}, project:null, pledges:{}, backers:[] },w);
}

export function outcome(s) {
  const q = scene(s);
  const kind = !s.equipment ? 'cancel' : s.keys && s.deal ? 'together' : 'split';
  const [title,body] = q.results[kind];
  const missing = [[s.equipment,q.item],[s.keys,q.job],[s.deal,'Договор с другой компанией']]
    .filter(([ok])=>!ok).map(([,label])=>label);
  return { kind,title,body,missing };
}

export function options(s,w) {
  if (s.phase !== 'plan') return [];
  const list = promiseActions(s);
  const q = scene(s);
  const add = (id,cost,label,hint,reply,changes) => list.push({ id,cost,label,hint,reply,changes });
  if (s.moves) {
    if (!s.actions.some(a=>a.id==='sponsor')) {
      const price = s.hero==='35' || s.hero==='2' && s.week===1 ? 2 : 1;
      add('sponsor','move','Взять деньги за рекламу пива',
        'Касса +2. '+(price===2?'Против трезвого формата. ':'')+'Стресс +'+price+'.',
        'Аванс в кассе. Теперь до начала вечера нужно объяснить друзьям, откуда взялся баннер.',
        {money:s.money+2,stress:s.stress+price});
    }
    if (!s.deal) add('deal','move',q.combine,'Согласовать общий вечер. '+names[q.rival]+' приведёт гостей, если всё готово.',
      q.agreed,{deal:true});
    if (!s.equipment && s.money >= 2) add('rent','move',q.hire,'Из кассы уйдут 2 монеты. Поручение останется свободным.',
      q.paid,{money:s.money-2,equipment:true});
    if (s.week===1 && s.keys && s.hero==='2') add('recall','move','Забрать ключи у Миши',
      'Первый сеанс отменится. Вика сама откроет квартиру позднее.',
      'Миша вернул ключи. К семи теперь никто не успеет.',{keys:false});
  }
  if (!s.task) {
    if (!s.equipment) add('drive','task',q.delivery,'Бесплатно. Займёт единственное поручение.',
      q.delivered,{equipment:true});
    if (!s.keys) add('keys','task',q.prepare,s.equipment ? (s.deal ? 'Теперь обе компании успеют на встречу.' : 'Ещё нужно договориться со второй компанией.') : 'На аренду понадобятся 2 монеты.',
      q.ready,{keys:true});
  }
  list.push(...politicalOptions(w,s,q));
  const estimate = outcome(s);
  const broken = debt(s)?.due===s.week;
  const overdue = (broken ? ' Нарушение обещания, стресс +2.' : '') +
    (s.stress+(broken?2:0)>=stressLimit ? ' Предел стресса. Сезон закончится.' : '');
  add('friday','finish','Перейти к пятнице',{
    cancel:'Встреча сорвётся.', split:'Два отдельных вечера.', together:'Общий вечер.'
  }[estimate.kind]+overdue);
  return list;
}

function finishWeek(w,s) {
  const q = scene(s);
  const report = outcome(s);
  Object.assign(report,attendance(w,s,q,report.kind),{
    week:s.week, image:q.image, chapter:q.title, policy:s.policy, actions:s.actions.slice()
  });
  if (s.task==='trust') {
    const [a,b]=s.project.reps;
    report.title='Пятница без организатора';
    report.body=names[a]+' и '+names[b]+' сами выбрали площадку и собрали обе компании. За ужином вас попросили вести общий совет.';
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
  if (id==='friday') return finishWeek(w,next);
  if (action.cost==='move') next.moves--;
  if (action.cost==='task') next.task=id;
  assign(next,action);
  Object.assign(next,action.changes);
  applyPromise(next,action);
  next.actions.push({id,label:action.label,reply:action.reply});
  return next;
}

export function replay(w,hero,seed,ids) {
  return ids.reduce((s,id)=>advance(s,id,w),startSeason(w,hero,seed));
}
