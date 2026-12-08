import {makeTowerState,loadTowerState,commandTowerState} from './tower-playback.js';
import {towerTargets} from './public/js/tower-state.js';
import express from 'express';
import http from 'node:http';
import { Server } from 'socket.io';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import {installGoogleAuth} from './google-auth.js';
import {createChatFilter} from './chat-filter.js';
import {createGeminiReviewer} from './gemini-moderation.js';
import {inspectHlsMetadata} from './hls-metadata.js';
import {defaultHostPlayback,planCinemaAction,planCinemaCompletion,planCinemaReplay,applyMediaObservation,currentPlaybackPosition} from './cinema-playback.js';
import {createCinemaActivity,syncQueueEligibility,voteCinemaQueue,
  expireCinemaPoll,updateCinemaPoll,cinemaActivitySnapshot,cinemaPersonalActivity} from './cinema-activities.js';
import {createModeration,OWNER_EMAIL,trustedClientIp} from './moderation.js';
import { clampPosition, cinemaFloorHeight, isIndoorStageBlocked, isOutdoorStageBlocked, isOutdoorBarBlocked, isOutdoorRailBlocked, isValidVideoId, cleanText, SEAT_IDS, OUTDOOR_BAR_STOOL_IDS, normalizeSeatId, seatPosition, seatSittingPosition, seatStandingPosition, roomSpawnPosition, isWithinSeatRange, OUTDOOR_FLOOR_HALF_WIDTH, OUTDOOR_DECK_START, OUTDOOR_DECK_END, OUTDOOR_WORLD_MIN_X, CINEMA_ROOM_IDS, GATHERING_SEAT_IDS, GATHERING_BOUNDS, PLAZA_CHARACTER_HEIGHT, OUTDOOR_BAR_AWNING_Y, gatheringBlocked, gatheringFloorHeight, outdoorGroundHeight, isOutdoorRockBlocked, plazaBenchPosition, plazaFurnitureBlocked, INDOOR_REAR_WALL_Z, INDOOR_ROW_J_REAR_OFFSET, PLAZA_INTERACTIVE_HALF, PLAZA_FRONT_BOUNDARY, PLAZA_REAR_WALK_LIMIT } from './public/js/shared.js';
import { detectMediaSource, officialEmbedUrl, validMediaUrl } from './public/js/media-sources.js';
import { ACTION_DURATIONS, isSeatedGesture, entersSeatActionSpace } from './public/js/avatar-actions.js';
import {createEventEquipment} from './event-equipment.js';
import {EVENT_ITEMS} from './public/js/event-items.js';
import {T1_CINEMA_ID,T1_CINEMA_MAX_PLAYERS,isT1Action,t1CinemaSettings,t1ActionEnabled} from './public/js/t1-cinema.js';
import {createShop} from './shop.js';
import {createMissions,configureMilestones,missionPeriod} from './missions.js';
import {createCinemaEffects} from './cinema-effects.js';
import {createOxygenEquipment} from './oxygen-equipment.js';
import {oxygenCanMove,t1SideRailBlocked,oxygenSeatStance} from './public/js/oxygen.js';
import {indoorWallHalfWidth,indoorWorldFloor,indoorPostureFrontLimit,t1StageRouteBlocked} from './public/js/shared.js';
import {CHEST_FADE,POSTURE_ACTIONS,CRAWL_SPEED,postureTimeline,postureTarget,postureBusy,postureClear,crawlRouteClear} from './public/js/character-postures.js';
import {footrestAmount,footrestBlocks,INDOOR_SEAT_FRONT_OFFSET,INDOOR_ROW_J_UNIT_WIDTH,OUTDOOR_SEAT_FRONT_OFFSET,OUTDOOR_SEAT_EDGE_X,OUTDOOR_ROW_J_UNIT_WIDTH,
  OUTDOOR_BAR_CENTER_Z,OUTDOOR_BAR_COUNTER_CENTER_X,OUTDOOR_BAR_LENGTH_Z} from './public/js/shared.js';
import {CHAIR_COLLISION_RADIUS} from './public/js/event-items.js';
import {T1_DOORS,T1_DOOR_OPEN_ANGLE,initialT1DoorStates,t1DoorInRange,t1DoorPose,t1DoorSweepBlocked,
  t1DoorsBlock,t1DoorInteraction,t1DoorActor,t1DoorWallBlocked,t1DoorLeafBlocked,T1_DOOR_ACTION,
  MEDITATION_DOOR_CLOSE_DELAY,t1DoorwayOverlaps} from './public/js/t1-doors.js';
import {ICU_ROOM,ICU_BOUNDS,inIcu} from './public/js/t1-icu-layout.js';
import {MEDITATION_ROOM,MEDITATION_STEP_X,MEDITATION_SHOE_LINE,MEDITATION_FLOOR,MEDITATION_FOOTWEAR_STEP_BACK,
  meditationCushion,inMeditation,inMeditationLanding,meditationGround,meditationOccupantBlocked,meditationFootwearBusy,
  meditationAudioInside,meditationWheelchairBlocked,meditationShoeCrossing,meditationFootwearReady} from './public/js/meditation-layout.js';
import {createMeditationSession,sampleMeditation,updateMeditationSession,findProstrationCushion} from './public/js/meditation-session.js';
import {createIcuSystem} from './icu-system.js';

try {process.loadEnvFile?.();} catch (error) {if (error.code !== 'ENOENT') throw error;}
 
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.PUBLIC_ORIGIN || true }, pingInterval: 10000, pingTimeout: 20000 });
const PORT = Number(process.env.PORT || 3000);
const SITE_ORIGIN=new URL(process.env.PUBLIC_ORIGIN||'http://localhost:'+PORT).origin;
const trustedProxies=(process.env.TRUSTED_PROXY_CIDRS||'').split(',').map(value=>value.trim()).filter(Boolean);
if(trustedProxies.length)app.set('trust proxy',trustedProxies);
const clientIp=req=>trustedClientIp(req,app.get('trust proxy fn'));
const MAX = Number(process.env.MAX_ROOM_PLAYERS || 120);
const roomCapacity=id=>id===T1_CINEMA_ID?T1_CINEMA_MAX_PLAYERS:MAX;
const playerInMeditation=(room,player)=>room?.id===T1_CINEMA_ID&&meditationAudioInside(player,true);
const accountInMeditation=(room,accountId)=>room?.id===T1_CINEMA_ID&&accountId&&
  [...room.players.values()].some(player=>player.accountId===accountId&&playerInMeditation(room,player));
