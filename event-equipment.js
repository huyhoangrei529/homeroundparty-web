import {randomUUID} from 'node:crypto';
import {t1SideRailBlocked} from './public/js/oxygen.js';
import {t1DoorWallBlocked} from './public/js/t1-doors.js';
import {inIcu} from './public/js/t1-icu-layout.js';
import {
  CINEMA_ROOM_IDS, SEAT_IDS, roomSpawnPosition, seatPosition, plazaFurnitureBlocked, indoorWorldFloor,t1StageWalkBlocked,
  outdoorGroundHeight, isOutdoorBarBlocked, isOutdoorRailBlocked, isOutdoorRockBlocked,
  isOutdoorStageBlocked, isIndoorStageBlocked, OUTDOOR_WORLD_MIN_X, OUTDOOR_FLOOR_HALF_WIDTH,
  OUTDOOR_DECK_START, OUTDOOR_DECK_END, indoorWallHalfWidth, INDOOR_REAR_WALL_Z,
  INDOOR_ROW_J_REAR_OFFSET, PLAZA_BUILDING_INNER_X, PLAZA_REAR_WALK_LIMIT, PLAZA_FRONT_BOUNDARY, shortestAngleDelta
} from './public/js/shared.js';
import {
  EVENT_ITEMS, CHAIR_LIMIT, CHAIR_COLLISION_RADIUS, CHAIR_HALF_TRACK, PORTAL_START, PORTAL_END,
  PORTAL_RADIUS, PORTAL_TOTAL_MS, PORTAL_DROP, eventStatus, eventWindow
} from './public/js/event-items.js';

const WHEELCHAIR = 't1_wheelchair';
const itemIds = new Set(EVENT_ITEMS.map(item=>item.id));
const ok = fields => ({ok:true,...fields});
const fail = error => ({ok:false,error});
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const stepToward = (value,target,max) => value+Math.max(-max,Math.min(max,target-value));
const heading = angle => Math.atan2(Math.sin(angle),Math.cos(angle));
const seatBoxes = Object.fromEntries(CINEMA_ROOM_IDS.map(roomId=>[
  roomId,SEAT_IDS.map(id=>{
    const seat=seatPosition(id,roomId),paired=id.startsWith('J');
    return {x:seat.x,z:seat.z,half:paired?.56:.57,
      front:.89,rear:paired&&roomId!=='outdoor'?INDOOR_ROW_J_REAR_OFFSET+.12:.80};
  })
]));

function floorAt(roomId,x,z){
  if(roomId==='plaza')return 0;
  if(roomId==='t1'&&inIcu(x,z))return 0;
  return roomId==='outdoor'?outdoorGroundHeight(x,z,true):indoorWorldFloor(x,z,roomId,true);
}

export function chairEnvironmentBlocked(roomId,x,z,r=CHAIR_COLLISION_RADIUS){
  const rectangle=(cx,cz,halfX,halfZ)=>Math.abs(x-cx)<halfX+r&&Math.abs(z-cz)<halfZ+r;
  if(roomId==='plaza'){
    return Math.abs(x)+r>PLAZA_BUILDING_INNER_X||z-r<PLAZA_REAR_WALK_LIMIT||z+r>PLAZA_FRONT_BOUNDARY||
      plazaFurnitureBlocked(x,z,r)||rectangle(0,-16,3,1.5)||rectangle(0,0,1.5,1.5);
  }
  if(!seatBoxes[roomId])return true;
  if(seatBoxes[roomId].some(seat=>Math.abs(x-seat.x)<seat.half+r&&z-seat.z>-seat.front-r&&z-seat.z<seat.rear+r))return true;
  if(roomId==='outdoor'){
    if(x-r<OUTDOOR_WORLD_MIN_X||x+r>OUTDOOR_FLOOR_HALF_WIDTH||z-r<OUTDOOR_DECK_START||z+r>OUTDOOR_DECK_END||
        isOutdoorRockBlocked(x,z,r))return true;
    return [[0,0],[-r,0],[r,0],[0,-r],[0,r],[-r*.7,-r*.7],[-r*.7,r*.7]].some(([dx,dz])=>
      isOutdoorStageBlocked(x+dx,z+dz)||isOutdoorBarBlocked(x+dx,z+dz)||isOutdoorRailBlocked(x+dx,z+dz));
  }
  const wallBlocked=roomId==='t1'?t1DoorWallBlocked(x,z,r):Math.abs(x)+r>indoorWallHalfWidth(roomId);
  return wallBlocked||z+r>INDOOR_REAR_WALL_Z||z-r<-22||
    (roomId==='t1'?t1SideRailBlocked(x,z,r)||t1StageWalkBlocked(x,z,r):
      isIndoorStageBlocked(x,z-r,roomId)||isIndoorStageBlocked(x,z+r,roomId));
}

