import {INDOOR_REAR_WALL_Z, INDOOR_ROOM_WALL_X, INDOOR_WALL_INNER_X, cinemaFloorHeight,
  indoorWallHalfWidth} from './shared.js';
import {icuFootprintContains,icuFurnitureBlocked} from './t1-icu-layout.js';
import {meditationBlocked} from './meditation-layout.js?v=20261207-04';

export const T1_WALL_BAYS = Object.freeze({minZ: -21.8, maxZ: INDOOR_REAR_WALL_Z, count: 10});
export const T1_WALL_THICKNESS = 2 * (INDOOR_ROOM_WALL_X - INDOOR_WALL_INNER_X);
export const T1_INNER_WALL = indoorWallHalfWidth('t1');
export const T1_OUTER_WALL = T1_INNER_WALL + T1_WALL_THICKNESS;
export const T1_DOOR_DURATION = 950;
export const MEDITATION_DOOR_CLOSE_DELAY = 60_000;
export const T1_DOOR_OPEN_ANGLE = Math.PI / 2;
export const T1_DOOR_ACTION={approach:950,contact:1480,latch:1930,rotate:1750,release:680};
const clamp=t=>Math.min(1,Math.max(0,t));
const ease=t=>{t=clamp(t);return t*t*(3-2*t);};
const interpolate=(a,b,t)=>a+(b-a)*t;
const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

const width = 2.3, height = 3.5, depth = .1, gap = .005, bay = 2;
const z = T1_WALL_BAYS.minZ + (bay + .5) * (T1_WALL_BAYS.maxZ - T1_WALL_BAYS.minZ) / T1_WALL_BAYS.count;
const floor = cinemaFloorHeight(z,'t1',true);
export const T1_DOORS = Object.freeze([-1,1].map(side=>Object.freeze({
  id: side < 0 ? 'left' : 'right', side, bay, z, floor, width, height, depth,
  minZ: z - width / 2 - gap, maxZ: z + width / 2 + gap, top: floor + height + .012,
  hingeX: side * T1_OUTER_WALL, hingeZ: z - width / 2
})));

export function initialT1DoorStates(){
  return Object.fromEntries(T1_DOORS.map(door=>[door.id,{phase:'closed',angle:0,startedAt:0}]));
}

export function t1DoorPose(state,now){
  if(state.actor){
    const age=Math.max(0,now-state.startedAt),end=T1_DOOR_ACTION.latch+T1_DOOR_ACTION.rotate;
    const open=state.to>state.from;
    if(age>=end+T1_DOOR_ACTION.release)return {phase:open?'open':'closed',angle:state.to,startedAt:state.startedAt};
    const pressing=ease((age-T1_DOOR_ACTION.contact)/280);
    const release=ease((age-end)/370);
    return {...state,age,angle:interpolate(state.from,state.to,ease((age-T1_DOOR_ACTION.latch)/T1_DOOR_ACTION.rotate)),
      handle:!open&&state.variant==='push'?0:pressing*(1-release),contact:age>=T1_DOOR_ACTION.contact&&age<end+220,
      unlatched:age>=T1_DOOR_ACTION.latch&&(open||age<end)};
  }
  if(['open','closed','ajar'].includes(state.phase))return state;
  const progress=Math.max(0,Math.min(1,(now-state.startedAt)/T1_DOOR_DURATION));
  const eased=progress*progress*(3-2*progress);
  const opening=state.phase==='opening';
  if(state.automatic){
    return {...state,phase:progress===1?'closed':'closing',angle:interpolate(state.from,0,eased)};
  }
  return {phase:progress===1?(opening?'open':'closed'):state.phase,
    angle:T1_DOOR_OPEN_ANGLE*(opening?eased:1-eased),startedAt:state.startedAt};
}

export function t1DoorwayOverlaps(door,x,z,radius){
  return Math.abs(x-door.hingeX)<radius+door.depth+.08&&Math.abs(z-door.z)<door.width/2+radius;
}

export function t1DoorInRange(door,player,y=player.y,pose=null){
  const offset=T1_INNER_WALL-door.side*player.x;
  if(Math.abs(y-door.floor)>.4)return false;
  if(offset>=-T1_WALL_THICKNESS&&Math.hypot(offset,player.z-door.z)<=1.60)return true;
  const outside=door.side*(player.x-door.hingeX);
  if(outside<0||outside>4.05)return false;
  const handle=t1DoorHandlePoint(door,pose?.angle??0,'icu');
  return Math.abs(player.z-door.z)<1.46&&
    (Math.hypot(player.x-handle.x,player.z-handle.z)<=1.78||Math.hypot(player.x-door.hingeX,player.z-door.z)<1.64);
}

export function t1DoorHandlePoint(door,angle,side,lever=0,palm=false){
  const c=Math.cos(angle),s=Math.sin(angle);
  const localX=side==='icu'?(palm?.023:.060):-door.depth-(palm?.023:.061);
  const localZ=door.width-(palm?.40:.23)+.101*(1-Math.cos(.62*lever));
  return {x:door.hingeX+door.side*(localX*c+localZ*s),y:door.floor+(palm?1.33:1.43)-.101*Math.sin(.62*lever),
    z:door.hingeZ+localZ*c-localX*s};
}

