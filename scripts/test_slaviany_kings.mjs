import { readFileSync } from 'node:fs';
import { createRelations } from '../relations.mjs';
import { createWorld, preference, invitation, connection, guests } from '../kings/social.mjs';
import { candidates, rivals } from '../kings/stories.mjs';
import { election, result } from '../kings/election.mjs';
import { heard } from '../kings/memory.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, replay, startSeason, scene } from '../kings/season.mjs';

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
const joint = [['unite','errand'],['errand','accept'],['trust'],errand,errand,errand];
const endorsements = {18:[4,5,24,28,29,57],59:[4,5,28,29,35,57],7:[2,4,17,24,28,29]};

test('Выборы, самостоятельный общий совет и поражение для каждого героя', () => {
  const snapshot = JSON.stringify(data);
  for (const id of candidates) {
    const play = weeks=>replay(w,id,17,season(...weeks));
    const votes=endorsements[id].map(i=>'support:'+i);
    const ballot=[['pay','prepare','deal'],['errand',...votes.slice(0,2)],
      ...votes.slice(2).map((a,i)=>['errand',a,i===3 || (id==='18' && i===2) ? 'motion-2':'motion-1'])];
    const win = play(ballot);
    assert.equal(win.end,'elected');
    assert.equal(play(joint).end,'recognized');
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
  const split = run(...season(...joint.slice(0,3),[],[],[]));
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
