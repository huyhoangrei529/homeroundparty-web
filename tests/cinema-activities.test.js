import test from 'node:test';
import assert from 'node:assert/strict';
import {createCinemaActivity,syncQueueEligibility,voteCinemaQueue,rankCinemaQueue,
  expireCinemaPoll,updateCinemaPoll,cinemaActivitySnapshot,cinemaPersonalActivity} from '../cinema-activities.js';
import {planCinemaAction,planCinemaCompletion} from '../cinema-playback.js';

const early={id:'early',type:'video',createdAt:100};
const late={id:'late',type:'direct',createdAt:200};
const current={id:'current',type:'video',duration:600};
const queue=[late,early];
const roomWith=activity=>({video:{media:current,time:30,playing:true,updatedAt:1000},queue,
  activity,playbackRevision:2});

test('queue votes follow accounts, can be moved or withdrawn, and recalculate by eligible presence',()=>{
  const activity=createCinemaActivity();
  syncQueueEligibility(activity,new Set(['a','b','c','d','e']),queue);
  const tally=()=>cinemaActivitySnapshot(activity,queue);
  assert.equal(tally().eligibleCount,5);
  const vote=(account,id,enabled=true,turn=0)=>voteCinemaQueue(activity,queue,account,{id,vote:enabled,turn});
  assert.equal(vote('a','late').ok,true);
  assert.equal(vote('a','late').error,'VOTE_UNCHANGED');
  assert.equal(vote('a','early').ok,true);
  assert.deepEqual({...rankCinemaQueue(queue,activity.votes).counts},{early:1});
  assert.equal(vote('a','late',false).error,'VOTE_UNCHANGED');
  assert.equal(vote('b','late').ok,true);
  assert.equal(rankCinemaQueue(queue,activity.votes).nextId,'early');
  assert.equal(tally().percentages.late,20);
  assert.equal(tally().priority.late,false);
  assert.equal(vote('guest','late').error,'CINEMA_CONTEXT');
  assert.equal(vote('b','deleted').error,'UNKNOWN_MEDIA');
  assert.equal(vote('c','late',true,-1).error,'PLAYBACK_CHANGED');
  syncQueueEligibility(activity,new Set(['b','e']),queue);
  assert.deepEqual([...activity.votes],[['b','late']]);
  assert.equal(tally().percentages.late,50);
  assert.equal(tally().priority.late,true);
  assert.equal(vote('b','late',false).ok,true);
  assert.equal(activity.votes.size,0);
});

test('priority flags use exact participation and natural completion uses the latest ranking',()=>{
  const items=[{...early,ordinal:1},{...late,ordinal:2}];
  const activity=createCinemaActivity(),accounts=new Set(['a','b','c','d','e']);
  const room={...roomWith(activity),queue:items};
  syncQueueEligibility(activity,accounts,items);
  const snapshot=()=>cinemaActivitySnapshot(activity,items);
  const nextOnEnd=()=>planCinemaCompletion(room,1000).video.media.id;
  const vote=(account,id)=>assert.equal(voteCinemaQueue(activity,items,account,{id,vote:true,turn:0}).ok,true);
  assert.equal(nextOnEnd(),'early');
  vote('a','late');
  assert.equal(nextOnEnd(),'late');
  assert.equal(snapshot().priority.late,false);
  vote('b','late');
  assert.equal(snapshot().percentages.late,40);
  assert.equal(snapshot().priority.late,true);
  vote('c','early');vote('d','early');
  assert.equal(snapshot().percentages.early,40);
  assert.equal(nextOnEnd(),'early');
  vote('e','late');
  assert.equal(snapshot().percentages.late,60);
  assert.equal(nextOnEnd(),'late');
  assert.equal(room.video.media,current);
  assert.equal(activity.votes.get('c'),'early');
  assert.equal(rankCinemaQueue([items[0],{...items[1],unavailable:true}],activity.votes,'late').nextId,'early');
  syncQueueEligibility(activity,new Set([...accounts,'f']),items);
  assert.equal(snapshot().percentages.early,(2/6)*100);
  assert.equal(snapshot().priority.early,false);
});

