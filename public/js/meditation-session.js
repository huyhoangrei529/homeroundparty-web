import {findWalkPath} from './shared.js';
import {MEDITATION_FLOOR,MEDITATION_CUSHIONS,MEDITATION_ROOM,MEDITATION_STEP_X,meditationCushion} from './meditation-layout.js?v=20261207-04';

export const MEDITATION_DURATION=30_000;
export const MEDITATION_ENTRY_MS=2880;
export const FISH_BEAT=1140,FISH_IMPACT=570;
const completionDuration=1080,approachRadius=1.02;
const bowDuration=4950,prayerRaise=1050,prayerRelease=790;
const clamp=value=>Math.max(0,Math.min(1,value));
export const meditationEase=value=>{const t=clamp(value);return t*t*(3-2*t);};
const turn=(from,to)=>Math.atan2(Math.sin(to-from),Math.cos(to-from));
const mix=(a,b,t)=>a+(b-a)*t;

export function findProstrationCushion(player,occupancy,blocked,occupiedAt=()=>false){
  const clear=(a,b)=>{
    const samples=Math.max(1,Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/.15));
    for(let i=1;i<=samples;i++){
      if(blocked(mix(a.x,b.x,i/samples),mix(a.z,b.z,i/samples)))return false;
    }
    return true;
  };
  const pads=MEDITATION_CUSHIONS.filter(pad=>!occupancy?.[pad.id]).sort((a,b)=>
    Math.hypot(a.x-player.x,a.z-player.z)-Math.hypot(b.x-player.x,b.z-player.z));
  for(const pad of pads){
    if(occupiedAt(pad))continue;
    const stance={x:pad.x+approachRadius,z:pad.z};
    if(!clear(stance,{x:pad.x-1.30,z:pad.z}))continue;
    const route=clear(player,stance)?[stance]:findWalkPath(player,stance,blocked,{
      step:.4,minX:MEDITATION_ROOM.minX+.31,maxX:MEDITATION_STEP_X-.04,
      minZ:MEDITATION_ROOM.minZ+.31,maxZ:MEDITATION_ROOM.maxZ-.31,maxNodes:9500
    });
    if(!route)continue;
    if(!route.length)route.push(stance);
    if(route.every((point,i)=>clear(i?route[i-1]:player,point)))return {pad,route};
  }
  return null;
}

export function createMeditationSession(pad,player,now,prostrationRoute){
  const angle=Math.atan2(player.x-pad.x,player.z-pad.z),endAngle=pad.rotation+Math.PI;
  const sweep=turn(angle,endAngle),steps=Math.ceil(Math.abs(sweep)/.25);
  const route=[{x:player.x,z:player.z}];
  if(prostrationRoute){
    route.push(...prostrationRoute);
  }else if(pad.kind==='fish'){
    if(player.x<pad.x+.10){
      const z=pad.z+(player.z>=pad.z?1:-1)*1.04;
      route.push({x:player.x,z},{x:pad.x+approachRadius,z});
    }
    route.push({x:pad.x+approachRadius,z:pad.z});
  }else for(let index=0;index<=steps;index++){
    const a=angle+sweep*index/Math.max(1,steps);
    const next={x:pad.x+approachRadius*Math.sin(a),z:pad.z+approachRadius*Math.cos(a)};
    if(Math.hypot(next.x-route.at(-1).x,next.z-route.at(-1).z)>.003)route.push(next);
  }
  let length=0;
  const points=route.map((p,i)=>{
    if(i)length+=Math.hypot(p.x-route[i-1].x,p.z-route[i-1].z);
    return {...p,at:length};
  });
  const enterAt=now+Math.max(390,Math.ceil(400+length*480)),seatedAt=enterAt+MEDITATION_ENTRY_MS;
  const kind=prostrationRoute?'prostration':pad.kind??'meditation';
  return {id:pad.id,kind,from:player.rotation??0,points,length,start:now,enterAt,seatedAt,revision:0,
    action:prostrationRoute?{start:seatedAt,activeAt:seatedAt+prayerRaise}:null};
}

function walk(session,pad,now){
  const t=clamp((now-session.start)/(session.enterAt-session.start));
  const distance=session.length*meditationEase(t),points=session.points;
  let a=points[0],b=points[0];
  for(let i=1;i<points.length;i++){
    a=points[i-1];b=points[i];if(distance<=b.at)break;
  }
  const segment=b.at>a.at?clamp((distance-a.at)/(b.at-a.at)):0;
  const facing=b.at>a.at?Math.atan2(b.x-a.x,b.z-a.z):pad.rotation;
  const heading=session.from+turn(session.from,facing)*meditationEase(t*6);
  return {x:mix(a.x,b.x,segment),y:MEDITATION_FLOOR,z:mix(a.z,b.z,segment),
    rotation:heading+turn(heading,pad.rotation)*meditationEase((t-.66)/.34),
    phase:'approach',entry:0,focus:0,eyeClose:0,gesture:0,breath:0,remaining:0};
}

export function meditationPhase(session,now){
  if(session.exit)return now<session.exit.end?'exit':'standing';
  if(now<session.enterAt)return 'approach';
  if(now<session.seatedAt)return 'enter';
  const action=session.action;
  if(!action)return 'idle';
  if(action.stopAt!=null)return now<action.returnAt?'return':'idle';
  if(now<action.activeAt)return session.kind==='fish'?'pickup':'prepare';
  if(session.kind==='fish')return 'strike';
  if(session.kind==='prostration')return 'prostrate';
  if(now<action.endAt)return 'active';
  return now<action.endAt+completionDuration?'complete':'idle';
}