function doorStanding(door,angle,side){
  const a=angle/T1_DOOR_OPEN_ANGLE;
  const handle=t1DoorHandlePoint(door,angle,side);
  if(side==='cinema'){
    const gap=.51;
    return {x:handle.x-door.side*gap*Math.cos(angle),z:Math.min(door.maxZ-.33,handle.z+gap*Math.sin(angle)-.14)};
  }
  // Back around the tip before the passage wall pinches the outside face.
  const normal=.37-.79*ease((a-.47)/.34),tip=.02+.59*ease((a-.13)/.39);
  const x=handle.x+door.side*(normal*Math.cos(angle)+tip*Math.sin(angle));
  const z=Math.max(door.minZ+.34,Math.min(door.maxZ-.34,handle.z-normal*Math.sin(angle)+tip*Math.cos(angle)));
  return {x,z};
}

export function t1DoorInteraction(door,player,pose,action,time){
  const side=door.side*(player.x-door.hingeX)>=.04?'icu':'cinema';
  const from=pose.angle,to=action==='open'?T1_DOOR_OPEN_ANGLE:0;
  return {phase:action==='open'?'opening':'closing',startedAt:time,actor:player.id,side,
    variant:(side==='cinema')===(action==='open')?'push':'pull',from,to,
    origin:{x:player.x,z:player.z,rotation:player.rotation??0}};
}

export function t1DoorActor(door,state,time){
  const pose=t1DoorPose(state,time),angle=pose.angle,origin=state.origin;
  const age=Math.max(0,time-state.startedAt),approach=ease(age/T1_DOOR_ACTION.approach);
  const palm=state.from>state.to&&state.variant==='push';
  const at=doorStanding(door,angle,state.side),hand=t1DoorHandlePoint(door,angle,state.side,pose.handle??0,palm);
  // The passage-side hand follows the near end of the lever, then the free edge.
  const edge=state.side==='icu'?ease((angle/T1_DOOR_OPEN_ANGLE-.29)/.35)*(palm?.36:.20):0;
  hand.x+=door.side*edge*Math.sin(angle);hand.z+=edge*Math.cos(angle);
  const handIndex=(state.side==='icu')===(door.side===1)?0:1;
  const rotation=Math.atan2(hand.x-at.x,hand.z-at.z)+(handIndex===0?.21:-.21);
  return {x:interpolate(origin.x,at.x,approach),y:door.floor,z:interpolate(origin.z,at.z,approach),
    rotation:turn(origin.rotation,rotation,ease((age-150)/(T1_DOOR_ACTION.approach+80))),
    hand,reach:ease((age-T1_DOOR_ACTION.approach)/530)*(1-ease((age-T1_DOOR_ACTION.latch-T1_DOOR_ACTION.rotate-175)/430)),
    grip:palm?0:ease((age-T1_DOOR_ACTION.contact+70)/200),
    lever:pose.handle??0,handIndex,twist:-.22*door.side};
}


// A real opening leads to the flush threshold inside the original wall thickness.
// The existing floor ends at the exterior face; the void beyond is out of bounds.
export function t1DoorWallBlocked(x,z,radius){
  const edge=Math.abs(x)+radius;
  if(edge<=T1_INNER_WALL)return false;
  const door=x<0?T1_DOORS[0]:T1_DOORS[1];
  if(door.side===1){
    if(x-radius<T1_OUTER_WALL&&(z-radius<=door.minZ||z+radius>=door.maxZ))return true;
    return !icuFootprintContains(x,z,radius)||icuFurnitureBlocked(x,z,radius);
  }
  if(x+radius>-T1_OUTER_WALL&&(z-radius<=door.minZ||z+radius>=door.maxZ))return true;
  return meditationBlocked(x,z,radius);
}

export function t1DoorLeafBlocked(door,angle,x,z,radius){
  const dx=door.side*(x-door.hingeX),dz=z-door.hingeZ;
  // Rotate into the leaf's local footprint and test the circle against the slab.
  const c=Math.cos(angle),s=Math.sin(angle);
  const localX=dx*c-dz*s,localZ=dx*s+dz*c;
  const gapX=Math.max(0,localX,-door.depth-localX);
  const gapZ=Math.max(0,-localZ,localZ-door.width);
  return gapX*gapX+gapZ*gapZ<radius*radius;
}

export function t1DoorSweepBlocked(door,from,to,x,z,radius){
  if(Math.hypot(x-door.hingeX,z-door.hingeZ)>door.width+radius+.12)return false;
  const steps=Math.max(1,Math.ceil(Math.abs(to-from)/.045));
  // Cover the gap between samples even at the far end of the leaf.
  const margin=steps>1?.053:0;
  for(let i=0;i<=steps;i++){
    if(t1DoorLeafBlocked(door,from+(to-from)*i/steps,x,z,radius+margin))return true;
  }
  return false;
}

export function t1DoorsBlock(states,now,x,z,radius){
  if(t1DoorWallBlocked(x,z,radius))return true;
  for(const door of T1_DOORS){
    const state=states[door.id],pose=t1DoorPose(state,now);
    if(pose.actor){
      if(t1DoorSweepBlocked(door,pose.angle,pose.to,x,z,radius))return true;
      for(const t of [now,now+390,now+780]){
        const actor=t1DoorActor(door,state,t);
        if(Math.hypot(actor.x-x,actor.z-z)<radius+.31)return true;
      }
    }
    const reach=pose.angle===0?door.depth:door.width*Math.sin(pose.angle)+door.depth;
    if(Math.abs(x-door.hingeX)>radius+reach+.06)continue;
    if(pose.phase==='closing'?t1DoorSweepBlocked(door,pose.angle,0,x,z,radius):
      t1DoorLeafBlocked(door,pose.angle,x,z,radius))return true;
  }
  return false;
}
