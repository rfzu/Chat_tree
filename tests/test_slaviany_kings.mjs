import { readFileSync } from 'node:fs';
import { createRelations } from '../src/relations/relations.mjs';
import { createWorld, preference, invitation, connection, guests } from '../src/game/kings/social.mjs';
import { candidates, leaders, rivals } from '../src/game/kings/stories.mjs';
import { renderSeason } from '../src/game/kings/view.mjs';
import { election, result } from '../src/game/kings/election.mjs';
import { heard } from '../src/game/kings/memory.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, replay, startSeason, scene, options } from '../src/game/kings/season.mjs';

const data = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const w = createWorld(data, createRelations(data).relation);
const run = (...ids) => replay(w, '18', 17, ids);

test('Одинаковый старт, три исхода встречи', () => {
  for (const [result, ids] of [
    ['cancel', ['prepare', 'deal']], ['split', ['errand']], ['together', ['prepare', 'pay', 'deal']]
  ]) {
    const s = run(...ids, 'resolve');
    assert.equal(s.log[0].kind, result);
    assert.deepEqual(run(...ids, 'resolve'), s);
    assert.throws(() => advance(s, 'resolve',w));
  }
});

test('Одно поручение, ограниченные ресурсы и запрет повторного решения', () => {
  const s = startSeason(w);
  const after = advance(s, 'prepare',w);
  assert.equal(s.prepared, false);
  assert.throws(() => advance(after, 'errand',w));
  assert.throws(()=>run('prepare','prepare'));
  assert.equal(run('prepare','pay','deal').money, 1);
  assert.throws(() => run('prepare','pay','deal','sponsor'));
  assert.throws(() => run('pay','pay'));
});

test('Одинаковые симпатии Джизы, разные программы и занятость', () => {
  const s = run();
  const score = (id,topic) => preference(w,s,'28',id,topic).score;
  assert.equal(score('5'),score('35'));
  assert.ok(score('5','kozlobar') > score('35','hiker'));
  assert.ok(score('5','goth') < score('35','metal'));
  assert.equal(invitation(w,s,scene(s),s.busy[0]).side,s.offers[0].leader);
  assert.equal(preference(w,s,'5','63').known,true);
  assert.equal(preference(w,s,'63','28').known,false);
  assert.equal(preference(w,s,'35','24').level,0);
  assert.equal(preference(w,s,'35','24').known,true);
});

test('Можно представиться незнакомцу и поручиться, организатор соперника занят', () => {
  const id = '63';
  assert.equal(connection(w,run(),'18',id),false);
  assert.ok(connection(w,run('meet:63'),'18',id));
  const result = run('vouch:63','errand','resolve').log[0];
  assert.ok(result.guests.includes(id));
  assert.ok(!result.others.includes(id));
  assert.throws(()=>run('invite:59'));
  for (const hero of candidates) {
    const ids = ['prepare','pay','deal'];
    const report = replay(w,hero,0,[...ids,'resolve']).log[0];
    assert.equal(report.kind,'together');
    assert.equal(new Set([...report.guests,...report.others,...report.away]).size,14);
  }
});

test('Кто помнит переезд, что меняется после срыва и когда услуга исчерпана', () => {
  const beginning = ['promise:17','errand','resolve','next'];
  const kept = run(...beginning,'keep');
  const missed = run(...beginning,'resolve');
  assert.equal(kept.debts[0].status,'kept');
  assert.equal(missed.debts[0].status,'broken');
  assert.equal(kept.changes['17>18']-missed.changes['17>18'],5);
  assert.ok(heard(kept,'17').some(m=>m.text.includes('переезд')));
  assert.ok(!heard(kept,'63').some(m=>m.text.includes('переезд')));
  const paid = advance(kept,'favor:17',w);
  assert.equal(paid.moves,kept.moves);
  assert.equal(paid.debts[0].status,'returned');
  assert.throws(()=>advance(paid,'favor:17',w));
  assert.deepEqual(run().debts,[]);
  assert.ok(kept.memories.some(m=>m.from!=='18' && m.to!=='18'));
});

test('Противоречие характеру стоит дороже', () => {
  const accept = hero=>replay(w,hero,3,['sponsor']);
  assert.ok(accept('7').stress>accept('59').stress);
  assert.equal(accept('18').money,5);
});

