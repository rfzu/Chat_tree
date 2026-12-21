import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readDeck, spheres } from '../src/tarot/tarot-model.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const people = new Set(JSON.parse(read('data.json')).people.map(p => p.id));
const text = read('docs/tarot/README.md');
const deck = readDeck(text);

test('22 unique figures in the existing deck, including the Fool and King', () => {
  assert.equal(deck.length, 22);
  assert.equal(new Set(deck.map(c => c.person)).size, 22);
  assert.deepEqual([deck[0].title, deck[0].person, deck[4].title, deck[4].person], ['Шут','10','Король','5']);
  assert.ok([...deck,...spheres].every(s => people.has(s.person)));
  assert.ok(deck.every(c => c.paragraphs.length >= 2 && !c.motto.includes('*')));
  assert.deepEqual(readDeck(text.replace(/\r?\n/g, '\r\n')), deck);
  assert.throws(() => readDeck(text.replace('## IV ·', '## III ·')));
});

test('each of the 22 paths on the original tree is represented once', () => {
  const lines = deck.map(c => c.path.map(s => s.number).join('-'));
  const original = '1-2 1-3 1-6 2-3 2-4 3-5 2-6 3-6 4-5 4-6 5-6 4-7 5-8 6-7 6-8 6-9 7-8 7-9 8-9 7-10 8-10 9-10';
  assert.deepEqual(lines.sort(), original.split(' ').sort());
  assert.equal(new Set(deck.map(c => c.letter)).size, 22);
  assert.equal(spheres[10].name, 'Даат');
});
