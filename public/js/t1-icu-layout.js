import {INDOOR_REAR_WALL_Z,INDOOR_ROOM_WALL_X,INDOOR_WALL_INNER_X,indoorWallHalfWidth,findWalkPath} from './shared.js';

export const ICU_ENTRY_X=indoorWallHalfWidth('t1')+2*(INDOOR_ROOM_WALL_X-INDOOR_WALL_INNER_X);
export const ICU_ENTRY_Z=-21.8+2.5*(INDOOR_REAR_WALL_Z+21.8)/10;
export const ICU_ROOM={minX:18.65,maxX:45,minZ:ICU_ENTRY_Z-8.5,maxZ:ICU_ENTRY_Z+8.5,height:4.6};
export const ICU_STAFF_ROOM={minX:45,maxX:55,minZ:ICU_ROOM.minZ,maxZ:ICU_ROOM.maxZ,height:ICU_ROOM.height};
export const ICU_BOUNDS={...ICU_ROOM,maxX:ICU_STAFF_ROOM.maxX};
export const ICU_STAFF_DOOR_HALF=1.48;
export const ICU_RECEPTION={x:41.85,z:ICU_ENTRY_Z,halfX:.61,halfZ:2.075,workY:.98,frontY:1.48,keysX:42.19};
export const ICU_MEETING={x:50.55,z:ICU_ENTRY_Z,halfX:.77,halfZ:5.32,height:.94};
export const ICU_PASSAGE={minX:ICU_ENTRY_X,maxX:ICU_ROOM.minX,minZ:ICU_ENTRY_Z-1.155,maxZ:ICU_ENTRY_Z+1.155};
export const ICU_MATTRESS=.70;
export const ICU_PATIENT_HIP_ABOVE_MATTRESS=.196;
const z=ICU_ENTRY_Z;
export const ICU_CART_IDS=['cart1','cart2','cart3','cart4'];
export const ICU_CART_SIZE={width:.70,depth:.66};
export const ICU_BACKUP={id:'backup',x:43.46,z:z+6.83,rotation:-Math.PI/2,width:1.72,depth:.79};
export const ICU_SUPPLIES=Object.fromEntries([
  ...ICU_CART_IDS.map((id,i)=>[id,{id,x:43.74,z:z-3.06-i*1.22,rotation:-Math.PI/2,...ICU_CART_SIZE,drawers:4}]),
  ['backup',{...ICU_BACKUP,drawers:2}]
]);
export const ICU_DRAWER_MS=470;
export const ICU_SUPPLY_PICKUP_MS=670;
export const icuSupplyStored=(slot,time)=>!slot||slot.pickupAt==null||time<slot.pickupAt||
  slot.storeAt!=null&&time>=slot.storeAt;
