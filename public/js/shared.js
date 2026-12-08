import {T1_CINEMA_ID} from './t1-cinema.js';

export const SEAT_IDS = [
  ...Array.from({length:9},(_,row)=>Array.from({length:12},(_,col)=>`${String.fromCharCode(65+row)}${col+1}`)).flat(),
  ...Array.from({length:6},(_,unit)=>[`J${unit+1}L`,`J${unit+1}R`]).flat()
];
export const SEAT_MAP_COLUMNS=[2,3,5,6,7,8,9,10,12,13,14,15];
export const PHYSICAL_SEAT_CAPACITY = 120;
export const STANDARD_CINEMA_ROOM_IDS = ['rap1','rap2','outdoor'];
export const CINEMA_ROOM_IDS = [...STANDARD_CINEMA_ROOM_IDS,T1_CINEMA_ID];
export const GATHERING_SEAT_IDS = Array.from({length:12}, (_, index) => 'G' + (index + 1));
export const GATHERING_BOUNDS = {minX:-5.5,maxX:5.5,minZ:-9.2,maxZ:9.6};
export const GATHERING_STAGE = {
  minZ:GATHERING_BOUNDS.minZ,frontZ:-6.35,rampEnd:-5.5,height:.23,
  rampCenters:[-4,4],rampHalfWidth:.80
};
export const GATHERING_PEDESTAL = {
  x:0,z:(GATHERING_STAGE.minZ+GATHERING_STAGE.frontZ)/2,width:1.32,depth:1.20,height:1.08
};
export const GATHERING_ROW_GAP = 4;
export const GATHERING_TABLE_X = 2.51;
export const GATHERING_TABLE_HALF_WIDTH = .36;
export const GATHERING_TABLE_HALF_DEPTH = .42;

export function gatheringFloorHeight(x,z) {
  const stage = GATHERING_STAGE;
  if (x < GATHERING_BOUNDS.minX || x > GATHERING_BOUNDS.maxX || z < stage.minZ) return 0;
  if (z <= stage.frontZ) return stage.height;
  if (z >= stage.rampEnd || !stage.rampCenters.some(center=>Math.abs(x-center)<=stage.rampHalfWidth)) return 0;
  return stage.height * (stage.rampEnd-z)/(stage.rampEnd-stage.frontZ);
}

export function gatheringBlocked(x,z,radius=.31) {
  const {minX,maxX,minZ,maxZ} = GATHERING_BOUNDS;
  if (x < minX+radius || x > maxX-radius || z < minZ+radius || z > maxZ-radius) return true;
  const stage = GATHERING_STAGE;
  if (Math.abs(z-stage.frontZ) < radius &&
      !stage.rampCenters.some(center=>Math.abs(x-center)<=stage.rampHalfWidth-radius)) return true;
  if (z > stage.frontZ && z < stage.rampEnd && stage.rampCenters.some(center=>
    Math.abs(Math.abs(x-center)-stage.rampHalfWidth)<radius)) return true;
  const pedestal = GATHERING_PEDESTAL;
  if (Math.abs(x-pedestal.x) < pedestal.width/2+radius &&
      Math.abs(z-pedestal.z) < pedestal.depth/2+radius) return true;
  return GATHERING_SEAT_IDS.some(id => {
    const {x:seatX,z:seatZ} = seatPosition(id,'gathering');
    const facing = Math.sign(seatX);
    const distance = (x-seatX)*facing;
    return (distance > -INDOOR_SEAT_FRONT_OFFSET-radius && distance < .49+radius &&
        Math.abs(z-seatZ) < INDOOR_CHAIR_HALF_WIDTH+radius) ||
      (Math.abs(x-facing*GATHERING_TABLE_X) < GATHERING_TABLE_HALF_WIDTH+radius &&
        Math.abs(z-seatZ) < GATHERING_TABLE_HALF_DEPTH+radius);
  });
}