test('Соперник и гости действуют даже в отсутствие игрока', () => {
  const report = run('resolve').log[0];
  assert.deepEqual(report.offers.map(o=>o.leader),rivals(run()));
  assert.ok(report.others.length>=2);
  assert.ok(report.decisions.some(d=>guests.includes(d.id) && guests.includes(d.other)));
  assert.deepEqual(run('resolve','next','resolve'),run('resolve','next','resolve'));
  assert.throws(()=>run('invite:'+run().busy[0]));
});

test('Одно место в совете, поручения и договор с возможностью выхода', () => {
  for (const role of ['host','ally','bridge','courier']) {
    const play = (...ids)=>replay(w,'7',17,ids);
    const s = play('role-'+role);
    assert.ok(s.confirmed.includes(s.delegate.id));
    assert.throws(()=>advance(s,'errand',w));
    const report = play('role-'+role,'pay','resolve');
    assert.equal(report.credit[s.delegate.id],1);
  }
  const talks=['unite','errand','resolve','next'];
  assert.equal(run(...talks,'errand','accept','resolve').project.status,'united');
  assert.equal(run(...talks,'abandon').project,null);
  assert.equal(run(...talks,'resolve').project,null);
  assert.throws(()=>run(...talks,'accept'));
});

const season = (...weeks) => weeks.flatMap((week,i)=>[...(i ? ['next'] : []),...week,'resolve']);
const errand = ['errand'];

test('Одна удача за сезон, включая досрочное поражение на второй неделе', () => {
  const schedule = new Set();
  for (const hero of candidates) {
    for (const seed of [0,1,2]) {
      const s = replay(w,hero,seed,season(...Array(6).fill(errand)));
      const events = s.log.filter(r=>r.luck);
      assert.equal(events.length,1);
      schedule.add(events[0].week);
      assert.equal(s.luck,null);
    }
  }
  assert.deepEqual(schedule,new Set([2,3,4]));
  const ad = ['sponsor','vouch:17','errand'];
  const early = replay(w,'7',2,season(ad,ad));
  assert.equal(early.end,'stress');
  assert.equal(early.week,2);
  assert.deepEqual(early.log.map(r=>!!r.luck),[false,true]);
});

test('ТЕХ пополняет кассу сверх недельного дохода, не тратя ход и не мешая договору', () => {
  const ids = season(['unite','errand'],['errand','accept']);
  const before = replay(w,'18',0,ids);
  const s = advance(before,'next',w);
  assert.equal(s.luck.id,'money');
  assert.equal(s.money,before.money+1+2);
  assert.equal(s.moves,2);
  assert.deepEqual(s.actions,[]);
  assert.deepEqual(s,advance(before,'next',w));
  const signed = advance(s,'trust',w);
  assert.equal(signed.tasksLeft,0);
  assert.equal(signed.project.status,'invited');
  assert.equal(advance(advance(signed,'resolve',w),'next',w).money,s.money+1);
});

test('Король готов даёт второе поручение на неделю, место в совете остаётся одно', () => {
  const ids = [...season(errand,errand,errand),'next'];
  const s = replay(w,'18',2,ids);
  assert.equal(s.luck.id,'task');
  assert.equal(s.tasksLeft,2);
  const prepared = advance(s,'prepare',w);
  const both = advance(prepared,'errand',w);
  assert.equal(both.tasksLeft,0);
  assert.equal(both.moves,2);
  assert.throws(()=>advance(both,'role-host',w));
  const report = advance(advance(both,'deal',w),'resolve',w);
  assert.equal(report.log.at(-1).kind,'together');
  assert.equal(advance(report,'next',w).tasksLeft,1);
  const council = advance(s,'role-ally',w);
  assert.throws(()=>advance(council,'role-host',w));
  assert.equal(advance(council,'errand',w).tasksLeft,0);
  assert.equal(advance(advance(s,'errand',w),'role-ally',w).tasksLeft,0);
});