export const ICU_HANDLE_BACK=.57;
export const ICU_PUSH_BACK=.87;
export const icuBagHome=id=>ICU_CART_IDS[ICU_BAG_IDS.indexOf(id)]??'backup';
export const ICU_BEDS=[-1,1].flatMap((side,row)=>Array.from({length:5},(_,index)=>{
  const x=21.35+index*4.47,bz=z+side*5.55;
  return {id:String(row*5+index+1),x,z:bz,side,rotation:side===1?Math.PI:0,
    patient:{x,y:0,z:bz+.08*side,rotation:side===1?Math.PI:0},
    approach:{x:x+1.19,z:bz-1.43*side},
    tasks:{
      examine:{x:x-1.15,z:bz-.05*side},doctor2:{x:x+1.15,z:bz-.05*side},
      nurse:{x:x+1.15,z:bz-.98*side},
      prepMask:{x:x+1.16,z:bz+.45*side},prepMonitor:{x:x-1.16,z:bz+.43*side},
      prepChest:{x:x-1.15,z:bz+.04*side},head:{x:x+.45,z:bz+1.90*side},
      board:{x,z:bz-2.1*side},
      curtain:{x:x+1.96,z:bz-2.04*side},
      gas:{x:x+.63,z:ICU_ROOM[side===1?'maxZ':'minZ']-side*.64},
      cart:{x:x+1.80,z:bz-1.70*side,rotation:side===1?Math.PI:0},
      cartHandle:{x:x+1.80,z:bz-1.70*side-.87*side}
    },
    monitor:{x:x-1.35,z:bz+1.03*side},pump:{x:x+1.35,z:bz+1.05*side},
    iv:{x:x+.98,z:bz+1.61*side},tv:{x,z:bz-2.06*side,side}
  };
}));
const doctorColors=['#6a9eb1','#577d9c','#8b5869','#668773','#8068a0','#8d7d53','#417e83','#54709c'];
export const ICU_STAFF=Array.from({length:20},(_,index)=>{
  const doctor=index<8,reception=index>=18,meeting=index<12,side=index%2===0?-1:1;
  const seat=reception?{x:42.60,z:z+side*.94,rotation:-Math.PI/2}:
    meeting?{x:ICU_MEETING.x+side*1.48,z:z+(Math.floor(index/2)-2.5)*1.74,rotation:-side*Math.PI/2}:
      {x:47.45+Math.floor((index-12)/2)*2.95,z:z+side*7.49,rotation:side===1?Math.PI:0};
  const x=seat.x+(reception?.63:meeting?side*.61:0);
  const standZ=seat.z+(reception||meeting?0:-side*.62);
  return {id:doctor?'d'+(index+1):'n'+(index-7),name:doctor?'Bác sĩ':'Điều dưỡng',doctor,reception,
    gender:index%3===1?'female':'male',shirt:doctor?doctorColors[index]:'#4e9899',x,z:standZ,
    seat,meeting,wood:!reception&&!meeting};
});
export const ICU_FURNITURE=[
  ...ICU_BEDS.flatMap(b=>[
    {x:b.x,z:b.z,halfX:.82,halfZ:1.57},
    {...b.monitor,halfX:.255,halfZ:.29},{...b.pump,halfX:.255,halfZ:.29},
    {...b.iv,halfX:.14,halfZ:.14}]),
  ICU_RECEPTION,ICU_MEETING,{x:ICU_BACKUP.x,z:ICU_BACKUP.z,halfX:ICU_BACKUP.depth/2,halfZ:ICU_BACKUP.width/2},
  ...ICU_STAFF.map(({seat})=>({...seat,halfX:.27,halfZ:.27}))
];
export const ICU_BAG_IDS=Array.from({length:6},(_,i)=>i?'bag'+(i+1):'bag');
export const ICU_CONDITIONS={normal:'Bình thường',shock:'Sốc - Co giật',arrest:'Ngừng tim'};
export const icuBed=id=>ICU_BEDS.find(b=>b.id===id);
const rect=(x,z,box,r=0)=>x>=box.minX+r&&x<=box.maxX-r&&z>=box.minZ+r&&z<=box.maxZ-r;
export function icuFootprintContains(x,z,r=0){
  if(rect(x,z,ICU_ROOM,r)||rect(x,z,ICU_STAFF_ROOM,r))return true;
  if(Math.abs(x-ICU_STAFF_ROOM.minX)<=r+.12)return Math.abs(z-ICU_ENTRY_Z)+r<ICU_STAFF_DOOR_HALF;
  return x-r<=ICU_ROOM.minX&&z>=ICU_PASSAGE.minZ+r&&z<=ICU_PASSAGE.maxZ-r;
}
export const inIcu=(x,z)=>x>=ICU_ENTRY_X&&icuFootprintContains(x,z);
export function icuFurnitureBlocked(x,z,r){
  return ICU_FURNITURE.some(b=>{
    const dx=Math.max(0,Math.abs(x-b.x)-b.halfX),dz=Math.max(0,Math.abs(z-b.z)-b.halfZ);
    return dx*dx+dz*dz<r*r;
  });
}
export function icuPathBlocked(x,z,r=.23){
  return x<ICU_ROOM.minX||!icuFootprintContains(x,z,r)||icuFurnitureBlocked(x,z,r);
}
export function nearIcuBed(player,bed){
  const side=Math.max(0,Math.abs(player.x-bed.x)-.82),end=Math.max(0,Math.abs(player.z-bed.z)-1.57);
  return inIcu(player.x,player.z)&&Math.hypot(side,end)<=1.40;
}

