import { readFileSync } from 'node:fs';
import { createRelations } from '../relations.mjs';
import { createWorld, preference, invitation, connection } from '../kings/social.mjs';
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
    assert.throws(() => advance(s, 'friday'));
  }
});

test('Одно поручение, ограниченные ресурсы и возврат ключей', () => {
  const s = startSeason();
  const after = advance(s, 'keys');
  assert.equal(s.keys, false);
  assert.throws(() => advance(after, 'drive'));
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
  const beginning = ['promise:4','drive','friday','next'];
  const kept = run(...beginning,'keep');
  const missed = run(...beginning,'friday');
  assert.equal(kept.debts[0].status,'kept');
  assert.equal(missed.debts[0].status,'broken');
  assert.equal(kept.changes['4>2']-missed.changes['4>2'],5);
  assert.ok(heard(kept,'4').some(m=>m.text.includes('переезд')));
  assert.ok(!heard(kept,'63').some(m=>m.text.includes('переезд')));
  const paid = advance(kept,'favor:4',w);
  assert.equal(paid.moves,kept.moves);
  assert.equal(paid.debts[0].status,'returned');
  assert.throws(()=>advance(paid,'favor:4',w));
  assert.deepEqual(run().debts,[]);
  assert.ok(kept.memories.some(m=>m.from!=='2' && m.to!=='2'));
});

test('Противоречие характеру стоит дороже', () => {
  const accept = hero=>replay(w,hero,3,['sponsor']);
  assert.ok(accept('35').stress>accept('5').stress);
  assert.equal(accept('2').money,5);
});