test('Лина приводит двух новых гостей, отмена не создаёт лишних обид', () => {
  const s = replay(w,'18',1,['errand','resolve','next']);
  assert.equal(s.luck.id,'guests');
  assert.equal(new Set(s.confirmed).size,2);
  const held = advance(advance(s,'errand',w),'resolve',w);
  const canceled = advance(s,'resolve',w);
  for (const id of s.luck.guests) {
    const g = invitation(w,{...s,confirmed:[]},scene(s),id);
    assert.ok(!g.fixed && g.side!==s.hero);
    assert.ok(held.log.at(-1).guests.includes(id));
    assert.equal(canceled.changes[id+'>18'],s.changes[id+'>18']);
  }
});

test('Ешка снимает только штраф за сорванный переезд, без ответной услуги', () => {
  const before = replay(w,'18',4,season(['promise:17','errand'],errand));
  assert.equal(before.debts[0].status,'broken');
  const s = advance(before,'next',w);
  assert.equal(s.luck.id,'peace');
  assert.equal(s.stress,before.stress-2);
  assert.equal(s.changes['17>18'],before.changes['17>18']+3);
  assert.equal(s.debts[0].status,'forgiven');
  assert.throws(()=>advance(s,'repair',w));
  assert.throws(()=>advance(s,'favor:17',w));
});

test('После общей встречи симпатизирующий гость может сам поддержать кандидата', () => {
  const s = replay(w,'18',1,['pay','prepare','deal','resolve','next']);
  assert.equal(s.luck.id,'support');
  const id = s.luck.speaker;
  assert.deepEqual(s.backers,[id]);
  assert.ok(s.log[0].guests.includes(id) && !s.busy.includes(id));
  const ballot = election(w,s).ballots.find(b=>b.id===id);
  assert.ok(ballot.sympathy[s.hero]>0);
  assert.equal(ballot.campaign,2);
  assert.equal(s.moves,2);
  assert.throws(()=>advance(s,'support:'+id,w));
});

const personalMoves = {18:[[],[]],59:[['petition'],['petition']],7:[['recruit-63'],['recruit-4']]};
const joint = id => [['unite','errand',...personalMoves[id][0]],['errand','accept',...personalMoves[id][1]],['trust'],errand,errand,errand];
const endorsements = {18:[4,5,24,28,29,57],59:[4,5,28,29,35,57],7:[2,4,17,24,28,29]};

function campaignFor(id) {
  const votes=endorsements[id].map(i=>'support:'+i);
  return [['pay','prepare','deal'],['errand',...votes.slice(0,2)],
    ...votes.slice(2).map((a,i)=>['errand',a,i===3 || (id==='18' && i===2) ? 'motion-2':'motion-1'])];
}

test('Выборы, самостоятельный общий совет и поражение для каждого героя', () => {
  const snapshot = JSON.stringify(data);
  for (const id of candidates) {
    const play = weeks=>replay(w,id,17,season(...weeks));
    const ballot=campaignFor(id);
    const win = play(ballot);
    assert.equal(win.end,'elected');
    assert.equal(play(joint(id)).end,'recognized');
    const lose = play([[],[],errand,errand,errand,errand]);
    assert.equal(lose.end,'lost');
    assert.equal(win.log.length,6);
    assert.ok(win.log.every(q=>q.news.length<=3));
    assert.deepEqual(win,play(ballot));
    assert.throws(()=>advance(win,'next',w));
  }
  assert.equal(JSON.stringify(data),snapshot);
});

test('При ничьей нет победы, стресс и раскол имеют приоритет', () => {
  const tie = run(...season(['pay','prepare','deal'],errand,...Array(4).fill(['errand','motion-1'])));
  assert.equal(election(w,tie).forPlayer,election(w,tie).against);
  assert.equal(tie.end,'lost');
  const split = run(...season(...joint('18').slice(0,3),[],[],[]));
  assert.equal(split.end,'split');
  assert.equal(result(w,{...split,stress:6},6),'stress');
  const ad = ['sponsor','errand'];
  const crash = replay(w,'7',17,season(ad,ad,ad));
  assert.equal(crash.end,'stress');
  assert.equal(crash.week,3);
  assert.throws(()=>advance(crash,'next',w));
});

test('Долг можно отложить только раз, возмещение обиды стоит денег', () => {
  const delayed = [...season(['promise:17','errand'],['delay','errand']),'next'];
  assert.throws(()=>run(...delayed,'delay'));
  const missed = [...delayed,'errand','resolve','next'];
  const before = run(...missed);
  const repaired = advance(before,'repair',w);
  assert.equal(repaired.debts[0].status,'repaired');
  assert.equal(repaired.money,before.money-1);
  assert.throws(()=>advance(repaired,'repair',w));
});

