import test from 'node:test';
import assert from 'node:assert/strict';
import {cinemaFloorHeight,indoorWallHalfWidth} from '../public/js/shared.js';
import {MEDITATION_ENTRY,MEDITATION_ROOM,MEDITATION_CUSHIONS,nearestMeditationCushion,inMeditation} from '../public/js/meditation-layout.js';
import {T1_DOORS,T1_WALL_BAYS,T1_INNER_WALL,T1_OUTER_WALL,T1_DOOR_DURATION,T1_DOOR_OPEN_ANGLE,
  initialT1DoorStates,t1DoorPose,t1DoorInRange,t1DoorWallBlocked,t1DoorLeafBlocked,t1DoorSweepBlocked,
  t1DoorsBlock,T1_DOOR_ACTION,t1DoorActor,t1DoorInteraction,MEDITATION_DOOR_CLOSE_DELAY,t1DoorwayOverlaps} from '../public/js/t1-doors.js';

test('both T1 doors fit the flat third bay and have mirrored 2.3 by 3.5 leaves',()=>{
  const [left,right]=T1_DOORS;
  assert.equal(left.hingeX,-right.hingeX);
  assert.equal(left.z,right.z);
  assert.equal(T1_INNER_WALL,indoorWallHalfWidth('t1'));
  for(const door of [left,right]){
    assert.equal(door.bay,2);
    assert.equal(door.width,2.3);
    assert.equal(door.height,3.5);
    assert.equal(door.z,T1_WALL_BAYS.minZ+2.5*(T1_WALL_BAYS.maxZ-T1_WALL_BAYS.minZ)/T1_WALL_BAYS.count);
    assert.equal(cinemaFloorHeight(door.minZ,'t1',true),door.floor);
    assert.equal(cinemaFloorHeight(door.maxZ,'t1',true),door.floor);
    assert.ok(t1DoorInRange(door,{x:door.side*(T1_INNER_WALL-1),z:door.z,y:door.floor}));
    assert.ok(!t1DoorInRange(door,{x:door.side*(T1_INNER_WALL-2),z:door.z,y:door.floor}));
  }
});

test('the meditation door waits a minute and can resume automatic closing from a partial angle',()=>{
  assert.equal(MEDITATION_DOOR_CLOSE_DELAY,60_000);
  const door=T1_DOORS[0],start=12_000,from=.9;
  const state={phase:'closing',startedAt:start,from,automatic:true};
  assert.equal(t1DoorPose(state,start).angle,from);
  assert.equal(t1DoorPose(state,start+T1_DOOR_DURATION/2).angle,from/2);
  assert.equal(t1DoorPose(state,start+T1_DOOR_DURATION).phase,'closed');
  assert.equal(t1DoorwayOverlaps(door,door.hingeX+.4,door.z,.31),true);
  assert.equal(t1DoorwayOverlaps(door,door.hingeX-.6,door.z,.31),false);
});

test('a timestamp samples both the animation phase and angle, including late joins',()=>{
  const start=5000,mid=start+T1_DOOR_DURATION/2,end=start+T1_DOOR_DURATION;
  const opening={phase:'opening',startedAt:start},closing={phase:'closing',startedAt:start};
  assert.deepEqual(t1DoorPose(opening,mid),{phase:'opening',angle:T1_DOOR_OPEN_ANGLE/2,startedAt:start});
  assert.deepEqual(t1DoorPose(closing,mid),{phase:'closing',angle:T1_DOOR_OPEN_ANGLE/2,startedAt:start});
  assert.equal(t1DoorPose(opening,end).phase,'open');
  assert.equal(t1DoorPose(closing,end).phase,'closed');
  assert.equal(t1DoorPose(opening,start-10).angle,0);
});