export function sampleIcuTrack(track,now,home){
  if(!track?.length)return {...home,rotation:home.seat?.rotation??Math.PI/2,
    action:home.reception?'reception':home.seat?'rest':'idle',age:0,speed:0};
  const step=track.find(item=>now<item.end||item.transport?.holdAt!==undefined)??track.at(-1);
  if(step.transport){
    const cart=sampleIcuTransport(step.transport,now);
    const actor=icuSupplyOffset(cart,0,-ICU_PUSH_BACK);
    return {...actor,rotation:cart.rotation,action:'pushCart',gear:step.gear,speed:cart.speed,detail:step.detail,age:now-step.start};
  }
  if(step.path){
    const elapsed=Math.max(0,Math.min(step.end-step.start,now-step.start));
    let distance=step.length*elapsed/Math.max(1,step.end-step.start);
    for(let i=1;i<step.path.length;i++){
      const a=step.path[i-1],b=step.path[i],length=Math.hypot(b.x-a.x,b.z-a.z);
      if(distance<=length||i===step.path.length-1){
        const t=length?Math.min(1,distance/length):1;
        return {x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,rotation:Math.atan2(b.x-a.x,b.z-a.z),
          action:step.action,age:elapsed,speed:step.length/Math.max(.001,(step.end-step.start)/1000),gear:step.gear,detail:step.detail};
      }
      distance-=length;
    }
  }
  return {...step.position,action:step.action,age:Math.max(0,now-step.start),speed:0,gear:step.gear,detail:step.detail};
}

// The same cart position drives its visuals and its physical footprint.
export function icuSupplyOffset(point,side,forward){
  const yaw=point.rotation??0,c=Math.cos(yaw),s=Math.sin(yaw);
  return {x:point.x+side*c+forward*s,z:point.z-side*s+forward*c,rotation:yaw};
}
export function icuDrawerAmount(state,time){
  if(!state)return 0;
  const events=Array.isArray(state)?state:[state];
  const event=events.findLast(entry=>entry.at<=time);
  if(!event)return events[0]?.from??0;
  const t=icuEase((time-event.at)/ICU_DRAWER_MS);
  return event.from+((event.open?1:0)-event.from)*t;
}
export function sampleIcuTransport(transport,now){
  const {points,start,end,length,speed}=transport;
  if(transport.holdAt!==undefined)now=Math.min(now,transport.holdAt);
  const first=points[0],last=points.at(-1);
  if(now>=end)return {...last,speed:0};
  const elapsed=Math.max(0,now-start),travelMs=length/speed*1000;
  const facing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
  if(elapsed<380)return {...first,rotation:yawMix(first.rotation,facing(first,points[1]),icuEase(elapsed/380)),speed:0};
  if(elapsed>380+travelMs)return {...last,rotation:yawMix(facing(points.at(-2),last),last.rotation,icuEase((elapsed-380-travelMs)/420)),speed:0};
  let distance=(elapsed-380)*speed/1000;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],len=Math.hypot(b.x-a.x,b.z-a.z);
    if(distance<=len||i===points.length-1){
      const t=Math.min(1,distance/Math.max(len,.0001)),yaw=facing(a,b);
      const previous=i>1?facing(points[i-2],a):yaw;
      const next=i<points.length-1?facing(b,points[i+1]):yaw;
      const before=1-icuEase(distance/.27),after=1-icuEase((len-distance)/.27);
      return {x:mix(a.x,b.x,t),z:mix(a.z,b.z,t),rotation:yawMix(yawMix(yaw,previous,before*.5),next,after*.5),speed};
    }
    distance-=len;
  }
  return {...last,speed:0};
}
export function icuCartPosition(state,time,id=Object.values(state?.carts??{}).find(cart=>cart.bed||cart.transport)?.id??ICU_CART_IDS[0]){
  const cart=state?.carts?.[id];
  return cart?.transport?sampleIcuTransport(cart.transport,time):cart?.point??ICU_SUPPLIES[id];
}
export function icuEquipmentBlocked(state,time,x,z,r){
  if(!inIcu(x,z))return false;
  return Object.values(ICU_SUPPLIES).some(spec=>{
    const device=state?.carts?.[spec.id]??state?.backup;
    const point=spec.id==='backup'?spec:icuCartPosition(state,time,spec.id);
    const extension=Math.max(0,...(device?.drawers??[]).map(drawer=>icuDrawerAmount(drawer,time)))*(spec.id==='backup'?.38:.36);
    return icuSupplyBlocked(spec,point,x,z,r,extension);
  });
}
export function icuSupplyBlocked(spec,point,x,z,r,extension=0){
  const dx=x-point.x,dz=z-point.z,c=Math.cos(point.rotation),s=Math.sin(point.rotation);
  const a=Math.max(0,Math.abs(dx*c-dz*s)-spec.width/2);
  const b=Math.max(0,Math.abs(dx*s+dz*c-extension/2)-(spec.depth+extension)/2);
  return a*a+b*b<r*r;
}

