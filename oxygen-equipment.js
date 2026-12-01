import {OXYGEN_STORAGE,OXYGEN_RADIUS,OXYGEN_CYCLE,OXYGEN_LOWER,OXYGEN_LIFT,OXYGEN_PICKUP,
  OXYGEN_SET_DOWN,OXYGEN_STORE,OXYGEN_MASK,oxygenNear,oxygenFacing,oxygenGrounded,oxygenCanSit,oxygenSeatStance,
  oxygenBreathing,oxygenSeatPlacement,proneOxygenFloor,OXYGEN_PRONE_COLLECT,OXYGEN_PRONE_RECOVERY} from './public/js/oxygen.js';
import {indoorWorldFloor,walkVector} from './public/js/shared.js';
import {CHEST_FADE,POSTURE_DURATION,PRONE_RISE_MS,postureTarget,postureBusy} from './public/js/character-postures.js';

const fail=error=>({ok:false,error});
const nearFloor=(a,b,r)=>Math.abs(a.y-b.y)<.36&&Math.hypot(a.x-b.x,a.z-b.z)<r;

export function createOxygenEquipment({room,send,commitSeat,leaveSeat,refreshSeats,stopGesture,gestureBusy,
  floorPose,floorAllowed,floorBlocked,proneRecoveryMs=OXYGEN_PRONE_RECOVERY,now=Date.now}){
  const recoveryMs=Number.isFinite(proneRecoveryMs)&&proneRecoveryMs>0?proneRecoveryMs:OXYGEN_PRONE_RECOVERY;
  const cylinders=new Map(OXYGEN_STORAGE.map(storage=>[storage.id,{storage,id:storage.id,phase:'available'}]));
  const held=new Map();
  let revision=0;
  const stateFor=player=>held.get(player?.id);
  const snapshot=()=>({roomId:'t1',time:now(),revision,cylinders:[...cylinders.values()].map(state=>({...state}))});
  const publish=()=>{revision++;send(snapshot());};
  const set=(state,phase,time,changes)=>Object.assign(state,{phase,startedAt:time,until:null,pending:null},changes);
  const reset=state=>{
    held.delete(state.owner);
    const available={id:state.id,storage:state.storage,phase:'available'};
    cylinders.set(state.id,available);
  };
  const blockers=()=>[...cylinders.values()].flatMap(state=>{
    const point=['pickingUp','storing'].includes(state.phase)?state.storage:oxygenGrounded(state)??state.placement?.floor;
    const points=state.phase==='proneCollect'?[state.storage,point]:point?[point]:[];
    return points.map(position=>({...position,id:state.id,owner:state.owner,radius:OXYGEN_RADIUS}));
  });
  const blocksWalk=(player,point)=>blockers().some(block=>block.owner!==player.id&&nearFloor(block,point,OXYGEN_RADIUS+.31));
  const cycleEnd=(state,time)=>state.startedAt+Math.max(1,Math.ceil((time-state.startedAt)/OXYGEN_CYCLE))*OXYGEN_CYCLE;
  const canRecover=player=>floorAllowed?.(player,'standing')&&
    ![...room.players.values()].some(other=>other!==player&&nearFloor(other,player,.56));
  function begin(state,action,time){
    state.floorError=null;
    if(state.proneMode){
      const maskFrom=state.phase==='proneBreathing'?1:state.phase==='applyingMask'?
        Math.max(0,Math.min(1,(time-state.startedAt)/OXYGEN_MASK)):0;
      if(action==='pause')set(state,'lowering',time,{maskFrom,recoveryAt:null,next:'proneResting',until:time+OXYGEN_LOWER});
      else set(state,'proneRecovery',time,{maskFrom,recoveryAt:null,riseStartedAt:null,
        next:action==='return'?'returning':action==='recover'||maskFrom>0?'breathing':'carrying'});
      return;
    }
    const seated=state.phase==='seatedBreathing'||state.phase==='seatedResting';
    if(action==='pause')set(state,'lowering',time,{next:seated?'seatedResting':'carrying',until:time+OXYGEN_LOWER});
    else if(seated)set(state,'standingTransition',time,{next:action==='return'?'returning':'carrying',lifted:false,
      maskWasUp:state.phase==='seatedBreathing',until:time+OXYGEN_LIFT+(state.floorMode?POSTURE_DURATION.standing:0)});
    else if(oxygenBreathing(state))set(state,'lowering',time,{next:action==='sit'||action==='floor'?'sittingTransition':'returning',until:time+OXYGEN_LOWER});
    else set(state,'returning',time);
  }
  function handle(player,{action,id}={}){
    if(!player)return fail('OXYGEN_ROOM');
    const state=stateFor(player),time=now();
    if(action==='pickup'){
      const target=cylinders.get(id);
      if(state||target?.phase!=='available')return fail('OXYGEN_BUSY');
      if(player.seated||player.seatAction||player.wheelchairId||player.eventGear?.t1_flag>time||gestureBusy(player))return fail('OXYGEN_HANDS');
      if(postureBusy(player.posture,time)||player.chest?.active||time-(player.chest?.stoppedAt??-Infinity)<CHEST_FADE||
        postureTarget(player.posture)==='floor')return fail('OXYGEN_HANDS');
      if(postureTarget(player.posture)==='prone'){
        const floor=proneOxygenFloor(player,target.storage,point=>floorBlocked?.(player,point,.19,id)||
          [...room.players.values()].some(other=>other!==player&&nearFloor(other,point,.41)));
        if(!floor)return fail('OXYGEN_PRONE_SPACE');
        set(target,'proneCollect',time,{owner:player.id,until:time+OXYGEN_PRONE_COLLECT,floor,
          hand:floor.hand,originHeading:player.rotation,stance:{rotation:oxygenFacing(player,floor)},proneMode:true,
          proneActor:{x:player.x,y:player.y,z:player.z,rotation:player.rotation}});
        held.set(player.id,target);stopGesture(player);publish();
        return {ok:true};
      }
      if(!oxygenNear(player,target.storage))return fail('TOO_FAR');
      set(target,'reserved',time,{owner:player.id,until:time+100,hand:0,originHeading:player.rotation,
        heading:oxygenFacing(player,target.storage)});
      held.set(player.id,target);stopGesture(player);publish();
      return {ok:true};
    }
    if(!state)return fail('OXYGEN_BUSY');
    if(state.proneMode){
      if(action==='return'&&state.phase==='proneRecovery'){
        state.next='returning';publish();return {ok:true};
      }
      if(action==='pause'&&state.phase==='proneRecovery'&&state.riseStartedAt===null&&state.next==='breathing'){
        set(state,'proneResting',time,{recoveryAt:null});publish();return {ok:true};
      }
      if(action==='breathe'&&state.phase==='proneResting'){
        set(state,'applyingMask',time,{next:'proneBreathing',until:time+OXYGEN_MASK});
        publish();return {ok:true};
      }
      if((['stand','return'].includes(action)||action==='pause'&&state.phase!=='proneResting')&&
        ['proneResting','proneBreathing','applyingMask'].includes(state.phase)){
        state.recoveryAt=null;
        if(state.phase==='proneBreathing')state.pending={action,at:cycleEnd(state,time)};
        else begin(state,action,time);
        publish();return {ok:true};
      }
      return fail('OXYGEN_BUSY');
    }
    if(state.pending)return fail('OXYGEN_BUSY');
    if(action==='breathe'&&['carrying','seatedResting'].includes(state.phase)){
      set(state,'applyingMask',time,{next:player.seated||state.floorMode?'seatedBreathing':'standingBreathing',until:time+OXYGEN_MASK});
    }else if(action==='store'&&state.phase==='returning'){
      if(!oxygenNear(player,state.storage))return fail('TOO_FAR');
      set(state,'storing',time,{heading:oxygenFacing(player,state.storage),fromHeading:player.rotation,until:time+OXYGEN_STORE});
    }else if(action==='pause'&&oxygenBreathing(state)||action==='return'&&['carrying','standingBreathing','seatedBreathing','seatedResting'].includes(state.phase)||
        action==='stand'&&(player.seated||state.floorMode)&&['seatedBreathing','seatedResting'].includes(state.phase)){
      if(action!=='pause'&&state.floorMode&&!floorAllowed?.(player,'standing'))return fail('POSTURE_SPACE');
      if(oxygenBreathing(state)){
        state.pending={action,at:cycleEnd(state,time)};
      }else begin(state,action,time);
    }else return fail('OXYGEN_BUSY');
    publish();return {ok:true};
  }
  function sit(player,id){
    const state=stateFor(player);
    if(!state||state.pending||(!oxygenCanSit(state)&&state.phase!=='standingBreathing')||player.seated)return fail('OXYGEN_BUSY');
    const floor=oxygenSeatPlacement(id,point=>blockers().some(block=>block.owner!==player.id&&nearFloor(block,point,.31))||
      [...room.players.values()].some(other=>other!==player&&!other.seated&&nearFloor(other,point,.42)));
    if(!floor)return fail('OXYGEN_NO_SPACE');
    const time=now();
    room.seats[id]=player.id;
    const {x,y,z,rotation}=player,placement={seatId:id,floor,actor:{x,y,z,rotation},stance:oxygenSeatStance(floor)};
    if(oxygenBreathing(state)){
      state.placement=placement;
      state.pending={action:'sit',at:cycleEnd(state,time)};
    }else startPlacement(state,placement,time);
    publish();refreshSeats();
    return {ok:true,pending:true,seatId:id};
  }
  function startPlacement(state,placement,time){
    set(state,'sittingTransition',time,{...placement,placement:null,hand:placement.floor.hand,
      placed:false,until:time+OXYGEN_SET_DOWN+(placement.floorMode?POSTURE_DURATION.floor:OXYGEN_MASK)});
  }
  function findFloorPlacement(player,actor,resume,tryTurning){
    const {x,z}=actor;
    const exact=indoorWorldFloor(x,z,room.id,true);
    const headings=tryTurning?[0,Math.PI/2,-Math.PI/2,Math.PI]:[0];
    let hasRoom=false;
    for(const turn of headings){
      const rotation=Math.atan2(Math.sin(actor.rotation+turn),Math.cos(actor.rotation+turn));
      if(!floorAllowed?.(player,'floor',{...actor,rotation}))continue;
      hasRoom=true;
      for(const side of [1,-1]){
        const forward=walkVector(rotation,.55),lateral=walkVector(rotation+Math.PI/2,.52*side);
        const px=x+forward.x+lateral.x,pz=z+forward.z+lateral.z;
        const py=indoorWorldFloor(px,pz,room.id,true);
        const floor={x:px,y:py,z:pz,rotation,hand:side>0?0:1};
        if(Math.abs(py-exact)>.04||floorBlocked?.(player,floor,.20)||
          [...room.players.values()].some(other=>other!==player&&nearFloor(other,floor,.48)))continue;
        return {placement:{seatId:null,floor,actor,stance:{...actor,rotation:oxygenFacing(actor,floor)},floorMode:true,floorHeading:rotation,resume}};
      }
    }
    return fail(hasRoom?'OXYGEN_FLOOR_SPACE':'POSTURE_SPACE');
  }
  function sitFloor(player){
    const state=stateFor(player);
    if(!state||state.pending||state.floorMode)return fail('OXYGEN_BUSY');
    const chair=player.seated&&['seatedBreathing','seatedResting'].includes(state.phase);
    if(!chair&&!['carrying','standingBreathing'].includes(state.phase))return fail('OXYGEN_BUSY');
    const {x,y,z,rotation}=player,time=now(),resume=oxygenBreathing(state);
    const site=findFloorPlacement(player,chair?oxygenSeatStance(state.floor):{x,y,z,rotation},resume,chair);
    if(!site.placement)return site;
    if(chair){
      state.nextFloorPlacement=site.placement;
      if(resume)state.pending={action:'stand',at:cycleEnd(state,time)};
      else begin(state,'stand',time);
    }else if(resume){
      state.placement=site.placement;
      state.pending={action:'floor',at:cycleEnd(state,time)};
    }else startPlacement(state,site.placement,time);
    publish();
    return {ok:true,pending:true};
  }
  function onLeave(player){
    const state=stateFor(player);
    if(!state)return;
    const seatId=state.seatId??state.placement?.seatId;
    if(seatId&&room.seats[seatId]===player.id)room.seats[seatId]=null;
    reset(state);publish();
  }
  function tick(time=now()){
    let dirty=false;
    for(const state of held.values()){
      const player=room.players.get(state.owner);
      if(!player){reset(state);dirty=true;continue;}
      if(state.pending?.at<=time){begin(state,state.pending.action,state.pending.at);dirty=true;}
      if(state.phase==='proneBreathing'&&Number.isFinite(state.recoveryAt)&&time>=state.recoveryBoundary){
        if(canRecover(player))begin(state,'recover',state.recoveryBoundary);
        else state.recoveryBoundary+=OXYGEN_CYCLE*(1+Math.floor((time-state.recoveryBoundary)/OXYGEN_CYCLE));
        dirty=true;
      }
      if(state.phase==='proneRecovery'&&state.riseStartedAt===null&&time>=state.startedAt+OXYGEN_LOWER&&canRecover(player)){
        state.riseStartedAt=time;
        state.until=time+PRONE_RISE_MS+OXYGEN_LIFT-OXYGEN_LOWER;
        floorPose(player,'standing',time);dirty=true;
      }
      if(state.phase==='sittingTransition'&&!state.placed&&time>=state.startedAt+OXYGEN_SET_DOWN){
        state.placed=true;
        if(state.floorMode){
          player.rotation=state.floorHeading;
          floorPose(player,'floor',state.startedAt+OXYGEN_SET_DOWN);
        }
        else commitSeat(player,state.seatId);
        dirty=true;
      }
      if(state.phase==='standingTransition'&&!state.lifted&&time>=state.startedAt+OXYGEN_LOWER){
        state.lifted=true;
        if(state.floorMode)floorPose(player,'standing',state.startedAt+OXYGEN_LOWER);
        else leaveSeat(player,state.floor);
        dirty=true;
      }
      if(state.until===null||time<state.until)continue;
      const at=state.until;dirty=true;
      switch(state.phase){
        case 'reserved':set(state,'pickingUp',at,{until:at+OXYGEN_PICKUP});break;
        case 'pickingUp':player.rotation=state.heading;set(state,'carrying',at);break;
        case 'applyingMask': {
          const prone=state.next==='proneBreathing';
          set(state,state.next,at,{recoveryAt:prone?at+recoveryMs:null,
            recoveryBoundary:prone?at+Math.ceil(recoveryMs/OXYGEN_CYCLE)*OXYGEN_CYCLE:null,maskFrom:undefined});
          break;
        }
        case 'proneCollect':set(state,'proneResting',at);break;
        case 'proneRecovery':
          player.rotation=state.stance.rotation;
          if(state.next==='breathing')set(state,'applyingMask',at,{floor:null,proneMode:false,
            next:'standingBreathing',until:at+OXYGEN_MASK});
          else set(state,state.next,at,{floor:null,proneMode:false});
          break;
        case 'lowering':
          if(state.next==='sittingTransition')startPlacement(state,state.placement,at);
          else set(state,state.next,at);
          break;
        case 'sittingTransition':
          if(!state.floorMode)set(state,'seatedBreathing',at,{alreadyRaised:true});
          else if(state.resume)set(state,'applyingMask',at,{next:'seatedBreathing',until:at+OXYGEN_MASK});
          else set(state,'seatedResting',at);
          break;
        case 'standingTransition':
          if(state.floorMode)player.rotation=state.stance.rotation;
          if(state.nextFloorPlacement){
            const placement=state.nextFloorPlacement;
            state.nextFloorPlacement=null;
            const valid=findFloorPlacement(player,{x:player.x,y:player.y,z:player.z,rotation:player.rotation},placement.resume,true);
            if(valid.placement){
              startPlacement(state,valid.placement,at);
              break;
            }
            state.floorError=valid.error;
          }
          set(state,state.next,at,{floor:null,seatId:null,floorMode:false,alreadyRaised:false});
          break;
        case 'storing':player.rotation=state.originHeading;reset(state);break;
      }
    }
    if(dirty)publish();
  }
  return {stateFor,snapshot,handle,sit,sitFloor,onLeave,tick,blockers,blocksWalk};
}
