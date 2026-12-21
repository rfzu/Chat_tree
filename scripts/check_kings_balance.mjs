// Сравнение одинаковых стратегий на разных стартах. Не прогноз поведения игроков.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRelations } from '../src/relations/relations.mjs';
import { councilOptions } from '../src/game/kings/council.mjs';
import { leaders, names, weeks } from '../src/game/kings/stories.mjs';
import { advance, options, startSeason, scene } from '../src/game/kings/season.mjs';
import { createWorld, roster, socialOptions } from '../src/game/kings/social.mjs';

const data = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const original = JSON.stringify(data);
const w = createWorld(data,createRelations(data).relation);
const independent = {
  '18':[['role-ally','pay','deal'],['role-host','pay','sponsor'],['declare','errand','motion-1'],
    ['role-ally','pay','motion-1'],['errand','support','motion-2'],['errand','support','motion-2']],
  '59':[['petition','errand'],['petition','errand']],
  '7':[['recruit','errand'],['recruit','errand']]
};
const policies = {
  minimal: () => ['errand'],
  community: s => ['trust','unite','errand','accept',s.hero==='59'?'petition':'recruit'],
  campaign: s => s.week===1 ? ['pay','prepare','deal'] :
    ['errand',s.week%2 ? 'motion-2' : 'motion-1','support','ask'],
  independent: s => independent[s.hero][s.week-1] ||
    (s.week===3 ? ['declare','pay','prepare'] : ['errand','support','motion-1']),
  mixed: () => null
};

const summary = [];
for (const hero of Object.keys(leaders)) {
  for (const [mode,plan] of Object.entries(policies)) {
    const row={hero:names[hero],mode,elected:0,recognized:0,lost:0,stress:0,split:0,
      weeks:0,refused:0,invites:0,empty:0,repeated:0,canceled:0};
    for (let seed=0; seed<12; seed++) {
      let s=startSeason(w,hero,seed);
      let value=seed+1;
      function pick(list) {
        value=(Math.imul(value,1664525)+1013904223)>>>0;
        return list[Math.floor(value/2**32*list.length)];
      }
      while (!s.end) {
        if (s.phase==='report') s=advance(s,'next',w);
        const q=scene(s);
        const route=plan(s);
        const moves=route || [1,2,3];
        for (const step of moves) {
          const common=options(s,w).filter(a=>a.id!=='resolve');
          const council=councilOptions(w,s,q);
          const social=roster.flatMap(id=>socialOptions(w,s,q,id));
          const candidates=[common,council,social].filter(group=>group.length);
          if (!candidates.length) break;
          const action=route ? candidates.flat().find(a=>a.id.split(':')[0]===step || (step==='recruit' && a.id.startsWith('recruit-'))) : pick(pick(candidates));
          if (!action) continue;
          if (action.id.startsWith('invite:')) {
            row.invites++;
            if (!action.changes.confirmed) row.refused++;
          }
          s=advance(s,action.id,w);
          assert.ok(s.moves>=0 && s.tasksLeft>=0 && s.money>=0);
        }
        row.weeks++;
        if (s.log.some(e=>e.chapter===q.title)) row.repeated++;
        if (!s.actions.length) row.empty++;
        s=advance(s,'resolve',w);
        const report=s.log.at(-1);
        const seats=[...report.guests,...report.others,...report.away];
        assert.equal(new Set(seats).size,roster.length);
        assert.equal(seats.length,roster.length);
        if (report.kind==='cancel') row.canceled++;
        assert.ok(s.week<=weeks);
      }
      assert.equal(s.log.filter(r=>r.luck).length,1,`${hero}, ${mode}, старт ${seed}`);
      if (mode==='independent') assert.ok(s.independent);
      row[s.end]++;
    }
    summary.push(row);
  }
}
console.table(summary);
assert.equal(JSON.stringify(data),original);
assert.ok(summary.every(r=>!r.repeated && !r.empty));
assert.ok(summary.filter(r=>r.mode==='minimal').every(r=>!r.elected && !r.recognized));
assert.ok(summary.filter(r=>r.mode==='community').every(r=>r.recognized===12));
assert.ok(summary.filter(r=>r.mode==='campaign').every(r=>r.elected>0));
assert.ok(summary.filter(r=>r.mode==='independent').every(r=>r.elected>0));
