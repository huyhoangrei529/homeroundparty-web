import {randomUUID} from 'node:crypto';

export const defaultSuggestions={video:true,live:true};
const result=(error)=>error?{ok:false,error}:{ok:true};

export function createCinemaActivity(){
  return {votes:new Map(),eligible:new Set(),suggestions:{...defaultSuggestions},
    turn:0,revision:0,poll:null};
}

export function syncQueueEligibility(activity,accounts,items){
  const ids=new Set(items.map(item=>item.id));
  let changed=accounts.size!==activity.eligible.size||[...accounts].some(id=>!activity.eligible.has(id));
  activity.eligible=accounts;
  for(const [account,id] of activity.votes){
    if(accounts.has(account)&&ids.has(id))continue;
    activity.votes.delete(account);changed=true;
  }
  return changed;
}

export function rankCinemaQueue(items,votes,selected){
  const counts=Object.create(null);
  for(const id of votes?.values()??[])counts[id]=(counts[id]??0)+1;
  const ranked=items.filter(item=>!item.unavailable).sort((a,b)=>{
    if(selected===a.id||selected===b.id)return Number(selected===b.id)-Number(selected===a.id);
    // Every item shares the same eligible population, so counts compare the exact percentages.
    const order=(counts[b.id]??0)-(counts[a.id]??0);
    if(order||!counts[a.id])return order;
    if(a.ordinal!=null&&b.ordinal!=null)return a.ordinal-b.ordinal;
    return (a.createdAt??0)-(b.createdAt??0);
  });
  return {counts,nextId:ranked[0]?.id??null};
}

export function voteCinemaQueue(activity,items,account,{id,vote,turn}){
  if(!activity.eligible.has(account))return result('CINEMA_CONTEXT');
  if(turn!==activity.turn)return result('PLAYBACK_CHANGED');
  if(typeof vote!=='boolean'||!items.some(item=>item.id===id))return result('UNKNOWN_MEDIA');
  const selected=activity.votes.get(account);
  if(vote&&selected===id||!vote&&selected!==id)return result('VOTE_UNCHANGED');
  if(vote)activity.votes.set(account,id);
  else activity.votes.delete(account);
  return result();
}

function closePoll(poll){
  poll.status='VotingClosed';
  const counts=poll.options.map(()=>0);
  for(const answer of poll.votes.values())counts[answer]++;
  const total=poll.votes.size;
  poll.results={counts,total,percentages:counts.map(count=>total?Math.round(1000*count/total)/10:0)};
}

export function expireCinemaPoll(activity,now){
  const poll=activity.poll;
  if(poll?.status!=='Active'||now<poll.endsAt)return false;
  closePoll(poll);
  return true;
}

export function updateCinemaPoll(activity,data,{eligible,manage,account,name},now,clean){
  const state=activity.poll;
  if(!eligible)return result('CINEMA_CONTEXT');
  if(data.action==='vote'){
    if(!state||data.id!==state.id||state.status!=='Active'||now>=state.endsAt)return result('POLL_CLOSED');
    if(!Number.isInteger(data.answer)||data.answer<0||data.answer>=state.options.length)return result('POLL_INPUT');
    if(state.votes.get(account)===data.answer)return result('VOTE_UNCHANGED');
    if(state.final&&state.votes.has(account))return result('POLL_FINAL');
    state.votes.set(account,data.answer);
    return result();
  }
  if(!manage)return result('PLAYBACK_FORBIDDEN');
  if(data.action==='start'){
    if(state&&!['Completed','Cancelled'].includes(state.status))return result('POLL_BUSY');
    if(!Array.isArray(data.options)||data.options.length<2||data.options.length>8||
      !Number.isInteger(data.duration)||data.duration<15||data.duration>3600)return result('POLL_INPUT');
    const question=clean(data.question,180),options=data.options.map(value=>clean(value,100));
    const answer=data.correct??null;
    if(!question||options.some(value=>!value)||new Set(options.map(value=>value.toLocaleLowerCase('vi'))).size!==options.length||
      answer!==null&&(!Number.isInteger(answer)||answer<0||answer>=options.length))return result('POLL_INPUT');
    activity.poll={id:randomUUID(),creator:name,question,options,correct:answer,status:'Active',
      startAt:now,endsAt:now+data.duration*1000,votes:new Map(),final:data.final===true};
    return result();
  }
  if(!state||data.id!==state.id)return result('POLL_CLOSED');
  if(data.action==='close'&&state.status==='Active')closePoll(state);
  else if(data.action==='publish'&&state.status==='VotingClosed'){
    state.status='ResultsPublished';state.published=true;
  }else if(data.action==='reveal'&&state.status==='ResultsPublished'&&state.correct!==null){
    state.status='AnswerRevealed';state.revealed=true;
  }else if(data.action==='complete'&&['ResultsPublished','AnswerRevealed'].includes(state.status))state.status='Completed';
  else if(data.action==='cancel'&&['Active','VotingClosed'].includes(state.status))state.status='Cancelled';
  else return result('POLL_CLOSED');
  return result();
}

export function cinemaActivitySnapshot(activity,queue,selected){
  const poll=activity.poll;
  const eligibleCount=activity.eligible.size,{counts,nextId}=rankCinemaQueue(queue,activity.votes,selected);
  const percentages=Object.create(null),priority=Object.create(null);
  for(const {id} of queue){
    const count=counts[id]??0;
    percentages[id]=eligibleCount>0?(count/eligibleCount)*100:0;
    priority[id]=eligibleCount>0&&count*100>=eligibleCount*40;
  }
  return {revision:activity.revision,turn:activity.turn,eligibleCount,counts,percentages,priority,nextId,
    suggestions:activity.suggestions,suggestionLocks:activity.suggestionLocks??{},
    poll:poll?{id:poll.id,creator:poll.creator,question:poll.question,options:poll.options,status:poll.status,
      startAt:poll.startAt,endsAt:poll.endsAt,final:poll.final,hasAnswer:poll.correct!==null,
      results:poll.published?poll.results:undefined,correct:poll.revealed?poll.correct:undefined}:null};
}

export function cinemaPersonalActivity(activity,account){
  return {revision:activity.revision,eligible:activity.eligible.has(account),vote:activity.votes.get(account)??null,
    pollId:activity.poll?.id??null,answer:activity.poll?.votes.get(account)??null};
}