const PLAZA_OWNER_ACCOUNT_ID=String(process.env.PLAZA_OWNER_ACCOUNT_ID||'').trim();
const CONTACT_EMAIL='phamhuyhoang0529@gmail.com';
const SMTP_PORT=Number(process.env.SMTP_PORT||587);
const SMTP_USER=String(process.env.SMTP_USER||'').trim();
const SMTP_FROM=String(process.env.SMTP_FROM||SMTP_USER).trim();
const CONTACT_MAILER=(process.env.SMTP_SERVICE||process.env.SMTP_HOST)&&SMTP_USER&&process.env.SMTP_PASS&&SMTP_FROM?nodemailer.createTransport({
  ...(process.env.SMTP_SERVICE?{service:process.env.SMTP_SERVICE}:{host:process.env.SMTP_HOST,port:SMTP_PORT,secure:process.env.SMTP_SECURE==='true'||SMTP_PORT===465}),
  auth:{user:SMTP_USER,pass:process.env.SMTP_PASS}
}):null;
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'state.json');
const REPORT_FILE = path.join(DATA_DIR, 'reports.json');
fs.mkdirSync(DATA_DIR, { recursive: true });
let persisted = { profiles: {}, wallets: {} };
try { persisted = { ...persisted, ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; }
catch(error){if(error.code!=='ENOENT')throw error;}
let legacyReports=[];
try{const value=JSON.parse(fs.readFileSync(REPORT_FILE,'utf8'));if(Array.isArray(value))legacyReports=value;}catch{}
const moderation=createModeration({dir:DATA_DIR,legacyReports,
  profileName:id=>persisted.profiles['google_'+id]?.name});
let t1Settings=t1CinemaSettings(moderation.t1Cinema());
const filterChat=createChatFilter(process.env.CHAT_PROHIBITED_WORDS);
const reviewer=createGeminiReviewer({moderation});
const chatReportsByAccount=new Map();

function persist(){
  const temporary=DB_FILE+'.'+randomUUID()+'.tmp';
  try{
    fs.writeFileSync(temporary,JSON.stringify(persisted,null,2),{flag:'wx',mode:0o600,flush:true});
    fs.renameSync(temporary,DB_FILE);
  }finally{
    try{fs.unlinkSync(temporary);}catch(error){if(error.code!=='ENOENT')throw error;}
  }
}
// Allocations belong to connected sessions, so release orphaned leases at process start.
if(persisted.chairAllocations?.length){
  persisted.chairAllocations=[];
  persist();
}
function saveChairAllocations(allocations){
  const previous=persisted.chairAllocations;
  persisted.chairAllocations=allocations;
  try{persist();}catch(error){
    persisted.chairAllocations=previous;
    throw error;
  }
}
const shop=createShop({state:persisted,persist,isPrivileged:moderation.isPrivileged,
  prices:JSON.parse(process.env.SHOP_PRICES||'{}')??{}});
const missions=createMissions({state:persisted,shop,persist,
  milestones:configureMilestones(JSON.parse(process.env.MISSION_MILESTONES||'[]'),shop.catalog),
  notify:(account,state,grants)=>{
    for(const socket of io.sockets.sockets.values()){
      if(googleAuth.authorizedAccount(socket.data.sessionKey)?.accountId!==account.accountId)continue;
      socket.emit('missions:state',{state,grants:grants.map(({reason,amount})=>({reason,amount}))});
      if(grants.length)socket.emit('shop:wallet',shop.view(account));
    }
  }});
function missionWrite(run){
  try{return run();}catch(error){console.error('Could not save mission progression',error.code||error.name);return null;}
}
function playerAccount(player){
  const peer=player&&io.sockets.sockets.get(player.id),account=peer&&googleAuth.authorizedAccount(peer.data.sessionKey);
  return account?.accountId===player?.accountId?account:null;
}
function recordMission(player,id,eventId,now=Date.now()){
  const account=playerAccount(player);
  return account&&missionWrite(()=>missions.record(account,id,eventId,now));
}
function syncMissionPresence(room,player,now=Date.now()){
  const account=playerAccount(player);
  if(!account)return;
  const inHospital=room.id===T1_CINEMA_ID&&inIcu(player.x,player.z);
  if(inHospital)missionWrite(()=>missions.record(account,'icu',null,now));
  missionWrite(()=>missions.setPresence(account,player.id,CINEMA_ROOM_IDS.includes(room.id)&&cinemaEligible(room,player),now));
}
const EVENT_CATALOG=EVENT_ITEMS.map(item=>({...item,category:'t1-event',trialOnly:true}));
function purchaseShopItem(account,itemId){
  const result=shop.purchase(account,itemId);
  if(result.ok&&!result.alreadyOwned)for(const socket of io.sockets.sockets.values()){
    if(googleAuth.authorizedAccount(socket.data.sessionKey)?.accountId===account.accountId){
      socket.emit('shop:wallet',shop.view(account));
    }
  }
  return result;
}

const roomSeatIds=id=>id==='gathering'?GATHERING_SEAT_IDS:id==='outdoor'?[...SEAT_IDS,...OUTDOOR_BAR_STOOL_IDS]:SEAT_IDS;
const rooms = new Map(['plaza','gathering',...CINEMA_ROOM_IDS].map(id => [id, {
  id, players: new Map(), seats: Object.fromEntries(roomSeatIds(id).map(s => [s, null])), sits:new Map(),
  video: { videoId: '', playing: false, time: 0, updatedAt: Date.now(), playbackRate:1, streamStatus:'idle', media:null }, media:null, queue:[],
  chat: [], liveChat: [], chatOrigins:new Map(), hostPlayback:{...defaultHostPlayback}, playbackRevision:0,
  hostTenure:0, mediaOrigins:new Map()
}]));
const t1Doors=initialT1DoorStates();
const meditationOccupancy=Object.create(null);
const icu=createIcuSystem({room:rooms.get(T1_CINEMA_ID),publish:state=>io.to(T1_CINEMA_ID).emit('icu:state',state),
  trackPosition:placeDoorActor,
  approachBlocked:player=>io.to(player.id).emit('icu:approach-blocked'),
  position:(player,point)=>{
    Object.assign(player,point,{lastMoveAt:Date.now()});
    io.to(T1_CINEMA_ID).emit('icu:position',{id:player.id,...point});
  },
  available:player=>!player.doorAction&&!player.seated&&!player.wheelchairId&&!player.seatAction&&!player.chest?.active&&
    postureTarget(player.posture)==='standing'&&!postureBusy(player.posture,Date.now())&&
    !oxygen.stateFor(player)&&!activeEmote(player)});
let t1DoorRevision=0;
const meditationDoor={autoCloseAt:null,obstructed:false};
const meditationEntrySide=new WeakMap();
const t1DoorSnapshot=(time=Date.now())=>({roomId:T1_CINEMA_ID,time,revision:t1DoorRevision,
  doors:{left:{...t1DoorPose(t1Doors.left,time),...meditationDoor},right:t1DoorPose(t1Doors.right,time)}});
function publishT1Doors(time){
  t1DoorRevision++;
  io.to(T1_CINEMA_ID).emit('t1:doors',t1DoorSnapshot(time));
}
function doorPlayerClear(player,time,blocked){
  if(player.wheelchairId)return !blocked(player.x,player.z,CHAIR_COLLISION_RADIUS);
  const shapes=postureBusy(player.posture,time)?
    new Set(player.posture.flatMap(step=>[step.from,step.to])):[postureTarget(player.posture)];
  return [...shapes].every(shape=>postureClear(shape,player.x,player.z,player.rotation,blocked));
}
function updateMeditationEntrance(room,time){
  const door=T1_DOORS[0],state=t1Doors.left,pose=t1DoorPose(state,time);
  let changed=false,thresholdOccupied=false;
  for(const player of room.players.values()){
    if(player.y>door.top||player.y<door.floor-.65)continue;
    const near=Math.abs(player.x-door.hingeX)<2&&Math.abs(player.z-door.z)<3;
    const clear=!near||doorPlayerClear(player,time,(x,z,r)=>t1DoorwayOverlaps(door,x,z,r));
    thresholdOccupied||=!clear;
    if(clear&&!player.doorAction){
      const inside=player.x<door.hingeX;
      const prior=meditationEntrySide.get(player);
      meditationEntrySide.set(player,inside);
      if(inside&&prior===false&&pose.angle>.01&&state.phase!=='closing'){
        meditationDoor.autoCloseAt=time+MEDITATION_DOOR_CLOSE_DELAY;
        changed=true;
      }
    }
  }
  if(!meditationDoor.autoCloseAt)return changed;
  const obstructed=thresholdOccupied||t1DoorSweepOccupied(room,door,pose.angle,0,time);
  if(meditationDoor.obstructed!==obstructed){
    meditationDoor.obstructed=obstructed;changed=true;
  }
  if(state.automatic){
    if(obstructed){
      t1Doors.left={phase:'ajar',angle:state.safeAngle??state.from,startedAt:time};
      return true;
    }
    state.safeAngle=pose.angle;
    if(pose.phase==='closed'){
      t1Doors.left={phase:'closed',angle:0,startedAt:time};
      meditationDoor.autoCloseAt=null;
      return true;
    }
  }else if(!pose.actor&&!obstructed&&time>=meditationDoor.autoCloseAt&&['open','ajar'].includes(pose.phase)){
    t1Doors.left={phase:'closing',from:pose.angle,startedAt:time,automatic:true};
    return true;
  }
  return changed;
}
function finishT1Doors(time){
  const room=rooms.get(T1_CINEMA_ID);
  let changed=false;
  for(const door of T1_DOORS){
    const before=t1Doors[door.id],current=t1DoorPose(before,time);
    if(before.automatic)continue;
    if(before.actor){
      const player=room.players.get(before.actor);
      const blocked=player&&t1DoorSweepOccupied(room,door,current.angle,before.to,time,player.id);
      if(player){
        if(!blocked){
          placeDoorActor(player,t1DoorActor(door,before,time));before.safeAngle=current.angle;
          syncMissionPresence(room,player,time);
        }
        if(blocked||!current.actor){
          player.doorAction=null;
          io.to(room.id).emit('player:moved',publicPlayer(player));
        }
      }
      if(!player||blocked){
        t1Doors[door.id]={phase:'ajar',angle:before.safeAngle??before.from,startedAt:time};changed=true;
        continue;
      }
    }
    if(before.phase===current.phase)continue;
    t1Doors[door.id]=current;
    changed=true;
  }
  if(updateMeditationEntrance(room,time))changed=true;
  if(changed)publishT1Doors(time);
}
function placeDoorActor(player,{x,y,z,rotation}){
  Object.assign(player,{x,y,z,rotation,lastMoveAt:Date.now()});
}
function t1DoorSweepOccupied(room,door,from,to,time,exclude){
  const touches=(x,z,r)=>t1DoorSweepBlocked(door,from,to,x,z,r);
  for(const player of room.players.values()){
    if(player.id===exclude||player.y>door.top||player.y<door.floor-.65)continue;
    if(!doorPlayerClear(player,time,touches))return true;
  }
  return eventEquipment.layout(room).chairs.some(chair=>chair.y<=door.top&&touches(chair.x,chair.z,CHAIR_COLLISION_RADIUS))||
    oxygen.blockers().some(prop=>prop.y<=door.top&&touches(prop.x,prop.z,prop.radius));
}
function cancelMeditationDoorClose(door,opening){
  if(door.id!=='left'||opening)return;
  meditationDoor.autoCloseAt=null;
  meditationDoor.obstructed=false;
}
function operateT1Door(room,player,data,time){
  const door=T1_DOORS.find(item=>item.id===data?.id),action=data?.action;
  if(!door||!['open','close'].includes(action))return {ok:false,error:'DOOR_INVALID'};
  const before=t1DoorPose(t1Doors[door.id],time),opening=action==='open';
  if(!t1DoorInRange(door,player,floorAt(room,player.x,player.z),before))return {ok:false,error:'DOOR_DISTANCE'};
  const posture=postureTarget(player.posture);
  if(player.icuBed||player.doorAction||player.seated||player.wheelchairId||player.seatAction||player.meditation||posture==='floor'||
    postureBusy(player.posture,time)||oxygen.stateFor(player)||
    posture!=='standing'||player.chest?.active||time-(player.chest?.stoppedAt??-Infinity)<CHEST_FADE||activeEmote(player)){
    return {ok:false,error:'DOOR_UNAVAILABLE'};
  }
  if(before.phase!==(opening?'closed':'open')&&before.phase!=='ajar')return {ok:false,error:'DOOR_STATE'};
  const target=opening?T1_DOOR_OPEN_ANGLE:0;
  if(Math.abs(before.angle-target)<.01&&before.phase==='ajar'){
    cancelMeditationDoorClose(door,opening);
    t1Doors[door.id]={phase:opening?'open':'closed',angle:target,startedAt:time};
    publishT1Doors(time);return {ok:true};
  }
  if(t1DoorSweepOccupied(room,door,before.angle,target,time,player.id))return {ok:false,error:'DOOR_OBSTRUCTED'};
  const actionState=t1DoorInteraction(door,player,before,action,time);
  const end=T1_DOOR_ACTION.latch+T1_DOOR_ACTION.rotate+T1_DOOR_ACTION.release;
  for(let elapsed=0;elapsed<=end+50;elapsed+=50){
    const at=time+elapsed,point=t1DoorActor(door,actionState,at),pose=t1DoorPose(actionState,at);
    if(t1DoorWallBlocked(point.x,point.z,.31)||t1DoorLeafBlocked(door,pose.angle,point.x,point.z,.31)||
      icu.blocks(point.x,point.z,.31,at)||
      [...room.players.values()].some(other=>other!==player&&Math.abs(other.y-point.y)<.5&&
        Math.hypot(point.x-other.x,point.z-other.z)<.59))return {ok:false,error:'DOOR_OBSTRUCTED'};
  }
  player.doorAction=door.id;t1Doors[door.id]=actionState;
  cancelMeditationDoorClose(door,opening);
  publishT1Doors(time);
  return {ok:true};
}

function publishMeditation(room){io.to(room.id).emit('t1:meditation',meditationOccupancy);}
const creditedMeditations=new WeakSet();
function creditMeditation(player,time){
  const session=player?.meditation,action=session?.action;
  if(session?.kind==='meditation'&&action?.endAt<=time&&action.stopAt==null&&!creditedMeditations.has(action)){
    if(recordMission(player,'meditation',null,action.endAt)!==null)creditedMeditations.add(action);
  }
}
function releaseMeditation(room,player){
  creditMeditation(player,Date.now());
  if(!player?.meditationCushion)return;
  delete meditationOccupancy[player.meditationCushion];
  player.meditationCushion=null;player.meditation=null;player.meditationSettled=false;
  publishMeditation(room);
}
function sitMeditation(room,player,id,time,prostrate=false){
  let pad=meditationCushion(id),route;
  if(!meditationFootwearReady(player.meditationFootwear,player.avatar)||player.x>MEDITATION_STEP_X||
    !playerInMeditation(room,player)||!prostrate&&(!pad||Math.hypot(player.x-pad.x,player.z-pad.z)>=1.40)){
    return {ok:false,error:'MEDITATION_DISTANCE'};
  }
  if(player.icuBed||player.doorAction||player.seated||player.seatAction||player.wheelchairId||player.meditation||
    postureHandsBusy(player)||postureBusy(player.posture,time)||activeEmote(player)||oxygen.stateFor(player)||player.eventGear?.t1_flag>time){
    return {ok:false,error:'MEDITATION_UNAVAILABLE'};
  }
  const nearby=[...room.players.values()].filter(other=>other!==player&&Math.abs(other.y-MEDITATION_FLOOR)<.6);
  const blocked=(x,z)=>postureObstacle(room,player,x,z,.31)||
    meditationOccupantBlocked(x,z,.31,meditationOccupancy,player.id,player)||
    nearby.some(other=>Math.hypot(x-other.x,z-other.z)<.79&&Math.hypot(x-other.x,z-other.z)<Math.hypot(player.x-other.x,player.z-other.z));
  const occupiedAt=pad=>nearby.some(other=>Math.hypot(other.x-pad.x,other.z-pad.z)<.79);
  if(prostrate){
    const target=findProstrationCushion(player,meditationOccupancy,blocked,occupiedAt);
    if(!target)return {ok:false,error:'MEDITATION_NO_CUSHION'};
    ({pad,route}=target);
  }
  if(meditationOccupancy[pad.id])return {ok:false,error:'MEDITATION_OCCUPIED'};
  if(occupiedAt(pad))return {ok:false,error:'MEDITATION_UNAVAILABLE'};
  const session=createMeditationSession(pad,player,time,route);
  if(!prostrate&&session.points.some(p=>blocked(p.x,p.z)))return {ok:false,error:'MEDITATION_UNAVAILABLE'};
  meditationOccupancy[pad.id]=player.id;player.meditationCushion=pad.id;
  player.meditation=session;player.headYaw=0;player.headPitch=0;
  emitPosture(room,player);publishMeditation(room);
  return {ok:true};
}
function controlMeditation(room,player,command,revision,time){
  const session=player.meditation;
  if(!session||session.revision!==revision)return {ok:false,error:'MEDITATION_CHANGED'};
  const next=updateMeditationSession(session,command,time);
  if(!next)return {ok:false,error:'POSTURE_BUSY'};
  if(command==='stand'&&time<session.enterAt){
    placeDoorActor(player,sampleMeditation(session,time));releaseMeditation(room,player);
  }else{
    if(command==='stand'){
      const point=session.points.at(-1);
      if(postureObstacle(room,player,point.x,point.z,.31))return {ok:false,error:'POSTURE_SPACE'};
    }
    player.meditation=next;
  }
  emitPosture(room,player);return {ok:true};
}
function finishMeditation(time){
  const room=rooms.get(T1_CINEMA_ID);
  for(const player of room.players.values()){
    const state=player.meditationFootwear;
    if(state&&!state.bare&&!meditationFootwearBusy(state,time)){
      player.x+=MEDITATION_FOOTWEAR_STEP_BACK;player.lastMoveAt=time;
      player.meditationFootwear={...state,bare:true};emitPosture(room,player);
    }
  }
  for(const id of Object.values(meditationOccupancy)){
    const player=room.players.get(id);
    if(!player?.meditation)continue;
    creditMeditation(player,time);
    const session=player.meditation;
    if(!player.meditationSettled||session.exit){
      const pose=sampleMeditation(session,time);
      if(session.kind==='prostration'&&pose.phase==='approach'&&(
        meditationOccupantBlocked(pose.x,pose.z,.31,meditationOccupancy,player.id,player)||
        [...room.players.values()].some(other=>other!==player&&Math.abs(pose.y-other.y)<.6&&
          Math.hypot(pose.x-other.x,pose.z-other.z)<.56&&
          Math.hypot(pose.x-other.x,pose.z-other.z)<Math.hypot(player.x-other.x,player.z-other.z)))){
        releaseMeditation(room,player);emitPosture(room,player);
        io.to(player.id).emit('t1:prostration-blocked');
        continue;
      }
      placeDoorActor(player,pose);
      player.meditationSettled=time>=session.seatedAt;
    }
    if(session.exit&&time>=session.exit.end){releaseMeditation(room,player);emitPosture(room,player);}
  }
}
const eventEquipment=createEventEquipment({
  rooms,moderation,broadcast:(event,data)=>io.emit(event,data),
  floorEquipment:id=>id===T1_CINEMA_ID?oxygen.blockers():[],
  doorBlocked:(id,x,z,r)=>id===T1_CINEMA_ID&&(t1DoorsBlock(t1Doors,Date.now(),x,z,r)||icu.blocks(x,z,r)||
    meditationWheelchairBlocked(x,z,r)),
  saveAllocations:saveChairAllocations,
  ownsItem:(player,id)=>shop.view({profileId:'google_'+player.accountId}).purchasedItems.includes(id),
  sendRoom:(room,event,data)=>io.to(room).emit(event,data),
  sendGear:(room,player)=>io.to(room.id).emit('event:gear',{roomId:room.id,id:player.id,gear:player.eventGear}),
  sendSeat:emitPlayerSeat,stopGesture:stopEmote,gestureBusy:activeEmote,wave:(room,player)=>playEmote(room,player,'flagWave')
});
const oxygen=createOxygenEquipment({room:rooms.get(T1_CINEMA_ID),send:data=>io.to(T1_CINEMA_ID).emit('oxygen:state',data),
  commitSeat:(player,id)=>commitCinemaSeat(rooms.get(T1_CINEMA_ID),player,id),
  leaveSeat:(player,floor)=>leavePlayerSeat(rooms.get(T1_CINEMA_ID),player,oxygenSeatStance(floor)),
  floorPose:(player,target,time)=>setPlayerPosture(rooms.get(T1_CINEMA_ID),player,target,time),
  floorAllowed:(player,target,point=player)=>canAdoptPosture(rooms.get(T1_CINEMA_ID),player,target,point),
  floorBlocked:(player,point,radius,ignoreCylinder)=>postureObstacle(rooms.get(T1_CINEMA_ID),player,point.x,point.z,radius,ignoreCylinder),
  proneRecoveryMs:Number(process.env.T1_PRONE_OXYGEN_RECOVERY_MS),
  refreshSeats:()=>emitRoom(rooms.get(T1_CINEMA_ID)),stopGesture:player=>stopEmote(rooms.get(T1_CINEMA_ID),player),gestureBusy:activeEmote});
const cinemaEffects=createCinemaEffects({rooms,moderation,send:(room,event,data)=>io.to(room).emit(event,data),
  notifyPermissions:(accountId,permissions)=>{
    for(const socket of io.sockets.sockets.values()){
      if(googleAuth.authorizedAccount(socket.data.sessionKey)?.accountId===accountId){
        socket.emit('cinema:effects-permissions',permissions);
      }
    }
  },
  wheelchairs:id=>eventEquipment.layout(rooms.get(id)).chairs,
  floorEquipment:id=>id===T1_CINEMA_ID?oxygen.blockers():[]
});
let equipmentTime=performance.now(),equipmentFrame=0;
setInterval(()=>{
  const time=performance.now(),dt=Math.min(.08,(time-equipmentTime)/1000);
  equipmentTime=time;
  eventEquipment.tick(dt,++equipmentFrame%2===0);
  oxygen.tick();
  icu.tick();
  finishT1Doors(Date.now());
  finishMeditation(Date.now());
  cinemaEffects.tick(dt);
},40).unref();
let towerVideo=makeTowerState();
const roomNames = { plaza: 'Quảng trường', gathering: 'Phòng tụ họp', rap1: 'Rạp 1', rap2: 'Rạp 2', outdoor: 'Rạp ngoài trời', [T1_CINEMA_ID]:'Rạp T1' };
const colors = ['#70d6ff','#ff70a6','#ffd670','#a0e7a0','#c7a0ff','#ff9870'];
const rate = new Map();
function allow(socket, event, limit = 20) {
  const key = `${socket.id}:${event}`, now = Date.now();
  const item = rate.get(key) || { start: now, count: 0 };
  if (now - item.start > 10000) { item.start = now; item.count = 0; }
  item.count++; rate.set(key, item); return item.count <= limit;
}
function activeEmote(player,now=Date.now()){
  const state=player.emote;
  return state&&now<state.startedAt+ACTION_DURATIONS[state.emote]?state:null;
}
function canPerformT1(room,player,action){
  const privileged=!!player.accountId&&moderation.isPrivileged(player);
  return privileged&&(room.id==='plaza'||CINEMA_ROOM_IDS.includes(room.id))||
    room.id===T1_CINEMA_ID&&t1ActionEnabled(t1Settings,action);
}
function startEmote(room,socket,player,emote){
  if(room.id===T1_CINEMA_ID&&inMeditation(player.x,player.z)&&Math.abs(player.x-MEDITATION_STEP_X)<1.05&&
    (emote==='jump'||emote==='jumpControl'))return {ok:false,error:'EMOTE_BUSY'};
  if(player.icuBed||player.doorAction)return {ok:false,error:'ICU_BUSY'};
  if(oxygen.stateFor(player))return {ok:false,error:'OXYGEN_HANDS'};
  if(postureHandsBusy(player)||postureBusy(player.posture,Date.now()))return {ok:false,error:'POSTURE_BUSY'};
  if(typeof emote!=='string'||emote==='flagWave'||!Object.hasOwn(ACTION_DURATIONS,emote))return {ok:false,error:'INVALID_EMOTE'};
  const exclusive=isT1Action(emote);
  if(exclusive){
    if(!canPerformT1(room,player,emote))return {ok:false,error:'T1_ACTION_LOCKED'};
    if(player.wheelchairId||player.eventGear?.t1_flag>Date.now())return {ok:false,error:'T1_EQUIPMENT_CONFLICT'};
  }
  if(player.wheelchairId&&!isSeatedGesture(emote))return {ok:false,error:'STAND_FIRST'};
  if(player.seatAction)return {ok:false,error:'EMOTE_BUSY'};
  const startedAt=Date.now(), previous=activeEmote(player,startedAt);
  if(previous&&(emote!=='jumpControl'||previous.emote==='jumpControl'||isT1Action(previous.emote)))return {ok:false,error:'EMOTE_BUSY'};
  if((player.seated||player.sitSpot)&&!isSeatedGesture(emote)){
    if(['jump','jumpControl','dance','laugh'].includes(emote))return startSeatAction(room,socket,player,emote==='jumpControl'?'jump':emote);
    return {ok:false,error:'STAND_FIRST'};
  }
  return playEmote(room,player,emote,startedAt);
}
function playEmote(room,player,emote,startedAt=Date.now()){
  creditFinishedEmote(player,startedAt);
  const event={id:player.id,emote,startedAt,sequence:(player.emoteSequence||0)+1};
  if(isT1Action(emote))event.variant=player.seated?'seated':'standing';
  player.emoteSequence=event.sequence;
  player.emote=event;
  io.to(room.id).emit('player:emote',event);
  if(player.accountId){
    const end=startedAt+ACTION_DURATIONS[emote];
    setTimeout(()=>{
      if(room.players.get(player.id)===player&&player.emote===event)recordMission(player,'action',null,end);
    },Math.max(0,end-Date.now())).unref();
  }
  return {ok:true,action:emote};
}
function stopEmote(room,player){
  creditFinishedEmote(player,Date.now());
  if(activeEmote(player))io.to(room.id).emit('player:emote',{
    id:player.id,emote:null,startedAt:Date.now(),sequence:++player.emoteSequence
  });
  player.emote=null;
}
function creditFinishedEmote(player,now){
  const event=player.emote,end=event&&event.startedAt+ACTION_DURATIONS[event.emote];
  if(end<=now&&event)recordMission(player,'action',null,end);
}
function publicPlayer(p) { return { id:p.id, name:p.name, x:p.x, y:p.y, z:p.z, rotation:p.rotation, headYaw:p.headYaw??0, headPitch:p.headPitch??0, color:p.color, seated:p.seated, seatId:p.seatId, sitSpot:p.seatAction?null:p.sitSpot, avatar:p.avatar, emote:activeEmote(p), seatAction:!!p.seatAction, eventGear:p.eventGear, wheelchairId:p.wheelchairId||null, posture:p.posture??null, chest:p.chest??null, meditation:p.meditation??null, meditationCushion:p.meditationCushion??null, meditationFootwear:p.meditationFootwear??null }; }
function postureHandsBusy(player){
  return postureTarget(player.posture)!=='standing'||Boolean(player.chest?.active||player.meditation)||meditationFootwearBusy(player.meditationFootwear,Date.now());
}
const postureSeatBounds=new Map();
function postureObstacle(room,player,x,z,radius,ignoreCylinder){
  const outdoor=room.id==='outdoor';
  if(outdoor){
    if(x-radius<OUTDOOR_WORLD_MIN_X||x+radius>OUTDOOR_FLOOR_HALF_WIDTH||
      z-radius<OUTDOOR_DECK_START||z+radius>OUTDOOR_DECK_END||isOutdoorRockBlocked(x,z,radius))return true;
    for(const [dx,dz] of [[0,0],[-radius,0],[radius,0],[0,-radius],[0,radius]]){
      if(isOutdoorRailBlocked(x+dx,z+dz)||isOutdoorBarBlocked(x+dx,z+dz)||isOutdoorStageBlocked(x+dx,z+dz))return true;
    }
  }else if((room.id===T1_CINEMA_ID?(t1DoorsBlock(t1Doors,Date.now(),x,z,radius)||icu.blocks(x,z,radius)):Math.abs(x)+radius>indoorWallHalfWidth(room.id))||
    !inMeditationWing(room,x,z)&&(z-radius<indoorPostureFrontLimit(room.id,x)||
    z+radius>INDOOR_REAR_WALL_Z||isIndoorStageBlocked(x,z,room.id,radius)))return true;
  const point={x,z,y:floorAt(room,x,z)};
  if(room.id===T1_CINEMA_ID&&(t1SideRailBlocked(x,z,radius)||oxygen.blockers().some(block=>
    block.owner!==player.id&&block.id!==ignoreCylinder&&Math.abs(block.y-point.y)<.42&&Math.hypot(block.x-x,block.z-z)<block.radius+radius)))return true;
  if(eventEquipment.blocksWalk(room,player,point))return true;
  if(!postureSeatBounds.has(room.id)){
    const front=outdoor?OUTDOOR_SEAT_FRONT_OFFSET:INDOOR_SEAT_FRONT_OFFSET;
    const seats=SEAT_IDS.filter(id=>!id.endsWith('R')).map(id=>{
      const seat=seatPosition(id,room.id),double=id.startsWith('J');
      return {x:seat.x+(double?.49:0),z:seat.z,front,
        half:double?(outdoor?OUTDOOR_ROW_J_UNIT_WIDTH:INDOOR_ROW_J_UNIT_WIDTH)/2:outdoor?OUTDOOR_SEAT_EDGE_X:.48,
        rear:outdoor?.52:double?INDOOR_ROW_J_REAR_OFFSET:.68};
    });
    postureSeatBounds.set(room.id,seats);
  }
  return postureSeatBounds.get(room.id).some(seat=>
    Math.abs(x-seat.x)<seat.half+radius&&z-seat.z>-seat.front-radius&&z-seat.z<seat.rear+radius);
}
function canAdoptPosture(room,player,target,point){
  if(!point)return false;
  const belowAwning=room.id==='outdoor'&&Math.abs(point.x-(OUTDOOR_BAR_COUNTER_CENTER_X+.81))<1.24&&
    Math.abs(point.z-OUTDOOR_BAR_CENTER_Z)<(OUTDOOR_BAR_LENGTH_Z+.65)/2+.31;
  if(target==='standing'&&belowAwning&&floorAt(room,point.x,point.z)+PLAZA_CHARACTER_HEIGHT>OUTDOOR_BAR_AWNING_Y-.08)return false;
  return postureClear(target,point.x,point.z,point.rotation,(x,z,r)=>postureObstacle(room,player,x,z,r));
}
function emitPosture(room,player){
  io.to(room.id).emit('player:posture',{roomId:room.id,id:player.id,posture:player.posture??null,chest:player.chest??null,serverTime:Date.now(),
    x:player.x,y:player.y,z:player.z,rotation:player.rotation,meditation:player.meditation??null,meditationCushion:player.meditationCushion??null,
    meditationFootwear:player.meditationFootwear??null});
}
function setPlayerPosture(room,player,target,time,delay=0){
  player.posture=postureTimeline(player.posture,target,time,delay);
  emitPosture(room,player);
}
function changePlayerPosture(room,player,action){
  if(player.icuBed||player.doorAction)return {ok:false,error:'ICU_BUSY'};
  if(!CINEMA_ROOM_IDS.includes(room.id)||!['exit',...POSTURE_ACTIONS].includes(action))return {ok:false,error:'POSTURE_ROOM'};
  const now=Date.now(),current=postureTarget(player.posture),gear=oxygen.stateFor(player);
  if(player.meditationCushion)return {ok:false,error:'POSTURE_CONFLICT'};
  if(action==='exit'){
    if(gear&&(gear.proneMode||gear.floorMode||gear.placement?.floorMode||gear.nextFloorPlacement)){
      return oxygen.handle(player,{action:'stand'});
    }
    if(postureBusy(player.posture,now))return {ok:false,error:'POSTURE_BUSY'};
    if(current!=='standing'&&!canAdoptPosture(room,player,'standing',player))return {ok:false,error:'POSTURE_SPACE'};
    if(!player.chest?.active&&current==='standing')return {ok:true};
    if(player.chest?.active)player.chest={...player.chest,active:false,stoppedAt:now,wasSeated:player.seated};
    if(player.seated)leavePlayerSeat(room,player);
    if(current!=='standing')setPlayerPosture(room,player,'standing',now);
    else emitPosture(room,player);
    return {ok:true};
  }
  if(action===current||action==='chest'&&player.chest?.active)return {ok:true};
  if(player.wheelchairId||player.eventGear?.t1_flag>now||gear&&action!=='floor')return {ok:false,error:'POSTURE_EQUIPMENT'};
  if(player.seatAction||activeEmote(player)||action!=='chest'&&postureBusy(player.posture,now))return {ok:false,error:'POSTURE_BUSY'};
  if(action==='chest'){
    if(current==='prone'||player.posture?.some(step=>step.from==='prone'&&step.end>now))return {ok:false,error:'POSTURE_CONFLICT'};
    player.chest={active:true,startedAt:now};emitPosture(room,player);return {ok:true};
  }
  const target=action;
  if(target==='prone'&&player.chest?.active)return {ok:false,error:'POSTURE_CONFLICT'};
  if(gear)return oxygen.sitFloor(player);
  const wasSeated=player.seated;
  let point=wasSeated?seatStandingPosition(player.seatId,room.id):player;
  if(wasSeated&&point&&target==='prone'&&!canAdoptPosture(room,player,target,point)){
    // Give the prone shoulders room by turning along the aisle at the
    // end of the chair exit, a short step farther from its footrest.
    const original=point;
    point=null;
    for(const distance of [0,.12,.20]){
      const x=original.x+Math.sin(original.rotation)*distance,z=original.z+Math.cos(original.rotation)*distance;
      const stance={x,y:floorAt(room,x,z),z,rotation:original.rotation};
      if(!canAdoptPosture(room,player,'standing',stance))continue;
      point=[Math.PI/2,-Math.PI/2].map(turn=>({...stance,rotation:stance.rotation+turn}))
        .find(candidate=>canAdoptPosture(room,player,target,candidate));
      if(point)break;
    }
  }
  if(!canAdoptPosture(room,player,target,point)||
    current!=='standing'&&target!=='standing'&&!canAdoptPosture(room,player,'standing',point))return {ok:false,error:'POSTURE_SPACE'};
  if(wasSeated)leavePlayerSeat(room,player,point);
  const waitForHands=target==='prone'&&current==='standing'?Math.max(0,(player.chest?.stoppedAt??0)+CHEST_FADE-now):0;
  setPlayerPosture(room,player,target,now,Math.max(wasSeated?430:0,waitForHands));
  return {ok:true};
}
function emitPlayerSeat(room,player){
  io.to(room.id).emit('player:seat',publicPlayer(player));
  emitRoom(room);
}
function setFootrest(room,id,extended,now=Date.now()){
  if(!id||!CINEMA_ROOM_IDS.includes(room.id)||room.id==='outdoor')return;
  room.footrests??={};
  const previous=room.footrests[id];
  if((previous?.extended??false)===extended)return;
  room.footrests[id]={from:footrestAmount(previous,now),extended,at:now+(extended?170:210)};
}
function commitCinemaSeat(room,player,id){
  stopEmote(room,player);
  if(player.seatId&&player.seatId!==id){room.seats[player.seatId]=null;setFootrest(room,player.seatId,false);}
  room.seats[id]=player.id;
  setFootrest(room,id,true);
  Object.assign(player,seatSittingPosition(id,room.id),{seatId:id,seated:true});
  if(CINEMA_ROOM_IDS.includes(room.id))recordMission(player,'seat');
  io.to(room.id).emit('player:seat',{id:player.id,seated:true,seatId:id,x:player.x,y:player.y,z:player.z,rotation:player.rotation});
  emitRoom(room);
}
function floorAt(room,x,z){
  if(room.id==='plaza')return 0;
  if(room.id===T1_CINEMA_ID){
    if(inIcu(x,z))return 0;
    if(inMeditation(x,z))return meditationGround(x,z);
  }
  if(room.id==='gathering')return gatheringFloorHeight(x,z);
  return room.id==='outdoor'?outdoorGroundHeight(x,z):indoorWorldFloor(x,z,room.id);
}
function inMeditationWing(room,x,z){return room.id===T1_CINEMA_ID&&inMeditation(x,z);}
function clearSeatAction(room,player){
  if(!player.seatAction)return;
  clearTimeout(player.seatAction.timer);
  player.seatAction=null;
  stopEmote(room,player);
}
function leavePlayerSeat(room,player,standingOverride){
  const alreadyStanding=!!player.seatAction;
  clearSeatAction(room,player);
  stopEmote(room,player);
  const standing=standingOverride??(player.seatId?seatStandingPosition(player.seatId,room.id):
    player.sitSpot?plazaBenchPosition(player.sitSpot,true):null);
  if(player.seatId){room.seats[player.seatId]=null;setFootrest(room,player.seatId,false);}
  if(player.sitSpot)room.sits.delete(player.sitSpot);
  if(standing&&!alreadyStanding)Object.assign(player,standing);
  Object.assign(player,{seatId:null,sitSpot:null,seated:false,lastMoveAt:Date.now(),
    y:floorAt(room,player.x,player.z)});
  emitPlayerSeat(room,player);
}
function seatActionSpace(room,player,position,emote){
  const {x,z,rotation}=position, reach=emote==='dance'?.80:.64;
  const barSeat=room.id==='outdoor'&&OUTDOOR_BAR_STOOL_IDS.includes(player.seatId);
  if(emote==='jump'&&barSeat&&position.y+PLAZA_CHARACTER_HEIGHT+.50>OUTDOOR_BAR_AWNING_Y-.08)return false;
  const blocked=(px,pz)=>{
    if(room.id==='plaza')return Math.abs(px)>PLAZA_INTERACTIVE_HALF||pz<PLAZA_REAR_WALK_LIMIT||
      pz>PLAZA_FRONT_BOUNDARY||plazaFurnitureBlocked(px,pz,.09);
    if(room.id==='gathering')return gatheringBlocked(px,pz,.09);
    if(room.id==='outdoor'){
      if(px<OUTDOOR_WORLD_MIN_X||px>OUTDOOR_FLOOR_HALF_WIDTH||pz<OUTDOOR_DECK_START||pz>OUTDOOR_DECK_END||
        isOutdoorStageBlocked(px,pz)||isOutdoorBarBlocked(px,pz)||isOutdoorRailBlocked(px,pz)||isOutdoorRockBlocked(px,pz,.10))return true;
    }else if(Math.abs(px)>indoorWallHalfWidth(room.id)-.1||pz<-22||pz>INDOOR_REAR_WALL_Z-.1||isIndoorStageBlocked(px,pz,room.id))return true;
    return Object.keys(room.seats).some(id=>{
      if(room.id==='outdoor'&&OUTDOOR_BAR_STOOL_IDS.includes(id))return false;
      const seat=seatPosition(id,room.id);
      return seat&&Math.abs(px-seat.x)<(id.startsWith('J')?.54:.63)&&pz-seat.z>-.66&&pz-seat.z<.63;
    });
  };
  for(const side of [-reach,0,reach])for(const forward of [-.12,.08,emote==='laugh'?.58:.46]){
    const px=x+Math.cos(rotation)*side+Math.sin(rotation)*forward;
    const pz=z-Math.sin(rotation)*side+Math.cos(rotation)*forward;
    if(blocked(px,pz)||Math.abs(floorAt(room,px,pz)-position.y)>.20)return false;
    if([...room.players.values()].some(other=>other!==player&&Math.abs(other.y-position.y)<1&&
        Math.hypot(px-other.x,pz-other.z)<.39))return false;
  }
  return true;
}
function startSeatAction(room,socket,player,emote){
  const position=player.seatId?seatStandingPosition(player.seatId,room.id):plazaBenchPosition(player.sitSpot,true);
  if(!position)return {ok:false,error:'STAND_FIRST'};
  position.y=floorAt(room,position.x,position.z);
  if(!seatActionSpace(room,player,position,emote))return {ok:false,error:'NO_ACTION_SPACE'};
  const original={x:player.x,y:player.y,z:player.z,rotation:player.rotation,seated:player.seated};
  const sequence={timer:null};
  const current=()=>room.players.get(socket.id)===player&&player.seatAction===sequence;
  player.seatAction=sequence;
  stopEmote(room,player);
  Object.assign(player,position,{seated:false,lastMoveAt:Date.now()});
  setFootrest(room,player.seatId,false);
  emitPlayerSeat(room,player);
  sequence.timer=setTimeout(()=>{
    if(!current())return;
    if(seatActionSpace(room,player,position,emote))playEmote(room,player,emote);
    else {
      socket.emit('player:action-blocked');
      finish();
      return;
    }
    sequence.timer=setTimeout(finish,ACTION_DURATIONS[emote]+100);
  },525);
  function finish(){
    if(!current())return;
    player.seatAction=null;
    player.emote=null;
    Object.assign(player,original,{lastMoveAt:Date.now()});
    setFootrest(room,player.seatId,true);
    emitPlayerSeat(room,player);
  }
  return {ok:true,action:emote};
}
// Login middleware must set this server-side principal after verifying the account session.
// The anonymous beta profileId from the browser is deliberately never used for authorization.
function isAuthenticatedPlazaOwner(socket){
  const account=googleAuth.account(socket.data.sessionKey);
  return moderation.role(account)==='owner'||(!!PLAZA_OWNER_ACCOUNT_ID&&account?.accountId===PLAZA_OWNER_ACCOUNT_ID);
}
function assignRoomHost(room,id){
  if(room.hostId===id)return;
  room.hostId=id;
  room.hostTenure++;
}
function canReplaceFormerHost(room){
  const host=room.players.get(room.hostId),policy=room.hostPlayback;
  if(!host?.accountId||!room.video.playing||!policy.enabled||policy.lockQueue||policy.replaceFormer===false)return false;
  const origin=room.mediaOrigins.get(room.video.media?.id);
  return !!origin?.hostTenure&&!origin.adminControlled&&origin.hostTenure<room.hostTenure&&
    origin.accountId!==host.accountId&&
    ![...room.players.values()].some(player=>player.accountId===origin.accountId);
}
function hostReplacementStatus(room){
  const hostCanReplace=canReplaceFormerHost(room);
  const accountId=room.players.get(room.hostId)?.accountId;
  const hostQueueIds=hostCanReplace?
    room.queue.filter(item=>room.mediaOrigins.get(item.id)?.accountId===accountId).map(item=>item.id):[];
  return {hostCanReplace,hostQueueIds};
}
function roomSnapshot(room) {
  return { id:room.id, name:roomNames[room.id], count:room.players.size, capacity:roomCapacity(room.id), totalSeats:Object.keys(room.seats).length, occupiedSeats:Object.values(room.seats).filter(Boolean).length, availableSeats:Object.values(room.seats).filter(x=>!x).length, hostId:room.hostId||null,
    players:[...room.players.values()].map(publicPlayer), seats:room.seats, footrests:room.footrests??{}, benches:Object.fromEntries(room.sits),
    video:room.video, media:room.media, hostPlayback:room.hostPlayback,nextMediaId:room.nextMediaId??null, ...hostReplacementStatus(room),
    playbackRevision:room.playbackRevision, serverTime:Date.now(), towerVideo:room.id==='plaza'?{...towerVideo,serverTime:Date.now()}:null, queue:room.queue, chat:room.chat.slice(-40), liveChat:room.liveChat.slice(-40),
    eventEquipment:eventEquipment.layout(room),effects:cinemaEffects.snapshot(room.id),
    ...(CINEMA_ROOM_IDS.includes(room.id)?{activity:publicCinemaActivity(room)}:{}),
    ...(room.id===T1_CINEMA_ID?{oxygen:oxygen.snapshot(),sideDoors:t1DoorSnapshot(),icu:icu.snapshot(),meditation:meditationOccupancy}:{}) };
}
function emitRoom(room) { io.to(room.id).emit('room:state', roomSnapshot(room)); io.emit('rooms:list', getRooms()); io.emit('presence:count',{count:[...rooms.values()].reduce((n,r)=>n+r.players.size,0)}); }
function cinemaOpen(id){return id!==T1_CINEMA_ID||t1Settings.open;}
const invitationDigest=token=>createHash('sha256').update(token).digest('hex');
function validT1Invitation(token,now=Date.now()){
  return typeof token==='string'&&/^[\w-]{43}$/.test(token)&&
    (persisted.t1Invitations?.[invitationDigest(token)]??0)>now;
}
function cinemaAccess(id,account,invitation){
  return cinemaOpen(id)||moderation.isPrivileged(account)||validT1Invitation(invitation);
}
function getRooms() {
  return CINEMA_ROOM_IDS.map(id=>{
    const r=rooms.get(id),totalSeats=Object.keys(r.seats).length,occupiedSeats=Object.values(r.seats).filter(Boolean).length;
    const availableSeats=totalSeats-occupiedSeats,open=cinemaOpen(id);
    return {id,name:roomNames[id],count:r.players.size,capacity:roomCapacity(id),totalSeats,occupiedSeats,availableSeats,open,
      available:open&&r.players.size<roomCapacity(id)&&availableSeats>0,videoId:r.video.videoId,
      playing:r.video.playing,hostId:r.hostId||null,media:open&&r.video.media?{
        title:r.video.media.title,videoId:r.video.media.videoId}:null};
  });
}
function leaveRoom(socket,{notify=true}={}) {
  const old = socket.data.roomId; if (!old) return;
  const room = rooms.get(old); if (!room) return;
  const p = room.players.get(socket.id);
  missionWrite(()=>missions.setPresence(null,socket.id,false));
  if(old===T1_CINEMA_ID){icu.remove(p);oxygen.onLeave(p);releaseMeditation(room,p);}
  eventEquipment.onLeave(room,p);
  if(p?.seatAction)clearSeatAction(room,p);
  if (p?.seatId){room.seats[p.seatId]=null;setFootrest(room,p.seatId,false);}
  if(p?.sitSpot)room.sits.delete(p.sitSpot);
  room.players.delete(socket.id);
  if(room.hostId===socket.id)assignRoomHost(room,room.players.keys().next().value||null);
  socket.leave(old); socket.data.roomId = null;
  if(CINEMA_ROOM_IDS.includes(old))refreshCinemaActivity(room);
  if(notify){io.to(old).emit('player:left',{id:socket.id});emitRoom(room);}
}
app.use('/api',(req,res,next)=>{
  if(['/auth/session','/auth/logout','/auth/policy','/health'].includes(req.path))return next();
  const restriction=googleAuth.restrictionFor(req);
  if(restriction)return res.set('Cache-Control','no-store').status(403).json({error:'ACCESS_RESTRICTED',restriction});
  if(googleAuth.policyRequired(googleAuth.sessionKey(req.headers.cookie))){
    return res.set('Cache-Control','no-store').status(403).json({error:'POLICY_REQUIRED'});
  }
  next();
});
app.use(express.json({limit:'2mb'}));
app.use('/vendor', express.static(path.join(__dirname, 'node_modules/three/build')));
app.use('/vendor-addons', express.static(path.join(__dirname, 'node_modules/three/examples/jsm')));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/api/rooms', (_,res) => res.json(getRooms()));
app.get('/api/health', (_,res) => res.json({ok:true,rooms:rooms.size,uptime:process.uptime()}));
const googleAuth=installGoogleAuth(app,{
  port:PORT,moderation,clientIp,
  authorizeLogin:(account,ip)=>{
    // Pin the verified Gmail account before IP enforcement to permit Owner recovery.
    if(account.emailVerified&&account.email===OWNER_EMAIL)moderation.register(account,ip);
    const denied=moderation.access(account,ip);
    if(!denied){
      moderation.register(account,ip);
      shop.start(account);
      missionWrite(()=>missions.record(account,'login'));
    }
    return denied;
  },
  onSessionEnd:key=>{
    for(const socket of io.sockets.sockets.values()){
      if(socket.data.sessionKey!==key)continue;
      const restriction=googleAuth.restriction(key,socket.data.clientIp);
      if(restriction)socket.emit('platform:restricted',restriction);
      socket.disconnect(true);
    }
  }
});
const httpAccount = req => googleAuth.authorizedAccount(googleAuth.sessionKey(req.headers.cookie));
app.get('/api/missions',(req,res)=>{
  res.set('Cache-Control','no-store');
  const account=httpAccount(req);
  if(!account)return res.status(401).json({error:'AUTH_REQUIRED'});
  missionWrite(()=>missions.checkpoint());
  missionWrite(()=>missions.record(account,'login'));
  missionWrite(()=>missions.reset(account));
  res.json(missions.snapshot(account));
});
app.post('/api/missions/claim',(req,res)=>{
  if(!req.is('application/json')||req.get('Origin')&&req.get('Origin')!==SITE_ORIGIN)return res.status(403).json({error:'FORBIDDEN'});
  const account=httpAccount(req);
  if(!account)return res.status(401).json({error:'AUTH_REQUIRED'});
  const result=missionWrite(()=>missions.claim(account,req.body?.id));
  res.status(result?result.ok?200:409:500).json(result||{ok:false,error:'PERSISTENCE_FAILED'});
});
let missionDay=missionPeriod(Date.now()).key;
setInterval(()=>{
  const now=Date.now(),day=missionPeriod(now).key;
  missionWrite(()=>missions.checkpoint(now));
  if(missionDay===day)return;
  missionDay=day;
  const accounts=new Map();
  for(const socket of io.sockets.sockets.values()){
    const account=googleAuth.authorizedAccount(socket.data.sessionKey);
    if(account)accounts.set(account.accountId,account);
  }
  for(const account of accounts.values())missionWrite(()=>missions.reset(account,now));
},500).unref();
function refreshModeration(){
  googleAuth.enforceSessions();
  for(const socket of io.sockets.sockets.values()){
    const account=googleAuth.account(socket.data.sessionKey);
    const restriction=googleAuth.restriction(socket.data.sessionKey,socket.data.clientIp);
    if(restriction){
      socket.emit('platform:restricted',restriction);
      socket.disconnect(true);
    }else if(googleAuth.policyRequired(socket.data.sessionKey)){
      socket.disconnect(true);
    }else if(account){
      const wallet=shop.view(account),room=rooms.get(socket.data.roomId),player=room?.players.get(socket.id);
      if(player){
        const avatar=safeAvatar(persisted.profiles[account.profileId]?.avatar,wallet.ownedItems);
        if(JSON.stringify(player.avatar)!==JSON.stringify(avatar)){
          player.avatar=avatar;player.color=avatar.shirtColor;
          io.to(room.id).emit('player:avatar',{id:player.id,name:player.name,avatar,color:player.color});
        }
        if(isT1Action(player.emote?.emote)&&!canPerformT1(room,player,player.emote.emote))stopEmote(room,player);
      }
      socket.emit('platform:permissions',{
        role:moderation.role(account),chatRestriction:moderation.chatRestriction(account),
        eventPermissions:moderation.eventPermissions(account),wallet
      });
    }
  }
  eventEquipment.reconcileEntitlements();
}
function adminRequest(req,res,next){
  const account=httpAccount(req);
  res.set('Cache-Control','no-store');
  if(!moderation.isPrivileged(account))return res.status(account?403:401).json({error:'FORBIDDEN'});
  req.moderator=account;
  next();
}
function adminError(res,error){
  if(!error.status)console.error('Moderation operation failed',error.code||error.name);
  res.status(error.status||500).json({error:error.status?error.code:'PERSISTENCE_FAILED'});
}
app.get('/api/admin/cinemas',adminRequest,(_,res)=>res.json({
  items:CINEMA_ROOM_IDS.map(id=>cinemaStatus(rooms.get(id)))
}));
app.get('/api/admin/cinema-effects/:id',adminRequest,(req,res)=>{
  const state=cinemaEffects.adminState(req.params.id);
  if(!state)return res.status(404).json({error:'NOT_CINEMA'});
  res.json(state);
});
app.post('/api/admin/cinema-effects/:id',adminRequest,(req,res)=>{
  if(!req.is('application/json')||(req.get('Origin')&&req.get('Origin')!==SITE_ORIGIN)){
    return res.status(403).json({error:'FORBIDDEN'});
  }
  if(req.body?.action==='spotlight'&&accountInMeditation(rooms.get(req.params.id),req.moderator.accountId)){
    return res.status(403).json({error:'MEDITATION_CONTEXT'});
  }
  try{
    const result=cinemaEffects.configure(rooms.get(req.params.id),req.moderator,null,req.body);
    if(!result.ok)return res.status(result.error==='EFFECT_FORBIDDEN'?403:400).json(result);
    res.json(cinemaEffects.adminState(req.params.id));
  }catch(error){adminError(res,error);}
});
app.get('/api/admin/t1-cinema',adminRequest,(_,res)=>res.json(t1Settings));
app.post('/api/admin/t1-cinema',adminRequest,(req,res)=>{
  if(!req.is('application/json')||(req.get('Origin')&&req.get('Origin')!==SITE_ORIGIN)){
    return res.status(403).json({error:'FORBIDDEN'});
  }
  const {control,enabled}=req.body??{};
  if(typeof enabled!=='boolean'||!(['open','actionsEnabled'].includes(control)||isT1Action(control))){
    return res.status(400).json({error:'INVALID_SETTING'});
  }
  const next=isT1Action(control)?{...t1Settings,actions:{...t1Settings.actions,[control]:enabled}}:
    {...t1Settings,[control]:enabled};
  try{
    moderation.saveT1Cinema(req.moderator,t1Settings,next);
    t1Settings=next;
    const room=rooms.get(T1_CINEMA_ID);
    for(const player of room.players.values()){
      if(isT1Action(player.emote?.emote)&&!canPerformT1(room,player,player.emote.emote))stopEmote(room,player);
    }
    io.emit('rooms:list',getRooms());
    io.emit('t1:settings',t1Settings);
    res.json(t1Settings);
  }catch(error){adminError(res,error);}
});
function eventRequest(req,res,next){
  const account=httpAccount(req);
  res.set('Cache-Control','no-store');
  if(!moderation.eventPermissions(account).length)return res.status(account?403:401).json({error:'FORBIDDEN'});
  req.moderator=account;
  next();
}
app.get('/api/admin/event-equipment',eventRequest,(req,res)=>res.json(eventEquipment.adminState(req.moderator)));
app.post('/api/admin/event-equipment',eventRequest,(req,res)=>{
  if(!req.is('application/json')||(req.get('Origin')&&req.get('Origin')!==SITE_ORIGIN)){
    return res.status(403).json({error:'FORBIDDEN'});
  }
  try{
    const result=eventEquipment.configure(req.moderator,req.body||{});
    res.status(result.ok?200:result.error==='FORBIDDEN'?403:400).json(result);
  }catch(error){adminError(res,error);}
});
app.post('/api/admin/cinemas/:roomId',adminRequest,async(req,res)=>{
  if(!req.is('application/json')||(req.get('Origin')&&req.get('Origin')!==SITE_ORIGIN)){
    return res.status(403).json({error:'FORBIDDEN'});
  }
  const room=rooms.get(req.params.roomId);
  if(!room||!CINEMA_ROOM_IDS.includes(room.id))return res.status(404).json({error:'NOT_CINEMA'});
  if(accountInMeditation(room,req.moderator.accountId))return res.status(403).json({error:'MEDITATION_CONTEXT'});
  try{
    const result=await submitCinemaAction(room,req.body,()=>googleAuth.restrictionFor(req)||
      accountInMeditation(room,req.moderator.accountId)?null:httpAccount(req));
    const status=result.ok?200:({PLAYBACK_FORBIDDEN:403,PLAYBACK_CHANGED:409}[result.error]||400);
    res.status(status).json(result);
  }catch(error){adminError(res,error);}
});
app.get('/api/admin/:section',adminRequest,(req,res)=>{
  try{res.json(moderation.list(req.moderator,req.params.section,req.query));}
  catch(error){adminError(res,error);}
});
app.post('/api/admin/actions',adminRequest,(req,res)=>{
  if(!req.is('application/json')||(req.get('Origin')&&req.get('Origin')!==SITE_ORIGIN)){
    return res.status(403).json({error:'FORBIDDEN'});
  }
  try{
    const result=moderation.mutate(req.moderator,req.body);
    refreshModeration();
    res.json(result);
  }catch(error){adminError(res,error);}
});
app.get('/api/profile',(req,res)=>{
  res.set('Cache-Control','no-store');
  const account = httpAccount(req);
  if (!account) return res.status(401).json({error:'AUTH_REQUIRED'});
  const wallet=shop.view(account),profile=persisted.profiles[account.profileId];
  res.json({name:cleanText(account.name,20),...profile,
    avatar:safeAvatar(profile?.avatar,wallet.ownedItems),...wallet});
});
app.get('/api/shop',(_,res)=>{
  res.set('Cache-Control','no-store').json([...shop.catalog,...EVENT_CATALOG.map(item=>({
    ...item,...eventEquipment.itemAvailability(item.id)
  }))]);
});
app.post('/api/shop/purchase',(req,res)=>{
  const account = httpAccount(req);
  if (!account) return res.status(401).json({error:'AUTH_REQUIRED'});
  if(!req.is('application/json')||(req.get('Origin')&&req.get('Origin')!==SITE_ORIGIN)){
    return res.status(403).json({error:'FORBIDDEN'});
  }
  const result = purchaseShopItem(account,req.body?.itemId);
  res.status(result.ok?200:400).json(result);
});
const reportRate=new Map();
const contactRate=new Map();
const formRateSweep=setInterval(()=>{
  const cutoff=Date.now()-60_000;
  for(const entries of [reportRate,contactRate])for(const [ip,at] of entries)if(at<cutoff)entries.delete(ip);
},60_000);
formRateSweep.unref();
function submissionIdentity(req){
  const account=httpAccount(req);
  return {reporterId:account?.accountId||null,
    reporterName:moderation.profile(account)?.name||cleanText(req.body?.playerName,20)||'Khách'};
}
app.post('/api/contact/feedback',async(req,res)=>{
  const now=Date.now(),ip=clientIp(req),last=contactRate.get(ip)||0;
  if(now-last<30000)return res.status(429).json({ok:false,error:'RATE_LIMIT'});
  const message=cleanText(req.body?.message,2000).trim();
  if(message.length<1)return res.status(400).json({ok:false,error:'MESSAGE_REQUIRED'});
  const roomId=typeof req.body?.roomId==='string'&&rooms.has(req.body.roomId)?req.body.roomId:'unknown';
  const reporter=submissionIdentity(req);
  let id;
  try{id=moderation.recordReport({...reporter,category:'contact',message,roomId});}
  catch(error){return adminError(res,error);}
  contactRate.set(ip,now);
  if(!CONTACT_MAILER)return res.status(202).json({ok:true,id,emailDelivered:false});
  try{
    const delivery=await CONTACT_MAILER.sendMail({
      from:SMTP_FROM,
      to:CONTACT_EMAIL,
      subject:`[Homeground Party] Góp ý từ ${reporter.reporterName} · ${roomId}`,
      text:`Người gửi: ${reporter.reporterName}\nPhòng: ${roomId}\n\n${message}`
    });
    if(!delivery.accepted?.some(address=>String(address).toLowerCase()===CONTACT_EMAIL.toLowerCase()))throw new Error('CONTACT_RECIPIENT_NOT_ACCEPTED');
    return res.status(202).json({ok:true,id,emailDelivered:true});
  }catch(error){
    console.error('Contact email delivery failed:',error?.code||error?.name||'SMTP_ERROR');
    return res.status(202).json({ok:true,id,emailDelivered:false});
  }
});
app.post('/api/reports',(req,res)=>{
  const now=Date.now(),ip=clientIp(req),last=reportRate.get(ip)||0;if(now-last<15000)return res.status(429).json({ok:false,error:'RATE_LIMIT'});
  const description=cleanText(req.body?.description,3000),images=req.body?.images;
  if(description.length<4)return res.status(400).json({ok:false,error:'DESCRIPTION_REQUIRED'});
  if(!Array.isArray(images)||images.length>3)return res.status(400).json({ok:false,error:'INVALID_IMAGES'});
  const safeImages=[];let total=0;
  for(const image of images){if(!image||!['image/png','image/jpeg','image/webp'].includes(image.type)||typeof image.data!=='string')return res.status(400).json({ok:false,error:'INVALID_IMAGE'});const match=image.data.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);if(!match||match[1]!==image.type)return res.status(400).json({ok:false,error:'INVALID_IMAGE'});const bytes=Buffer.byteLength(match[2],'base64');total+=bytes;if(bytes>500000||total>1400000)return res.status(413).json({ok:false,error:'TOO_LARGE'});safeImages.push({name:cleanText(image.name,100)||'attachment',type:image.type,data:image.data});}
  const roomId=typeof req.body?.roomId==='string'&&rooms.has(req.body.roomId)?req.body.roomId:'unknown';
  try{
    const id=moderation.recordReport({...submissionIdentity(req),category:'bug',description,images:safeImages,roomId});
    reportRate.set(ip,now);
    res.status(201).json({ok:true,id});
  }catch(error){adminError(res,error);}
});
function normalizeMedia(input={}){const url=String(input.url||'').slice(0,500),detected=detectMediaSource(url||input.videoId||''),requested=String(input.type||'');let type,videoId='';if(['youtube','video','livestream'].includes(detected.kind)){type=requested==='livestream'?'livestream':'video';videoId=detected.videoId;}else if(['direct','hls','dash','webrtc','web'].includes(detected.kind)){type=detected.kind;if(!validMediaUrl(detected.url)||type==='web'&&!officialEmbedUrl(detected.url))return null;}else return null;return {id:randomUUID(),type,videoId,url:detected.url,title:filterChat(cleanText(input.title,80)),titleSource:cleanText(input.title,80)?'manual':'auto',description:filterChat(cleanText(input.description,240)),createdAt:Date.now()};}
const activityFor=room=>room.activity??=createCinemaActivity();
const cinemaEligible=(room,player)=>Boolean(player?.accountId&&(!playerInMeditation(room,player)&&
  !(room.id===T1_CINEMA_ID&&(player.icuBed||inIcu(player.x,player.z)))));
