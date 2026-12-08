import {CINEMA_STAGE_FRONT_Z,CINEMA_STAGE_TOP,INDOOR_REAR_WALL_Z,INDOOR_WALL_INNER_X,SEAT_IDS,
  cinemaFloorHeight,indoorWallHalfWidth,indoorWorldFloor,seatPosition,walkVector} from './shared.js';

export const OXYGEN_RADIUS=.13;
export const OXYGEN_REACH=1.06;
export const OXYGEN_CYCLE=3200;
export const OXYGEN_LOWER=820;
export const OXYGEN_LIFT=3300;
export const OXYGEN_PICKUP=2400;
export const OXYGEN_SET_DOWN=2450;
export const OXYGEN_CONTACT=1575;
export const OXYGEN_STORE=2870;
export const OXYGEN_MASK=950;
export const OXYGEN_PRONE_COLLECT=1500;
export const OXYGEN_PRONE_RECOVERY=8000;
export const OXYGEN_STORAGE=[-1,1].flatMap(side=>Array.from({length:6},(_,index)=>{
  const x=side*(indoorWallHalfWidth('t1')-.27);
  const z=CINEMA_STAGE_FRONT_Z-.47-index*.428;
  return {id:`${side<0?'L':'R'}${String(index+1).padStart(2,'0')}`,x,z,y:CINEMA_STAGE_TOP,
    rotation:side*Math.PI/2,approach:{x:x-side*.71,z}};
}));

export const oxygenNear=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)<=OXYGEN_REACH&&Math.abs(a.y-b.y)<.42;
export const oxygenFacing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
export const oxygenCanMove=state=>!state||!state.pending&&['carrying','returning'].includes(state.phase);
export const oxygenCanSit=state=>!state||state.phase==='carrying';
export const oxygenBreathing=state=>['standingBreathing','seatedBreathing','proneBreathing'].includes(state?.phase);

export function proneOxygenFloor(player,storage,blocked=()=>false){
  const {x,z,rotation}=player;
  const dx=storage.x-x,dz=storage.z-z;
  const cos=Math.cos(rotation),sin=Math.sin(rotation);
  const side=Math.sign(cos*dx-sin*dz)||1;
  const shoulder=walkVector(rotation,.49);
  if(Math.abs(storage.y-indoorWorldFloor(x+shoulder.x,z+shoulder.z,'t1',true))>.065||
    Math.hypot(dx-shoulder.x,dz-shoulder.z)>.85)return null;
  for(const lateral of [.57,.63,.70]){
    for(const forward of [.48,.63,.36]){
      const offset=walkVector(rotation,forward,side*lateral);
      const px=x+offset.x,pz=z+offset.z;
      const y=indoorWorldFloor(px,pz,'t1',true);
      const point={x:px,z:pz,y,rotation:storage.rotation,hand:side>0?1:0};
      if(Math.abs(y-storage.y)<.065&&Math.hypot(px-storage.x,pz-storage.z)<.68&&!blocked(point,storage))return point;
    }
  }
  return null;
}

const rail={x:INDOOR_WALL_INNER_X-.43,start:seatPosition('A1','t1').z-1,end:seatPosition('J1L','t1').z+1};
export const t1SideRailBlocked=(x,z,radius)=>Math.abs(Math.abs(x)-rail.x)<radius+.067&&z+radius>rail.start&&z-radius<rail.end;

export function oxygenGrounded(state){
  if(state.phase==='available'||state.phase==='reserved')return state.storage;
  if(state.floor&&['sittingTransition','seatedBreathing','seatedResting','standingTransition','lowering','applyingMask',
    'proneCollect','proneResting','proneBreathing','proneRecovery'].includes(state.phase))return state.floor;
  return null;
}

const seatPositions=SEAT_IDS.map(id=>({id,...seatPosition(id,'t1')}));
export function oxygenSeatPlacement(id,blocked){
  const seat=seatPosition(id,'t1');
  if(!seat)return null;
  for(const side of [1,-1])for(const dx of [.86,.96]){
    const x=seat.x+side*dx,z=seat.z-.48;
    if(Math.abs(x)>=INDOOR_WALL_INNER_X-.32||z<CINEMA_STAGE_FRONT_Z||z>=INDOOR_REAR_WALL_Z-.35)continue;
    if(seatPositions.some(other=>other.id!==id&&Math.abs(other.x-x)<.77&&Math.abs(other.z-z)<.82))continue;
    if(t1SideRailBlocked(x,z,OXYGEN_RADIUS))continue;
    const y=cinemaFloorHeight(z,'t1',true),point={x,y,z,rotation:0,hand:side>0?0:1,location:'side'};
    if(Math.abs(y-seat.y)<.05&&!blocked(point))return point;
  }
  for(const offset of [1.145,1.115]){
    const z=seat.z-offset,y=cinemaFloorHeight(z,'t1',true);
    if(seatPositions.some(other=>other.id!==id&&Math.abs(other.x-seat.x)<.77&&z-other.z>-.83&&z-other.z<.81))continue;
    const point={x:seat.x,y,z,rotation:Math.atan2(-.49,.33),hand:0,location:'front'};
    if(Math.abs(y-seat.y)<.05&&!blocked(point))return point;
  }
  return null;
}

export function oxygenSeatStance(floor){
  const x=floor.x+(floor.location==='front'?.49:0),z=floor.z-(floor.location==='front'?.33:.55);
  return {x,y:cinemaFloorHeight(z,'t1'),z,rotation:oxygenFacing({x,z},floor)};
}