export const ICU_DECK_TRAVEL=.075;
export const ICU_BED_TIMING=Object.freeze({
  approach:1280,seated:2200,removeFirst:3280,removeSecond:4360,
  legs:5780,shoulders:7350,enter:7950,
  release:650,raised:1450,feet:3150,restoreFirst:4180,restoreSecond:5210,standing:6280,exit:6990
});
export const icuEase=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t);};
const between=(time,a,b)=>icuEase((time-a)/(b-a));
const mix=(a,b,t)=>a+(b-a)*t;
const yawMix=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;

export function icuTransferPathClear(from,to,blocked){
  const steps=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.08));
  for(let i=1;i<=steps;i++){
    if(blocked(mix(from.x,to.x,i/steps),mix(from.z,to.z,i/steps)))return false;
  }
  return true;
}

export function icuBedExit(b,side=1){
  return {...b.approach,x:b.x+1.19*side,y:0,rotation:b.rotation};
}

export function planIcuBedApproach(b,from,obstacle=()=>false){
  const blocked=(x,z)=>icuPathBlocked(x,z,.31)||obstacle(x,z,.31);
  const clear=(a,b)=>icuTransferPathClear(a,b,blocked);
  let best=null;
  const closest=from.x<b.x?-1:1;
  for(const side of [closest,-closest]){
    const goal={x:b.x+1.19*side,z:b.z-.54*b.side};
    if(best&&Math.hypot(goal.x-from.x,goal.z-from.z)>=best.distance)continue;
    const exit=icuBedExit(b,side);
    if(blocked(goal.x,goal.z)||blocked(exit.x,exit.z)||!clear(goal,exit))continue;
    let path=[from,goal];
    if(!clear(from,goal)){
      const route=findWalkPath(from,goal,blocked,{...ICU_BOUNDS,step:.20,maxNodes:20000});
      if(!route?.length)continue;
      path=[from];
      for(let start=-1;start<route.length-1;){
        let next=route.length-1;
        while(next>start&&!clear(path.at(-1),route[next]))next--;
        if(next===start)break;
        path.push(route[next]);start=next;
      }
      if(path.at(-1)!==route.at(-1))continue;
    }
    const distance=path.slice(1).reduce((sum,point,i)=>sum+Math.hypot(point.x-path[i].x,point.z-path[i].z),0);
    if(!best||distance<best.distance)best={path,distance,side,ms:Math.max(ICU_BED_TIMING.approach,Math.ceil(distance*610))};
  }
  return best;
}

