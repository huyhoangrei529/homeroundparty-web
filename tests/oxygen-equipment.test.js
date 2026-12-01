import test from 'node:test';
import assert from 'node:assert/strict';
import {createOxygenEquipment} from '../oxygen-equipment.js';
import {OXYGEN_STORAGE,OXYGEN_RADIUS,OXYGEN_CYCLE,OXYGEN_PICKUP,OXYGEN_LOWER,OXYGEN_LIFT,OXYGEN_SET_DOWN,OXYGEN_STORE,OXYGEN_MASK,OXYGEN_PRONE_COLLECT,
  oxygenCanMove,oxygenSeatPlacement,oxygenSeatStance,t1SideRailBlocked,proneOxygenFloor} from '../public/js/oxygen.js';
import {indoorWallHalfWidth,SEAT_IDS,seatPosition,seatSittingPosition,seatApproachPosition,isIndoorStageBlocked,
  CINEMA_STAGE_FRONT_Z,CINEMA_STAGE_TOP,indoorWorldFloor,indoorPostureFrontLimit,t1StageWalkBlocked,t1StageRouteBlocked,findWalkPath} from '../public/js/shared.js';
import {POSTURE_DURATION,PRONE_RISE_MS,postureClear,postureTimeline} from '../public/js/character-postures.js';

function setup(options={}){
  let time=10000;
  const room={id:'t1',players:new Map(),seats:Object.fromEntries(SEAT_IDS.map(id=>[id,null]))},stateEvents=[];
  const player=(id,storage)=>{
    const p={id,...storage.approach,y:storage.y,rotation:.2};room.players.set(id,p);return p;
  };
  const fx=createOxygenEquipment({room,now:()=>time,send:state=>stateEvents.push(state),stopGesture(){},gestureBusy:()=>false,
    refreshSeats(){},commitSeat(p,id){Object.assign(p,seatSittingPosition(id,'t1'),{seated:true,seatId:id});},
    floorPose(p,pose){p.floorPose=pose;},floorAllowed:()=>true,floorBlocked:()=>false,
    leaveSeat(p,floor){room.seats[p.seatId]=null;Object.assign(p,oxygenSeatStance(floor),{seated:false,seatId:null});},
    ...options});
  return {fx,room,player,stateEvents,step(ms){time+=ms;fx.tick();}};
}

test('T1 gains exactly 3.6 units, retains the rails and offers a route to all twelve stage docks',()=>{
  assert.ok(Math.abs(indoorWallHalfWidth('t1')-indoorWallHalfWidth('rap1')-1.8)<1e-10);
  assert.equal(indoorWallHalfWidth('rap2'),indoorWallHalfWidth('rap1'));
  for(const seat of SEAT_IDS)assert.deepEqual(seatPosition(seat,'rap1'),seatPosition(seat,'t1'));
  assert.equal(isIndoorStageBlocked(13,-21,'t1'),true);
  assert.equal(isIndoorStageBlocked(16,-21,'t1'),false);
  assert.equal(isIndoorStageBlocked(16,-21,'rap1'),false);
  assert.equal(t1SideRailBlocked(12.90,0,.31),true);
  assert.equal(t1SideRailBlocked(15.90,0,.31),false);
  const edge=CINEMA_STAGE_FRONT_Z;
  for(const side of [-1,1]){
    const x=side*(indoorWallHalfWidth('rap1')+.84);
    assert.equal(t1StageWalkBlocked(x,edge),false);
    assert.equal(t1StageRouteBlocked(x,edge+1,x,edge-.32),false);
    assert.equal(t1StageRouteBlocked(side*12.8,edge+1,side*12.8,edge-.32),true);
    assert.equal(indoorWorldFloor(x,edge-.01,'t1',true),CINEMA_STAGE_TOP);
    assert.equal(indoorWorldFloor(x,edge+.01,'t1',true),0);
    assert.ok(Math.abs(indoorWorldFloor(x,edge,'t1')-CINEMA_STAGE_TOP/2)<1e-10);
  }
  assert.equal(t1StageRouteBlocked(-14.1,-20.1,14.1,-20.1),true);
  for(let index=0;index<6;index++){
    const a=OXYGEN_STORAGE[index],b=OXYGEN_STORAGE[index+6];
    assert.equal(a.x,-b.x);assert.equal(a.z,b.z);assert.equal(a.y,b.y);
    assert.ok(Math.abs(a.x)>indoorWallHalfWidth('rap1'));
    assert.ok(Math.abs(a.x)+.20<indoorWallHalfWidth('t1'));
    assert.ok(a.z<CINEMA_STAGE_FRONT_Z&&a.y===CINEMA_STAGE_TOP);
  }
  for(const storage of OXYGEN_STORAGE){
    const blocked=(x,z)=>t1StageWalkBlocked(x,z)||t1SideRailBlocked(x,z,.31)||
      OXYGEN_STORAGE.some(prop=>Math.hypot(x-prop.x,z-prop.z)<.44);
    const route=findWalkPath({x:0,z:-16},storage.approach,blocked,{minX:-16,maxX:16,minZ:-22,maxZ:12});
    assert.ok(route,storage.id);
    assert.ok(route.every(p=>!blocked(p.x,p.z)),storage.id);
    const proneBlocked=(x,z,r,skip)=>Math.abs(x)+r>indoorWallHalfWidth('t1')||z-r<indoorPostureFrontLimit('t1',x)||
      t1StageWalkBlocked(x,z,r)||t1SideRailBlocked(x,z,r)||
      OXYGEN_STORAGE.some(t=>t.id!==skip&&Math.hypot(x-t.x,z-t.z)<r+OXYGEN_RADIUS&&
        Math.abs(indoorWorldFloor(x,z,'t1',true)-t.y)<.40);
    const valid=Array.from({length:12},(_,i)=>storage.z+.44+i*.055).some(z=>{
      const x=storage.approach.x,rotation=Math.PI;
      return postureClear('prone',x,z,rotation,proneBlocked)&&
        proneOxygenFloor({x,z,rotation},storage,p=>proneBlocked(p.x,p.z,.19,storage.id));
    });
    assert.ok(valid,`Prone clearance at ${storage.id}`);
  }
});