const publicCinemaActivity=room=>cinemaActivitySnapshot(activityFor(room),room.queue,room.nextMediaId);
function reconcileCinemaActivity(room){
  const accounts=new Set();
  for(const player of room.players.values())if(cinemaEligible(room,player))accounts.add(player.accountId);
  return syncQueueEligibility(activityFor(room),accounts,room.queue);
}
function publishCinemaActivity(room,{pollStarted=false}={}){
  const activity=activityFor(room);
  activity.revision++;
  io.to(room.id).emit('cinema:activity',{id:room.id,activity:publicCinemaActivity(room),serverTime:Date.now(),pollStarted});
  for(const player of room.players.values()){
    const personal=cinemaPersonalActivity(activity,player.accountId);
    personal.eligible&&=cinemaEligible(room,player);
    io.to(player.id).emit('cinema:personal',{id:room.id,...personal});
  }
}
function personalCinemaActivity(room,player){
  const state=cinemaPersonalActivity(activityFor(room),player.accountId);
  return {id:room.id,...state,eligible:state.eligible&&cinemaEligible(room,player)};
}
function refreshCinemaActivity(room){
  const updated=reconcileCinemaActivity(room),expired=expireCinemaPoll(activityFor(room),Date.now());
  if(updated||expired)publishCinemaActivity(room);
}
setInterval(()=>{
  for(const id of CINEMA_ROOM_IDS)refreshCinemaActivity(rooms.get(id));
},200).unref();
function cinemaStatus(room){
  return {id:room.id,name:roomNames[room.id],video:room.video,queue:room.queue,
    hostPlayback:room.hostPlayback,nextMediaId:room.nextMediaId??null,activity:publicCinemaActivity(room),
    ...hostReplacementStatus(room),playbackRevision:room.playbackRevision,serverTime:Date.now()};
}
function publishPlayback(room){
  io.to(room.id).emit('cinema:state',cinemaStatus(room));
  io.emit('rooms:list',getRooms());
}
const youtubeMetadata=new Map();
async function identifyCinemaMedia(payload){
  const media=normalizeMedia(payload);
  if(!media)return null;
  media.live=['webrtc','livestream'].includes(media.type)?true:['hls','dash'].includes(media.type)?null:false;
  if(!media.videoId)return media;
  if(new URL(media.url,'https://www.youtube.com').pathname.startsWith('/live/')){
    media.live=true;media.type='livestream';
  }
  const key=process.env.YOUTUBE_DATA_API_KEY;
  if(!key)return media;
  try{
    const cached=youtubeMetadata.get(media.videoId);
    let item=cached?.expiresAt>Date.now()?cached.item:null;
    if(!item){
      const url=new URL('https://www.googleapis.com/youtube/v3/videos');
      url.searchParams.set('part','snippet,contentDetails,liveStreamingDetails,status');
      url.searchParams.set('id',media.videoId);
      const response=await fetch(url,{headers:{'x-goog-api-key':key},redirect:'error',signal:AbortSignal.timeout(4000)});
      if(!response.ok)return media;
      const items=(await response.json()).items;
      if(!Array.isArray(items))return media;
      item=items[0];
      if(item){
        youtubeMetadata.set(media.videoId,{item,expiresAt:Date.now()+(item.snippet?.liveBroadcastContent==='none'?600_000:30_000)});
        if(youtubeMetadata.size>128)youtubeMetadata.delete(youtubeMetadata.keys().next().value);
      }
    }
    if(!item||item.status?.embeddable===false)return {...media,unavailable:true};
    if(!cleanText(payload.title,80)&&item.snippet?.title)media.title=cleanText(item.snippet.title,80);
    media.live=item.snippet?.liveBroadcastContent==='live'||
      (!!item.liveStreamingDetails?.actualStartTime&&!item.liveStreamingDetails.actualEndTime);
    media.type=media.live?'livestream':'video';
    const match=item.contentDetails?.duration?.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
    if(!media.live&&match){
      const duration=Number(match[1]||0)*3600+Number(match[2]||0)*60+Number(match[3]||0);
      if(duration>0)media.duration=duration;
    }
  }catch{}
  return media;
}
function playbackAudit(room){
  const video=room.video;
  return {id:room.id,playing:video.playing,time:currentPlaybackPosition(video),
    mediaId:video.media?.id,title:video.media?.title,queue:room.queue.map(item=>item.id),nextMediaId:room.nextMediaId??null,
    policy:room.hostPlayback,revision:room.playbackRevision};
}
async function runCinemaAction(room,data,getAccount,socket,submittedHostTenure){
  const input=data||{};
  if(socket&&playerInMeditation(room,room.players.get(socket.id)))return {ok:false,error:'MEDITATION_CONTEXT'};
  const initially=getAccount();
  const host=()=>!!socket&&socket.data.roomId===room.id&&socket.id===room.hostId;
  const submitting=input.action==='add';
  const hostReplace=input.action==='hostReplace', tenure=room.hostTenure;
  const replacingOwnedItem=hostReplace&&typeof input.id==='string'&&input.id.length>0;
  if(!initially||(!moderation.isPrivileged(initially)&&!host()&&!submitting))return {ok:false,error:'PLAYBACK_FORBIDDEN'};
  if(hostReplace){
    if(!host()||!canReplaceFormerHost(room))return {ok:false,error:'PLAYBACK_FORBIDDEN'};
    if(input.mediaId!==room.video.media?.id)return {ok:false,error:'PLAYBACK_CHANGED'};
    if(input.confirmed!==true)return {ok:false,error:'CONFIRM_REQUIRED'};
    if(replacingOwnedItem&&room.mediaOrigins.get(input.id)?.accountId!==initially.accountId){
      return {ok:false,error:'PLAYBACK_FORBIDDEN'};
    }
  }
  const wasAdmin=moderation.isPrivileged(initially);
  let newMedia=null;
  if(replacingOwnedItem)newMedia=room.queue.find(item=>item.id===input.id);
  else if(submitting||hostReplace||input.action==='replace'&&wasAdmin){
    newMedia=await identifyCinemaMedia(input.media||{});
    if(!newMedia)return {ok:false,error:'UNSUPPORTED_MEDIA'};
    if(newMedia.unavailable)return {ok:false,error:'MEDIA_UNAVAILABLE'};
    if(socket)newMedia.submittedBy=room.players.get(socket.id)?.name;
    else newMedia.submittedBy=persisted.profiles[initially.profileId]?.name||'Quản trị viên';
  }
  const account=getAccount();
  if(socket&&playerInMeditation(room,room.players.get(socket.id)))return {ok:false,error:'MEDITATION_CONTEXT'};
  if(!account||account.accountId!==initially.accountId||(socket&&socket.data.roomId!==room.id)){
    return {ok:false,error:'PLAYBACK_FORBIDDEN'};
  }
  const admin=moderation.isPrivileged(account);
  if(socket&&!cinemaEligible(room,room.players.get(socket.id)))return {ok:false,error:'CINEMA_CONTEXT'};
  if(submitting&&!admin&&!host()){
    const right=newMedia.live||['hls','webrtc','livestream'].includes(newMedia.type)&&newMedia.live!==false?'live':'video';
    if(!activityFor(room).suggestions[right])return {ok:false,error:'SUGGESTION_DISABLED'};
  }
  if(newMedia&&!replacingOwnedItem)newMedia.ordinal=(room.mediaOrdinal=(room.mediaOrdinal??0)+1);
  const hostReplacement=hostReplace&&host()&&tenure===room.hostTenure&&canReplaceFormerHost(room);
  const planned=planCinemaAction(room,input,{admin,host:host(),hostReplacement,newMedia});
  if(!planned.ok)return planned;
  if(admin)moderation.recordPlayback(account,input.action,room.id,playbackAudit(room),playbackAudit({...room,...planned}));
  if(newMedia&&!replacingOwnedItem){
    room.mediaOrigins.set(newMedia.id,{accountId:account.accountId,
      hostTenure:submitting?submittedHostTenure:host()?tenure:null,adminControlled:wasAdmin||admin});
  }
  if(admin&&planned.video.media&&!['add','move','remove','policy','hostReplace','pinNext','queueLock'].includes(input.action)){
    const origin=room.mediaOrigins.get(planned.video.media.id);
    if(origin)origin.adminControlled=true;
  }
  commitCinema(room,planned);
  if(socket&&submitting&&newMedia)recordMission(room.players.get(socket.id),'media');
  return {ok:true,...cinemaStatus(room)};
}
function submitCinemaAction(room,data,getAccount,socket){
  if(data?.action!=='add')return runCinemaAction(room,data,getAccount,socket);
  const hostTenure=socket?.id===room.hostId?room.hostTenure:null;
  const pending=(room.pendingSubmissions||Promise.resolve()).then(()=>runCinemaAction(room,data,getAccount,socket,hostTenure));
  const settled=pending.catch(()=>{});
  room.pendingSubmissions=settled;
  settled.then(()=>{if(room.pendingSubmissions===settled)room.pendingSubmissions=null;});
  return pending;
}
function commitCinema(room,planned){
  const {video,queue,hostPlayback,playbackRevision}=planned;
  clearTimeout(room.replayTimer);
  room.replayTimer=null;
  if(video.replayAt){
    const replayAt=video.replayAt;
    room.replayTimer=setTimeout(()=>{
      if(room.video.replayAt!==replayAt)return;
      const replay=planCinemaReplay(room);
      if(replay)commitCinema(room,replay);
    },Math.max(0,replayAt-Date.now()));
    room.replayTimer.unref();
  }
  const changedMedia=room.video.media?.id!==video.media?.id;
  if(changedMedia){
    room.mediaStartedAt=Date.now();
    room.mediaReports=new Map();
    const activity=activityFor(room);
    activity.turn++;
    for(const [account,id] of activity.votes)if(id===video.media?.id)activity.votes.delete(account);
  }
  const pin=Object.hasOwn(planned,'nextMediaId')?planned.nextMediaId:room.nextMediaId;
  room.nextMediaId=queue.some(item=>item.id===pin)?pin:null;
  Object.assign(room,{video,queue,hostPlayback,playbackRevision,media:video.media});
  const retained=new Set(queue.map(item=>item.id));
  if(video.media)retained.add(video.media.id);
  if(video.replayMedia)retained.add(video.replayMedia.id);
  for(const id of room.mediaOrigins.keys())if(!retained.has(id))room.mediaOrigins.delete(id);
  reconcileCinemaActivity(room);
  publishPlayback(room);
  publishCinemaActivity(room);
}
function registerMediaObservation(room,data){
  const media=applyMediaObservation(room.video.media,data);
  if(!media)return;
  const changedKind=media.live!==room.video.media.live;
  const finishingLive=room.video.media.live===true&&media.live===false&&media.duration;
  const video={...room.video,media,...(changedKind?{
    time:finishingLive?Math.max(0,media.duration-currentPlaybackPosition(room.video)):0,
    liveDelay:0,updatedAt:Date.now()
  }:{})};
  if(finishingLive)video.time=Math.min(video.time,Math.max(0,media.duration-.1));
  commitCinema(room,{video,queue:room.queue,hostPlayback:room.hostPlayback,playbackRevision:room.playbackRevision+1});
}
function advanceCinema(room,now,{endedAt=now,replayEligible=true}={}){
  reconcileCinemaActivity(room);
  const planned=planCinemaCompletion(room,now,replayEligible);
  if(planned.video.replayAt)planned.video.replayAt-=Math.max(0,now-endedAt);
  commitCinema(room,planned);
}
function applyCinemaReports(room,now){
  const media=room.video.media;
  if(!media||!room.video.playing||!room.mediaReports?.size)return;
  const accountIds=new Set([...room.players.values()].map(player=>player.accountId).filter(Boolean));
  const reports=[...room.mediaReports.entries()]
    .filter(([id,report])=>accountIds.has(id)&&report.revision===room.playbackRevision&&now-report.at<45_000)
    .map(([,report])=>report);
  const agreed=predicate=>reports.filter(predicate).length>accountIds.size/2;
  const age=now-room.mediaStartedAt;
  if(age>=7000&&agreed(report=>report.failed&&(!media.live||!report.ready))){
    io.to(room.id).emit('cinema:source-error',{id:room.id,title:media.title});
    advanceCinema(room,now,{replayEligible:false});
  }else if(age>=1500&&((media.type==='livestream'&&agreed(report=>report.ended))||
      (media.type==='hls'&&media.live===true&&agreed(report=>report.ended&&report.live===false)))){
    advanceCinema(room,now);
  }else {
    const duration=reports.find(({duration})=>duration>0&&agreed(report=>Math.abs(report.duration-duration)<.65))?.duration;
    const hls=['hls','dash'].includes(media.type)&&media.live!==false?reports.find(report=>typeof report.live==='boolean'&&
      (media.live===null||report.live===media.live)&&agreed(other=>other.live===report.live)):null;
    const observed=applyMediaObservation(media,{mediaId:media.id,duration,live:hls?.live,liveWindow:hls?.liveWindow})||media;
    const started=room.video.streamStatus==='connecting'&&agreed(report=>report.ready);
    if(started||observed!==media)commitCinema(room,{
      video:{...room.video,media:observed,...(started?{updatedAt:now,streamStatus:'playing'}:{})},
      queue:room.queue,hostPlayback:room.hostPlayback,playbackRevision:room.playbackRevision+1
    });
  }
}
const hlsProbes=new Map();
setInterval(()=>{
  const now=Date.now();
  for(const id of CINEMA_ROOM_IDS){
    const room=rooms.get(id),video=room.video;
    if(video.playing&&video.streamStatus!=='connecting'&&!video.media?.live&&video.media?.duration&&currentPlaybackPosition(video,now)>=video.media.duration){
      const end=video.updatedAt+Math.max(0,video.media.duration-video.time)*1000/(video.playbackRate||1);
      advanceCinema(room,now,{endedAt:end});
    }
    applyCinemaReports(room,now);
    const media=room.video.media;
    const probe=hlsProbes.get(id);
    if(media?.type==='hls'&&media.live!==false&&(probe?.mediaId!==media.id||probe.at<now-30_000)){
      hlsProbes.set(id,{mediaId:media.id,at:now});
      inspectHlsMetadata(media.url).then(metadata=>{
        if(metadata)registerMediaObservation(room,{mediaId:media.id,...metadata});
      }).catch(()=>{});
    }
  }
  for(const [id,entry] of chatReportsByAccount)if(now-entry.startsAt>15*60_000)chatReportsByAccount.delete(id);
  for(const room of rooms.values())for(const [id,entry] of room.chatOrigins){
    if(now-entry.at>30*60_000)room.chatOrigins.delete(id);
  }
},1000).unref();
app.get('*', (_,res) => res.sendFile(path.join(__dirname,'public/index.html')));

