import test from 'node:test';
import assert from 'node:assert/strict';
import {createEventEquipment,chairEnvironmentBlocked} from '../event-equipment.js';
import {roomSpawnPosition,CINEMA_ROOM_IDS,seatPosition,PLAZA_BUILDING_INNER_X,movementInput,
  viewRelativeHeading,shortestAngleDelta} from '../public/js/shared.js';
import {PORTAL_OPEN_MS,PORTAL_TRAVEL_MS,PORTAL_TOTAL_MS,PORTAL_DROP,portalFrame,PORTAL_END,PORTAL_START,CHAIR_LIMIT,FLAG_WAVE_MS,flagWaveFrame} from '../public/js/event-items.js';

function setup(){
  let time=Date.now();
  const trials=new Map(),changes=[],events=[],leases=[],privileged=new Set(['staff']);
  let settings;
  const rooms=new Map(['plaza','gathering',...CINEMA_ROOM_IDS].map(id=>[id,{id,players:new Map()}]));
  const service=createEventEquipment({
    rooms,now:()=>time,
    moderation:{
      eventSettings:()=>settings,
      isPrivileged:actor=>actor==='admin'||privileged.has(actor?.accountId),
      eventPermissions:actor=>actor==='delegate'?['open','schedule','duration']:[],
      saveEventChange:(_,action,target,before,after,next)=>{changes.push({action,target,before,after});settings=next??settings;},
      eventTrial:(user,item)=>trials.get(user+':'+item),
      saveEventTrial:(user,item,trial)=>trials.set(user+':'+item,trial)
    },
    broadcast:(event,data)=>events.push({event,data}),
    sendRoom:(room,event,data)=>events.push({room,event,data}),
    saveAllocations:snapshot=>leases.push(snapshot),
    sendGear:()=>{},sendSeat:()=>{},stopGesture:(_,player)=>{player.emote=null;},
    gestureBusy:player=>player.emote,wave:(_,player)=>{
      player.emote={emote:'flagWave'};return {ok:true};
    }
  });
  const join=(id,account=String(rooms.get(id).players.size+1),offset=0)=>{
    const room=rooms.get(id);
    const player={...roomSpawnPosition(id),accountId:account,id:`${id}-${account}`};
    player.x+=offset;
    room.players.set(player.id,player);
    service.onJoin(player);
    return [room,player];
  };
  const step=(ms=40)=>{time+=ms;service.tick(ms/1000,true);};
  const open=(id,amount=1)=>service.configure('admin',{action:'schedule',id,start:'now',duration:{unit:'minutes',amount}});
  return {rooms,service,step,join,changes,events,leases,open,privileged,get time(){return time;}};
}

test('event gear uses a shared deadline which survives unequipping and joining another room',()=>{
  const f=setup(),[plaza,p]=f.join('plaza');
  const request=(action,item)=>f.service.handle(plaza,p,{action,item});
  assert.equal(request('trial','t1_glasses').error,'EVENT_LOCKED');
  assert.equal(f.service.configure('regular',{action:'schedule',id:'t1_glasses',start:'now',duration:{unit:'minutes',amount:1}}).error,'FORBIDDEN');
  for(const id of ['t1_glasses','t1_flag','t1_wheelchair']){
    assert.equal(f.open(id).ok,true);
  }
  const started=request('trial','t1_glasses');
  f.step(15_000);
  assert.equal(f.service.unequip(plaza,p,'t1_glasses').ok,true);
  assert.equal(p.eventGear.t1_glasses,undefined);
  assert.equal(request('trial','t1_glasses').until,started.until);
  const [waiting,rejoined]=f.join('gathering',p.accountId);
  assert.equal(rejoined.eventGear.t1_glasses,started.until);
  assert.equal(f.service.handle(waiting,rejoined,{action:'trial',item:'t1_wheelchair'}).error,'PLAZA_ONLY');
  assert.equal(f.service.handle(waiting,rejoined,{action:'wave'}).error,'NOT_AVAILABLE');
  assert.equal(request('trial','t1_flag').ok,true);
  assert.equal(request('wave').ok,true);
  assert.equal(request('wave').error,'EMOTE_BUSY');
  assert.equal(f.service.configure('admin',{action:'end',id:'t1_flag'}).ok,true);
  assert.equal(p.emote,null);
  assert.equal(p.eventGear.t1_flag,undefined);
  f.step(46_000);
  assert.equal(p.eventGear.t1_glasses,undefined);
  assert.equal(rejoined.eventGear.t1_glasses,undefined);
  assert.equal(f.changes.at(-1).target,'t1_flag');
});

