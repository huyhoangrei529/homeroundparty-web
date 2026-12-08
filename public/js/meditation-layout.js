import {ICU_ENTRY_X,ICU_ENTRY_Z} from './t1-icu-layout.js';

// The side bays are mirrored. Only their thresholds share the same dimensions.
export const MEDITATION_ENTRY={x:-ICU_ENTRY_X,z:ICU_ENTRY_Z,half:1.155};
export const MEDITATION_FLOOR=.24;
export const MEDITATION_STEP_X=-21.8;
export const MEDITATION_SHOE_LINE=MEDITATION_STEP_X+.59;
export const MEDITATION_ROOM={minX:-55.8,maxX:-18.65,minZ:ICU_ENTRY_Z-22.25,maxZ:ICU_ENTRY_Z+22.25,height:MEDITATION_FLOOR+12};
export const MEDITATION_ALTAR={x:-52.015,z:ICU_ENTRY_Z,halfX:3.165,halfZ:9.20};
export const MEDITATION_TIERS=[
  {x:MEDITATION_ALTAR.x,depth:6.33,width:18.40,top:.38},
  {x:-52.475,depth:5.27,width:16.80,top:.83},
  {x:-53.195,depth:3.65,width:13.25,top:1.36}
];
export const MEDITATION_SECONDARY_ALTAR={offset:15.25,tiers:[
  {x:-53.05,depth:3.65,width:6.10,top:.47},
  {x:-53.78,depth:2.19,width:5.46,top:1.04}
]};
export const MEDITATION_PAD_RADIUS=.61;
export const MEDITATION_PAD_TOP=.16;
export const MEDITATION_CELL=2.25;
export const MEDITATION_SQUARE=1.76;
export const MEDITATION_ROW_PITCH=2.56;
export const MEDITATION_SECTION_GAP=1.35;
const firstRow=-45.12;
export const MEDITATION_BEAM_ROWS=[-50,-43.84,-36.16,-28.48,-19.85];
const innerShift=.95,outerShift=.47;
export const MEDITATION_COLUMN_LINE=10.35+(innerShift+outerShift)/2;
export const MEDITATION_WINDOWS=MEDITATION_BEAM_ROWS.slice(1).map((x,i)=>(x+MEDITATION_BEAM_ROWS[i])/2);
export const MEDITATION_ALTAR_FACING=-Math.PI/2;
export const isMeditationCinemaPreset=name=>['rear','screen','wide','seats'].includes(name);
export const MEDITATION_CARPET={start:-44.94,end:MEDITATION_STEP_X-.71,width:3,border:.105};
export const MEDITATION_FISH={id:'wooden-fish',x:-46.78,z:ICU_ENTRY_Z,rotation:MEDITATION_ALTAR_FACING,
  kind:'fish',padTop:.194,matLength:3.52,matWidth:2.33,instrumentX:-47.77};
export const MEDITATION_COLUMNS=[
  ...MEDITATION_BEAM_ROWS.flatMap(x=>[-1,1].map(side=>({x,z:ICU_ENTRY_Z+side*20.78,radius:.50}))),
  ...MEDITATION_BEAM_ROWS.slice(1,4).flatMap(x=>[-1,1].map(side=>({x,z:ICU_ENTRY_Z+side*MEDITATION_COLUMN_LINE,radius:.68,structural:true}))),
  ...[-1,1].map(side=>({x:-19.12,z:ICU_ENTRY_Z+side*2.13,radius:.50}))
];
export const MEDITATION_CUSHIONS=Array.from({length:9},(_,row)=>Array.from({length:16},(_,column)=>{
  const section=Math.floor(column/4),x=firstRow+row*MEDITATION_ROW_PITCH;
  const shift=section===1||section===2?innerShift:outerShift;
  const z=ICU_ENTRY_Z+(column-7.5)*MEDITATION_CELL+(section-1.5)*MEDITATION_SECTION_GAP+(column<8?-shift:shift);
  return {id:`${row+1}-${column+1}`,row,section,x,z,rotation:MEDITATION_ALTAR_FACING};
})).flat();
export const meditationCushion=id=>MEDITATION_CUSHIONS_BY_ID.get(id);
const MEDITATION_CUSHIONS_BY_ID=new Map([...MEDITATION_CUSHIONS,MEDITATION_FISH].map(pad=>[pad.id,pad]));

export function meditationCushionsNear(x,z,r){
  const row=Math.round((x-firstRow)/MEDITATION_ROW_PITCH);
  const span=Math.ceil(r/MEDITATION_ROW_PITCH);
  const near=[];
  for(let i=Math.max(0,row-span);i<=Math.min(8,row+span);i++){
    for(let j=0;j<16;j++){
      const pad=MEDITATION_CUSHIONS[i*16+j];
      if(Math.abs(pad.z-z)<r&&Math.hypot(pad.x-x,pad.z-z)<r)near.push(pad);
    }
  }
  return near;
}

export function inMeditation(x,z){
  const {minX,maxX,minZ,maxZ}=MEDITATION_ROOM,entry=MEDITATION_ENTRY;
  return x>=minX&&z>=minZ&&z<=maxZ&&(x<=maxX||x<=entry.x&&Math.abs(z-entry.z)<entry.half);
}