function offsets(angle,d){
  return {x:Math.sin(angle)*d,z:Math.cos(angle)*d};
}

function at(position,angle,d){
  const offset=offsets(angle,d);
  return {x:position.x+offset.x,z:position.z+offset.z};
}

export function createEventEquipment({rooms,moderation,floorEquipment=()=>[],doorBlocked=()=>false,ownsItem=()=>false,saveAllocations=()=>{},
  broadcast,sendRoom,sendGear,sendSeat,stopGesture,wave,gestureBusy,now=Date.now}){
  const saved=moderation.eventSettings();
  const settings={
    items:Object.fromEntries(EVENT_ITEMS.map(({id})=>[id,saved?.items?.[id]??null])),
    cinemas:Object.fromEntries(CINEMA_ROOM_IDS.map(id=>[id,saved?.cinemas?.[id]===true]))
  };
  const fleets=new Map([...rooms.keys()].map(id=>[id,new Map()]));
  const dirtyMotion=new Set();
  let allocationsDirty=false,allocationSignature='[]',allocationRetryAt=0;
  function persistAllocations(){
    if(!allocationsDirty||now()<allocationRetryAt)return;
    const snapshot=[...fleets].flatMap(([roomId,fleet])=>[...fleet.values()].map(chair=>({
      id:chair.id,roomId,accountId:chair.accountId,source:chair.source,occupied:!!chair.occupant,
      phase:chair.portal?.phase??'ready',startedAt:chair.portal?.startedAt??null
    })));
    const signature=JSON.stringify(snapshot);
    try{
      if(signature!==allocationSignature)saveAllocations(snapshot);
      allocationSignature=signature;allocationsDirty=false;
    }catch(error){
      allocationRetryAt=now()+1000;
      console.error('Could not persist wheelchair allocations',error.code||error.name);
    }
  }
  const publicChair=chair=>({
    id:chair.id,ownerId:chair.ownerId,occupant:chair.occupant,x:chair.x,y:chair.y,z:chair.z,rotation:chair.rotation,
    speed:chair.speed,turn:chair.turn,left:chair.left,right:chair.right,portal:chair.portal,source:chair.source
  });
  const privileged=player=>!!player?.accountId&&moderation.isPrivileged(player);
  const publicFleet=room=>[...fleets.get(room.id).values()].filter(chair=>chair.source==='public');
  const permissionList=actor=>moderation.eventPermissions?.(actor)??[];
  function itemAvailability(id,time=now()){
    const schedule=settings.items[id],available=eventStatus(schedule,time)==='active';
    return {available,expiresAt:available?schedule.expiresAt:null};
  }
  function availability(time=now()){
    return Object.fromEntries(EVENT_ITEMS.map(({id})=>[id,itemAvailability(id,time)]));
  }
  let publishedAvailability=JSON.stringify(availability());
  let transitionSignature='',transitionRetryAt=0;
  function persistTransitions(time){
    if(time<transitionRetryAt)return;
    const transitions=Object.entries(settings.items).flatMap(([itemId,schedule])=>{
      if(!schedule||schedule.endedAt||time<schedule.startsAt)return [];
      const start={itemId,scheduleId:schedule.id,phase:'activated',at:schedule.startsAt};
      return time<schedule.expiresAt?[start]:[start,{...start,phase:'expired',at:schedule.expiresAt}];
    });
    const signature=JSON.stringify(transitions);
    if(signature===transitionSignature)return;
    try{
      moderation.recordEventTransitions?.(transitions);
      transitionSignature=signature;
    }catch(error){
      transitionRetryAt=time+1000;
      console.error('Could not audit equipment schedule transitions',error.code||error.name);
    }
  }
  function publishAvailability(time=now()){
    persistTransitions(time);
    const items=availability(time),next=JSON.stringify(items);
    if(next===publishedAvailability)return;
    publishedAvailability=next;
    reconcileEntitlements();
    broadcast('event:settings',{items});
  }
  function layout(room){
    const chairs=[...(fleets.get(room.id)?.values()||[])];
    return {roomId:room.id,enabled:settings.cinemas[room.id]===true,
      remaining:Math.max(0,CHAIR_LIMIT-publicFleet(room).length),
      chairs:chairs.map(publicChair),serverTime:now()};
  }
  function adminState(actor){
    const time=now();
    return {serverTime:time,permissions:permissionList(actor),delegates:moderation.eventDelegates?.(actor)??[],
      items:EVENT_ITEMS.map(({id,name})=>({id,name,schedule:settings.items[id],status:eventStatus(settings.items[id],time)})),
      cinemas:moderation.isPrivileged(actor)?CINEMA_ROOM_IDS.map(id=>{
      const room=rooms.get(id), state=layout(room);
      return {id,enabled:state.enabled,remaining:state.remaining,
        allocations:state.chairs.filter(chair=>chair.source==='public').map(chair=>({id:chair.id,owner:room.players.get(chair.ownerId)?.name||'Khách',
          occupied:!!chair.occupant,spawning:!!chair.portal}))};
    }):[]};
  }
  function publish(room){
    allocationsDirty=true;
    persistAllocations();
    dirtyMotion.delete(room.id);
    sendRoom(room.id,'event:chairs',layout(room));
    if(CINEMA_ROOM_IDS.includes(room.id))broadcast('event:allocation',{roomId:room.id});
  }
  function setEquipment(room,player,item,until){
    const gear=player.eventGear??={};
    if(until)gear[item]=until;
    else delete gear[item];
    if(item==='t1_flag'&&!until&&player.emote?.emote==='flagWave')stopGesture(room,player);
    sendGear(room,player);
  }
  function onJoin(player){
    player.eventGear={};
    if(!player.accountId)return;
    for(const {id} of EVENT_ITEMS){
      if(id===WHEELCHAIR)continue;
      const grant=entitlement(player,id),trial=moderation.eventTrial(player.accountId,id);
      if(usesGrant(trial,grant))player.eventGear[id]=grant.until;
    }
  }
  function entitlement(player,id,time=now()){
    if(!player.accountId)return null;
    if(privileged(player)||ownsItem(player,id))return {until:Number.MAX_SAFE_INTEGER,scheduleId:null};
    const schedule=settings.items[id];
    return eventStatus(schedule,time)==='active'?{until:schedule.expiresAt,scheduleId:schedule.id}:null;
  }
  function usesGrant(trial,grant){
    return !!(trial?.active&&grant&&(trial.scheduleId===grant.scheduleId||
      !Object.hasOwn(trial,'scheduleId')&&trial.until>now()));
  }
  function openFloor(room,point,r,skipChair,skipPlayer,{flat=false,prior}={}){
    const {x,z}=point,y=floorAt(room.id,x,z);
    if(chairEnvironmentBlocked(room.id,x,z,r)||doorBlocked(room.id,x,z,r))return false;
    if(floorEquipment(room.id).some(prop=>Math.abs(prop.y-floorAt(room.id,x,z))<.35&&Math.hypot(x-prop.x,z-prop.z)<r+prop.radius))return false;
    if(flat&&(Math.abs(floorAt(room.id,x,z-r*.68)-y)>.08||Math.abs(floorAt(room.id,x,z+r*.68)-y)>.08))return false;
    const next={x,z};
    for(const chair of fleets.get(room.id).values()){
      if(chair===skipChair)continue;
      if(Math.abs(y-chair.y)<.8&&distance(next,chair)<r+CHAIR_COLLISION_RADIUS)return false;
      if(chair.portal?.type==='vertical'){
        const start=at(chair.portal,chair.portal.rotation,
          chair.portal.phase==='return'?-chair.portal.distance:PORTAL_START);
        if(distance(next,chair.portal)<r+PORTAL_RADIUS||distance(next,start)<r+CHAIR_COLLISION_RADIUS)return false;
      }
    }
    for(const player of room.players.values()){
      if(player===skipPlayer||Math.abs(y-player.y)>.85)continue;
      const gap=distance(next,player);
      if(gap<r+.31&&(!prior||gap<distance(prior,player)))return false;
    }
    return true;
  }
  function locate(room,player,vertical){
    const candidates=[];
    for(const radius of [1.8,2.6,3.5,4.6,6,8,11,15,21,28,36]){
      for(let i=0;i<16;i++){
        const angle=player.rotation+i*Math.PI/8;
        candidates.push({point:at(player,angle,radius),angle});
      }
    }
    // A roomy end of the auditorium is preferable to blocking a narrow aisle.
    const stageRow=room.id==='plaza'?0:seatPosition('A1',room.id).z;
    for(const {point,angle} of candidates){
      if(vertical&&point.z>stageRow-1.65)continue;
      if(!openFloor(room,point,PORTAL_RADIUS,null,null,{flat:true}))continue;
      if(!vertical)return {...point,y:floorAt(room.id,point.x,point.z),rotation:angle};
      for(const turn of [Math.PI,3*Math.PI/4,-3*Math.PI/4,Math.PI/2,-Math.PI/2,0]){
        const rotation=heading(angle+turn),y=floorAt(room.id,point.x,point.z);
        const clear=[PORTAL_START,-.65,0,.55,PORTAL_END].every(d=>{
          const p=at(point,rotation,d);
          return Math.abs(floorAt(room.id,p.x,p.z)-y)<.08&&
            openFloor(room,p,CHAIR_COLLISION_RADIUS,null,null,{flat:true});
        });
        if(clear)return {...point,y,rotation};
      }
    }
    return null;
  }
  function allocate(room,player,source,grant){
    const vertical=source==='public',spawn=locate(room,player,vertical);
    if(!spawn)return null;
    const world=vertical?at(spawn,spawn.rotation,PORTAL_END):spawn;
    const portal={...spawn,y:spawn.y+(vertical?0:PORTAL_DROP),type:vertical?'vertical':'horizontal',
      phase:'arrival',startedAt:now()};
    return {id:randomUUID(),accountId:player.accountId,ownerId:player.id,occupant:null,
      x:world.x,y:spawn.y,z:world.z,rotation:spawn.rotation,portal,source,scheduleId:grant?.scheduleId,
      speed:0,turn:0,left:0,right:0,input:null,targetHeading:spawn.rotation};
  }
  function add(room,chair){
    fleets.get(room.id).set(chair.id,chair);
    publish(room);
  }
  function trial(room,player,item){
    if(!itemIds.has(item))return fail('INVALID_ITEM');
    const grant=entitlement(player,item);
    if(!grant)return fail('EVENT_LOCKED');
    if(item===WHEELCHAIR&&room.id!=='plaza'&&!(privileged(player)&&CINEMA_ROOM_IDS.includes(room.id)))return fail('PLAZA_ONLY');
    if(item===WHEELCHAIR&&[...fleets.values()].some(fleet=>[...fleet.values()].some(chair=>
      chair.source==='personal'&&chair.accountId===player.accountId)))return fail('ALREADY_ALLOCATED');
    if(item==='t1_flag'&&player.wheelchairId)return fail('STAND_FIRST');
    const chair=item===WHEELCHAIR?allocate(room,player,'personal',grant):null;
    if(item===WHEELCHAIR&&!chair)return fail('NO_SPAWN_SPACE');
    if(!chair)moderation.saveEventTrial(player.accountId,item,{...grant,active:true});
    setEquipment(room,player,item,grant.until);
    if(chair)add(room,chair);
    return ok({until:grant.until,id:chair?.id});
  }
  function claim(room,player){
    if(!settings.cinemas[room.id])return fail('EVENT_LOCKED');
    const fleet=publicFleet(room);
    if(fleet.some(chair=>chair.accountId===player.accountId))return fail('ALREADY_ALLOCATED');
    if(fleet.length>=CHAIR_LIMIT)return fail('CHAIRS_FULL');
    const chair=allocate(room,player,'public');
    if(!chair)return fail('NO_SPAWN_SPACE');
    add(room,chair);
    return ok({id:chair.id});
  }
  function stand(room,player,chair){
    if(!chair||chair.occupant!==player.id)return false;
    let position;
    for(const radius of [1.02,1.42,1.9,2.5,3.8,5.5,8,12,18,26]){
      for(const angle of [Math.PI/2,-Math.PI/2,Math.PI,0,Math.PI/4,-Math.PI/4,3*Math.PI/4,-3*Math.PI/4]){
        const p=at(chair,chair.rotation+angle,radius);
        if(chair.portal?.phase==='return'&&chair.portal.type==='vertical'&&distance(p,chair.portal)<PORTAL_RADIUS+.3)continue;
        if(openFloor(room,p,.31,chair,player)){position=p;break;}
      }
      if(position)break;
    }
    position??=roomSpawnPosition(room.id);
    chair.occupant=null;
    chair.speed=chair.turn=0;
    chair.input=null;
    chair.targetHeading=chair.rotation;
    Object.assign(player,{...position,y:floorAt(room.id,position.x,position.z),
      wheelchairId:null,seated:false,lastMoveAt:now()});
    stopGesture(room,player);
    sendSeat(room,player);
    return true;
  }
  function remove(room,chair,leaving=false){
    if(!chair)return;
    const player=room.players.get(chair.occupant);
    fleets.get(room.id).delete(chair.id);
    if(player&&!leaving)stand(room,player,chair);
    const recipient=room.players.get(chair.ownerId);
    if(chair.source==='personal'&&recipient?.eventGear?.[WHEELCHAIR])setEquipment(room,recipient,WHEELCHAIR,null);
    publish(room);
  }
  function returnPortal(room,chair,player){
    if(chair.source==='personal')return {x:chair.x,y:chair.y+.017,z:chair.z,rotation:chair.rotation,
      type:'horizontal',phase:'return',startedAt:now()};
    const dismounting=chair.occupant===player?.id?player:null;
    for(const distance of [PORTAL_END,1.06]){
      for(const turn of [0,Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2,3*Math.PI/4,-3*Math.PI/4,Math.PI]){
        const rotation=heading(chair.rotation+turn),center=at(chair,rotation,distance);
        if(!openFloor(room,center,PORTAL_RADIUS,chair,dismounting,{flat:true}))continue;
        const clear=[.5,distance,distance+.45,distance-PORTAL_START].every(offset=>{
          const p=at(chair,rotation,offset);
          return Math.abs(floorAt(room.id,p.x,p.z)-chair.y)<.08&&
            openFloor(room,p,CHAIR_COLLISION_RADIUS,chair,dismounting,{flat:true});
        });
        if(clear)return {...center,y:chair.y,rotation,distance,type:'vertical',phase:'return',startedAt:now()};
      }
    }
    return null;
  }
  function beginReturn(room,chair){
    if(chair.portal)return fail('CHAIR_SPAWNING');
    const portal=returnPortal(room,chair,room.players.get(chair.ownerId));
    if(!portal){
      chair.retryReturnAt=now()+500;
      return fail('NO_SPAWN_SPACE');
    }
    chair.portal=portal;
    const occupant=room.players.get(chair.occupant);
    if(occupant)stand(room,occupant,chair);
    publish(room);
    return ok();
  }
  function reconcileEntitlements(){
    for(const room of rooms.values()){
      for(const player of room.players.values())for(const id of Object.keys(player.eventGear??{})){
        if(id===WHEELCHAIR)continue;
        const grant=entitlement(player,id),trial=moderation.eventTrial(player.accountId,id);
        const until=usesGrant(trial,grant)?grant.until:null;
        if((player.eventGear[id]??null)!==until)setEquipment(room,player,id,until);
      }
      for(const chair of fleets.get(room.id).values()){
        if(chair.source!=='personal')continue;
        const player=room.players.get(chair.ownerId),grant=player&&entitlement(player,WHEELCHAIR);
        if(!grant||(!privileged(player)&&(room.id!=='plaza'||chair.scheduleId!==grant.scheduleId))){
          chair.retire=true;
          if(!chair.portal)beginReturn(room,chair);
        }else if(!chair.retire&&player.eventGear[WHEELCHAIR]!==grant.until){
          setEquipment(room,player,WHEELCHAIR,grant.until);
        }
      }
    }
  }
  function configure(actor,data){
    const full=moderation.isPrivileged(actor),permissions=new Set(permissionList(actor));
    const can=key=>full||permissions.has(key);
    if(!full&&!permissions.size)return fail('FORBIDDEN');
    if(data.action==='remove'){
      if(!full)return fail('FORBIDDEN');
      const room=rooms.get(data.roomId),chair=room&&fleets.get(room.id).get(data.id);
      if(!chair||chair.source!=='public')return fail('NO_CHAIR');
      if(chair.portal)return fail('CHAIR_SPAWNING');
      if(!returnPortal(room,chair,room.players.get(chair.ownerId)))return fail('NO_SPAWN_SPACE');
      moderation.saveEventChange(actor,'remove',room.id,publicChair(chair),null);
      beginReturn(room,chair);
      return ok(adminState(actor));
    }
    let scope,value;
    const at=now(),before=settings.items[data.id],status=eventStatus(before,at);
    const live=status==='active'||status==='scheduled';
    if(itemIds.has(data.id)&&data.action==='schedule'){
      if(!can(live?'edit':'open')||data.start==='now'&&!can('open')||data.start==='scheduled'&&!can('schedule')||
          data.duration!==undefined&&!can('duration'))return fail('FORBIDDEN');
      if(!live&&(data.start==='keep'||data.duration===undefined))return fail('INVALID_DURATION');
      if(live&&status==='active'&&data.start!=='keep'&&!can('end'))return fail('FORBIDDEN');
      const window=eventWindow(data,at,live?before:null);
      if(!window)return fail('INVALID_DURATION');
      if(live&&status==='active'&&window.startsAt===before.startsAt&&window.expiresAt<before.expiresAt&&!can('end')){
        return fail('FORBIDDEN');
      }
      const sameWindow=live&&(status==='scheduled'||window.startsAt===before.startsAt);
      scope='items';value={id:sameWindow?before.id:randomUUID(),...window,createdAt:live?before.createdAt:at,
        createdBy:live?before.createdBy:actor.accountId,updatedAt:at,updatedBy:actor.accountId};
    }else if(itemIds.has(data.id)&&data.action==='end'){
      if(!can('end'))return fail('FORBIDDEN');
      if(!live)return fail('EVENT_LOCKED');
      scope='items';value={...before,endedAt:at,updatedAt:at,updatedBy:actor.accountId};
    }else if(data.action==='distribution'&&CINEMA_ROOM_IDS.includes(data.id)&&typeof data.enabled==='boolean'){
      if(!full)return fail('FORBIDDEN');
      scope='cinemas';value=data.enabled;
    }else return fail('INVALID_ACTION');
    const next={...settings,[scope]:{...settings[scope],[data.id]:value}};
    moderation.saveEventChange(actor,data.action,data.id,settings[scope][data.id],value,next);
    Object.assign(settings,next);
    if(scope==='items'){
      publishAvailability();
      broadcast('event:schedules',{itemId:data.id});
    }else{
      const room=rooms.get(data.id);
      for(const chair of publicFleet(room)){
        if(value||chair.portal?.phase==='return')continue;
        chair.retire=true;
        if(!chair.portal)beginReturn(room,chair);
      }
      publish(room);
    }
    return ok(adminState(actor));
  }
  function handle(room,player,data){
    const {action,item,id}=data;
    if(action==='trial')return trial(room,player,item);
    if(action==='claim')return claim(room,player);
    if(action==='wave'){
      if(!(player.eventGear?.t1_flag>now())||!entitlement(player,'t1_flag')||
          player.wheelchairId||player.seated||player.sitSpot||player.seatAction)return fail('NOT_AVAILABLE');
      return gestureBusy(player)?fail('EMOTE_BUSY'):wave(room,player);
    }
    const chair=fleets.get(room.id).get(id);
    if(!chair||chair.ownerId!==player.id||chair.accountId!==player.accountId)return fail('NO_CHAIR');
    if(action==='return')return beginReturn(room,chair);
    if(chair.portal)return fail('CHAIR_SPAWNING');
    if(action==='exit'){
      if(!stand(room,player,chair))return fail('NO_CHAIR');
      publish(room);return ok();
    }
    if(action==='sit'){
      if(chair.occupant||player.seated||player.sitSpot||player.seatAction)return fail('OCCUPIED');
      if(distance(chair,player)>2.05||Math.abs(chair.y-player.y)>.8)return fail('TOO_FAR');
      stopGesture(room,player);
      Object.assign(player,{wheelchairId:chair.id,seated:true,x:chair.x,y:chair.y,z:chair.z,rotation:chair.rotation});
      chair.occupant=player.id;
      sendSeat(room,player);publish(room);return ok();
    }
    return fail('INVALID_ACTION');
  }
  function unequip(room,player,item){
    if(!itemIds.has(item)||item===WHEELCHAIR)return fail('INVALID_ITEM');
    const trial=moderation.eventTrial(player.accountId,item);
    if(trial?.active)moderation.saveEventTrial(player.accountId,item,{...trial,active:false});
    for(const current of rooms.values()){
      for(const other of current.players.values())if(other.accountId===player.accountId)setEquipment(current,other,item,null);
    }
    return ok();
  }
  function controls(room,player,data){
    const chair=fleets.get(room.id).get(player.wheelchairId);
    if(!chair||chair.occupant!==player.id||chair.ownerId!==player.id||chair.portal)return;
    if(Number.isFinite(data.heading)){
      chair.targetHeading=heading(data.heading);
      chair.input={fast:data.fast===true,at:now()};
    }else chair.input=null;
  }
  function onLeave(room,player){
    if(!player?.accountId)return;
    for(const chair of fleets.get(room.id).values())if(chair.ownerId===player.id)remove(room,chair,true);
  }
  function blocksWalk(room,player,pos){
    return [...fleets.get(room.id).values()].some(chair=>{
      const collision=(p,r)=>distance(pos,p)<r+.28&&distance(pos,p)<distance(player,p);
      return Math.abs(chair.y-player.y)<.8&&
        (collision(chair,CHAIR_COLLISION_RADIUS)||chair.portal?.type==='vertical'&&collision(chair.portal,PORTAL_RADIUS));
    });
  }
  function tick(dt,broadcastFrame){
    const time=now();
    publishAvailability(time);
    persistAllocations();
    for(const room of rooms.values()){
      let moved=false;
      for(const chair of fleets.get(room.id).values()){
        if(chair.portal){
          if(time-chair.portal.startedAt>=PORTAL_TOTAL_MS){
            if(chair.portal.phase==='return')remove(room,chair);
            else{
              const travelled=chair.portal.type==='vertical'?PORTAL_END-PORTAL_START:0;
              chair.left+=travelled;chair.right+=travelled;
              chair.portal=null;
              if(chair.retire)beginReturn(room,chair);
              else publish(room);
            }
          }
          continue;
        }
        if(chair.retire&&time>=(chair.retryReturnAt??0)&&beginReturn(room,chair).ok)continue;
        const player=room.players.get(chair.occupant);
        if(!player)continue;
        const input=time-(chair.input?.at??-Infinity)<320?chair.input:null;
        const error=shortestAngleDelta(chair.rotation,chair.targetHeading);
        const maxTurn=chair.speed>1.5?3.3:4.4;
        const wantedTurn=Math.sign(error)*Math.min(maxTurn,Math.abs(error)/dt);
        let yaw=stepToward(chair.turn,wantedTurn,15*dt);
        if(Math.abs(yaw*dt)>Math.abs(error)&&Math.sign(yaw)===Math.sign(error))yaw=error/dt;
        if(Math.abs(error)<1e-5)yaw=0;
        const targetSpeed=input?(input.fast?3.225:2.15)*Math.max(0,Math.cos(error)):0;
        const speed=stepToward(chair.speed,targetSpeed,(targetSpeed>chair.speed?3.1:4.6)*dt);
        if(!speed&&!yaw&&!chair.speed&&!chair.turn)continue;
        const next=at(chair,chair.rotation+yaw*dt/2,speed*dt);
        const nextY=floorAt(room.id,next.x,next.z);
        const translate=(!speed||Math.abs(nextY-chair.y)<.09)&&
          openFloor(room,next,CHAIR_COLLISION_RADIUS,chair,player,{flat:true,prior:chair});
        const nextSpeed=translate?speed:0;
        moved||=nextSpeed!==chair.speed||yaw!==chair.turn||!!yaw||!!nextSpeed;
        chair.speed=nextSpeed;
        chair.turn=yaw;
        chair.rotation=heading(chair.rotation+yaw*dt);
        if(translate)Object.assign(chair,next,{y:nextY});
        chair.left+=(chair.speed-yaw*CHAIR_HALF_TRACK)*dt;
        chair.right+=(chair.speed+yaw*CHAIR_HALF_TRACK)*dt;
        Object.assign(player,{x:chair.x,y:chair.y,z:chair.z,rotation:chair.rotation,lastMoveAt:time});
      }
      if(moved)dirtyMotion.add(room.id);
      if(broadcastFrame&&dirtyMotion.delete(room.id))sendRoom(room.id,'event:chairs',layout(room));
    }
  }
  return {availability,itemAvailability,layout,adminState,configure,onJoin,onLeave,handle,unequip,controls,blocksWalk,tick,reconcileEntitlements};
}