io.use((socket,next)=>{
  const sessionKey=googleAuth.sessionKey(socket.handshake.headers.cookie),ip=clientIp(socket.request);
  const restriction=googleAuth.restrictionFor(socket.request);
  if(restriction)return next(Object.assign(new Error('ACCESS_RESTRICTED'),{data:{restriction}}));
  if(googleAuth.policyRequired(sessionKey))return next(new Error('POLICY_REQUIRED'));
  socket.data.sessionKey=sessionKey;
  socket.data.clientIp=ip;
  const account=googleAuth.account(sessionKey);
  try{if(account)moderation.register(account,ip);}
  catch{return next(new Error('PERSISTENCE_FAILED'));}
  next();
});
io.on('connection', socket => {
  const connectedAccount=googleAuth.authorizedAccount(socket.data.sessionKey);
  if(connectedAccount){
    missionWrite(()=>missions.record(connectedAccount,'login'));
    socket.emit('missions:state',{state:missions.snapshot(connectedAccount),grants:[]});
  }
  socket.use(([event,...args],next)=>{
    const restriction=googleAuth.restriction(socket.data.sessionKey,socket.data.clientIp);
    const policyRequired=googleAuth.policyRequired(socket.data.sessionKey);
    if(!restriction&&!policyRequired){
      const account=googleAuth.authorizedAccount(socket.data.sessionKey);
      if(account)missionWrite(()=>missions.record(account,'login'));
      return next();
    }
    const ack=args.at(-1);
    if(typeof ack==='function')ack({ok:false,error:restriction?'ACCESS_RESTRICTED':'POLICY_REQUIRED',restriction});
    if(restriction)socket.emit('platform:restricted',restriction);
    socket.disconnect(true);
  });
  socket.emit('rooms:list', getRooms());
  socket.emit('cinema:effects-permissions',cinemaEffects.permissions(googleAuth.authorizedAccount(socket.data.sessionKey)));
  socket.on('cinema:effects-control',(data,ack)=>{
    if(typeof ack!=='function')return;
    const room=rooms.get(socket.data.roomId),account=googleAuth.authorizedAccount(socket.data.sessionKey);
    if(!account||room?.players.get(socket.id)?.accountId!==account.accountId){
      return ack({ok:false,error:'EFFECT_FORBIDDEN'});
    }
    if(!allow(socket,'cinema-effects',16))return ack({ok:false,error:'RATE_LIMIT'});
    if(data?.action==='spotlight'&&playerInMeditation(room,room.players.get(socket.id))){
      return ack({ok:false,error:'MEDITATION_CONTEXT'});
    }
    try{ack(cinemaEffects.configure(room,account,socket.id,data));}
    catch(error){
      console.error('Could not apply cinema effect',error.code||error.name);
      ack({ok:false,error:'PERSISTENCE_FAILED'});
    }
  });
  socket.emit('t1:settings',t1Settings);
  socket.emit('event:settings',{items:eventEquipment.availability()});
  socket.emit('event:settings',eventEquipment.settings);
  socket.emit('presence:count',{count:[...rooms.values()].reduce((n,r)=>n+r.players.size,0)});
  socket.on('player:leave',(_payload,ack)=>{
    socket.data.ticket=null;leaveRoom(socket);
    if(typeof ack==='function')ack({ok:true});
  });
  socket.on('player:join', (payload={}, ack=()=>{}) => {
    const account = googleAuth.account(socket.data.sessionKey);
    const requestedRoom = payload?.roomId;
    const roomId = typeof requestedRoom==='string' && rooms.has(requestedRoom) ? requestedRoom : 'plaza';
    const room = rooms.get(roomId);
    if (CINEMA_ROOM_IDS.includes(roomId)) {
      if (!account) return ack({ok:false,error:'AUTH_REQUIRED'});
      if (socket.data.ticket?.roomId !== roomId || socket.data.ticket.expiresAt < Date.now()) return ack({ok:false,error:'TICKET_REQUIRED'});
      if(!cinemaAccess(roomId,account,socket.data.ticket.invitation))return ack({ok:false,error:'CINEMA_CLOSED'});
    }
    if (room.players.size >= roomCapacity(roomId) && socket.data.roomId !== roomId) return ack({ok:false,error:'ROOM_FULL'});
    if(roomId!=='plaza')socket.data.ticket=null;
    const currentPlayer=socket.data.roomId===roomId&&room.players.get(socket.id);
    const ownChatIds=account?[...room.chatOrigins].filter(([,entry])=>entry.accountId===account.accountId).map(([id])=>id):[];
    if(currentPlayer&&CINEMA_ROOM_IDS.includes(roomId)){
      reconcileCinemaActivity(room);
      return ack({ok:true,player:publicPlayer(currentPlayer),room:roomSnapshot(room),ownChatIds,plazaOwner:false,
        personalActivity:personalCinemaActivity(room,currentPlayer)});
    }
    leaveRoom(socket);
    const profile = account ? persisted.profiles[account.profileId] : null;
    const name = account ? cleanText(profile?.name || account.name,20) || 'Khách'
      : 'Khách ' + Math.floor(Math.random()*900+100);
    const profileAvatar = safeAvatar(profile?.avatar,account ? shop.view(account).ownedItems : []);
    const spawn=roomSpawnPosition(roomId);const player = { id:socket.id,accountId:account?.accountId,name,x:spawn.x,y:spawn.y,z:spawn.z,rotation:spawn.rotation,lastMoveAt:Date.now(),color:profileAvatar.outfit,seated:false,seatId:null,sitSpot:null,avatar:profileAvatar,emote:null };
    eventEquipment.onJoin(player);
    room.players.set(socket.id,player);
    if(!room.hostId)assignRoomHost(room,socket.id);
    socket.data.roomId=roomId; socket.join(roomId);
    const cinema=CINEMA_ROOM_IDS.includes(roomId);
    if(cinema){syncMissionPresence(room,player);recordMission(player,'cinema');}
    if(cinema)refreshCinemaActivity(room);
    ack({ok:true,player:publicPlayer(player),room:roomSnapshot(room),ownChatIds,plazaOwner:isAuthenticatedPlazaOwner(socket),
      personalActivity:cinema?personalCinemaActivity(room,player):null});
    socket.to(roomId).emit('player:joined', publicPlayer(player)); emitRoom(room);
  });
  socket.on('player:move', (data={},ack=()=>{}) => {
    if (!allow(socket,'move',260)) return ack({ok:false,error:'RATE_LIMIT'});
    const room=rooms.get(socket.data.roomId), p=room?.players.get(socket.id); if (!p) return ack({ok:false,error:'NOT_JOINED'});
    const posture=postureTarget(p.posture),time=Date.now();
    if(p.icuBed||p.doorAction||p.seatAction||p.wheelchairId||p.meditationCushion||p.meditationFootwear&&!p.meditationFootwear.bare||isT1Action(activeEmote(p)?.emote)||!oxygenCanMove(oxygen.stateFor(p))||
      posture==='floor'||postureBusy(p.posture,time))return ack({ok:false,error:'EMOTE_BUSY'});
    const bounds = room.id === 'gathering' ? {x:GATHERING_BOUNDS.maxX,z:Math.max(-GATHERING_BOUNDS.minZ,GATHERING_BOUNDS.maxZ)} : room.id === 'plaza' ? {x:PLAZA_INTERACTIVE_HALF,z:PLAZA_FRONT_BOUNDARY} : room.id==='outdoor'?{x:Math.abs(OUTDOOR_WORLD_MIN_X),z:OUTDOOR_DECK_END}:{x:room.id===T1_CINEMA_ID?Math.max(ICU_BOUNDS.maxX,-MEDITATION_ROOM.minX):Math.max(16,indoorWallHalfWidth(room.id)),z:36};
    const pos=clampPosition(data,bounds);if(room.id==='plaza'&&(pos.z < PLAZA_REAR_WALK_LIMIT||plazaFurnitureBlocked(pos.x,pos.z)))return ack({ok:false,error:'BLOCKED'}); const now=Date.now(),dt=Math.max(.05,(now-p.lastMoveAt)/1000),distance=Math.hypot(pos.x-p.x,pos.z-p.z); if(p.seated || p.sitSpot || distance>Math.max(1,dt*10+.35)) return ack({ok:false,error:'INVALID_MOVE'});
    const blocked=()=>ack({ok:false,error:'BLOCKED',x:p.x,y:p.y,z:p.z,rotation:p.rotation});
    let startingFootwear=false;
    if(room.id===T1_CINEMA_ID&&inMeditation(pos.x,pos.z)){
      const samples=Math.max(1,Math.ceil(distance/.14));
      for(let i=1;i<=samples;i++)if(meditationOccupantBlocked(p.x+(pos.x-p.x)*i/samples,
        p.z+(pos.z-p.z)*i/samples,.31,meditationOccupancy,p.id,p))return blocked();
      if(!meditationFootwearReady(p.meditationFootwear,p.avatar)&&pos.x<=MEDITATION_SHOE_LINE+.002){
        startingFootwear=posture==='standing'&&!p.chest?.active&&!activeEmote(p)&&meditationShoeCrossing(p,pos);
        if(!startingFootwear&&(pos.x<MEDITATION_SHOE_LINE-.002||pos.x<p.x-.003))return blocked();
        if(startingFootwear){
          const t=Math.max(0,Math.min(1,(p.x-MEDITATION_SHOE_LINE)/(p.x-pos.x)));
          pos.x=MEDITATION_SHOE_LINE;pos.z=p.z+(pos.z-p.z)*t;
        }
      }
    }
    if(posture==='prone'){
      const heading=Number.isFinite(data.rotation)?data.rotation:p.rotation;
      if(distance>Math.min(.82,dt*CRAWL_SPEED+.08)||
        !crawlRouteClear(p.x,p.z,p.rotation,pos.x,pos.z,heading,(x,z,r)=>postureObstacle(room,p,x,z,r))){
        return ack({ok:false,error:'BLOCKED',x:p.x,y:p.y,z:p.z,rotation:p.rotation});
      }
    }
    if(room.id!=='plaza'&&posture!=='prone'){
      if(room.id==='gathering'){if(gatheringBlocked(pos.x,pos.z))return ack({ok:false,error:'BLOCKED'});}
      else if(room.id==='outdoor'){if(pos.x<OUTDOOR_WORLD_MIN_X||pos.x>OUTDOOR_FLOOR_HALF_WIDTH||pos.z<OUTDOOR_DECK_START||pos.z>OUTDOOR_DECK_END||isOutdoorStageBlocked(pos.x,pos.z)||isOutdoorBarBlocked(pos.x,pos.z)||isOutdoorRailBlocked(pos.x,pos.z)||isOutdoorRockBlocked(pos.x,pos.z))return ack({ok:false,error:'BLOCKED'});}
      else {if(!inMeditationWing(room,pos.x,pos.z)&&(pos.z < -22 || pos.z>INDOOR_REAR_WALL_Z-.31 ||
        room.id!==T1_CINEMA_ID&&Math.abs(pos.x)>indoorWallHalfWidth(room.id)-.31||
        isIndoorStageBlocked(pos.x,pos.z,room.id)))return ack({ok:false,error:'BLOCKED'});}
      if(room.id===T1_CINEMA_ID){
        const y=indoorWorldFloor(pos.x,pos.z,room.id,true);
        if(t1StageRouteBlocked(p.x,p.z,pos.x,pos.z))return ack({ok:false,error:'BLOCKED'});
        const steps=Math.max(1,Math.ceil(distance/.14));
        for(let i=1;i<=steps;i++){
          const x=p.x+(pos.x-p.x)*i/steps,z=p.z+(pos.z-p.z)*i/steps;
          if(t1DoorsBlock(t1Doors,now,x,z,.31)||icu.blocks(x,z,.31,now))return ack({ok:false,error:'BLOCKED',x:p.x,y:p.y,z:p.z,rotation:p.rotation});
          if(t1SideRailBlocked(x,z,.31)||oxygen.blocksWalk(p,{x,z,y:floorAt(room,x,z)})){
            return ack({ok:false,error:'BLOCKED'});
          }
        }
        if(oxygen.stateFor(p)?.phase==='returning'&&[...room.players.values()].some(other=>other!==p&&Math.abs(y-other.y)<.38&&
          Math.hypot(pos.x-other.x,pos.z-other.z)<.60&&Math.hypot(pos.x-other.x,pos.z-other.z)<Math.hypot(p.x-other.x,p.z-other.z))){
          return ack({ok:false,error:'BLOCKED'});
        }
      }
      if(room.id!=='gathering'&&!inMeditationWing(room,pos.x,pos.z)&&Object.keys(room.seats).some(id=>{if(room.id==='outdoor'&&OUTDOOR_BAR_STOOL_IDS.includes(id))return false;const seat=seatPosition(id,room.id),halfWidth=id.startsWith('J') ? .55 : .78;const rear=room.id!=='outdoor'&&id.startsWith('J')?INDOOR_ROW_J_REAR_OFFSET+.31:.89;return seat&&Math.abs(pos.x-seat.x)<halfWidth&&((pos.z-seat.z>-.43&&pos.z-seat.z<rear)||(room.id!=='outdoor'&&footrestBlocks(seat,room.footrests?.[id],now,pos.x,pos.z)));}))return ack({ok:false,error:'BLOCKED'});
    }
    if(eventEquipment.blocksWalk(room,p,pos)||[...room.players.values()].some(other=>other!==p&&other.seatAction&&entersSeatActionSpace(p,pos,other))){
      return ack({ok:false,error:'BLOCKED'});
    }
    if(distance>.045&&p.emote&&p.emote.emote!=='jumpControl')stopEmote(room,p);
    p.x=pos.x;p.y=floorAt(room,pos.x,pos.z);p.z=pos.z;p.rotation=Number.isFinite(data.rotation)?Math.atan2(Math.sin(data.rotation),Math.cos(data.rotation)):p.rotation;p.lastMoveAt=now;
    p.headYaw=Number.isFinite(data.headYaw)?Math.max(-.85,Math.min(.85,data.headYaw)):0;
    p.headPitch=Number.isFinite(data.headPitch)?Math.max(-.48,Math.min(.60,data.headPitch)):0;
    if(startingFootwear){
      p.rotation=-Math.PI/2;p.meditationFootwear={at:now,bare:false};emitPosture(room,p);
    }else if(room.id===T1_CINEMA_ID&&p.meditationFootwear?.bare&&p.x>=MEDITATION_ROOM.maxX+.20){
      p.meditationFootwear=null;emitPosture(room,p);
    }
    if(room.id===T1_CINEMA_ID)syncMissionPresence(room,p,now);
    socket.to(room.id).volatile.emit('player:moved',{id:socket.id,x:p.x,y:p.y,z:p.z,rotation:p.rotation,headYaw:p.headYaw,headPitch:p.headPitch});
    if(typeof ack==='function')ack({ok:true,x:p.x,y:p.y,z:p.z});
  });
  socket.on('ticket:buy',(data={},ack=()=>{})=>{
    const roomId=String(data.roomId||'');
    if(!CINEMA_ROOM_IDS.includes(roomId))return ack({ok:false,error:'INVALID_ROOM'});
    const account=googleAuth.account(socket.data.sessionKey);
    if(!account)return ack({ok:false,error:'AUTH_REQUIRED'});
    if(!cinemaAccess(roomId,account,data.invitation))return ack({ok:false,error:'CINEMA_CLOSED'});
    const room=rooms.get(roomId);
    if(room.players.size>=roomCapacity(roomId)&&socket.data.roomId!==roomId)return ack({ok:false,error:'ROOM_FULL'});
    if(!moderation.isPrivileged(account)&&!Object.values(room.seats).some(x=>!x))return ack({ok:false,error:'SEATS_FULL'});
    socket.data.ticket={roomId,expiresAt:Date.now()+60000,id:randomUUID(),
      invitation:roomId===T1_CINEMA_ID&&validT1Invitation(data.invitation)?data.invitation:null};
    ack({ok:true,roomId,ticketId:socket.data.ticket.id,expiresAt:socket.data.ticket.expiresAt,price:0});
  });
  socket.on('cinema:invite',(ack=()=>{})=>{
    const account=googleAuth.account(socket.data.sessionKey);
    if(!moderation.isPrivileged(account)||socket.data.roomId!==T1_CINEMA_ID)return ack({ok:false,error:'FORBIDDEN'});
    if(!allow(socket,'cinema-invite',6))return ack({ok:false,error:'RATE_LIMIT'});
    const now=Date.now(),token=randomBytes(32).toString('base64url'),expiresAt=now+7*86400000;
    const active=Object.entries(persisted.t1Invitations??{}).filter(([,expiry])=>expiry>now).slice(-499);
    const previous=persisted.t1Invitations;
    persisted.t1Invitations=Object.fromEntries([...active,[invitationDigest(token),expiresAt]]);
    try{persist();}catch{persisted.t1Invitations=previous;return ack({ok:false,error:'SAVE_FAILED'});}
    ack({ok:true,token,expiresAt});
  });
  socket.on('seat:reserve', (data={},ack=()=>{}) => {
    const room=rooms.get(socket.data.roomId),p=room?.players.get(socket.id),seatId=normalizeSeatId(data.seatId);
    if(!room||!p||!Object.hasOwn(room.seats,seatId)) return ack({ok:false,error:'INVALID_SEAT'});
    if(playerInMeditation(room,p))return ack({ok:false,error:'MEDITATION_CONTEXT'});
    if(p.icuBed||p.doorAction||p.meditation)return ack({ok:false,error:'ICU_BUSY'});
    if(p.seatAction||p.wheelchairId||isT1Action(activeEmote(p)?.emote)||postureTarget(p.posture)!=='standing'||postureBusy(p.posture,Date.now()))return ack({ok:false,error:'EMOTE_BUSY'});
    if(room.seats[seatId] && room.seats[seatId]!==socket.id) return ack({ok:false,error:'SEAT_OCCUPIED'});
    // The server, not the browser, verifies proximity to prevent remote seat hijacking.
    if(!isWithinSeatRange(p,seatId,3.25,room.id)) return ack({ok:false,error:'TOO_FAR'});
    if(oxygen.stateFor(p))return ack(oxygen.sit(p,seatId));
    commitCinemaSeat(room,p,seatId);
    ack({ok:true,seatId,x:p.x,y:p.y,z:p.z});
  });
  socket.on('seat:leave', ack=>{
    const room=rooms.get(socket.data.roomId),p=room?.players.get(socket.id);
    if(!p||p.wheelchairId)return;
    if(p.icuBed){if(typeof ack==='function')ack({ok:false,error:'ICU_BUSY'});return;}
    if(oxygen.stateFor(p)){if(typeof ack==='function')ack(oxygen.handle(p,{action:'stand'}));return;}
    if(isT1Action(activeEmote(p)?.emote)){if(typeof ack==='function')ack({ok:false,error:'EMOTE_BUSY'});return;}
    leavePlayerSeat(room,p);
    if(typeof ack==='function')ack({ok:true});
  });
  socket.on('chat:send',(data={},ack=()=>{})=>{
    const room=rooms.get(socket.data.roomId),p=room?.players.get(socket.id);if(!room||!p)return ack({ok:false});
    if(data?.roomId!==undefined&&data.roomId!==room.id)return ack({ok:false,error:'CHAT_ROOM_CHANGED'});
    const account=googleAuth.account(socket.data.sessionKey);
    if(!account)return ack({ok:false,error:'CHAT_AUTH_REQUIRED'});
    const restriction=moderation.chatRestriction(account);
    if(restriction)return ack({ok:false,error:'CHAT_RESTRICTED',restriction});
    if(!allow(socket,'chat',8))return ack({ok:false,error:'RATE_LIMIT'});
    const original=String(data?.message??'').slice(0,300);
    const message=filterChat(cleanText(original,300)),image=typeof data?.image==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(data.image)&&data.image.length<=700000?data.image:null;
    if(!message&&!image)return ack({ok:false,error:'EMPTY'});
    const channel=data?.channel==='live'?'live':'cinema';
    if(channel==='live'&&(!CINEMA_ROOM_IDS.includes(room.id)||!room.video?.media?.live||String(data.mediaId||'')!==String(room.video.media.id||'')))return ack({ok:false,error:'LIVE_CONTEXT_CHANGED'});
    const item={id:randomUUID(),roomId:room.id,playerId:socket.id,name:p.name,message,image,channel,mediaId:channel==='live'?room.video.media.id:null,at:Date.now()};
    room.chatOrigins.set(item.id,{accountId:account.accountId,ip:socket.data.clientIp,original,at:item.at});
    const target=channel==='live'?room.liveChat:room.chat;
    target.push(item);
    while(target.length>100)room.chatOrigins.delete(target.shift().id);
    if(CINEMA_ROOM_IDS.includes(room.id))recordMission(p,'chat',
      typeof data.requestId==='string'&&/^[\w-]{16,80}$/.test(data.requestId)?data.requestId:item.id,item.at);
    io.to(room.id).emit(channel==='live'?'livechat:message':'chat:message',item);ack({ok:true});
  });
  socket.on('chat:report',(data={},ack=()=>{})=>{
    const reporter=googleAuth.account(socket.data.sessionKey),room=rooms.get(socket.data.roomId);
    const player=room?.players.get(socket.id);
    if(!reporter||!player)return ack({ok:false,error:'AUTH_REQUIRED'});
    if(!allow(socket,'chat-report',4))return ack({ok:false,error:'RATE_LIMIT'});
    const previous=chatReportsByAccount.get(reporter.accountId), stamp=Date.now();
    const bucket=previous&&stamp-previous.startsAt<15*60_000?previous:{count:0,startsAt:stamp};
    if(bucket.count>=12)return ack({ok:false,error:'RATE_LIMIT'});
    bucket.count++;
    chatReportsByAccount.set(reporter.accountId,bucket);
    const reason=cleanText(data?.reason,1000);
    if(!reason)return ack({ok:false,error:'MESSAGE_REQUIRED'});
    const channel=data?.channel==='live'?'live':'cinema';
    const messages=channel==='live'?room.liveChat.filter(message=>message.mediaId===room.video?.media?.id):room.chat;
    const index=messages.findIndex(message=>message.id===data?.messageId);
    const selected=messages[index],origin=room.chatOrigins.get(selected?.id);
    if(!origin||origin.accountId===reporter.accountId||Date.now()-selected.at>30*60_000){
      return ack({ok:false,error:'MESSAGE_UNAVAILABLE'});
    }
    const evidence=messages.slice(Math.max(0,index-4),index+5)
      .filter(message=>Math.abs(message.at-selected.at)<=5*60_000).map(message=>({
      id:message.id,name:message.name,at:message.at,message:room.chatOrigins.get(message.id)?.original??message.message,
      reported:message.id===selected.id,hasImage:!!message.image,
      ...(message.id===selected.id&&message.image?{image:message.image}:{})
    }));
    try{
      const id=moderation.recordReport({category:'chat',roomId:room.id,channel,description:reason,
        messageId:selected.id,reporterId:reporter.accountId,reporterName:player.name,
        targetId:origin.accountId,targetName:selected.name,targetIp:origin.ip,evidence,
        ai:{status:reviewer.configured?'pending':'manual',reason:reviewer.configured?undefined:'unconfigured'}});
      ack({ok:true,id});
    }catch(error){ack({ok:false,error:error.code==='DUPLICATE_REPORT'?error.code:'PERSISTENCE_FAILED'});}
  });
  socket.on('cinema:control',async(data={},ack=()=>{})=>{
    if(typeof ack!=='function')return;
    const room=rooms.get(socket.data.roomId);
    if(!room||!CINEMA_ROOM_IDS.includes(room.id))return ack({ok:false,error:'NOT_CINEMA'});
    if(!allow(socket,'cinema-control',18))return ack({ok:false,error:'RATE_LIMIT'});
    try{
      ack(await submitCinemaAction(room,data,()=>socket.connected&&socket.data.roomId===room.id&&room.players.has(socket.id)?googleAuth.authorizedAccount(socket.data.sessionKey):null,socket));
    }catch{ack({ok:false,error:'PERSISTENCE_FAILED'});}
  });
  socket.on('cinema:participate',(data,ack)=>{
    if(typeof ack!=='function')return;
    const room=rooms.get(socket.data.roomId),player=room?.players.get(socket.id);
    const account=googleAuth.authorizedAccount(socket.data.sessionKey);
    if(!data||!room||!CINEMA_ROOM_IDS.includes(room.id)||data.roomId!==room.id||!account||account.accountId!==player?.accountId){
      return ack({ok:false,error:'PLAYBACK_FORBIDDEN'});
    }
    if(!cinemaEligible(room,player))return ack({ok:false,error:'CINEMA_CONTEXT'});
    if(!allow(socket,'cinema-participation',35))return ack({ok:false,error:'RATE_LIMIT'});
    const admin=moderation.isPrivileged(account),manage=admin||room.hostId===player.id;
    const activity=activityFor(room),membershipChanged=reconcileCinemaActivity(room);
    const done=response=>{
      if(membershipChanged&&!response.ok)publishCinemaActivity(room);
      ack(response);
    };
    if(data.action==='queueVote'){
      const response=voteCinemaQueue(activity,room.queue,account.accountId,data);
      if(response.ok)publishCinemaActivity(room);
      return done(response);
    }
    if(data.action==='suggestions'){
      if(!manage)return done({ok:false,error:'PLAYBACK_FORBIDDEN'});
      const kind=data.kind;
      if(!Object.hasOwn(activity.suggestions,kind)||typeof data.enabled!=='boolean')return done({ok:false,error:'INVALID_POLICY'});
      activity.suggestionLocks??={};
      if(!admin&&activity.suggestionLocks[kind])return done({ok:false,error:'PLAYBACK_FORBIDDEN'});
      if(admin){
        moderation.recordPlayback(account,'suggestions',room.id,{...activity.suggestions},{...activity.suggestions,[kind]:data.enabled});
        activity.suggestionLocks[kind]=data.locked===true;
      }
      activity.suggestions[kind]=data.enabled;
      publishCinemaActivity(room);
      return done({ok:true});
    }
    if(data.action==='transferHost'){
      const target=room.players.get(data.id);
      if(!manage||!cinemaEligible(room,target)||target.id===room.hostId)return done({ok:false,error:'PLAYBACK_FORBIDDEN'});
      assignRoomHost(room,target.id);
      emitRoom(room);
      return done({ok:true});
    }
    if(data.action!=='poll'||!data.poll)return done({ok:false,error:'POLL_INPUT'});
    const now=Date.now(),expired=expireCinemaPoll(activity,now);
    const response=updateCinemaPoll(activity,data.poll,{eligible:true,manage,account:account.accountId,name:player.name},
      now,(value,limit)=>typeof value==='string'?filterChat(cleanText(value,limit)):'');
    if(expired||response.ok&&(membershipChanged||data.poll.action!=='vote')){
      publishCinemaActivity(room,{pollStarted:response.ok&&data.poll.action==='start'});
    }
    else if(response.ok){
      for(const member of room.players.values()){
        if(member.accountId===account.accountId)io.to(member.id).emit('cinema:personal',personalCinemaActivity(room,member));
      }
    }
    done(response);
  });
  socket.on('cinema:observe',(data={},ack=()=>{})=>{
    if(typeof ack!=='function')return;
    const account=googleAuth.account(socket.data.sessionKey),room=rooms.get(socket.data.roomId);
    if(!account||!room?.players.has(socket.id)||!CINEMA_ROOM_IDS.includes(room.id)){
      return ack({ok:false,error:'PLAYBACK_FORBIDDEN'});
    }
    if(!allow(socket,'cinema-observe',8))return ack({ok:false,error:'RATE_LIMIT'});
    const media=room.video.media;
    if(!media||media.id!==data?.mediaId||data.revision!==room.playbackRevision)return ack({ok:false,error:'PLAYBACK_CHANGED'});
    const duration=Number(data.duration);
    room.mediaReports.set(account.accountId,{
      at:Date.now(),revision:data.revision,duration:duration>0&&duration<172800?duration:undefined,
      ended:data.ended===true,failed:data.failed===true,ready:data.ready===true,
      live:typeof data.live==='boolean'?data.live:undefined,liveWindow:Math.max(0,Math.min(10800,Number(data.liveWindow)||0))
    });
    applyCinemaReports(room,Date.now());
    ack({ok:true});
  });
  for(const event of ['video:command','video:sync','media:load','media:ended','queue:add','queue:remove','queue:move']){
    socket.on(event,(_data,ack)=>{if(typeof ack==='function')ack({ok:false,error:'PLAYBACK_FORBIDDEN'});});
  }
  const canManageTower=()=>socket.data.roomId==='plaza'&&isAuthenticatedPlazaOwner(socket);
  const publishTower=(result,ack)=>{
    if(result.error)return ack({ok:false,error:result.error});
    towerVideo=result;
    io.to('plaza').emit('tower:state',{...towerVideo,serverTime:Date.now()});
    ack({ok:true,state:towerVideo});
  };
  socket.on('tower:load',async(data={},ack=()=>{})=>{
    if(!canManageTower())return ack({ok:false,error:'OWNER_ONLY'});
    if(!allow(socket,'tower-media',8))return ack({ok:false,error:'RATE_LIMIT'});
    const original=towerVideo;
    if(data.revision!==original.revision)return ack({ok:false,error:'PLAYBACK_CHANGED'});
    const media=await identifyCinemaMedia(data);
    if(!canManageTower())return ack({ok:false,error:'OWNER_ONLY'});
    if(towerVideo!==original)return ack({ok:false,error:'PLAYBACK_CHANGED'});
    const known=Object.values(original.faces).find(face=>face.media.url===media?.url&&face.media.duration)?.media;
    if(media&&known&&!media.duration){
      media.duration=known.duration;
      media.live=known.live;
      media.type=known.type;
    }
    publishTower(loadTowerState(original,data,media),ack);
  });
  socket.on('tower:command',(data={},ack=()=>{})=>{
    if(!canManageTower())return ack({ok:false,error:'OWNER_ONLY'});
    if(!allow(socket,'tower-media',8))return ack({ok:false,error:'RATE_LIMIT'});
    if(data.revision!==towerVideo.revision)return ack({ok:false,error:'PLAYBACK_CHANGED'});
    publishTower(commandTowerState(towerVideo,data),ack);
  });
  socket.on('tower:observe',(data={},ack=()=>{})=>{
    if(!canManageTower())return ack({ok:false,error:'OWNER_ONLY'});
    if(!allow(socket,'tower-observation',12))return ack({ok:false,error:'RATE_LIMIT'});
    const current=Object.hasOwn(towerVideo.faces,data.face)?towerVideo.faces[data.face]:null;
    const duration=Number(data.duration);
    const live=data.live===true&&['hls','dash'].includes(current?.media.type);
    if(!current||current.media.id!==data.mediaId||current.media.live===true||
      !live&&(!(duration>0&&duration<360000)||current.media.duration===duration))return ack({ok:false,error:'INVALID_OBSERVATION'});
    const faces={...towerVideo.faces};
    for(const side of towerTargets(towerVideo,data.face))faces[side]={...faces[side],media:{...faces[side].media,duration:live?null:duration,live}};
    publishTower({revision:towerVideo.revision+1,faces},ack);
  });
  socket.on('avatar:update',(data={},ack=()=>{})=>{
    const room=rooms.get(socket.data.roomId),p=room?.players.get(socket.id);
    const account=googleAuth.account(socket.data.sessionKey);
    if(!account)return ack({ok:false,error:'AUTH_REQUIRED'});
    if(!p)return ack({ok:false,error:'NOT_JOINED'});
    if(!allow(socket,'avatar',5))return ack({ok:false,error:'RATE_LIMIT'});
    const id=account.profileId,avatar=safeAvatar(data,shop.view(account).ownedItems),name=cleanText(data.name,20)||p.name;
    const previous=persisted.profiles[id];
    try{persisted.profiles[id]={name,avatar,updatedAt:Date.now()};persist();}
    catch{if(previous)persisted.profiles[id]=previous;else delete persisted.profiles[id];return ack({ok:false,error:'PERSISTENCE_FAILED'});}
    p.avatar=avatar;p.color=avatar.shirtColor;p.name=name;
    io.to(room.id).emit('player:avatar',{id:socket.id,name,avatar,color:p.color});
    ack({ok:true,avatar,name});
  });
  socket.on('shop:purchase',(data={},ack=()=>{})=>{
    if(typeof ack!=='function')return;
    const account=googleAuth.authorizedAccount(socket.data.sessionKey);
    ack(account?purchaseShopItem(account,data?.itemId):{ok:false,error:'AUTH_REQUIRED'});
  });
  socket.on('oxygen:action',(data={},ack)=>{
    if(typeof ack!=='function')return;
    const player=rooms.get(T1_CINEMA_ID).players.get(socket.id);
    if(socket.data.roomId!==T1_CINEMA_ID||!player?.accountId||player.meditation||
      googleAuth.authorizedAccount(socket.data.sessionKey)?.accountId!==player.accountId)return ack({ok:false,error:'OXYGEN_ROOM'});
    if(!allow(socket,'oxygen',20))return ack({ok:false,error:'RATE_LIMIT'});
    ack(oxygen.handle(player,data??{}));
  });
  socket.on('t1:door',(data,ack)=>{
    if(typeof ack!=='function')return;
    const room=rooms.get(T1_CINEMA_ID),player=room.players.get(socket.id);
    if(socket.data.roomId!==room.id||!player?.accountId||
      googleAuth.authorizedAccount(socket.data.sessionKey)?.accountId!==player.accountId)return ack({ok:false,error:'DOOR_UNAVAILABLE'});
    if(!allow(socket,'t1-door',15))return ack({ok:false,error:'RATE_LIMIT'});
    ack(operateT1Door(room,player,data,Date.now()));
  });
  socket.on('t1:meditation-sit',(data,ack)=>{
    if(typeof ack!=='function')return;
    const room=rooms.get(T1_CINEMA_ID),player=room.players.get(socket.id);
    if(socket.data.roomId!==room.id||!player?.accountId||
      googleAuth.authorizedAccount(socket.data.sessionKey)?.accountId!==player.accountId)return ack({ok:false,error:'MEDITATION_UNAVAILABLE'});
    if(!allow(socket,'t1-meditation',15))return ack({ok:false,error:'RATE_LIMIT'});
    ack(sitMeditation(room,player,data?.id,Date.now(),data?.kind==='prostration'));
  });
  socket.on('t1:footwear-retrieve',(_data,ack)=>{
    if(typeof ack!=='function')return;
    const room=rooms.get(T1_CINEMA_ID),player=room.players.get(socket.id);
    if(socket.data.roomId!==room.id||!player?.meditationFootwear?.bare||
      !inMeditationLanding(player.x,player.z)||player.x<MEDITATION_STEP_X+.33||
      !allow(socket,'t1-footwear',12))return ack({ok:false,error:'FOOTWEAR_UNAVAILABLE'});
    player.meditationFootwear=null;emitPosture(room,player);ack({ok:true});
  });
  socket.on('t1:meditation-control',(data,ack)=>{
    if(typeof ack!=='function')return;
    const room=rooms.get(T1_CINEMA_ID),player=room.players.get(socket.id);
    if(socket.data.roomId!==room.id||!player?.accountId||
      googleAuth.authorizedAccount(socket.data.sessionKey)?.accountId!==player.accountId){
      return ack({ok:false,error:'MEDITATION_UNAVAILABLE'});
    }
    if(!allow(socket,'t1-meditation',20))return ack({ok:false,error:'RATE_LIMIT'});
    if(!player.meditation||player.meditation.start!==data?.sessionStart)return ack({ok:false,error:'MEDITATION_CHANGED'});
    ack(controlMeditation(room,player,data.command,data.revision,Date.now()));
  });
  socket.on('icu:action',(data,ack)=>{
    if(typeof ack!=='function')return;
    const room=rooms.get(T1_CINEMA_ID),player=room.players.get(socket.id);
    if(socket.data.roomId!==room.id||!player?.accountId||
      googleAuth.authorizedAccount(socket.data.sessionKey)?.accountId!==player.accountId)return ack({ok:false,error:'ICU_UNAVAILABLE'});
    if(!allow(socket,'icu',15))return ack({ok:false,error:'RATE_LIMIT'});
    if(data?.action==='reserve')return ack(icu.reserve(player,data.bed));
    if(data?.action==='condition')return ack(icu.condition(player,data.condition));
    if(data?.action==='curtain')return ack(icu.toggleCurtain(player,data.bed));
    if(data?.action==='supply')return ack(icu.toggleSupply(player,data.id,data.index));
    if(data?.action==='board')return ack(icu.board(player,data.bed));
    if(data?.action==='leave')return ack(icu.leave(player));
    ack({ok:false,error:'ICU_UNAVAILABLE'});
  });
  socket.on('event:equipment',(data={},ack)=>{
    if(typeof ack!=='function')return;
    const room=rooms.get(socket.data.roomId),player=room?.players.get(socket.id);
    if(!player?.accountId||googleAuth.authorizedAccount(socket.data.sessionKey)?.accountId!==player.accountId){
      return ack({ok:false,error:'AUTH_REQUIRED'});
    }
    if(playerInMeditation(room,player)&&(data?.action==='claim'||data?.action==='sit'||data?.item==='t1_wheelchair')){
      return ack({ok:false,error:'MEDITATION_WHEELCHAIR'});
    }
    if((player.icuBed||player.doorAction||player.meditation)&&data?.action!=='unequip')return ack({ok:false,error:'ICU_BUSY'});
    if(data?.action==='trial'&&data.item==='t1_flag'&&isT1Action(activeEmote(player)?.emote)){
      return ack({ok:false,error:'EMOTE_BUSY'});
    }
    if(!allow(socket,'event-equipment',22))return ack({ok:false,error:'RATE_LIMIT'});
    if((postureHandsBusy(player)||postureBusy(player.posture,Date.now()))&&
      (['sit','claim','wave'].includes(data?.action)||data?.item==='t1_flag'&&data?.action!=='unequip'))return ack({ok:false,error:'POSTURE_EQUIPMENT'});
    if(oxygen.stateFor(player)&&(['sit','claim','wave'].includes(data?.action)||data?.item==='t1_flag')){
      return ack({ok:false,error:'OXYGEN_HANDS'});
    }
    try{
      const result=data?.action==='unequip'?eventEquipment.unequip(room,player,data.item):
        eventEquipment.handle(room,player,data||{});
      ack(result);
    }catch(error){console.error('Event equipment update failed',error.code||error.name);ack({ok:false,error:'PERSISTENCE_FAILED'});}
  });
  socket.on('event:drive',(data={})=>{
    if(!allow(socket,'event-drive',260))return;
    const room=rooms.get(socket.data.roomId),player=room?.players.get(socket.id);
    if(player?.wheelchairId&&!playerInMeditation(room,player)&&data&&googleAuth.authorizedAccount(socket.data.sessionKey)?.accountId===player.accountId){
      eventEquipment.controls(room,player,data);
    }
  });
  socket.on('player:emote',(data={},ack=()=>{})=>{
    if(typeof ack!=='function')return;
    const room=rooms.get(socket.data.roomId),p=room?.players.get(socket.id);
    if(!room||!p)return ack({ok:false,error:'NOT_JOINED'});
    if(!allow(socket,'emote',8))return ack({ok:false,error:'RATE_LIMIT'});
    const emote=data?.emote==='jump'?'jumpControl':data?.emote;
    ack(startEmote(room,socket,p,emote));
  });
  socket.on('player:posture',(data,ack)=>{
    if(typeof ack!=='function')return;
    const room=rooms.get(socket.data.roomId),player=room?.players.get(socket.id);
    if(!player?.accountId||googleAuth.authorizedAccount(socket.data.sessionKey)?.accountId!==player.accountId)return ack({ok:false,error:'AUTH_REQUIRED'});
    if(!allow(socket,'posture',30))return ack({ok:false,error:'RATE_LIMIT'});
    const previous=player.posture,chest=player.chest,action=data?.action,result=changePlayerPosture(room,player,action);
    if(result.ok&&(action==='chest'&&chest!==player.chest||['prone','floor'].includes(action)&&previous!==player.posture)){
      const state=action==='chest'?player.chest:player.posture;
      const end=action==='chest'?Date.now()+550:(state.at(-1)?.end??Date.now())+240;
      setTimeout(()=>{
        if(room.players.get(socket.id)!==player)return;
        if(action==='chest'?player.chest===state&&state.active:player.posture===state)recordMission(player,'action',null,end);
      },Math.max(0,end-Date.now())).unref();
    }
    ack(result);
  });
  socket.on('interaction:action',(data={},ack=()=>{})=>{if(typeof ack!=='function')return;const room=rooms.get(socket.data.roomId),p=room?.players.get(socket.id);if(!room||!p)return ack({ok:false,error:'NOT_JOINED'});if(!allow(socket,'action',12))return ack({ok:false,error:'RATE_LIMIT'});const action=data?.action;if(p.icuBed||p.doorAction)return ack({ok:false,error:'ICU_BUSY'});if(action==='stand'){
    if(oxygen.stateFor(p))return ack(oxygen.handle(p,{action:'stand'}));
    if(isT1Action(activeEmote(p)?.emote))return ack({ok:false,error:'EMOTE_BUSY'});
    if(p.wheelchairId)return ack(eventEquipment.handle(room,p,{action:'exit',id:p.wheelchairId}));
    leavePlayerSeat(room,p);
    return ack({ok:true,action,x:p.x,y:p.y,z:p.z});
  }if(action==='sit'){if(room.id!=='plaza'||p.seated||p.sitSpot)return ack({ok:false,error:'NOT_AVAILABLE'});const bench=plazaBenchPosition(data.spot);
 if(!bench||Math.hypot(p.x-bench.x,p.z-bench.z)>3)return ack({ok:false,error:'TOO_FAR'});
 if(room.sits.has(data.spot))return ack({ok:false,error:'OCCUPIED'});
 room.sits.set(data.spot,socket.id);p.sitSpot=data.spot;Object.assign(p,bench);
 stopEmote(room,p);p.lastMoveAt=Date.now();io.to(room.id).emit('player:sit',{id:p.id,sitSpot:p.sitSpot,x:p.x,z:p.z,rotation:p.rotation});emitRoom(room);return ack({ok:true,action,spot:data.spot});}if(!isT1Action(action)&&!['jump','wave','dance','clap','laugh','greet'].includes(action))return ack({ok:false,error:'INVALID_ACTION'});ack(startEmote(room,socket,p,action));});
  socket.on('disconnect',()=>{leaveRoom(socket);for(const k of rate.keys())if(k.startsWith(socket.id+':'))rate.delete(k);});
});
server.listen(PORT,()=>console.log(`eParty reconstruction running at http://localhost:${PORT}`));