test('Публичная договорённость двух гостей даёт двойное приглашение', () => {
  const prior = replay(w,'7',17,['pay','prepare','deal','resolve','next']);
  const next = advance(prior,'pair:17',w);
  assert.ok(next.confirmed.includes('35') && next.confirmed.includes('17'));
  assert.equal(next.moves,1);
  assert.throws(()=>advance(next,'pair:17',w));
  assert.throws(()=>advance({...prior, log:[]},'pair:17',w));
});

test('Открытая поддержка и явка различаются. Основа не даёт преимуществ в программе', () => {
  const meeting=run('prepare','pay','deal','resolve','next');
  const id = meeting.log[0].guests.find(i=>guests.includes(i) && w.relation(i,'18').level>=1);
  const supported = advance(meeting,'support:'+id,w);
  assert.deepEqual(supported.confirmed,meeting.confirmed);
  assert.ok(supported.backers.includes(id));
  assert.throws(()=>advance(supported,'support:'+id,w));
  for (const hero of candidates) {
    const passive = replay(w,hero,17,season(...Array(6).fill(errand)));
    assert.equal(passive.end,'lost');
    for (let week=1;week<=6;week++) {
      const q=scene({...passive,week});
      assert.ok(![...(q.motion||[])].includes('slav-core'));
    }
  }
});


test('У помощников соперника меняется расписание, повтор партии его сохраняет', () => {
  const pattern = seed=>replay(w,'18',seed,season(...Array(6).fill(errand))).log.map(r=>r.offers.find(o=>o.leader==='7').aide);
  const variants = new Set();
  for (let seed=0;seed<12;seed++) {
    const aides=pattern(seed);
    assert.ok(aides.every((a,i)=>a && a!==aides[i-1]));
    variants.add(aides.join(','));
  }
  assert.ok(variants.size>3);
  assert.deepEqual(pattern(1),pattern(1));
});

test('Оба соперника ведут отдельные сборы, в урне ровно 11 бюллетеней', () => {
  for (const hero of candidates) {
    const s = replay(w,hero,9,season(...Array(6).fill(errand)));
    for (const report of s.log) {
      assert.deepEqual(new Set(report.offers.map(o=>o.leader)),new Set(rivals(s)));
      assert.equal(new Set(report.offers.map(o=>o.aide)).size,2);
      for (const {leader,aide} of report.offers) {
        assert.ok(!scene({...s,week:report.week}).helpers.includes(aide));
        assert.ok(report.camps[leader].includes(aide));
        assert.ok(!report.guests.includes(aide));
      }
    }
    const {totals,abstained,ballots}=election(w,s);
    assert.deepEqual(ballots.map(b=>b.id),guests);
    assert.equal(Object.values(totals).reduce((a,b)=>a+b)+abstained,11);
    for(const id of candidates) assert.throws(()=>replay(w,hero,9,['vouch:'+id]));
  }
  for(const id of ['2','35','5']) assert.throws(()=>startSeason(w,id));
});

test('Вето освобождает помощника, но без доверия совет не отдаст ключи', () => {
  const opening=run();
  const {leader,aide}=opening.offers[0];
  const veto='veto-'+leader;
  const s=run(veto);
  assert.ok(!s.busy.includes(aide) && s.confirmed.includes(aide));
  assert.equal(s.trust,1);
  assert.throws(()=>advance(s,'minutes',w));
  const waited=run(veto,'unite','errand','resolve','next','errand','accept','resolve','next');
  assert.equal(waited.project.status,'united');
  assert.throws(()=>advance(waited,'trust',w));
  assert.ok(!waited.memories.some(m=>m.week===1 && m.from===aide && m.to===leader));
  const restored=['minutes','errand','resolve','next','trust'].reduce((t,id)=>advance(t,id,w),waited);
  assert.equal(restored.project.status,'invited');
  assert.equal(restored.trust,2);
  assert.equal(restored.stress,1);
  assert.throws(()=>advance(restored,veto,w));
});

