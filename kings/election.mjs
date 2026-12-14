import { path, personalBonus } from './paths.mjs';
import { candidates, names, rivals } from './stories.mjs';
import { opinion, guests } from './social.mjs';

export const titles = {
  elected:'Выборы выиграны', recognized:'Победа через совет', lost:'Выборы проиграны',
  split:'Раскол', stress:'Поражение от стресса'
};

function voters(w,trait) {
  return guests.filter(id=>w.people[id].traits.includes(trait));
}

export function factions(w,s,q) {
  if (!q.motion) return [];
  return [1,2].map(n=>{
    const members=voters(w,q.motion[n+2]);
    const speaker=members.find(i=>!s.busy.includes(i)) || members[0];
    return {speaker,members,request:q.motion[n],n};
  });
}

export function politicalOptions(w,s,q) {
  if (s.phase!=='plan') return [];
  const options=[];
  if (q.motion && !s.policy && s.moves) {
    for (const {n,speaker,members} of factions(w,s,q)) {
      const opposition = voters(w,q.motion[5-n]).filter(i=>!members.includes(i));
      const pledges = {...s.pledges};
      for (const i of members) pledges[i]=1;
      for (const i of opposition) pledges[i]=-1;
      const list = ids=>ids.map(i=>names[i]).join(', ') || 'никто';
      options.push({id:'motion-'+n,cost:'move',label:q.motion[n],
        hint:'За (+1) · '+list(members)+'. Против (−1) · '+list(opposition)+'. Заменяет прошлую оценку этих участников.',
        reply:names[speaker]+' · Запишу. Обещание приняли при всех.',
        changes:{policy:q.motion[n],pledges}});
    }
  }
  if (s.project?.status==='united' && path(s).ready && !s.actions.length) {
    const [a,b]=rivals(s);
    options.push({id:'trust',cost:'mandate',label:path(s).concede,
      hint:names[a]+' и '+names[b]+' сами соберут всех. Взамен вы возглавите совет.',
      reply:path(s).reply,
      changes:{project:{...s.project,status:'invited'},deal:true,setup:true,prepared:true,task:'trust',moves:0}});
  }
  return options;
}

export function election(w,s) {
  const totals = Object.fromEntries(candidates.map(i=>[i,0]));
  const mandate = s.backers.length || s.log.some(e=>e.kind==='together') ? 0 : -2;
  const ballots = guests.map(id=>{
    const sympathy = Object.fromEntries(candidates.map(i=>[i,opinion(w,s,id,i).level]));
    const attendance = s.log.filter(e=>e.guests.includes(id)).length;
    const track = attendance>=3 ? 1 : attendance===0 ? -1 : 0;
    const policy = s.pledges[id] || 0;
    const campaign = s.backers.includes(id) ? 2 : 0;
    const credit = s.credit[id]>=2 ? 1 : 0;
    const personal=personalBonus(w,s,id);
    const scores = {...sympathy};
    scores[s.hero]+=track+policy+campaign+credit+personal+mandate;
    const best = Math.max(...Object.values(scores));
    const top = candidates.filter(i=>scores[i]===best);
    const vote = top.length===1 && best>0 ? top[0] : null;
    if (vote) totals[vote]++;
    return {id,sympathy,track,policy,campaign,credit,personal,scores,vote};
  });
  const forPlayer = totals[s.hero];
  const against = Math.max(...rivals(s).map(i=>totals[i]));
  const ahead = rivals(s).filter(i=>totals[i]===against);
  return {totals,ballots,forPlayer,against,mandate,ahead,abstained:ballots.filter(b=>!b.vote).length};
}

export function result(w,s,limit) {
  if (s.stress>=limit) return 'stress';
  if (s.week < s.weeks) return null;
  if (s.log.filter(e=>e.kind==='cancel').length>=3) return 'split';
  if (s.project?.status==='invited') return 'recognized';
  const {forPlayer,against} = election(w,s);
  return forPlayer>against ? 'elected' : 'lost';
}