test('a prone cylinder remains reserved across pause, delayed recovery and standing breathing',()=>{
  let clear=true;
  const {fx,player,step}=setup({proneRecoveryMs:900,floorAllowed:()=>clear});
  const storage=OXYGEN_STORAGE[2],a=player('prone',storage),b=player('other',storage);
  Object.assign(a,{z:storage.z+.49,rotation:Math.PI,posture:postureTimeline(null,'prone',0)});
  assert.ok(proneOxygenFloor(a,storage));
  assert.ok(fx.handle(a,{action:'pickup',id:storage.id}).ok);
  assert.equal(fx.handle(b,{action:'pickup',id:storage.id}).error,'OXYGEN_BUSY');
  b.x=0;
  step(OXYGEN_PRONE_COLLECT);
  assert.equal(fx.stateFor(a).phase,'proneResting');
  assert.equal(fx.stateFor(a).recoveryAt,undefined);
  assert.ok(!oxygenCanMove(fx.stateFor(a)));
  assert.ok(fx.handle(a,{action:'breathe'}).ok);
  step(OXYGEN_MASK);
  assert.equal(fx.stateFor(a).phase,'proneBreathing');
  assert.equal(fx.stateFor(a).recoveryAt-fx.stateFor(a).startedAt,900);
  assert.ok(fx.handle(a,{action:'pause'}).ok);
  step(OXYGEN_CYCLE);step(OXYGEN_LOWER);step(OXYGEN_CYCLE);
  assert.equal(fx.stateFor(a).phase,'proneResting');
  assert.ok(fx.handle(a,{action:'breathe'}).ok);
  step(OXYGEN_MASK);clear=false;step(OXYGEN_CYCLE);
  assert.equal(fx.stateFor(a).phase,'proneBreathing');
  clear=true;step(OXYGEN_CYCLE);step(OXYGEN_LOWER);
  assert.equal(a.floorPose,'standing');
  step(PRONE_RISE_MS+OXYGEN_LIFT-OXYGEN_LOWER);
  assert.equal(fx.stateFor(a).phase,'applyingMask');
  step(OXYGEN_MASK);
  assert.equal(fx.stateFor(a).phase,'standingBreathing');
  assert.equal(fx.stateFor(a).id,storage.id);
  assert.equal(fx.stateFor(a).floor,null);
});