export function normalizeSeatId(value){
  const id=String(value??'').trim();
  if(OUTDOOR_BAR_STOOL_IDS.includes(id)||GATHERING_SEAT_IDS.includes(id))return id;
  const rowId=id.match(/^([A-I])0?(\d{1,2})$/);
  if(rowId){const number=Number(rowId[2]);return number>=1&&number<=12?`${rowId[1]}${number}`:null;}
  const doubleId=id.match(/^J([1-6])([LR])?$/i);
  if(doubleId)return `J${Number(doubleId[1])}${(doubleId[2]||'L').toUpperCase()}`;
  // Older clients sent J01–J12 for the individual cushions in the six pairs.
  const legacyDoubleId=id.match(/^J(0[1-9]|1[0-2])$/);
  if(legacyDoubleId){const position=Number(legacyDoubleId[1]);return `J${Math.ceil(position/2)}${position%2?'L':'R'}`;}
  return null;
}
export function rowJSeatIds(unit){const n=Number(String(unit).replace(/^J/i,''));return n>=1&&n<=6?[`J${n}L`,`J${n}R`]:[];}
export function rowJUnitId(seatId){const match=normalizeSeatId(seatId)?.match(/^(J[1-6])[LR]$/);return match?.[1]||null;}
export const OUTDOOR_BAR_STOOL_IDS=['BAR01','BAR02','BAR03'];
export const OUTDOOR_BAR_STOOL_TOP=.885, OUTDOOR_BAR_STOOL_RADIUS=.30, OUTDOOR_BAR_AWNING_Y=3.75;
export const PLAZA_GRID_UNIT=2,PLAZA_INTERACTIVE_HALF=30,PLAZA_FRONT_BOUNDARY=44,PLAZA_SIDE_WALL_REAR_Z=-26,PLAZA_SIDE_WALL_FRONT_Z=PLAZA_FRONT_BOUNDARY,PLAZA_BENCH_WIDTH=2.52,PLAZA_TOWER_HALF_FOOTPRINT=5.5,PLAZA_BUILDING_WIDTH=2;
export const PLAZA_BUILDING_INNER_X=29.85;
export const PLAZA_LAMP_X=PLAZA_BUILDING_INNER_X-2.45;
export const PLAZA_BENCH_CENTER_X=PLAZA_LAMP_X-4.725;
export const PLAZA_BUILDING_CENTER_X=PLAZA_BUILDING_INNER_X+PLAZA_BUILDING_WIDTH/2;
export const PLAZA_REAR_WALL_ORIGINAL_HEIGHT=24,PLAZA_REAR_WALL_HEIGHT=PLAZA_REAR_WALL_ORIGINAL_HEIGHT/2;
export const PLAZA_CHARACTER_HEIGHT=2,PLAZA_SCREEN_CLEARANCE=3.3,PLAZA_STREET_LAMP_HEIGHT=8.4,PLAZA_TOWER_SCREEN_WIDTH=7.4,PLAZA_TOWER_SCREEN_HEIGHT=PLAZA_TOWER_SCREEN_WIDTH*3/4,PLAZA_SIGN_CENTER_X=0,PLAZA_SIGN_WIDTH=32;
export const PLAZA_TOWER_SPAWN_DISTANCE=5*PLAZA_GRID_UNIT;
export const PLAZA_REAR_WALL_Z=PLAZA_SIDE_WALL_REAR_Z+.3,PLAZA_REAR_WALK_LIMIT=PLAZA_REAR_WALL_Z+.7;
export const PLAZA_SKYLINE_FRONT_Z=PLAZA_REAR_WALL_Z-.30-PLAZA_REAR_WALL_HEIGHT*.30;
export const PLAZA_TICKET_Z=-16,PLAZA_TICKET_HALF_WIDTH=3,PLAZA_TICKET_HALF_DEPTH=1.64;
export const PLAZA_REAR_WALL_SIGN_TEXT='QUẢNG TRƯỜNG THỜI ĐẠI RỰC RỠ';
export const PLAZA_BENCH_SEAT_Y = .60;
export const PLAZA_BENCH_DEPTH = 1.46;
const FRAME_SPACING=5;
export const PLAZA_FRAME_Z=Array.from({length:Math.ceil((PLAZA_SIDE_WALL_FRONT_Z-PLAZA_SIDE_WALL_REAR_Z-3)/FRAME_SPACING)},
  (_,i)=>PLAZA_SIDE_WALL_REAR_Z+3+i*FRAME_SPACING);
export const PLAZA_LAMP_Z=PLAZA_FRAME_Z.slice(1).map((z,i)=>(z+PLAZA_FRAME_Z[i])/2);
export const PLAZA_BENCH_COUNT_PER_SIDE=6;
export function plazaBenchLocation(side,index){
  return {x:side*PLAZA_BENCH_CENTER_X,z:PLAZA_LAMP_Z[1+2*index]};
}
export function plazaPlanterLocation(side,index){
  const {x,z}=plazaBenchLocation(side,index);
  return {x:(x+side*PLAZA_LAMP_X)/2,z,scale:.78};
}
export const PLAZA_FURNITURE_BOUNDS=[
  {x:0,z:PLAZA_TICKET_Z,halfX:PLAZA_TICKET_HALF_WIDTH,halfZ:PLAZA_TICKET_HALF_DEPTH},
  ...[-1,1].flatMap(side=>[
  ...PLAZA_LAMP_Z.map(z=>({x:side*PLAZA_LAMP_X,z,halfX:.72*PLAZA_STREET_LAMP_HEIGHT/12,halfZ:.72*PLAZA_STREET_LAMP_HEIGHT/12})),
  ...Array.from({length:PLAZA_BENCH_COUNT_PER_SIDE},(_,index)=>{
    const bench=plazaBenchLocation(side,index),planter=plazaPlanterLocation(side,index);
    return [{...bench,halfX:PLAZA_BENCH_WIDTH/2,halfZ:PLAZA_BENCH_DEPTH/2},
      {...planter,halfX:.41*planter.scale,halfZ:.41*planter.scale}];
  }).flat()
  ])
];
export function plazaFurnitureBlocked(x,z,radius=.31){
  return PLAZA_FURNITURE_BOUNDS.some(b=>Math.abs(x-b.x)<b.halfX+radius&&Math.abs(z-b.z)<b.halfZ+radius);
}
export function plazaBenchPosition(id, standing = false) {
  const match = typeof id === 'string' && id.match(/^bench_(-?1)_([0-5])_(-?1)$/);
  if (!match) return null;
  const [, side, index, facing] = match.map(Number);
  const {x, z} = plazaBenchLocation(side, index);
  return {x, y: 0, z: z + facing * (standing ? PLAZA_BENCH_DEPTH/2+.38 : .39), rotation: facing > 0 ? 0 : Math.PI};
}