function validColor(value,fallback){return typeof value==='string'&&/^#[0-9a-fA-F]{6}$/.test(value)?value:fallback;}
function safeAvatar(a={},ownedItems=[]) {
  const options={gender:['male','female'],faceShape:['round','oval','square'],hairstyle:['short','long','curly','none'],femaleHairStyle:['long','neck'],eyeStyle:['round','narrow','star'],outfitStyle:['casual','formal','jersey'],footwearStyle:['shoes','sandals','slippers']};
  const owned=new Set(ownedItems),requested=String(a?.outfitId||'default');
  const allowedItems=['formal_jacket','formal_pants','formal_shoes','formal_tie','t1_jersey_2023','t1_jersey_2024','t1_jersey_2025','mu_kit_home','mu_kit_away','mu_shorts_home','mu_shorts_away'];
  const equippedItems=[...new Set(Array.isArray(a?.equippedItems)?a.equippedItems:[])].filter(id=>allowedItems.includes(id)&&owned.has(id)&&(id!=='formal_pants'||owned.has('formal_jacket')));
  const formalSetOwned=owned.has('formal_jacket');
  if(equippedItems.includes('formal_jacket')&&!equippedItems.includes('formal_pants'))equippedItems.push('formal_pants');
  if(requested==='formal'&&formalSetOwned){if(!equippedItems.includes('formal_jacket'))equippedItems.push('formal_jacket');if(!equippedItems.includes('formal_pants'))equippedItems.push('formal_pants');}
  const requestedMU=requested==='mu_kit_home'||requested==='mu_kit_away',muShorts=requested==='mu_kit_home'?'mu_shorts_home':'mu_shorts_away';
  const requestedJersey=requested.startsWith('t1_jersey_')&&allowedItems.includes(requested);
  const requestedIsOutfit=requested==='default'||(requested==='formal'&&formalSetOwned)||
    (requestedJersey&&owned.has(requested))||(requestedMU&&owned.has(requested)&&owned.has(muShorts));
  if(requestedIsOutfit&&(requested==='formal'||requestedMU||requestedJersey)){
    const jerseysAndKits=['t1_jersey_2023','t1_jersey_2024','t1_jersey_2025','mu_kit_home','mu_shorts_home','mu_kit_away','mu_shorts_away'];
    const replaced=requested==='formal'?jerseysAndKits:[...jerseysAndKits,'formal_jacket','formal_pants'];
    for(const id of replaced){
      const index=equippedItems.indexOf(id);
      if(index>=0)equippedItems.splice(index,1);
    }
    if(requestedMU)equippedItems.push(requested,muShorts);
    else if(requestedJersey)equippedItems.push(requested);
  }
  const gender=options.gender.includes(a?.gender)?a.gender:'male';
  const jacketColor=owned.has('formal_jacket')?validColor(a?.jacketColor,'#c8102e'):'#c8102e';
  const shirtColor=validColor(a?.shirtColor||a?.outfit,'#f2eee6'),muHomeShortsColor=validColor(a?.muHomeShortsColor,'#d20b2f'),muAwayShortsColor=validColor(a?.muAwayShortsColor,'#0860bd'),muJerseyNumber=String(a?.muJerseyNumber||a?.muShortsNumber||'').replace(/\D/g,'').slice(0,3),muShortsNumber=muJerseyNumber;
  const result={gender,femaleHairStyle:options.femaleHairStyle.includes(a?.femaleHairStyle)?a.femaleHairStyle:'long',femaleLowerOutfit:a?.femaleLowerOutfit==='shorts'?'shorts':'skirt',skin:validColor(a?.skin,'#e6b38a'),outfit:shirtColor,shirtColor, pantsColor:validColor(a?.pantsColor,'#17202d'),skirtColor:validColor(a?.skirtColor,'#102b50'),shortsColor:validColor(a?.shortsColor,'#102b50'),muHomeShortsColor,muAwayShortsColor,stripeColor:validColor(a?.stripeColor,'#f2eee6'),shoeColor:validColor(a?.shoeColor,'#f5f0e7'),hairColor:validColor(a?.hairColor,'#17263a'),eyeColor:validColor(a?.eyeColor,'#392719'),marking:cleanText(a?.marking,16),markingColor:validColor(a?.markingColor,'#ffffff'),showMarking:a?.showMarking!==false,muJerseyNumber,muShortsNumber,formalShirtColor:'#ffffff',jacketColor,formalPantsColor:jacketColor,tieColor:owned.has('formal_tie')?validColor(a?.tieColor,'#142750'):'#142750',formalShoesColor:owned.has('formal_shoes')?validColor(a?.formalShoesColor,'#17191d'):'#17191d',outfitId:requestedIsOutfit?requested:'default',equippedItems};
  for(const [key,values] of Object.entries(options).filter(([key])=>key!=='gender'))result[key]=values.includes(a?.[key])?a[key]:(key==='outfitStyle'?'casual':values[0]);
  const sockColor=validColor(a?.sockColor,null);if(sockColor)result.sockColor=sockColor;
  if(result.outfitId==='default'&&!equippedItems.length)result.outfitStyle='casual';else if(result.outfitId==='formal'||equippedItems.some(id=>id.startsWith('formal_')))result.outfitStyle='formal';else if(result.outfitId.startsWith('t1_jersey_')||result.outfitId.startsWith('mu_kit_'))result.outfitStyle='jersey';
  return result;
}