test('a solid leaf frees the threshold as it rotates, and the closing sweep excludes new occupants',()=>{
  for(const door of T1_DOORS){
    const x=door.side*(T1_OUTER_WALL-.33),z=door.z,radius=.31;
    assert.equal(t1DoorWallBlocked(x,z,radius),false);
    assert.equal(t1DoorWallBlocked(door.side*T1_OUTER_WALL,z,radius),false);
    assert.equal(t1DoorWallBlocked(x,door.maxZ,radius),true);
    assert.equal(t1DoorLeafBlocked(door,0,x,z,radius),true);
    assert.equal(t1DoorLeafBlocked(door,T1_DOOR_OPEN_ANGLE,x,z,radius),false);
    assert.equal(t1DoorSweepBlocked(door,T1_DOOR_OPEN_ANGLE,0,x,z,radius),true);
    assert.equal(t1DoorSweepBlocked(door,T1_DOOR_OPEN_ANGLE,0,x-door.side,z,radius),false);
    const states=initialT1DoorStates();
    assert.equal(t1DoorsBlock(states,1000,x,z,radius),true);
    states[door.id]={phase:'opening',startedAt:1000};
    assert.equal(t1DoorsBlock(states,1000+T1_DOOR_DURATION/2,x,z,radius),false);
    assert.equal(t1DoorsBlock(states,1000+T1_DOOR_DURATION,-x,z,radius),true);
    states[door.id]={phase:'closing',startedAt:2000};
    assert.equal(t1DoorsBlock(states,2000,x,z,radius),true);
  }
});

test('both doors stage the latch and mirror collision-free push and pull paths on each side',()=>{
  const time=10000;
  for(const door of T1_DOORS)for(const side of ['cinema','icu'])for(const action of ['open','close']){
    const opening=action==='open',angle=opening?0:T1_DOOR_OPEN_ANGLE;
    const point={id:'actor',x:door.side*(side==='cinema'?14.45:opening?16.35:18.55),z:door.z,y:door.floor,rotation:0};
    const state=t1DoorInteraction(door,point,{angle},action,time);
    assert.equal(state.side,side);
    assert.equal(state.variant,(side==='cinema')===opening?'push':'pull');
    assert.equal(t1DoorInRange(door,point,point.y,{angle}),true);
    assert.equal(t1DoorPose(state,time+T1_DOOR_ACTION.contact).contact,true);
    assert.equal(t1DoorPose(state,time+T1_DOOR_ACTION.latch-5).angle,angle);
    assert.notEqual(t1DoorPose(state,time+T1_DOOR_ACTION.latch+850).angle,angle);
    const end=T1_DOOR_ACTION.latch+T1_DOOR_ACTION.rotate+T1_DOOR_ACTION.release;
    assert.equal(t1DoorPose(state,time+end).phase,opening?'open':'closed');
    for(let elapsed=0;elapsed<=end;elapsed+=35){
      const pose=t1DoorPose(state,time+elapsed),actor=t1DoorActor(door,state,time+elapsed);
      assert.equal(actor.handIndex,(side==='icu')===(door.side===1)?0:1);
      assert.equal(t1DoorLeafBlocked(door,pose.angle,actor.x,actor.z,.31),false);
      assert.equal(t1DoorWallBlocked(actor.x,actor.z,.31),false);
      if(pose.contact)assert.ok(Math.hypot(actor.x-actor.hand.x,actor.z-actor.hand.z)<.74);
    }
  }
});

test('the meditation aisle stays connected to the left doorway and protects walls',()=>{
  const {x,z}=MEDITATION_ENTRY;
  for(let step=0;step<30;step++)assert.equal(t1DoorWallBlocked(x-step*.25,z,.31),false);
  assert.equal(t1DoorWallBlocked(x-1,z+1.6,.31),true);
  assert.equal(t1DoorWallBlocked(MEDITATION_ROOM.minX-.4,z,.31),true);
  const cushion=MEDITATION_CUSHIONS[9],approach={x:cushion.x+1,z:cushion.z};
  assert.equal(t1DoorWallBlocked(cushion.x,cushion.z,.31),false);
  assert.equal(t1DoorWallBlocked(approach.x,approach.z,.31),false);
  assert.equal(inMeditation(approach.x,approach.z),true);
  assert.equal(nearestMeditationCushion(approach,{}).id,cushion.id);
  assert.equal(nearestMeditationCushion(approach,{[cushion.id]:'a'}),null);
});