test('manual standing and returning from prone cancel the timer while retaining the reservation',()=>{
  for(const action of ['stand','return']){
    const {fx,player,step}=setup(),storage=OXYGEN_STORAGE[2],a=player(action,storage);
    Object.assign(a,{z:storage.z+.49,rotation:Math.PI,posture:postureTimeline(null,'prone',0)});
    assert.ok(fx.handle(a,{action:'pickup',id:storage.id}).ok);
    step(OXYGEN_PRONE_COLLECT);
    assert.ok(fx.handle(a,{action:'breathe'}).ok);
    step(OXYGEN_MASK);
    assert.ok(fx.handle(a,{action}).ok);
    assert.equal(fx.stateFor(a).recoveryAt,null);
    step(OXYGEN_CYCLE);step(OXYGEN_LOWER);
    assert.equal(a.floorPose,'standing');
    step(PRONE_RISE_MS+OXYGEN_LIFT-OXYGEN_LOWER);
    if(action==='return'){
      assert.equal(fx.stateFor(a).phase,'returning');
      Object.assign(a,storage.approach,{y:storage.y});
      assert.ok(fx.handle(a,{action:'store'}).ok);
      step(OXYGEN_STORE);
      assert.equal(fx.snapshot().cylinders.find(c=>c.id===storage.id).phase,'available');
    }else{
      step(OXYGEN_MASK);
      assert.equal(fx.stateFor(a).phase,'standingBreathing');
      assert.equal(fx.stateFor(a).id,storage.id);
    }
  }
});

test('floor oxygen places the cylinder before sitting, resumes breathing and picks it back up without using a chair',()=>{
  const {fx,room,player,step}=setup(),storage=OXYGEN_STORAGE[0],a=player('floor',storage);
  assert.ok(fx.handle(a,{action:'pickup',id:storage.id}).ok);
  step(100);step(OXYGEN_PICKUP);
  Object.assign(a,{x:0,y:0,z:CINEMA_STAGE_FRONT_Z+3,rotation:0});
  assert.ok(fx.handle(a,{action:'breathe'}).ok);step(OXYGEN_MASK);
  assert.ok(fx.sitFloor(a).ok);
  assert.equal(fx.stateFor(a).phase,'standingBreathing');
  step(OXYGEN_CYCLE);step(OXYGEN_LOWER);
  assert.equal(fx.stateFor(a).phase,'sittingTransition');
  step(OXYGEN_SET_DOWN-1);assert.equal(a.floorPose,undefined);
  step(1);assert.equal(a.floorPose,'floor');
  const floor=fx.stateFor(a).floor;
  step(POSTURE_DURATION.floor);assert.equal(fx.stateFor(a).phase,'applyingMask');
  assert.ok(fx.blockers().some(p=>p.owner===a.id&&p.x===floor.x));
  step(OXYGEN_MASK);assert.equal(fx.stateFor(a).phase,'seatedBreathing');
  assert.ok(fx.handle(a,{action:'pause'}).ok);step(OXYGEN_CYCLE);step(OXYGEN_LOWER);
  assert.equal(fx.stateFor(a).phase,'seatedResting');assert.equal(a.floorPose,'floor');
  assert.ok(fx.handle(a,{action:'return'}).ok);step(OXYGEN_LOWER);
  assert.equal(a.floorPose,'standing');assert.equal(fx.stateFor(a).floor,floor);
  step(OXYGEN_LIFT+POSTURE_DURATION.standing-OXYGEN_LOWER);
  assert.equal(fx.stateFor(a).phase,'returning');
  assert.ok(Object.values(room.seats).every(id=>id===null));
  Object.assign(a,storage.approach,{y:storage.y});
  assert.ok(fx.handle(a,{action:'store'}).ok);step(OXYGEN_STORE);
  assert.equal(fx.stateFor(a),undefined);
});

test('a player breathing on a chair stands and places the same cylinder beside the floor pose',()=>{
  const {fx,room,player,step}=setup(),a=player('floor-from-chair',OXYGEN_STORAGE[0]);
  assert.ok(fx.handle(a,{action:'pickup',id:'L01'}).ok);
  step(100);step(OXYGEN_PICKUP);
  Object.assign(a,seatApproachPosition('A2','t1'));
  assert.ok(fx.sit(a,'A2').ok);step(OXYGEN_SET_DOWN);step(OXYGEN_MASK);
  assert.equal(room.seats.A2,a.id);
  assert.ok(fx.sitFloor(a).ok);step(OXYGEN_CYCLE);step(OXYGEN_LOWER);
  assert.ok(!a.seated);assert.equal(room.seats.A2,null);
  step(OXYGEN_LIFT-OXYGEN_LOWER);
  assert.equal(fx.stateFor(a).phase,'sittingTransition');
  step(OXYGEN_SET_DOWN);assert.equal(a.floorPose,'floor');
  step(POSTURE_DURATION.floor);step(OXYGEN_MASK);
  assert.equal(fx.stateFor(a).phase,'seatedBreathing');
  assert.equal(fx.stateFor(a).id,'L01');
  assert.equal(room.seats.A2,null);
});