export function meditationAudioInside(position,wasInside=false){
  if(!position||!inMeditation(position.x,position.z))return false;
  return position.x<MEDITATION_ENTRY.x-(wasInside?0:.12);
}

export function meditationWheelchairBlocked(x,z,radius){
  return x-radius<=MEDITATION_ENTRY.x&&Math.abs(z-MEDITATION_ENTRY.z)<MEDITATION_ENTRY.half+radius||
    x<=MEDITATION_ROOM.maxX&&inMeditation(x,z);
}

export function meditationShoeCrossing(from,to){
  return inMeditation(to.x,to.z)&&from.x>=MEDITATION_SHOE_LINE-.002&&to.x<=MEDITATION_SHOE_LINE+.002&&
    to.x<from.x-.003;
}
export const meditationFootwearReady=(state,avatar)=>!!state?.bare||['barefoot','socks'].includes(avatar?.footwearStyle);

export function inMeditationLanding(x,z){
  return x>=MEDITATION_STEP_X&&x<=MEDITATION_ROOM.maxX&&inMeditation(x,z);
}

export function meditationGround(x,z,foot=false){
  if(!inMeditation(x,z))return 0;
  if(foot){
    if(x>MEDITATION_STEP_X)return 0;
    const fishGap=Math.hypot(x-MEDITATION_FISH.x,z-MEDITATION_FISH.z);
    if(fishGap<.595){
      const edge=Math.min(1,(.595-fishGap)/.14);
      return MEDITATION_FLOOR+.173*edge*edge*(3-2*edge);
    }
    const pad=meditationCushionsNear(x,z,MEDITATION_PAD_RADIUS)[0];
    if(!pad)return MEDITATION_FLOOR;
    const edge=Math.max(0,Math.min(1,(MEDITATION_PAD_RADIUS-Math.hypot(x-pad.x,z-pad.z))/.17));
    return MEDITATION_FLOOR+.137*edge*edge*(3-2*edge);
  }
  const step=Math.max(0,Math.min(1,(MEDITATION_STEP_X+.27-x)/.54));
  return MEDITATION_FLOOR*step*step*(3-2*step);
}

export function meditationFootwearPlacement(x,z,rotation){
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const centerX=clamp(x+Math.sin(rotation)*.028,MEDITATION_STEP_X+.39,MEDITATION_ROOM.maxX-.38);
  const centerZ=clamp(z+Math.cos(rotation)*.028,MEDITATION_ROOM.minZ+.58,MEDITATION_ROOM.maxZ-.58);
  return [-.17,.17].map(side=>({x:centerX+side*Math.cos(rotation),z:centerZ-side*Math.sin(rotation),rotation}));
}

export const MEDITATION_FOOTWEAR_MS=2240;
export const MEDITATION_SHOE_RELEASE=[480,1360];
export const MEDITATION_FOOTWEAR_STEP_BACK=.35;
export const meditationFootwearBusy=(state,time)=>Boolean(state&&!state.bare&&time<state.at+MEDITATION_FOOTWEAR_MS);

export function meditationOccupantBlocked(x,z,r,occupancy,owner,from){
  const pads=meditationCushionsNear(x,z,r+.62);
  if(Math.hypot(MEDITATION_FISH.x-x,MEDITATION_FISH.z-z)<r+.65)pads.push(MEDITATION_FISH);
  return pads.some(pad=>occupancy?.[pad.id]&&occupancy[pad.id]!==owner&&
    (!from||Math.hypot(pad.x-x,pad.z-z)<Math.hypot(pad.x-from.x,pad.z-from.z)-1e-5));
}

export function meditationBlocked(x,z,r){
  const {minX,maxX,minZ,maxZ}=MEDITATION_ROOM,entry=MEDITATION_ENTRY;
  if(x-r<minX||z-r<minZ||z+r>maxZ||x+r>maxX&&Math.abs(z-entry.z)+r>=entry.half)return true;
  const a=MEDITATION_ALTAR;
  if(Math.abs(x-a.x)<a.halfX+r&&Math.abs(z-a.z)<a.halfZ+r)return true;
  const {offset,tiers:[lower]}=MEDITATION_SECONDARY_ALTAR;
  if(Math.abs(x-lower.x)<lower.depth/2+r&&Math.abs(Math.abs(z-a.z)-offset)<lower.width/2+r)return true;
  if(Math.hypot(x-MEDITATION_FISH.instrumentX,z-MEDITATION_FISH.z)<r+.33)return true;
  return MEDITATION_COLUMNS.some(p=>Math.hypot(x-p.x,z-p.z)<p.radius+r);
}

export function nearestMeditationCushion(position,occupancy){
  if(position.x>MEDITATION_STEP_X||!inMeditation(position.x,position.z))return null;
  let distance=1.40,nearest=null;
  for(const pad of [...meditationCushionsNear(position.x,position.z,distance),MEDITATION_FISH]){
    const gap=Math.hypot(position.x-pad.x,position.z-pad.z);
    if(!occupancy?.[pad.id]&&gap<distance){nearest=pad;distance=gap;}
  }
  return nearest;
}