test('pending portal claims count toward the limit and release is independent per cinema',()=>{
  const f=setup(),[room,first]=f.join('rap1','a',-.6);
  const [,same]=f.join('rap1','a-copy',1);
  same.accountId=first.accountId;
  const [,second]=f.join('rap1','b',3),[,third]=f.join('rap1','c',-3),[,fourth]=f.join('rap1','d',-6);
  assert.equal(f.service.handle(room,first,{action:'claim'}).error,'EVENT_LOCKED');
  assert.equal(f.service.configure('admin',{action:'distribution',id:'rap1',enabled:true}).ok,true);
  const claim=player=>f.service.handle(room,player,{action:'claim'});
  const id=claim(first).id;
  assert.equal(claim(same).error,'ALREADY_ALLOCATED');
  assert.equal(claim(second).ok,true);
  const contenders=[claim(third),claim(fourth)];
  assert.equal(contenders.filter(result=>result.ok).length,1);
  assert.equal(contenders.find(result=>!result.ok).error,'CHAIRS_FULL');
  assert.equal(f.service.layout(room).remaining,0);
  assert.equal(f.service.layout(room).chairs.length,CHAIR_LIMIT);
  assert.ok(f.service.layout(room).chairs.every(chair=>chair.portal?.startedAt===f.time));
  assert.equal(f.service.handle(room,first,{action:'sit',id}).error,'CHAIR_SPAWNING');
  assert.equal(f.service.layout(f.rooms.get('rap2')).enabled,false);
  f.step(PORTAL_TOTAL_MS+1);
  assert.ok(f.service.layout(room).chairs.every(chair=>!chair.portal));
  assert.equal(f.service.handle(room,second,{action:'sit',id}).error,'NO_CHAIR');
  f.service.onLeave(room,first);
  assert.equal(f.service.layout(room).remaining,1);
  assert.equal(claim(fourth).ok,true);
  for(const id of ['rap2','outdoor','t1']){
    const [other,p]=f.join(id);
    assert.equal(f.service.configure('admin',{action:'distribution',id,enabled:true}).ok,true);
    const claim=f.service.handle(other,p,{action:'claim'});
    assert.equal(claim.ok,true);
    assert.equal(f.service.layout(other).remaining,2);
    f.step(PORTAL_TOTAL_MS+1);
    assert.equal(f.service.handle(other,p,{action:'return',id:claim.id}).ok,true);
    assert.equal(f.service.layout(other).chairs[0].portal.phase,'return');
    assert.equal(f.leases.at(-1).find(lease=>lease.id===claim.id).phase,'return');
    assert.equal(f.service.layout(other).remaining,2);
    f.step(PORTAL_TOTAL_MS+1);
    assert.equal(f.service.layout(other).remaining,3);
    assert.ok(!f.leases.at(-1).some(lease=>lease.id===claim.id));
  }
});

