import { readFileSync } from 'node:fs';
import { createRelations } from '../relations.mjs';
import { createWorld, preference, invitation, connection } from '../kings/social.mjs';
import { election, result } from '../kings/election.mjs';
import { heard } from '../kings/memory.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, replay, startSeason, scene } from '../kings/season.mjs';

const data = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const w = createWorld(data, createRelations(data).relation);
const run = (...ids) => replay(w, '2', 17, ids);

test('Одинаковый старт, три разных вечера', () => {
  for (const [result, ids] of [
    ['cancel', ['keys', 'deal']], ['split', ['drive']], ['together', ['keys', 'rent', 'deal']]
  ]) {
    const s = run(...ids, 'friday');
    assert.equal(s.log[0].kind, result);
    assert.deepEqual(run(...ids, 'friday'), s);
    assert.throws(() => advance(s, 'friday',w));
  }
});

test('Одно поручение, ограниченные ресурсы и возврат ключей', () => {
  const s = startSeason(w);
  const after = advance(s, 'keys',w);
  assert.equal(s.keys, false);
  assert.throws(() => advance(after, 'drive',w));
  assert.equal(run('keys','recall','rent','friday').log[0].kind, 'split');
  assert.equal(run('keys','rent','deal').money, 1);
  assert.throws(() => run('keys','rent','deal','recall'));
  assert.throws(() => run('rent','rent'));
});

test('Одинаковые симпатии Джизы, разные программы и занятость', () => {
  const s = run();
  const score = (id,topic) => preference(w,s,'28',id,topic).score;
  assert.equal(score('5'),score('35'));
  assert.ok(score('5','kozlobar') > score('35','hiker'));
  assert.ok(score('5','goth') < score('35','metal'));
  assert.equal(invitation(w,{ ...s, busy:['28'] },scene(s),'28').side,'b');
  assert.equal(preference(w,s,'5','63').known,true);
  assert.equal(preference(w,s,'63','28').known,false);
  assert.equal(preference(w,s,'35','24').level,0);
  assert.equal(preference(w,s,'35','24').known,true);
});

test('Можно представиться незнакомцу и поручиться, организатор соперника занят', () => {
  const id = '63';
  assert.equal(connection(w,run(),'2',id),false);
  assert.ok(connection(w,run('meet:63'),'2',id));
  const result = run('vouch:63','drive','friday').log[0];
  assert.ok(result.guests.includes(id));
  assert.ok(!result.others.includes(id));
  assert.throws(()=>run('invite:29'));
  for (const [hero,ids] of [['35',['deal','drive']],['5',['keys','rent','deal']]]) {
    const report = replay(w,hero,0,[...ids,'friday']).log[0];
    assert.equal(report.kind,'together');
    assert.equal(new Set([...report.guests,...report.others,...report.away]).size,12);
  }
});

test('Кто помнит переезд, что меняется после срыва и когда услуга исчерпана', () => {
  const beginning = ['promise:17','drive','friday','next'];
  const kept = run(...beginning,'keep');
  const missed = run(...beginning,'friday');
  assert.equal(kept.debts[0].status,'kept');
  assert.equal(missed.debts[0].status,'broken');
  assert.equal(kept.changes['17>2']-missed.changes['17>2'],5);
  assert.ok(heard(kept,'17').some(m=>m.text.includes('переезд')));
  assert.ok(!heard(kept,'63').some(m=>m.text.includes('переезд')));
  const paid = advance(kept,'favor:17',w);
  assert.equal(paid.moves,kept.moves);
  assert.equal(paid.debts[0].status,'returned');
  assert.throws(()=>advance(paid,'favor:17',w));
  assert.deepEqual(run().debts,[]);
  assert.ok(kept.memories.some(m=>m.from!=='2' && m.to!=='2'));
});

test('Противоречие характеру стоит дороже', () => {
  const accept = hero=>replay(w,hero,3,['sponsor']);
  assert.ok(accept('35').stress>accept('5').stress);
  assert.equal(accept('2').money,5);
});

test('Соперник и гости действуют даже в отсутствие игрока', () => {
  const report = run('friday').log[0];
  assert.ok(report.initiative.includes('Лина'));
  assert.ok(report.others.length>=2);
  assert.ok(report.decisions.some(d=>d.id!=='2' && d.other!=='2'));
  assert.deepEqual(run('friday','next','friday'),run('friday','next','friday'));
  assert.throws(()=>run('invite:'+run().busy[0]));
});