test('all twelve cylinders reserve atomically, keep looping and return to their own docks',()=>{
  const {fx,player,step}=setup();
  for(const storage of OXYGEN_STORAGE){
    const a=player('a',storage),b=player('b',storage);
    assert.ok(fx.blocksWalk(a,storage));
    assert.ok(fx.handle(a,{action:'pickup',id:storage.id}).ok);
    assert.equal(fx.handle(b,{action:'pickup',id:storage.id}).error,'OXYGEN_BUSY');
    assert.equal(fx.handle(a,{action:'pickup',id:storage.id}).error,'OXYGEN_BUSY');
    step(100);assert.equal(fx.stateFor(a).phase,'pickingUp');step(OXYGEN_PICKUP);
    assert.equal(fx.stateFor(a).phase,'carrying');
    assert.ok(fx.handle(a,{action:'breathe'}).ok);assert.equal(fx.stateFor(a).phase,'applyingMask');step(OXYGEN_MASK);
    assert.equal(fx.stateFor(a).phase,'standingBreathing');
    assert.equal(oxygenCanMove(fx.stateFor(a)),false);
    step(OXYGEN_CYCLE*8+300);assert.equal(fx.stateFor(a).phase,'standingBreathing');
    assert.ok(fx.handle(a,{action:'return'}).ok);
    assert.equal(fx.stateFor(a).phase,'standingBreathing');
    step(OXYGEN_CYCLE);assert.equal(fx.stateFor(a).phase,'lowering');
    step(OXYGEN_LOWER);assert.equal(fx.stateFor(a).phase,'returning');
    const previous={x:a.x,z:a.z};a.x=0;
    assert.equal(fx.handle(a,{action:'store'}).error,'TOO_FAR');Object.assign(a,previous);
    assert.ok(fx.handle(a,{action:'store'}).ok);step(OXYGEN_STORE-1);
    assert.equal(fx.handle(b,{action:'pickup',id:storage.id}).error,'OXYGEN_BUSY');
    step(1);assert.equal(fx.stateFor(a),undefined);
    assert.deepEqual(fx.snapshot().cylinders.find(c=>c.id===storage.id),{id:storage.id,storage,phase:'available'});
  }
});

test('two players can carry independently, sit with clearance, pause seated, stand and release on leave',()=>{
  const {fx,room,player,step}=setup(),a=player('a',OXYGEN_STORAGE[0]),b=player('b',OXYGEN_STORAGE[6]);
  assert.ok(fx.handle(a,{action:'pickup',id:'L01'}).ok);assert.ok(fx.handle(b,{action:'pickup',id:'R01'}).ok);
  step(100);step(OXYGEN_PICKUP);
  assert.ok(oxygenCanMove(fx.stateFor(a)));
  const front=oxygenSeatPlacement('A5',()=>false);
  assert.equal(front.location,'front');assert.equal(front.x,seatPosition('A5','t1').x);
  assert.equal(oxygenSeatPlacement('A2',()=>false).location,'side');
  assert.equal(oxygenSeatPlacement('A2',p=>p.location==='side').location,'front');
  assert.equal(oxygenSeatPlacement('A5',()=>true),null);
  Object.assign(a,seatApproachPosition('A2','t1'));
  assert.ok(fx.sit(a,'A2').ok);step(OXYGEN_SET_DOWN-1);assert.ok(!a.seated);step(1);assert.equal(a.seated,true);
  step(OXYGEN_MASK);assert.equal(fx.stateFor(a).phase,'seatedBreathing');step(OXYGEN_CYCLE*6);
  assert.equal(fx.stateFor(a).phase,'seatedBreathing');
  const floor=fx.stateFor(a).floor;
  assert.ok(fx.blockers().some(p=>p.owner===a.id&&p.x===floor.x&&p.y===floor.y));
  assert.ok(fx.handle(a,{action:'pause'}).ok);step(OXYGEN_CYCLE);step(OXYGEN_LOWER);
  assert.equal(fx.stateFor(a).phase,'seatedResting');assert.ok(a.seated);
  assert.ok(fx.handle(a,{action:'breathe'}).ok);step(OXYGEN_MASK);assert.ok(fx.handle(a,{action:'stand'}).ok);
  step(OXYGEN_CYCLE);step(OXYGEN_LIFT);assert.equal(a.seated,false);assert.equal(fx.stateFor(a).floor,null);
  assert.equal(fx.stateFor(a).phase,'carrying');
  Object.assign(b,seatApproachPosition('B12','t1'));
  assert.ok(fx.sit(b,'B12').ok);fx.onLeave(b);assert.equal(room.seats.B12,null);
  assert.equal(fx.snapshot().cylinders.find(c=>c.id==='R01').phase,'available');
  assert.equal(fx.stateFor(a).id,'L01');
});
