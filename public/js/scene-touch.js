import {findWalkPath,viewMovementHeading} from './shared.js?v=20261208-02';

const DRAG_DISTANCE=6, TAP_TIME=320;
const JOYSTICK_HYSTERESIS=.09;
export const JOYSTICK_DEAD_ZONE=.14;

export function joystickInput(x,y,radius,wasFast,deadZone=JOYSTICK_DEAD_ZONE){
  const distance=Math.hypot(x,y),scale=distance>radius?radius/distance:1;
  const strength=Math.max(0,(Math.min(distance/radius,1)-deadZone)/(1-deadZone));
  return {x:strength?x*scale:0,y:strength?y*scale:0,strength,moving:strength>0,
    fast:distance>radius*(wasFast?1-JOYSTICK_HYSTERESIS:1)};
}

export function joystickMovement(input,yaw,first,allowFast){
  return {heading:viewMovementHeading(yaw,-input.y,-input.x),facing:first?yaw:undefined,
    cameraRelative:true,fast:input.fast&&allowFast,strength:input.strength};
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
  let pinchDistance=null,stick=null;
  const separation=()=>{
    const [a,b]=pointers.values();
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  };
  function share(){for(const pointer of pointers.values())pointer.shared=true;}
  function updateStick(event){
    if(stick?.id!==event.pointerId)return;
    if(!allowed()){finishStick(event);return;}
    const input=joystickInput(event.clientX-stick.x,event.clientY-stick.y,stick.radius,stick.fast);
    stick.fast=input.fast;
    move(input);
  }
  function finishStick(event){
    if(stick?.id!==event.pointerId)return;
    const {id,target}=stick;
    stick=null;
    move(null);
    if(target.hasPointerCapture(id))target.releasePointerCapture(id);
  }
  function clear(){
    if(stick)finishStick({pointerId:stick.id});
    const captures=[...pointers];pointers.clear();pinchDistance=null;
    for(const [id,pointer] of captures)if(pointer.target.hasPointerCapture(id))pointer.target.releasePointerCapture(id);
  }
  return {
    share,clear,updateStick,finishStick,
    startStick(event,{left,top,width,height}){
      if(stick||!allowed())return false;
      const {pointerId:id,currentTarget:target}=event;
      stick={id,target,x:left+width/2,y:top+height/2,radius:width/2,fast:false};
      target.setPointerCapture(id);
      share();
      updateStick(event);
      return true;
    },
    start(event,shared){
      if(!allowed()||event.dismissedGameplayPanel)return;
      if(pointers.size>=2){share();return;}
      const {pointerId,clientX:x,clientY:y,target}=event;
      const pointer={x,y,startX:x,startY:y,look:x>=innerWidth/2,target,shared:shared||Boolean(stick)||pointers.size>0,
        at:performance.now(),dragging:false};
      pointers.set(pointerId,pointer);target.setPointerCapture(pointerId);
      if(pointers.size===2){
        share();
        pinchDistance=separation();
      }
    },
    update(event){
      const pointer=pointers.get(event.pointerId);
      if(!pointer)return;
      if(!allowed()){clear();return;}
      let dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
      pointer.x=event.clientX;pointer.y=event.clientY;
      if(pinchDistance!==null){
        const distance=separation();
        if(Math.abs(distance-pinchDistance)>=1){zoom(Math.log(distance/pinchDistance)*10);pinchDistance=distance;}
        return;
      }
      if(!pointer.dragging){
        dx=pointer.x-pointer.startX;dy=pointer.y-pointer.startY;
        if(Math.hypot(dx,dy)<DRAG_DISTANCE)return;
        pointer.dragging=true;
      }
      if(pointer.look)look(dx,dy);
    },
    finish(event,allowTap){
      const pointer=pointers.get(event.pointerId);
      if(!pointer)return;
      const pinching=pinchDistance!==null;
      pointers.delete(event.pointerId);pinchDistance=null;
      if(pinching)for(const remaining of pointers.values()){
        remaining.startX=remaining.x;remaining.startY=remaining.y;remaining.dragging=false;
      }
      if(allowTap&&!pointer.dragging&&!pointer.shared&&allowed()&&performance.now()-pointer.at<=TAP_TIME&&
        Math.hypot(event.clientX-pointer.startX,event.clientY-pointer.startY)<DRAG_DISTANCE)tap(event);
    }
  };
}