test('Одно место в совете, поручения и договор с возможностью выхода', () => {
  for (const role of ['host','ally','bridge','courier']) {
    const s = run('role-'+role);
    assert.ok(s.confirmed.includes(s.delegate.id));
    assert.throws(()=>advance(s,'drive',w));
    const friday = run('role-'+role,'rent','friday');
    assert.equal(friday.credit[s.delegate.id],1);
  }
  const talks=['unite','drive','friday','next'];
  assert.equal(run(...talks,'drive','accept','friday').project.status,'united');
  assert.equal(run(...talks,'abandon').project,null);
  assert.equal(run(...talks,'friday').project,null);
  assert.throws(()=>run(...talks,'accept'));
});



const season = (...weeks) => weeks.flatMap((week,i)=>[...(i ? ['next'] : []),...week,'friday']);
const drive = ['drive'];
const first = ['drive','motion-1'], second = ['drive','motion-2'];
const joint = [['unite','drive'],['drive','accept'],['trust'],drive,drive,drive];
const elected = [['rent','keys','deal'],drive,second,first,second,first];

test('Выборы, самостоятельный общий совет и поражение для каждого героя', () => {
  const snapshot = JSON.stringify(data);
  for (const id of ['2','35','5']) {
    const play = weeks=>replay(w,id,17,season(...weeks));
    const ballot = id==='35' ? [['drive','deal'],...elected.slice(1)] : elected;
    const win = play(ballot);
    assert.equal(win.end,'elected');
    assert.equal(play(joint).end,'recognized');
    const lose = play([[],[],drive,drive,drive,drive]);
    assert.equal(lose.end,'lost');
    assert.equal(win.log.length,6);
    assert.ok(win.log.every(q=>q.news.length<=3));
    assert.deepEqual(win,play(ballot));
    assert.throws(()=>advance(win,'next',w));
  }
  assert.equal(JSON.stringify(data),snapshot);
});

test('Ничья оставляет ключи сопернику, стресс и раскол имеют приоритет', () => {
  const tie = replay(w,'5',17,season(...Array(6).fill(drive)));
  assert.equal(election(w,tie).forPlayer,election(w,tie).against);
  assert.equal(tie.end,'lost');
  const split = run(...season(...joint.slice(0,3),[],[],[]));
  assert.equal(split.end,'split');
  assert.equal(result(w,{...split,stress:6},6),'stress');
  const ad = ['sponsor','drive'];
  const crash = replay(w,'35',17,season(ad,ad,ad));
  assert.equal(crash.end,'stress');
  assert.equal(crash.week,3);
  assert.throws(()=>advance(crash,'next',w));
});

test('Долг можно отложить только раз, возмещение обиды стоит денег', () => {
  const delayed = [...season(['promise:17','drive'],['delay','drive']),'next'];
  assert.throws(()=>run(...delayed,'delay'));
  const missed = [...delayed,'drive','friday','next'];
  const before = run(...missed);
  const repaired = advance(before,'repair',w);
  assert.equal(repaired.debts[0].status,'repaired');
  assert.equal(repaired.money,before.money-1);
  assert.throws(()=>advance(repaired,'repair',w));
});

test('Публичная договорённость двух гостей даёт двойное приглашение', () => {
  const prior = run('rent','keys','deal','friday','next');
  const next = advance(prior,'pair:35',w);
  assert.ok(next.confirmed.includes('35') && next.confirmed.includes('17'));
  assert.equal(next.moves,1);
  assert.throws(()=>advance(next,'pair:35',w));
  assert.throws(()=>advance({...prior, log:[]},'pair:35',w));
});

test('Открытая поддержка и явка различаются. Основа не даёт преимуществ в программе', () => {
  const meeting=run('keys','rent','deal','friday','next');
  const id = meeting.log[0].guests.find(i=>i!=='2' && w.relation(i,'2').level>=1);
  const supported = advance(meeting,'support:'+id,w);
  assert.deepEqual(supported.confirmed,meeting.confirmed);
  assert.ok(supported.backers.includes(id));
  assert.throws(()=>advance(supported,'support:'+id,w));
  for (const hero of ['2','35','5']) {
    const passive = replay(w,hero,17,season(...Array(6).fill(drive)));
    assert.equal(passive.end,'lost');
    for (let week=1;week<=6;week++) {
      const q=scene({...passive,week});
      assert.ok(![q.topic,q.otherTopic,...(q.motion||[])].includes('slav-core'));
    }
  }
});


test('У помощников соперника меняется расписание, повтор партии его сохраняет', () => {
  const pattern = seed=>replay(w,'5',seed,season(...Array(6).fill(drive))).log.map(r=>r.aide);
  const variants = new Set();
  for (let seed=0;seed<12;seed++) {
    const aides=pattern(seed);
    assert.ok(aides.every((a,i)=>a && a!==aides[i-1]));
    variants.add(aides.join(','));
  }
  assert.ok(variants.size>3);
  assert.deepEqual(pattern(1),pattern(1));
});