export function unpackDepthRGBA(r,g,b,a){return r/256+g/65536+b/16777216+a/(255*16777216);}
export function screenFragmentVisible(screenDepth,sceneDepth,bias=.00012){return screenDepth<=sceneDepth+bias;}
// Shared distance measured from the front edge of row A to the projection surface.
export const OUTDOOR_SCREEN_Z=-14.32;
export const OUTDOOR_SEAT_WIDTH=.82,OUTDOOR_ROW_J_SEAT_WIDTH=.78,OUTDOOR_ROW_J_UNIT_WIDTH=1.9,OUTDOOR_ROW_SEAT_PITCH=1.2,OUTDOOR_SEAT_EDGE_X=OUTDOOR_SEAT_WIDTH*.62+.045,OUTDOOR_ROW_J_EDGE_X=OUTDOOR_ROW_J_SEAT_WIDTH*.66+.045;
export const OUTDOOR_SECTION_AISLE_WIDTH=2,OUTDOOR_SIDE_AISLE_WIDTH=2,OUTDOOR_REAR_AISLE_WIDTH=2;
export const OUTDOOR_BLOCK_WIDTHS=[2*OUTDOOR_SEAT_EDGE_X+OUTDOOR_ROW_SEAT_PITCH,2*OUTDOOR_SEAT_EDGE_X+5*OUTDOOR_ROW_SEAT_PITCH,2*OUTDOOR_SEAT_EDGE_X+3*OUTDOOR_ROW_SEAT_PITCH];
export const OUTDOOR_FLOOR_WIDTH=2*OUTDOOR_SIDE_AISLE_WIDTH+OUTDOOR_BLOCK_WIDTHS.reduce((sum,width)=>sum+width,0)+2*OUTDOOR_SECTION_AISLE_WIDTH;
export const OUTDOOR_FLOOR_HALF_WIDTH=OUTDOOR_FLOOR_WIDTH/2;
export const OUTDOOR_SEATING_ROW_WIDTH=OUTDOOR_FLOOR_WIDTH-2*OUTDOOR_SIDE_AISLE_WIDTH;
export const OUTDOOR_OUTER_SEAT_X=OUTDOOR_FLOOR_HALF_WIDTH-OUTDOOR_SIDE_AISLE_WIDTH-OUTDOOR_SEAT_EDGE_X;
export const OUTDOOR_ROW_J_OUTER_SEAT_X=OUTDOOR_FLOOR_HALF_WIDTH-OUTDOOR_SIDE_AISLE_WIDTH-OUTDOOR_ROW_J_EDGE_X;
export const OUTDOOR_SCREEN_TO_STAGE_CLEARANCE=2.1;
export const OUTDOOR_STAGE_TOP=.32,OUTDOOR_STAGE_BACK_OFFSET=-.2,OUTDOOR_STAGE_DEPTH=5.2,OUTDOOR_STAGE_BACK_Z=OUTDOOR_SCREEN_Z+OUTDOOR_STAGE_BACK_OFFSET,OUTDOOR_STAGE_FRONT_Z=OUTDOOR_STAGE_BACK_Z+OUTDOOR_STAGE_DEPTH;
// Front edge of Row A remains a useful screen distance, with more open floor between stage and seats.
export const CINEMA_APRON_DEPTH = 8;
export const SEAT_FOOTREST_DEPTH = .41;
export const FOOTREST_TRAVEL=.63, FOOTREST_DURATION=320;
export function footrestAmount(state,now){
  if(!state)return 0;
  const t=Math.max(0,Math.min(1,(now-state.at)/FOOTREST_DURATION));
  return state.from+((state.extended?1:0)-state.from)*t*t*(3-2*t);
}
export function footrestBlocks(seat,state,now,x,z,r=0){
  const front=seat.z-.49-SEAT_FOOTREST_DEPTH/2+FOOTREST_TRAVEL*(1-footrestAmount(state,now));
  return front<seat.z-.43&&Math.abs(x-seat.x)<.33+r&&z>front-r&&z<seat.z-.43+r;
}
export const OUTDOOR_SEAT_FRONT_OFFSET = .435 + SEAT_FOOTREST_DEPTH / 2;
export const INDOOR_SEAT_FRONT_OFFSET = .49 + SEAT_FOOTREST_DEPTH / 2;
export const FIRST_ROW_SCREEN_GAP = OUTDOOR_STAGE_FRONT_Z - OUTDOOR_SCREEN_Z + CINEMA_APRON_DEPTH + OUTDOOR_SEAT_FRONT_OFFSET - .43;
export const OUTDOOR_ROW_J_Z=OUTDOOR_SCREEN_Z+FIRST_ROW_SCREEN_GAP+.43+9*2.35;
export const OUTDOOR_REAR_AISLE_START_Z=OUTDOOR_ROW_J_Z+1.155;
export const OUTDOOR_REAR_RAIL_Z=OUTDOOR_REAR_AISLE_START_Z+OUTDOOR_REAR_AISLE_WIDTH+.07;
export const OUTDOOR_DECK_START=OUTDOOR_STAGE_BACK_Z,OUTDOOR_DECK_END=OUTDOOR_REAR_RAIL_Z+.07;
export const OUTDOOR_BAR_DEPTH_X=1.35,OUTDOOR_BAR_LENGTH_Z=4.8,OUTDOOR_BAR_FOOTPRINT_X=OUTDOOR_BAR_DEPTH_X/2+1.74,OUTDOOR_BAR_CLEARANCE=3,OUTDOOR_BAR_STOOL_PITCH=1.45,OUTDOOR_BAR_CENTER_X=-OUTDOOR_FLOOR_HALF_WIDTH-OUTDOOR_BAR_CLEARANCE-OUTDOOR_BAR_FOOTPRINT_X/2,OUTDOOR_BAR_COUNTER_CENTER_X=OUTDOOR_BAR_CENTER_X-OUTDOOR_BAR_FOOTPRINT_X/2+OUTDOOR_BAR_DEPTH_X/2,OUTDOOR_BAR_CENTER_Z=-5.5,OUTDOOR_BAR_MENU_CENTER_X=OUTDOOR_BAR_COUNTER_CENTER_X+OUTDOOR_BAR_DEPTH_X/2+.78,OUTDOOR_BAR_MENU_CENTER_Z=OUTDOOR_BAR_CENTER_Z+OUTDOOR_BAR_LENGTH_Z/2+.48,OUTDOOR_BAR_GATE_HALF_WIDTH=1.8,OUTDOOR_WORLD_MIN_X=OUTDOOR_BAR_CENTER_X-OUTDOOR_BAR_FOOTPRINT_X/2-1;
export const CINEMA_SCREEN_Z = -23.02;
export const CINEMA_SCREEN_WIDTH = 20.4;
export const CINEMA_SCREEN_HEIGHT = CINEMA_SCREEN_WIDTH * 9 / 16;
export const CINEMA_STAGE_TOP = 0.32;
export const CINEMA_SCREEN_TO_STAGE_CLEARANCE = 2.1;
export const CINEMA_SCREEN_BOTTOM = CINEMA_STAGE_TOP + CINEMA_SCREEN_TO_STAGE_CLEARANCE;
export const CINEMA_STAGE_DEPTH = 4;
export const CINEMA_STAGE_BACK_OFFSET = -0.2;
export const CINEMA_STAGE_FRONT_OFFSET = CINEMA_STAGE_BACK_OFFSET + CINEMA_STAGE_DEPTH;
export const CINEMA_STAGE_FRONT_Z = CINEMA_SCREEN_Z + CINEMA_STAGE_FRONT_OFFSET;
export const INDOOR_FIRST_ROW_SCREEN_GAP = CINEMA_STAGE_FRONT_OFFSET + CINEMA_APRON_DEPTH + INDOOR_SEAT_FRONT_OFFSET - .43;
export const INDOOR_SEAT_WIDTH = 1.02;
export const INDOOR_CHAIR_HALF_WIDTH = INDOOR_SEAT_WIDTH*.62+.12/2;
export const INDOOR_ROW_J_UNIT_WIDTH = 2.08;
export const INDOOR_ROW_J_REAR_OFFSET = .49;
export const INDOOR_REAR_AISLE_WIDTH = 2;
export const INDOOR_REAR_WALL_Z = CINEMA_SCREEN_Z+INDOOR_FIRST_ROW_SCREEN_GAP+.43+9*2.35+
  INDOOR_ROW_J_REAR_OFFSET+INDOOR_REAR_AISLE_WIDTH;