export function updateMeditationSession(session,command,now){
  const phase=meditationPhase(session,now),revision=session.revision+1;
  if(command==='start'&&phase==='idle'){
    if(session.kind==='prostration')return {...session,revision,action:{start:now,activeAt:now+prayerRaise}};
    const activeAt=now+(session.kind==='fish'?1420:1150);
    return {...session,revision,action:{start:now,activeAt,endAt:session.kind==='fish'?null:activeAt+MEDITATION_DURATION}};
  }
  if(command==='stop'&&['prepare','active','pickup','strike','prostrate'].includes(phase)){
    const action=session.action;
    if(session.kind==='prostration'){
      const clock=Math.max(0,now-action.activeAt),cycle=clock%bowDuration;
      const restAt=now+(cycle>480&&cycle<4440?4440-cycle:0);
      return {...session,revision,action:{...action,stopAt:now,restAt,returnAt:restAt+prayerRelease}};
    }
    return {...session,revision,action:{...action,stopAt:now,returnAt:now+(session.kind==='fish'?1280:completionDuration)}};
  }
  if(command==='stand'&&(phase==='idle'||session.kind!=='prostration'&&['approach','enter'].includes(phase))){
    return {...exitMeditationSession(session,now),revision};
  }
  return null;
}

function prostrationPose(action,now){
  if(!action)return {hands:0,bow:0};
  const time=Math.min(now,action.restAt??now);
  const progress=Math.min(now,action.stopAt??now);
  const raise=meditationEase((progress-action.start)/(action.activeAt-action.start));
  const lower=action.restAt==null?0:meditationEase((now-action.restAt)/prayerRelease);
  const cycle=Math.max(0,time-action.activeAt)%bowDuration;
  return {hands:raise*(1-lower),bow:meditationEase((cycle-480)/1530)*(1-meditationEase((cycle-2480)/1960))};
}

// The same timestamp selects motion and strike sound for every observer.
export function woodenFishPose(action,now){
  if(!action)return null;
  const time=Math.min(now,action.stopAt??now);
  const age=time-action.start;
  const reaching=meditationEase(age/620);
  const grip=meditationEase((age-410)/240);
  const held=age>=650;
  let lift=meditationEase((age-650)/(action.activeAt-action.start-650)),hit=0;
  if(time>=action.activeAt){
    const beat=(time-action.activeAt)%FISH_BEAT;
    hit=beat<=FISH_IMPACT?meditationEase((beat-145)/(FISH_IMPACT-145)):
      1-meditationEase((beat-FISH_IMPACT)/(FISH_BEAT-FISH_IMPACT));
    lift=1;
  }
  const placing=action.stopAt!=null?meditationEase((now-action.stopAt)/820):0;
  const releasing=action.stopAt!=null?meditationEase((now-action.stopAt-825)/390):0;
  return {reaching:reaching*(1-releasing),grip:grip*(1-releasing),held:held&&placing<1,lift:lift*(1-placing),hit};
}

export function sampleMeditation(session,now){
  const pad=meditationCushion(session.id);
  if(now<session.enterAt&&!session.exit)return walk(session,pad,now);
  const exit=session.exit;
  const progress=exit?meditationEase((now-exit.start)/(exit.end-exit.start)):0;
  const entry=exit?exit.entry*(1-progress):clamp((now-session.enterAt)/MEDITATION_ENTRY_MS);
  const step=meditationEase(entry/.42),stance=session.points.at(-1);
  const phase=meditationPhase(session,now),action=session.kind==='meditation'?session.action:null;
  const sampledAt=action?Math.min(now,action.stopAt??now):now;
  const prepare=action?clamp((sampledAt-action.start)/(action.activeAt-action.start)):0;
  const release=action?meditationEase((now-(action.stopAt??action.endAt))/completionDuration):0;
  const focus=exit?0:meditationEase(prepare)*(1-release);
  const eyeClose=exit?0:meditationEase((prepare-.37)/.63)*(1-release);
  const gesture=exit?0:meditationEase((prepare-.09)/.91)*(1-release);
  const breath=.5-.5*Math.cos((now-session.start)*Math.PI*2/5300);
  return {x:mix(stance.x,pad.x,step),y:MEDITATION_FLOOR,z:mix(stance.z,pad.z,step),rotation:pad.rotation,
    entry,focus,eyeClose,gesture,phase,padTop:pad.padTop,
    fish:session.kind==='fish'&&['pickup','strike','return'].includes(phase)?woodenFishPose(session.action,now):null,
    prostration:session.kind==='prostration'?prostrationPose(exit?null:session.action,now):null,
    standingUp:session.kind==='prostration'&&!!exit,
    breath:breath*meditationEase(entry)*(.40+.60*focus),
    remaining:phase==='active'?clamp((action.endAt-now)/MEDITATION_DURATION):0};
}

export function exitMeditationSession(session,now){
  const pose=sampleMeditation(session,now);
  return {...session,exit:{start:now,end:now+Math.max(420,2200*pose.entry),entry:pose.entry,
    focus:pose.focus,eyeClose:pose.eyeClose,gesture:pose.gesture}};
}