test('natural completion favors votes, obeys an admin pin and preserves unrelated queue items',()=>{
  const activity=createCinemaActivity();
  activity.votes.set('a','early');
  const room=roomWith(activity);
  const end=planCinemaCompletion(room,1000);
  assert.equal(end.video.media.id,'early');
  assert.deepEqual(end.queue,[late]);
  const pin=planCinemaAction(room,{action:'pinNext',id:'late',revision:2},{admin:true},1000);
  assert.equal(pin.nextMediaId,'late');
  assert.equal(planCinemaCompletion({...room,nextMediaId:pin.nextMediaId},1000).video.media.id,'late');
  assert.equal(planCinemaAction({...room,nextMediaId:'early'},{action:'remove',id:'early',revision:2},{host:true}).ok,false);
  assert.equal(planCinemaAction(room,{action:'hostNext',id:'early',revision:2},{host:true}).video.media.id,'early');
  assert.equal(planCinemaAction(room,{action:'remove',id:'early',revision:2},{host:true}).video.media,current);
  assert.equal(planCinemaAction(room,{action:'hostNext',id:'early',revision:2},{}).ok,false);
  assert.equal(planCinemaAction({...room,hostPlayback:{enabled:true,lockQueue:true}},
    {action:'hostNext',id:'early',revision:2},{host:true}).ok,false);
});

test('poll deadlines, results and correct answer are distinct authoritative transitions',()=>{
  const activity=createCinemaActivity(),clean=s=>typeof s==='string'?s.trim():'';
  const manager={eligible:true,manage:true,account:'host',name:'Chủ phòng'};
  const viewer={eligible:true,manage:false,account:'viewer'};
  const create={action:'start',question:'Chọn đáp án',options:['A','B'],correct:1,duration:15};
  const change=(data,role,now=1000)=>updateCinemaPoll(activity,data,role,now,clean);
  assert.equal(change(create,viewer).error,'PLAYBACK_FORBIDDEN');
  assert.equal(change(create,manager).ok,true);
  assert.equal(change(create,manager).error,'POLL_BUSY');
  const {id,endsAt}=activity.poll;
  const snapshot=()=>JSON.parse(JSON.stringify(cinemaActivitySnapshot(activity,queue).poll));
  assert.equal(endsAt,16000);
  assert.equal(change({action:'vote',id,answer:0},viewer).ok,true);
  assert.equal(change({action:'vote',id,answer:1},viewer).ok,true);
  assert.equal(cinemaPersonalActivity(activity,'viewer').answer,1);
  assert.equal(cinemaPersonalActivity(activity,'host').answer,null);
  assert.equal(snapshot().correct,undefined);
  assert.equal(snapshot().results,undefined);
  assert.equal(change({action:'vote',id,answer:0},viewer,16000).error,'POLL_CLOSED');
  assert.equal(expireCinemaPoll(activity,16000),true);
  assert.equal(change({action:'publish',id},viewer).error,'PLAYBACK_FORBIDDEN');
  const newHost={...manager,account:'newHost'};
  assert.equal(change({action:'publish',id},newHost).ok,true);
  assert.deepEqual(snapshot().results,{counts:[0,1],total:1,percentages:[0,100]});
  assert.equal(snapshot().correct,undefined);
  assert.equal(change({action:'reveal',id},newHost).ok,true);
  assert.equal(snapshot().correct,1);
  assert.equal(activity.votes.size,0);
});

test('opinion polls accept a final vote and never publish a correct answer',()=>{
  const activity=createCinemaActivity();
  const manager={eligible:true,manage:true,account:'host',name:'Host'};
  const change=data=>updateCinemaPoll(activity,data,manager,1000,s=>s.trim());
  assert.equal(change({action:'start',question:'Bạn thích màu nào?',options:['Xanh','Vàng'],duration:120,final:true}).ok,true);
  const {id}=activity.poll;
  assert.equal(change({action:'vote',id,answer:0}).ok,true);
  assert.equal(change({action:'vote',id,answer:1}).error,'POLL_FINAL');
  assert.equal(change({action:'close',id}).ok,true);
  assert.equal(change({action:'publish',id}).ok,true);
  assert.equal(change({action:'reveal',id}).ok,false);
});