export const INDOOR_SECTION_AISLE_WIDTH = 3.2;
export const INDOOR_SIDE_AISLE_WIDTH = 3.2;
export const INDOOR_WALL_INNER_X = 13.33;
export const T1_STAGE_WING_WIDTH=1.8;
export const indoorWallHalfWidth=roomId=>INDOOR_WALL_INNER_X+(roomId==='t1'?T1_STAGE_WING_WIDTH:0);
export const indoorPostureFrontLimit=(roomId,x)=>roomId==='t1'&&Math.abs(x)>INDOOR_WALL_INNER_X?-22.30:-22;
export const INDOOR_ROOM_WALL_X = INDOOR_WALL_INNER_X+.25;
export const INDOOR_OUTER_SEAT_X = INDOOR_WALL_INNER_X-INDOOR_SIDE_AISLE_WIDTH-INDOOR_SEAT_WIDTH/2;
export function clampPosition(p={}, bounds={x:24,z:24}) { return {x:Math.max(-bounds.x,Math.min(bounds.x,Number(p.x)||0)),z:Math.max(-bounds.z,Math.min(bounds.z,Number(p.z)||0))}; }
export function isValidVideoId(id) { return typeof id==='string' && /^[A-Za-z0-9_-]{11}$/.test(id); }
export function cleanText(value,max=300) { return String(value??'').replace(/[<>\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max); }
export function liveChatForMedia(messages=[],mediaId=''){const id=String(mediaId??'');return id?messages.filter(message=>String(message?.mediaId??'')===id):[];}
export function walkVector(heading,forward=0,side=0){return{x:Math.sin(heading)*forward+Math.cos(heading)*side,z:Math.cos(heading)*forward-Math.sin(heading)*side};}
export function viewRelativeHeading(viewForward,code){const length=Math.hypot(viewForward?.x||0,viewForward?.z||0);if(length<1e-8)return null;const yaw=Math.atan2(viewForward.x,viewForward.z);return{KeyW:yaw,KeyS:yaw+Math.PI,KeyA:yaw+Math.PI/2,KeyD:yaw-Math.PI/2}[code]??null;}
export const DIRECTION_KEYS=Object.freeze(['KeyW','KeyA','KeyS','KeyD']);
export function viewMovementHeading(yaw,forward,side){return yaw+Math.atan2(side,forward);}
export function firstPersonMovement(keys,yaw){
  const forward=Number(Boolean(keys.KeyW||keys.ArrowUp))-Number(Boolean(keys.KeyS||keys.ArrowDown));
  const side=Number(Boolean(keys.KeyA||keys.ArrowLeft))-Number(Boolean(keys.KeyD||keys.ArrowRight));
  if(!forward&&!side)return null;
  return {heading:viewMovementHeading(yaw,forward,side),facing:yaw,cameraRelative:true,
    fast:Boolean((keys.ShiftLeft||keys.ShiftRight)&&!keys.ControlLeft&&!keys.ControlRight)};
}
export function movementInput(keys,keyOrder,cameraHeading,facing){
  const key=DIRECTION_KEYS.filter(code=>keys[code]).sort((a,b)=>(keyOrder[b]??0)-(keyOrder[a]??0))[0];
  const fast=Boolean((keys.ShiftLeft||keys.ShiftRight)&&!keys.ControlLeft&&!keys.ControlRight);
  if(key)return {heading:cameraHeading(key)??facing,fast,cameraRelative:true};
  if(keys.ArrowUp||keys.ArrowDown)return {heading:facing,fast};
  if(keys.ArrowLeft||keys.ArrowRight)return {heading:keys.ArrowRight?Math.PI/2:-Math.PI/2,fast};
  return null;
}
export function shortestAngleDelta(from,to){return Math.atan2(Math.sin(to-from),Math.cos(to-from));}
export function findWalkPath(start,goal,isBlocked,{step=.35,maxX=10,minX=-maxX,minZ=-15,maxZ=20,maxNodes=12000}={}){
  const key=(x,z)=>`${x},${z}`,sx=Math.round(start.x/step),sz=Math.round(start.z/step),gx=Math.round(goal.x/step),gz=Math.round(goal.z/step),queue=[{x:sx,z:sz}],cameFrom=new Map([[key(sx,sz),null]]),directions=[[1,0],[-1,0],[0,1],[0,-1]];let found=null;
  for(let head=0;head<queue.length&&head<maxNodes;head++){const cell=queue[head],x=cell.x*step,z=cell.z*step;if(Math.hypot(x-goal.x,z-goal.z)<step*.8){found=cell;break;}for(const [dx,dz] of directions){const nx=cell.x+dx,nz=cell.z+dz,k=key(nx,nz),px=nx*step,pz=nz*step;if(cameFrom.has(k)||px<minX||px>maxX||pz<minZ||pz>maxZ||isBlocked(px,pz))continue;cameFrom.set(k,key(cell.x,cell.z));queue.push({x:nx,z:nz});}}
  if(!found)return null;const path=[];for(let k=key(found.x,found.z);k;k=cameFrom.get(k)){const [x,z]=k.split(',').map(Number);path.push({x:x*step,z:z*step});}path.reverse();path.shift();if(path.length)path[path.length-1]={...goal};return path;
}
export function seatPosition(seatId, roomId='rap1') {
  if (roomId === 'gathering') {
    const index = GATHERING_SEAT_IDS.indexOf(seatId);
    if (index < 0) return null;
    const firstZ=GATHERING_STAGE.frontZ+GATHERING_ROW_GAP+INDOOR_CHAIR_HALF_WIDTH;
    return {x:index<6?-4.65:4.65,y:0,z:firstZ+(index%6)*1.9};
  }
  if(roomId==='outdoor'&&OUTDOOR_BAR_STOOL_IDS.includes(seatId)){const index=OUTDOOR_BAR_STOOL_IDS.indexOf(seatId),stoolX=OUTDOOR_BAR_COUNTER_CENTER_X+OUTDOOR_BAR_DEPTH_X/2+.65;return{x:stoolX,y:0,z:OUTDOOR_BAR_CENTER_Z+(index-1)*OUTDOOR_BAR_STOOL_PITCH};}
  seatId=normalizeSeatId(seatId);
  if (!seatId) return null;
  const row=seatId.charCodeAt(0)-65,isRowJ=row===9,unit=isRowJ?Number(seatId.slice(1,-1))-1:-1,col=isRowJ?unit:Number(seatId.slice(1))-1;
  const indoorMiddle=Array.from({length:6},(_,i)=>Number((-1.2-3+i*1.2).toFixed(2)));
  const indoorLeftLast=Number((indoorMiddle[0]-(INDOOR_SEAT_WIDTH+INDOOR_SECTION_AISLE_WIDTH)).toFixed(2)),indoorRightFirst=Number((indoorMiddle[5]+INDOOR_SEAT_WIDTH+INDOOR_SECTION_AISLE_WIDTH).toFixed(2));
  const outdoorLeftFirst=-OUTDOOR_OUTER_SEAT_X,outdoorLeftLast=outdoorLeftFirst+OUTDOOR_ROW_SEAT_PITCH,outdoorMiddleFirst=outdoorLeftLast+2*OUTDOOR_SEAT_EDGE_X+OUTDOOR_SECTION_AISLE_WIDTH,outdoorMiddle=Array.from({length:6},(_,i)=>outdoorMiddleFirst+i*OUTDOOR_ROW_SEAT_PITCH),outdoorRightFirst=outdoorMiddle[5]+2*OUTDOOR_SEAT_EDGE_X+OUTDOOR_SECTION_AISLE_WIDTH;
  const xByRow=roomId==='outdoor'
    ?[[outdoorLeftFirst,outdoorLeftLast],outdoorMiddle,Array.from({length:4},(_,i)=>outdoorRightFirst+i*OUTDOOR_ROW_SEAT_PITCH)]
    :[[indoorLeftLast-1.2,indoorLeftLast],indoorMiddle,[indoorRightFirst,indoorRightFirst+1.2,indoorRightFirst+2.4,indoorRightFirst+3.6]];
  let x;
  if(row<9){const xs=[...xByRow[0],...xByRow[1],...xByRow[2]];x=xs[col];}
  else {
    const centers=roomId==='outdoor'
      ?Array.from({length:6},(_,i)=>(OUTDOOR_FLOOR_HALF_WIDTH-OUTDOOR_SIDE_AISLE_WIDTH-OUTDOOR_ROW_J_UNIT_WIDTH/2)*(i/2.5-1))
      :Array.from({length:6},(_,i)=>Number(((INDOOR_OUTER_SEAT_X+INDOOR_SEAT_WIDTH/2-INDOOR_ROW_J_UNIT_WIDTH/2)*(i/2.5-1)).toFixed(2)));
    x=centers[col]+(seatId.endsWith('R') ? .49 : -.49);
  }
  // Seat fronts face -Z. The row origin is behind the leading edge of the chair.
  const screenZ=roomId==='outdoor'?OUTDOOR_SCREEN_Z:CINEMA_SCREEN_Z;
  const rowGap=roomId==='outdoor'?FIRST_ROW_SCREEN_GAP:INDOOR_FIRST_ROW_SCREEN_GAP;
  const firstRowZ=screenZ+rowGap+.43;
  const z=firstRowZ+row*2.35;
  return {x,y:row*.32,z};
}
export function seatSittingPosition(seatId,roomId='rap1'){
  const seat=seatPosition(seatId,roomId);
  if (seat && roomId === 'gathering') {
    const facing = Math.sign(seat.x);
    return {...seat,x:seat.x-facing*.075,rotation:facing*Math.PI/-2};
  }
  if(seat&&roomId==='outdoor'&&OUTDOOR_BAR_STOOL_IDS.includes(seatId))return{x:seat.x+.075,y:seat.y,z:seat.z,rotation:-Math.PI/2};
  return seat?{x:seat.x,y:seat.y,z:seat.z+(roomId==='outdoor'? 0 : -.075),rotation:Math.PI}:null;
}
export function seatApproachPosition(seatId,roomId='rap1'){
  const seat=seatPosition(seatId,roomId);
  if(!seat)return null;
  if (roomId === 'gathering') {
    const facing = Math.sign(seat.x);
    return {...seat,x:seat.x-facing*1.225,rotation:facing*Math.PI/-2};
  }
  if(roomId==='outdoor'&&OUTDOOR_BAR_STOOL_IDS.includes(seatId))return {x:seat.x+.95,y:seat.y,z:seat.z};
  const z=seat.z-1.25;
  return{x:seat.x,y:cinemaFloorHeight(z,roomId),z};
}
export function seatStandingPosition(seatId,roomId='rap1'){
  const seat=seatPosition(seatId,roomId);
  if(!seat)return null;
  if (roomId === 'gathering') {
    const facing = Math.sign(seat.x);
    return {...seat,x:seat.x-facing*1.06,rotation:facing*Math.PI/-2};
  }
  if(roomId==='outdoor'&&OUTDOOR_BAR_STOOL_IDS.includes(seatId))return {...seatApproachPosition(seatId,roomId),rotation:-Math.PI/2};
  const front = roomId === 'outdoor' ? OUTDOOR_SEAT_FRONT_OFFSET : INDOOR_SEAT_FRONT_OFFSET;
  const z = seat.z - front - .37;
  return{x:seat.x,y:cinemaFloorHeight(z,roomId),z,rotation:Math.PI};
}
export function indoorAisleCenters(){
  const seatX=id=>seatPosition(id).x;
  const betweenSections=[(seatX('A2')+seatX('A3'))/2,(seatX('A8')+seatX('A9'))/2];
  const sideWalls=[(seatX('A1')-INDOOR_SEAT_WIDTH/2-INDOOR_WALL_INNER_X)/2,(seatX('A12')+INDOOR_SEAT_WIDTH/2+INDOOR_WALL_INNER_X)/2];
  return{betweenSections,sideWalls};
}
export function outdoorAisleCenters(){
  const seatX=id=>seatPosition(id,'outdoor').x,leftWall=-OUTDOOR_FLOOR_HALF_WIDTH,rightWall=OUTDOOR_FLOOR_HALF_WIDTH;
  const betweenSections=[(seatX('A2')+seatX('A3'))/2,(seatX('A8')+seatX('A9'))/2];
  const sideWalls=[(seatX('A1')-OUTDOOR_SEAT_EDGE_X+leftWall)/2,(seatX('A12')+OUTDOOR_SEAT_EDGE_X+rightWall)/2];
  return{betweenSections,sideWalls};
}
// Convex, faceted rocks with two concentric rings. The renderer and the
// movement code share the exact ring vertices and triangle heights.
export const OUTDOOR_WALK_ROCKS = [
  {x:-OUTDOOR_FLOOR_HALF_WIDTH-2, z:OUTDOOR_BAR_CENTER_Z+1.98, width:.83, depth:.74, height:.23, rotation:.26},
  {x:-OUTDOOR_FLOOR_HALF_WIDTH-1.2, z:OUTDOOR_BAR_CENTER_Z-2.3, width:.78, depth:.65, height:.91, rotation:-.42}
];
export function outdoorRockRim(rock) {
  return Array.from({length:9}, (_, index) => {
    const angle = index * 2 * Math.PI / 9 + rock.rotation;
    const radius = .86 + ((index * 7) % 5) * .035;
    return [Math.cos(angle) * rock.width * radius, Math.sin(angle) * rock.depth * radius];
  });
}
function outdoorRockHeight(rock, rim, x, z) {
  const dx = x - rock.x, dz = z - rock.z;
  for (let i = 0; i < rim.length; i++) {
    const [ax, az] = rim[i], [bx, bz] = rim[(i + 1) % rim.length];
    const determinant = ax * bz - az * bx;
    const a = (dx * bz - dz * bx) / determinant;
    const b = (ax * dz - az * dx) / determinant;
    if (a >= -1e-9 && b >= -1e-9 && a + b <= 1) {
      return rock.height * Math.min(1, (1 - a - b) / .66);
    }
  }
  return 0;
}
const outdoorRockSurfaces = OUTDOOR_WALK_ROCKS.map(rock => {
  const rim = outdoorRockRim(rock);
  const shortestRun = Math.min(...rim.map(([ax,az], i) => {
    const [bx,bz] = rim[(i+1)%rim.length];
    return .66 * Math.abs(ax*bz-bx*az) / Math.hypot(bx-ax,bz-az);
  }));
  return {rock, rim, walkable:rock.height <= .26 && rock.height / shortestRun <= .66};
});
export function outdoorWalkRockHeight(x, z) {
  return Math.max(0, ...outdoorRockSurfaces.map(({rock,rim,walkable}) =>
    walkable ? outdoorRockHeight(rock,rim,x,z) : 0));
}
export function outdoorGroundHeight(x, z, footContact = false) {
  const deck = x >= -OUTDOOR_FLOOR_HALF_WIDTH;
  return (deck ? cinemaFloorHeight(z, 'outdoor', footContact) : 0) + outdoorWalkRockHeight(x, z);
}
export function isOutdoorRockBlocked(x, z, radius = .31) {
  return outdoorRockSurfaces.some(({rock,rim,walkable}) => {
    if (walkable) return false;
    if (outdoorRockHeight(rock, rim, x, z) > 0) return true;
    const dx = x - rock.x, dz = z - rock.z;
    return rim.some(([ax, az], index) => {
      const [bx, bz] = rim[(index + 1) % rim.length];
      const vx = bx - ax, vz = bz - az;
      const t = Math.max(0, Math.min(1, ((dx-ax)*vx+(dz-az)*vz) / (vx*vx+vz*vz)));
      return Math.hypot(dx - ax - t*vx, dz - az - t*vz) < radius;
    });
  });
}

export function isOutdoorStageBlocked(x,z){return Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=OUTDOOR_FLOOR_HALF_WIDTH&&z>=OUTDOOR_STAGE_BACK_Z&&z<=OUTDOOR_STAGE_FRONT_Z;}
export function isOutdoorBarBlocked(x,z){if(!Number.isFinite(x)||!Number.isFinite(z))return false;const counterX=OUTDOOR_BAR_COUNTER_CENTER_X;if(Math.abs(x-counterX)<=OUTDOOR_BAR_DEPTH_X/2&&Math.abs(z-OUTDOOR_BAR_CENTER_Z)<=OUTDOOR_BAR_LENGTH_Z/2)return true;if(OUTDOOR_BAR_STOOL_IDS.some(id=>{const seat=seatPosition(id,'outdoor');return Math.abs(x-seat.x)<=OUTDOOR_BAR_STOOL_RADIUS&&Math.abs(z-seat.z)<=OUTDOOR_BAR_STOOL_RADIUS;}))return true;return Math.abs(x-OUTDOOR_BAR_MENU_CENTER_X)<=.12&&Math.abs(z-OUTDOOR_BAR_MENU_CENTER_Z)<=.43;}
export function isOutdoorRailBlocked(x,z){if(!Number.isFinite(x)||!Number.isFinite(z))return false;if(z>=OUTDOOR_REAR_RAIL_Z-.07)return true;const pastBarArea=x < -OUTDOOR_FLOOR_HALF_WIDTH-.09 && Math.abs(z-OUTDOOR_BAR_CENTER_Z)>3.25;if(pastBarArea)return true;const nearLeft=Math.abs(x+OUTDOOR_FLOOR_HALF_WIDTH)<=.09,nearRight=x>=OUTDOOR_FLOOR_HALF_WIDTH-.09;if(nearLeft&&Math.abs(z-OUTDOOR_BAR_CENTER_Z)>OUTDOOR_BAR_GATE_HALF_WIDTH)return true;return nearRight;}
export function isIndoorStageBlocked(x,z,roomId,radius=0){
  const stageBackZ = CINEMA_SCREEN_Z + CINEMA_STAGE_BACK_OFFSET;
  return Number.isFinite(x)&&Number.isFinite(z)&&Math.abs(x)<=INDOOR_WALL_INNER_X+radius&&z>=stageBackZ-radius&&z<=CINEMA_STAGE_FRONT_Z+radius;
}

export function t1StageWalkBlocked(x,z,radius=.31){
  return isIndoorStageBlocked(x,z,'t1',radius);
}

export function t1StageRouteBlocked(x,z,targetX,targetZ){
  const steps=Math.max(1,Math.ceil(Math.hypot(targetX-x,targetZ-z)/.12));
  for(let i=1;i<=steps;i++){
    if(t1StageWalkBlocked(x+(targetX-x)*i/steps,z+(targetZ-z)*i/steps))return true;
  }
  return false;
}

export function indoorWorldFloor(x,z,roomId,footContact=false){
  if(roomId==='t1'&&!footContact&&Math.abs(x)>INDOOR_WALL_INNER_X&&Math.abs(z-CINEMA_STAGE_FRONT_Z)<.34){
    const t=(CINEMA_STAGE_FRONT_Z+.34-z)/.68;
    return CINEMA_STAGE_TOP*t*t*(3-2*t);
  }
  return cinemaFloorHeight(z,roomId,footContact);
}
// Indoor nosings extend 1.30 units in front of a row center. Outdoor planks
// begin 1.205 units in front, except for the final double-seat platform.
export function cinemaTreadStart(row, firstZ, outdoor) {
  const front = outdoor ? (row === 9 ? 1.025 : 1.205) : 1.30;
  return firstZ + row * 2.35 - front;
}
export function cinemaFloorHeight(z,roomId='rap1',footContact=false){
  const outdoor=roomId==='outdoor',screenZ=outdoor?OUTDOOR_SCREEN_Z:CINEMA_SCREEN_Z;
  const firstRowZ=screenZ+(outdoor?FIRST_ROW_SCREEN_GAP:INDOOR_FIRST_ROW_SCREEN_GAP)+.43;
  const value=Number(z);
  if (outdoor && value >= OUTDOOR_STAGE_BACK_Z && value <= OUTDOOR_STAGE_FRONT_Z) return OUTDOOR_STAGE_TOP;
  if(!outdoor){
    const stageBackZ = screenZ + CINEMA_STAGE_BACK_OFFSET;
    if (value >= stageBackZ && value <= CINEMA_STAGE_FRONT_Z) return CINEMA_STAGE_TOP;
  }
  // Feet use the actual tread. The pelvis eases through a short band at the
  // riser so both clients and the first-person camera gain height gradually.
  const row = Math.max(1, Math.min(9, Math.round((value - firstRowZ) / 2.35 + .5)));
  const edge = cinemaTreadStart(row, firstRowZ, outdoor);
  const t = footContact ? Number(value >= edge) : Math.max(0, Math.min(1, (value - edge + .34) / .68));
  return (row - 1 + t * t * (3 - 2 * t)) * .32;
}
export function roomSpawnPosition(roomId='plaza'){
  if (roomId === 'gathering') {
    return {x:Math.random()*2.2-1.1,y:0,z:Math.random()*5.6-.8,rotation:Math.random()*2*Math.PI};
  }
  if(roomId==='plaza')return{x:0,y:0,z:PLAZA_TOWER_SPAWN_DISTANCE,rotation:Math.PI};
  // Spawn near the middle of the open apron so new arrivals have room to move.
  const z = (roomId === 'outdoor' ? OUTDOOR_STAGE_FRONT_Z : CINEMA_STAGE_FRONT_Z) + CINEMA_APRON_DEPTH / 2;
  return{x:0,y:cinemaFloorHeight(z,roomId),z,rotation:Math.PI};
}
export function seatInteractionDistance(player,seatId,roomId='rap1'){
  const target=seatPosition(seatId,roomId);
  if(!target||!Number.isFinite(player?.x)||!Number.isFinite(player?.z))return Infinity;
  if(roomId==='outdoor'&&OUTDOOR_BAR_STOOL_IDS.includes(seatId)){
    const approach=seatApproachPosition(seatId,roomId);
    const distance=Math.hypot(player.x-approach.x,player.z-approach.z);
    return player.x>=target.x+OUTDOOR_BAR_STOOL_RADIUS&&distance<=1.55?distance:Infinity;
  }
  return Math.hypot(player.x-target.x,player.z-target.z);
}
export function isWithinSeatRange(player,seatId,maxDistance=3.25,roomId='rap1'){return seatInteractionDistance(player,seatId,roomId)<=maxDistance;}
export function shouldTransmitMovement(current,previous,now,heartbeatMs=1200){
  if(!current||!Number.isFinite(current.x)||!Number.isFinite(current.z))return false;
  if(!previous||now-previous.at>=heartbeatMs)return true;
  return Math.hypot(current.x-previous.x,current.z-previous.z)>=.025||
    Math.abs(shortestAngleDelta(previous.rotation||0,current.rotation||0))>=.035||
    Math.abs((current.headYaw||0)-(previous.headYaw||0))>=.05||
    Math.abs((current.headPitch||0)-(previous.headPitch||0))>=.05;
}
