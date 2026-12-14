import { names } from './stories.mjs';
import { opinion, roster } from './social.mjs';

export const titles = {
  elected:'Победа на выборах', recognized:'За одним столом', lost:'Ключи у соперника',
  split:'Два новых чата', stress:'Выйти из сети'
};

function voters(w,trait,s) {
  return roster.filter(id=>id!==s.hero && w.people[id].traits.includes(trait));
}

export function factions(w,s,q) {
  if (!q.motion) return [];
  return [1,2].map(n=>{
    const members=voters(w,q.motion[n+2],s);
    const speaker=members.find(i=>!s.busy.includes(i)) || members[0];
    return {speaker,members,request:q.motion[n],n};
  });
}

export function politicalOptions(w,s,q) {
  if (s.phase!=='plan') return [];
  const options=[];
  const decision = (id,label,hint,reply,changes,cost='move')=>options.push({id,label,hint,reply,changes,cost});
  if (q.motion && !s.policy && s.moves) {
    for (const {n,speaker,members:group} of factions(w,s,q)) {
      const opposition = voters(w,q.motion[5-n],s).filter(i=>!group.includes(i));
      const pledges = {...s.pledges};
      for (const i of group) pledges[i]=1;
      for (const i of opposition) pledges[i]=-1;
      const people = group.map(i=>names[i]).join(', ');
      decision('motion-'+n,q.motion[n],'Поддержат · '+people+'. Остальные сторонники другой инициативы выступят против.',
        names[speaker]+' · Хорошо, так и запишем. От нашей компании за это решение отвечаю я.',{policy:q.motion[n],pledges});
    }
  }
  if (s.project?.status==='united' && !s.actions.length) {
    const [a,b]=s.project.reps;
    decision('trust','Передать пятницу общему совету',
      names[a]+' и '+names[b]+' сами соберут обе компании. Нужна свободная пятница. Оба действия и поручение будут потрачены.',
      'Обе компании всё устроили сами и предлагают вам вести совет.',{
        project:{...s.project,status:'invited'},deal:true,equipment:true,keys:true,
        task:'trust',moves:0,confirmed:[...new Set([...s.confirmed,a,b])]
      },'mandate');
  }
  return options;
}

export function election(w,s) {
  // Если заместитель дважды успешно провёл вечер, он может выдвинуться.
  const runner = roster.filter(i=>i!==s.hero && s.credit[i]>=2)
    .sort((a,b)=>s.credit[b]-s.credit[a])[0] || '18';
  const mandate = s.backers.length || s.log.some(e=>e.kind==='together') ? 0 : -1;
  const ballots = roster.filter(i=>i!==s.hero && i!==runner).map(id=>{
    const sympathy = opinion(w,s,id,s.hero).level - opinion(w,s,id,runner).level;
    const attendance = s.log.filter(e=>e.guests.includes(id)).length;
    const track = attendance>=3 ? 1 : attendance===0 ? -1 : 0;
    const policy = s.pledges[id] || 0;
    const campaign = s.backers.includes(id) ? 2 : 0;
    const rival = s.credit[runner]>=2 ? -1 : 0;
    const margin = sympathy + track + policy + campaign + rival + mandate;
    return {id,sympathy,track,policy,campaign,rival,margin};
  });
  const forPlayer = ballots.filter(b=>b.margin>0).length;
  const against = ballots.filter(b=>b.margin<0).length;
  return {runner,ballots,forPlayer,against,mandate,abstained:ballots.length-forPlayer-against};
}

export function result(w,s,limit) {
  if (s.stress>=limit) return 'stress';
  if (s.week < s.weeks) return null;
  if (s.log.filter(e=>e.kind==='cancel').length>=3) return 'split';
  if (s.project?.status==='invited') return 'recognized';
  const {forPlayer,against} = election(w,s);
  return forPlayer>against ? 'elected' : 'lost';
}