test('plaza chair turns toward the requested direction, rolls forward and exits before removal',()=>{
  const f=setup(),[room,player]=f.join('plaza');
  f.open('t1_wheelchair',5);
  const trial=f.service.handle(room,player,{action:'trial',item:'t1_wheelchair'});
  assert.equal(trial.ok,true);
  const getChair=()=>f.service.layout(room).chairs[0];
  const id=getChair().id;
  assert.equal(getChair().portal.type,'horizontal');
  assert.equal(f.service.handle(room,player,{action:'sit',id}).error,'CHAIR_SPAWNING');
  f.step(PORTAL_TOTAL_MS+1);
  assert.equal(f.service.handle(room,player,{action:'sit',id}).ok,true);
  const advance=(heading,ticks,fast=false)=>{
    for(let i=0;i<ticks;i++){f.service.controls(room,player,{heading,fast});f.step();}
  };
  const before=getChair();
  advance(before.rotation,40);
  assert.ok(Math.hypot(getChair().x-before.x,getChair().z-before.z)>1);
  assert.ok(getChair().left>before.left);
  const lateral=before.rotation+Math.PI/2;
  advance(lateral,36);
  const turned=getChair();
  assert.notEqual(turned.left,turned.right);
  assert.ok(Math.abs(shortestAngleDelta(turned.rotation,lateral))<.05);
  assert.ok((turned.x-before.x)*Math.sin(lateral)>.65);
  const opposite=lateral+Math.PI;
  advance(opposite,52);
  assert.ok(Math.abs(shortestAngleDelta(getChair().rotation,opposite))<.05);
  assert.ok((getChair().x-turned.x)*Math.sin(opposite)>.65);
  assert.ok(getChair().left>turned.left&&getChair().right>turned.right);
  const normalSpeed=getChair().speed;
  advance(opposite,20,true);
  assert.ok(getChair().speed>normalSpeed);
  for(let i=0;i<24;i++)f.step();
  assert.equal(getChair().speed,0);
  advance(Math.PI/2,420);
  assert.ok(Math.abs(getChair().x)<PLAZA_BUILDING_INNER_X);
  assert.equal(chairEnvironmentBlocked('plaza',getChair().x,getChair().z),false);
  const exit=f.service.handle(room,player,{action:'exit',id});
  assert.equal(exit.ok,true);
  assert.equal(player.seated,false);
  assert.equal(f.service.layout(room).chairs.length,1);
  assert.ok(Math.hypot(player.x-getChair().x,player.z-getChair().z)>.9);
  assert.equal(f.service.handle(room,player,{action:'sit',id}).ok,true);
  f.step(trial.until-f.time+1);
  assert.equal(player.wheelchairId,null);
  assert.equal(player.seated,false);
  assert.equal(getChair().portal.type,'horizontal');
  assert.equal(getChair().portal.phase,'return');
  f.step(PORTAL_TOTAL_MS+1);
  assert.equal(f.service.layout(room).chairs.length,0);
  assert.equal(player.eventGear.t1_wheelchair,undefined);
  const seat=seatPosition('I7','rap1');
  assert.equal(chairEnvironmentBlocked('rap1',seat.x,seat.z),true);
});

test('delegation, automatic scheduled activation, active extension and expiration are independent of admin gear',()=>{
  const f=setup(),id='t1_glasses';
  const [room,regular]=f.join('plaza','regular'),[,admin]=f.join('plaza','staff');
  assert.equal(f.service.handle(room,admin,{action:'trial',item:id}).ok,true);
  const startsAt=f.time+1_000;
  assert.equal(f.service.configure('delegate',{action:'schedule',id,start:'scheduled',startsAt,
    duration:{unit:'hours',amount:2}}).ok,true);
  assert.equal(f.service.itemAvailability(id).available,false);
  assert.equal(f.service.configure('delegate',{action:'end',id}).error,'FORBIDDEN');
  assert.equal(f.service.configure('delegate',{action:'distribution',id:'t1',enabled:true}).error,'FORBIDDEN');
  f.step(1000);
  assert.equal(f.service.itemAvailability(id).available,true);
  assert.equal(f.service.handle(room,regular,{action:'trial',item:id}).until,startsAt+7_200_000);
  const expiresAt=startsAt+5*86400000;
  assert.equal(f.service.configure('admin',{action:'schedule',id,start:'keep',duration:{unit:'days',expiresAt}}).ok,true);
  assert.equal(regular.eventGear[id],expiresAt);
  f.step(5*86400000);
  assert.equal(f.service.itemAvailability(id).available,false);
  assert.equal(regular.eventGear[id],undefined);
  assert.equal(admin.eventGear[id],Number.MAX_SAFE_INTEGER);
  assert.equal(f.service.adminState('admin').items.find(item=>item.id===id).status,'expired');
});

