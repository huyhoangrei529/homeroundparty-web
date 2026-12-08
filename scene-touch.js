import {findWalkPath} from './shared.js?v=20261204-03';

const DRAG_DISTANCE=6, TAP_TIME=320, PINCH_DISTANCE=9;
const JOYSTICK_HYSTERESIS=.09;

export function joystickInput(x,y,radius,wasFast){
  const distance=Math.hypot(x,y),scale=Math.min(1,radius/Math.max(distance,1));
  return {x:x*scale,y:y*scale,moving:distance>=DRAG_DISTANCE,
    fast:distance>radius*(wasFast?1-JOYSTICK_HYSTERESIS:1)};
}

// These are the standard world movement speeds. The distance threshold is the
// ground covered by roughly two seconds of uninterrupted walking.
export const WALK_SPEED=6, RUN_SPEED=9, TAP_RUN_DISTANCE=WALK_SPEED*2;

export function planTapRoute(start,goal,blocked,bounds,blocksTransition){
  const outside=({x,z})=>x<bounds.minX||x>bounds.maxX||z<bounds.minZ||z>bounds.maxZ;
  if(outside(goal)||blocked(goal.x,goal.z))return null;
  const clear=(a,b)=>{
    const samples=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.16));
    for(let i=1;i<=samples;i++)if(blocked(a.x+(b.x-a.x)*i/samples,a.z+(b.z-a.z)*i/samples))return false;
    return !blocksTransition?.(a,b);
  };
  if(clear(start,goal))return [goal];
  const route=findWalkPath(start,goal,blocked,bounds);
  if(!route?.length)return null;
  const points=[];
  for(let index=0,from=start;index<route.length;){
    let next=Math.min(index+11,route.length-1);
    while(next>index&&!clear(from,route[next]))next--;
    if(!clear(from,route[next]))return null;
    from=route[next];points.push(from);index=next+1;
  }
  return points;
}

export function createSceneTouch({allowed,move,look,zoom,tap}){
  const pointers=new Map();
  let pair=null;
  const separation=()=>{
    const [a,b]=pointers.values();
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  };
  function share(){for(const pointer of pointers.values())pointer.shared=true;}
  function drag(pointer,dx,dy){
    const x=pointer.x-pointer.startX,y=pointer.y-pointer.startY;
    if(!pointer.dragging){
      if(Math.hypot(x,y)<DRAG_DISTANCE)return;
      pointer.dragging=true;dx=x;dy=y;
    }
    if(pointer.role==='look')look(dx,dy);
    else{
      const input=joystickInput(x,y,pointer.radius,pointer.fast);
      pointer.fast=input.fast;
      move({...input,radius:pointer.radius,left:pointer.startX,top:pointer.startY});
    }
  }
  function clear(){
    const captures=[...pointers];pointers.clear();pair=null;move(null);
    for(const [id,pointer] of captures)if(pointer.target.hasPointerCapture(id))pointer.target.releasePointerCapture(id);
  }
  return {
    share,clear,
    start(event,shared){
      if(!allowed()||event.dismissedGameplayPanel)return;
      if(pointers.size>=2){share();return;}
      const {pointerId,clientX:x,clientY:y,target}=event;
      const role=x<innerWidth/2?'move':'look';
      const pointer={x,y,startX:x,startY:y,role,target,shared:shared||pointers.size>0,at:performance.now(),
        radius:Math.max(34,Math.min(52,innerWidth*.10)),dragging:false,fast:false};
      pointers.set(pointerId,pointer);target.setPointerCapture(pointerId);
      if(pointers.size===2){
        share();
        const [a,b]=pointers.values();
        // Two fingers on one side always zoom. With a finger on each side,
        // an existing drag continues as independent movement and camera input.
        const mode=a.role===b.role?'pinch':a.dragging?'split':'pending';
        const distance=separation();pair={mode,distance,initialDistance:distance};
        if(mode==='pinch')move(null);
      }
    },
    update(event){
      const pointer=pointers.get(event.pointerId);
      if(!pointer)return;
      if(!allowed()){clear();return;}
      const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
      pointer.x=event.clientX;pointer.y=event.clientY;
      if(pair?.mode==='pending'){
        const [a,b]=pointers.values();
        const ax=a.x-a.startX,ay=a.y-a.startY,bx=b.x-b.startX,by=b.y-b.startY;
        const aTravel=Math.hypot(ax,ay),bTravel=Math.hypot(bx,by),distance=separation();
        const radialA=ax*(b.startX-a.startX)+ay*(b.startY-a.startY);
        const radialB=bx*(b.startX-a.startX)+by*(b.startY-a.startY);
        if(Math.min(aTravel,bTravel)>=3&&radialA*radialB<0&&Math.abs(distance-pair.initialDistance)>=PINCH_DISTANCE){
          pair.mode='pinch';move(null);
        }else if(Math.min(aTravel,bTravel)>=DRAG_DISTANCE||Math.max(aTravel,bTravel)>=DRAG_DISTANCE*3){
          pair.mode='split';
          drag(pointer===a?b:a,0,0);
        }else return;
      }
      if(pair?.mode==='pinch'){
        const distance=separation();
        if(Math.abs(distance-pair.distance)>=1){zoom(Math.log(distance/pair.distance)*10);pair.distance=distance;}
        return;
      }
      drag(pointer,dx,dy);
    },
    finish(event,allowTap){
      const pointer=pointers.get(event.pointerId);
      if(!pointer)return;
      const pinching=pair?.mode==='pinch';
      pointers.delete(event.pointerId);pair=null;
      if(pointer.role==='move'||pinching)move(null);
      if(pinching)for(const remaining of pointers.values()){
        remaining.startX=remaining.x;remaining.startY=remaining.y;remaining.dragging=false;remaining.fast=false;
      }
      if(allowTap&&!pointer.dragging&&!pointer.shared&&allowed()&&performance.now()-pointer.at<=TAP_TIME&&
        Math.hypot(event.clientX-pointer.startX,event.clientY-pointer.startY)<DRAG_DISTANCE)tap(event);
    }
  };
}
