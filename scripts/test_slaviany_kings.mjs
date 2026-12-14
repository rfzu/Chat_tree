import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, replay, startSeason } from '../kings/season.mjs';

const run = (...ids) => replay('2', 17, ids);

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