test('Изгнаннику нужны три подписи, основательнице — два новичка и деньги на билеты', () => {
  for (const id of ['59','7']) {
    const start = joint(id)[0];
    const play = (...actions)=>replay(w,id,17,[...start,'resolve','next',...actions]);
    const s = play('errand','accept','resolve','next');
    assert.equal(s.members.length,id==='59'?2:1);
    assert.throws(()=>advance(s,'trust',w));
    assert.throws(()=>advance(s,'declare',w));
    assert.equal(play(...joint(id)[1],'resolve','next','trust').project.status,'invited');
    const before=replay(w,id,17,start);
    assert.throws(()=>advance(before,start.at(-1),w));
    assert.ok(before.members.every(i=>before.confirmed.includes(i) && !before.busy.includes(i)));
    assert.equal(before.money,id==='7' ? 2 : 3);
    assert.ok(!options({...before,money:0,actions:[],moves:1},w).some(a=>a.id.startsWith('recruit-')));
  }
});

test('Свой чат или единоличная власть исключают договор до конца игры', () => {
  for (const id of candidates) {
    const route = id==='18' ? [['role-ally','pay'],errand] : personalMoves[id].map(a=>[...a,'errand']);
    const start = [...season(...route),'next'];
    const before = replay(w,id,17,start);
    const after = advance(before,'declare',w);
    assert.ok(after.independent);
    assert.throws(()=>advance(after,'unite',w));
    assert.throws(()=>advance(after,'declare',w));
    const ballots=election(w,before).ballots;
    assert.ok(election(w,after).ballots.some((b,i)=>b.personal>ballots[i].personal));
    assert.throws(()=>replay(w,id,17,['declare']));
  }
});

test('Личное сообщение зависит от героя и прошлой встречи, в летописи сохраняется оригинал', () => {
  const opening=candidates.map(id=>startSeason(w,id,3).message[1]);
  assert.equal(new Set(opening).size,3);
  const a=run('resolve','next');
  const b=run('prepare','pay','deal','resolve','next');
  const c=run('errand','resolve','next');
  assert.equal(new Set([a,b,c].map(s=>s.message[1])).size,3);
  assert.deepEqual(b.log[0].message,run().message);
});

test('У каждого кандидата достижимы пять личных финалов с иллюстрированной летописью', () => {
  const images=Object.fromEntries(data.events.map(e=>[e.id,e.image]));
  const headings=new Set();
  for (const id of candidates) {
    const sole = id==='18' ?
      [['role-ally','pay','deal'],['role-host','pay','sponsor'],['declare','errand','motion-1'],
        ['role-ally','pay','motion-1'],['errand','support:4','motion-2'],['errand','support:5','motion-2']] :
      [...personalMoves[id].map(a=>[...a,'errand']),['declare','pay','prepare'],
        ...(id==='7'?[2,4,60]:[4,28,29]).map(i=>['errand','support:'+i,'motion-1'])];
    const routes={
      sole, recognized:joint(id), elected:campaignFor(id), lost:Array(6).fill(errand),
      split:Array(6).fill([]), stress:Array(id==='7'?3:6).fill(['sponsor','errand'])
    };
    for (const [end,route] of Object.entries(routes)) {
      const s=replay(w,id,17,season(...route));
      assert.equal(s.end,end==='sole'?'elected':end);
      assert.equal(s.independent,end==='sole');
      const html=renderSeason(s,{images,world:w,portrait:()=>''});
      assert.doesNotMatch(html,/undefined|NaN|Битва за пятницу/);
      const artwork=html.match(/<img class="sk-epilogue" src="([^"]+)"[^>]* alt="([^"]+)"/);
      assert.ok(artwork,`Нет иллюстрации для ${id} · ${end}`);
      assert.equal(artwork[1],`images/game/schism/${leaders[id].art}-${end}.jpg`);
      assert.equal(readFileSync(new URL('../'+artwork[1],import.meta.url)).readUInt16BE(),0xffd8);
      assert.equal(html.match(/<li>/g).length,s.week);
      headings.add(html.match(/<h1[^>]*>(.*?)<\/h1>/)[1]);
      if (['elected','recognized'].includes(s.end))
        assert.ok(html.includes(id==='7'?'Главная славянка':'Главный славянин'));
    }
  }
  assert.equal(headings.size,18);
});