test('personal admin wheelchairs do not occupy public slots and are revoked after role loss',()=>{
  for(const roomId of CINEMA_ROOM_IDS){
    const f=setup(),[room,admin]=f.join(roomId,'staff');
    assert.equal(f.service.layout(room).enabled,false);
    const result=f.service.handle(room,admin,{action:'trial',item:'t1_wheelchair'});
    assert.equal(result.ok,true,roomId);
    assert.equal(f.service.layout(room).remaining,3);
    assert.equal(f.service.layout(room).chairs[0].source,'personal');
    const [otherRoom,other]=f.join('plaza','staff');
    assert.equal(f.service.handle(otherRoom,other,{action:'trial',item:'t1_wheelchair'}).error,'ALREADY_ALLOCATED');
    f.step(PORTAL_TOTAL_MS+1);
    f.privileged.delete('staff');
    f.service.reconcileEntitlements();
    assert.equal(f.service.layout(room).chairs[0].portal.phase,'return');
    f.step(PORTAL_TOTAL_MS+1);
    assert.equal(f.service.layout(room).remaining,3);
    assert.equal(f.service.layout(room).chairs.length,0);
  }
});

test('the shared walking and wheelchair input uses the camera, latest key and movement modifiers',()=>{
  const camera=key=>viewRelativeHeading({x:1,z:0},key),facing=.45;
  const input=(keys,order={})=>movementInput(keys,order,camera,facing);
  assert.deepEqual(input({KeyW:true}),{heading:Math.PI/2,fast:false,cameraRelative:true});
  assert.deepEqual(input({KeyW:true,KeyS:true},{KeyW:1,KeyS:2}),
    {heading:3*Math.PI/2,fast:false,cameraRelative:true});
  assert.equal(input({KeyA:true,ShiftRight:true}).heading,Math.PI);
  assert.equal(input({KeyD:true,ShiftLeft:true}).heading,0);
  assert.equal(input({KeyD:true,ShiftLeft:true}).fast,true);
  assert.equal(input({KeyD:true,ShiftLeft:true,ControlRight:true}).fast,false);
  assert.equal(input({ArrowUp:true,ArrowLeft:true}).heading,facing);
  assert.equal(input({ArrowDown:true}).heading,facing);
  assert.equal(input({ArrowLeft:true}).heading,-Math.PI/2);
  assert.equal(input({ArrowRight:true}).heading,Math.PI/2);
  assert.equal(input({Space:true}),null);
});

test('portal travel is eased between the opaque opening and its stop, and the flag recovers to idle',()=>{
  assert.equal(portalFrame(0).size,0);
  assert.equal(portalFrame(PORTAL_OPEN_MS).offset,PORTAL_START);
  assert.ok(portalFrame(PORTAL_OPEN_MS+500).offset>PORTAL_START);
  const end=portalFrame(PORTAL_TOTAL_MS);
  assert.ok(Math.abs(end.offset-PORTAL_END)<.000001);
  assert.ok(end.finished);
  assert.equal(end.size,0);
  const halfway=PORTAL_OPEN_MS+PORTAL_TRAVEL_MS/2;
  const close=PORTAL_OPEN_MS+PORTAL_TRAVEL_MS+400;
  const verticalReturn={type:'vertical',phase:'return',distance:PORTAL_END};
  const overhead={type:'horizontal',phase:'arrival'};
  const beneath={type:'horizontal',phase:'return'};
  assert.equal(portalFrame(0,verticalReturn).offset,-PORTAL_END);
  assert.ok(portalFrame(halfway,verticalReturn).roll>0);
  for(const portal of [{type:'vertical',phase:'arrival'},verticalReturn]){
    const frame=portalFrame(close,portal);
    assert.ok(frame.rotation>0&&frame.size>0&&frame.size<1&&frame.closing>0);
  }
  assert.equal(portalFrame(0,overhead).offset,PORTAL_DROP);
  assert.equal(portalFrame(halfway,overhead).offset,PORTAL_DROP/2);
  assert.equal(portalFrame(halfway,overhead).roll,0);
  assert.equal(portalFrame(PORTAL_TOTAL_MS,beneath).offset,-PORTAL_DROP);
  assert.equal(flagWaveFrame(0).lift,0);
  assert.equal(flagWaveFrame(1600).lift,1);
  assert.ok(Math.abs(flagWaveFrame(2080).sweep)>.1);
  assert.equal(flagWaveFrame(FLAG_WAVE_MS).lift,0);
});