export function icuBedMotion(b,patient,time){
  const m=ICU_BED_TIMING;
  const exiting=patient.exitAt!==undefined;
  const activeExit=exiting&&time>=patient.exitAt;
  const elapsed=Math.max(0,time-(exiting?patient.exitAt:patient.enteredAt));
  const approach=patient.approach?.ms??m.approach;
  const age=exiting?elapsed:elapsed<approach?elapsed*m.approach/approach:elapsed-approach+m.approach;
  const entryDeck=between(age,730,1740)*(1-between(age,5500,m.enter-100));
  const exitDeck=between(age,430,1810)*(1-between(age,m.restoreSecond,m.exit));
  const deck=ICU_DECK_TRAVEL*(exiting?exitDeck:entryDeck);
  const entrySide=patient.approach?.side??1;
  const from=patient.from,to=b.patient,yaw=entrySide*Math.PI/2;
  const sideX=b.x+1.19*entrySide,sideZ=b.z-.54*b.side;
  if(!exiting&&age<m.approach){
    const t=between(age,0,m.approach);
    const path=patient.approach?.path??[from,{x:sideX,z:sideZ}];
    let distance=t*(patient.approach?.distance??Math.hypot(sideX-from.x,sideZ-from.z));
    let i=1;
    let length=Math.hypot(path[i].x-path[0].x,path[i].z-path[0].z);
    while(i<path.length-1&&distance>length){
      distance-=length;i++;
      length=Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z);
    }
    const a=path[i-1],b=path[i],fraction=length?Math.min(1,distance/length):1;
    const heading=Math.atan2(b.x-a.x,b.z-a.z);
    const first=yawMix(from.rotation,heading,between(age,0,350));
    return {x:mix(a.x,b.x,fraction),y:mix(from.y,0,t),z:mix(a.z,b.z,fraction),
      rotation:yawMix(first,yaw,between(age,640,m.approach)),approach:true,age,deck,exiting,entrySide};
  }
  if(exiting&&age>=m.standing){
    const t=between(age,m.standing,m.exit);
    const exit=icuBedExit(b,entrySide);
    return {x:mix(sideX,exit.x,t),y:0,z:mix(sideZ,exit.z,t),
      rotation:yawMix(yaw,b.rotation,t),approach:true,age,deck,exiting,entrySide};
  }
  const seat=activeExit?1-between(age,m.restoreSecond,m.standing):between(age,m.approach,m.seated);
  const turn=exiting?1-between(age,m.raised,m.feet-280):between(age,m.removeSecond,m.legs);
  const lay=exiting?1-between(age,0,m.raised):between(age,m.legs-240,m.shoulders);
  const settle=exiting?1:between(age,m.shoulders,m.enter);
  const rotate=Math.max(turn,lay);
  const x=mix(mix(sideX,b.x+.67*entrySide,seat),to.x,turn);
  const z=mix(sideZ,to.z,turn);
  const exitMove=exiting&&time>=patient.exitAt;
  return {x,y:0,z,rotation:yawMix(yaw,to.rotation,rotate),seat,turn,lay,settle,age,deck,exiting,exitMove,
    stable:!exiting&&age>=m.enter,sideX,sideZ,entrySide};
}

export function icuBedFootwear(motion,index){
  const m=ICU_BED_TIMING,{age,exiting,exitMove,approach}=motion;
  if(approach)return {where:'foot',blend:0};
  if(exiting&&!exitMove)return {where:'floor',blend:1};
  const end=exiting?(index?m.restoreSecond:m.restoreFirst):(index?m.removeSecond:m.removeFirst);
  const start=end-(exiting?1030:1080);
  const phase=between(age,start,end),transfer=between(age,start+255,end-190);
  const active=age>=start&&age<end;
  if(exiting)return {where:age>=end-190?'foot':age>=start+255?'hand':'floor',
    blend:1-transfer,active,phase,lift:Math.sin(phase*Math.PI)};
  return {where:age>=end-190?'floor':age>=start+255?'hand':'foot',
    blend:transfer,active,phase,lift:Math.sin(phase*Math.PI)};
}

export const ICU_CURTAIN_MS=1320;
export function icuCurtainAmount(state,time){
  if(!state)return 0;
  return mix(state.from,state.closed?1:0,between(time,state.at,state.at+ICU_CURTAIN_MS));
}
export function icuCurtainBlocked(states,time,x,z,r){
  if(!inIcu(x,z))return false;
  return ICU_BEDS.some(b=>{
    if(Math.abs(x-(b.x+2.16))>r*.72+.04)return false;
    const length=.42+icuCurtainAmount(states?.[b.id],time)*2.48;
    const distance=(b.z+1.45*b.side-z)*b.side;
    return distance>-.10&&distance<length-.26;
  });
}
