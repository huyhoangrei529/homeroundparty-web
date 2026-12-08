import test from 'node:test';
import assert from 'node:assert/strict';
import {MEDITATION_CUSHIONS,MEDITATION_CELL,MEDITATION_ROW_PITCH,MEDITATION_SQUARE,MEDITATION_PAD_RADIUS,
  MEDITATION_ALTAR,MEDITATION_TIERS,MEDITATION_ROOM,MEDITATION_STEP_X,MEDITATION_FLOOR,MEDITATION_SHOE_LINE,
  inMeditation,inMeditationLanding,meditationBlocked,meditationOccupantBlocked,meditationFootwearPlacement,
  meditationGround,meditationFootwearBusy,MEDITATION_FOOTWEAR_MS,MEDITATION_COLUMNS,MEDITATION_FISH,
  MEDITATION_CARPET,MEDITATION_COLUMN_LINE,MEDITATION_ENTRY,MEDITATION_WINDOWS,MEDITATION_BEAM_ROWS,
  MEDITATION_SECONDARY_ALTAR,MEDITATION_ALTAR_FACING,meditationAudioInside,
  meditationShoeCrossing,meditationWheelchairBlocked} from '../public/js/meditation-layout.js';
import {MEDITATION_DURATION,createMeditationSession,sampleMeditation,
  exitMeditationSession,updateMeditationSession,meditationPhase,woodenFishPose,FISH_IMPACT,FISH_BEAT,
  findProstrationCushion} from '../public/js/meditation-session.js';
import {T1_CINEMA_MAX_PLAYERS} from '../public/js/t1-cinema.js';

test('the hall has four evenly spaced sections and a reachable approach for every square',()=>{
  assert.equal(MEDITATION_CUSHIONS.length,144);
  assert.equal(new Set(MEDITATION_CUSHIONS.map(pad=>pad.id)).size,144);
  for(let section=0;section<4;section++)assert.equal(MEDITATION_CUSHIONS.filter(pad=>pad.section===section).length,36);
  for(let row=0;row<9;row++){
    const pads=MEDITATION_CUSHIONS.filter(pad=>pad.row===row);
    assert.equal(pads.length,16);
    for(let i=0;i<pads.length;i++){
      const pad=pads[i];
      assert.equal(meditationBlocked(pad.x,pad.z,.31),false);
      assert.equal(meditationOccupantBlocked(pad.x,pad.z,.31,{}),false);
      assert.equal(meditationOccupantBlocked(pad.x,pad.z,.31,{[pad.id]:'owner'},'visitor'),true);
      assert.equal(meditationOccupantBlocked(pad.x,pad.z,.31,{[pad.id]:'owner'},'owner'),false);
      if(i%4!==0)assert.ok(Math.abs(pad.z-pads[i-1].z-MEDITATION_CELL)<1e-6);
      if(row>0)assert.ok(Math.abs(pad.x-MEDITATION_CUSHIONS[(row-1)*16+i].x-MEDITATION_ROW_PITCH)<1e-6);
      assert.equal(pad.rotation,MEDITATION_ALTAR_FACING);
      for(const heading of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
        const from={x:pad.x+Math.sin(heading)*1.07,z:pad.z+Math.cos(heading)*1.07,rotation:heading};
        const session=createMeditationSession(pad,from,1000);
        assert.ok(session.points.every(p=>inMeditation(p.x,p.z)&&!meditationBlocked(p.x,p.z,.31)),pad.id);
      }
    }
  }
});

test('stair entry is directional and the door protects the hall from wheelchairs',()=>{
  const z=MEDITATION_ENTRY.z,x=MEDITATION_SHOE_LINE;
  assert.equal(meditationShoeCrossing({x:x+.05,z},{x,z}),true);
  assert.equal(meditationShoeCrossing({x,z},{x,z:z+.20}),false);
  assert.equal(meditationShoeCrossing({x,z},{x:x+.05,z}),false);
  assert.equal(meditationShoeCrossing({x:x+.05,z},{x,z:z+.20}),true);
  assert.equal(meditationWheelchairBlocked(MEDITATION_ENTRY.x+.20,z,.48),true);
  assert.equal(meditationWheelchairBlocked(MEDITATION_ENTRY.x+.80,z,.48),false);
  assert.equal(T1_CINEMA_MAX_PLAYERS,120);
});

test('R chooses an available reachable ordinary cushion and Q and E preserve the kneeling session',()=>{
  const origin={x:-27,z:MEDITATION_ENTRY.z,rotation:.63};
  const blocked=(x,z)=>meditationBlocked(x,z,.31);
  const first=findProstrationCushion(origin,{},blocked);
  assert.ok(first&&first.pad.kind!=='fish');
  const next=findProstrationCushion(origin,{[first.pad.id]:'reserved'},blocked);
  assert.ok(next&&next.pad.id!==first.pad.id);
  assert.equal(findProstrationCushion(origin,Object.fromEntries(MEDITATION_CUSHIONS.map(p=>[p.id,'occupied'])),blocked),null);
  const session=createMeditationSession(first.pad,origin,1000,first.route),{activeAt}=session.action;
  assert.equal(sampleMeditation(session,1000).x,origin.x);
  assert.equal(sampleMeditation(session,session.enterAt).rotation,MEDITATION_ALTAR_FACING);
  assert.equal(meditationPhase(session,session.seatedAt),'prepare');
  assert.equal(meditationPhase(session,activeAt+90_000),'prostrate');
  const stop=updateMeditationSession(session,'stop',activeAt+1830);
  assert.equal(updateMeditationSession(stop,'stand',stop.action.stopAt+300),null);
  const kneeling=sampleMeditation(stop,stop.action.returnAt);
  assert.deepEqual([kneeling.phase,kneeling.entry,kneeling.prostration.hands,kneeling.prostration.bow],['idle',1,0,0]);
  const resumed=updateMeditationSession(stop,'start',stop.action.returnAt);
  assert.equal(resumed.enterAt,session.enterAt);
  assert.equal(resumed.id,session.id);
  const exit=updateMeditationSession(stop,'stand',stop.action.returnAt);
  assert.equal(meditationPhase(exit,exit.exit.end-1),'exit');
  assert.equal(meditationPhase(exit,exit.exit.end),'standing');
});

test('the rooms switch audio using the avatar position and a tolerance entirely inside the hall',()=>{
  const {x,z}=MEDITATION_ENTRY;
  assert.equal(meditationAudioInside({x:x+.001,z},true),false);
  assert.equal(meditationAudioInside({x:x-.04,z}),false);
  assert.equal(meditationAudioInside({x:x-.04,z},true),true);
  assert.equal(meditationAudioInside({x:x-.2,z}),true);
  assert.equal(meditationAudioInside({x:x-.2,z:z+2},true),false);
  assert.equal(meditationAudioInside(null,true),false);
});

test('carpet, windows and secondary altars leave consistent, mirrored clearances',()=>{
  assert.ok(MEDITATION_SQUARE>2*MEDITATION_PAD_RADIUS);
  const center=MEDITATION_ALTAR.z;
  for(let i=0;i<16;i++){
    assert.ok(Math.abs(MEDITATION_CUSHIONS[i].z+MEDITATION_CUSHIONS[15-i].z-2*center)<1e-6);
  }
  assert.ok(MEDITATION_CUSHIONS[8].z-center-(MEDITATION_CARPET.width+MEDITATION_SQUARE)/2>=.35);
  assert.ok(MEDITATION_WINDOWS.every((x,i)=>x-1.82>MEDITATION_BEAM_ROWS[i]+.50&&
    x+1.82<MEDITATION_BEAM_ROWS[i+1]-.50));
  const {offset,tiers:[lower,upper]}=MEDITATION_SECONDARY_ALTAR;
  assert.ok(offset-lower.width/2>MEDITATION_ALTAR.halfZ+1);
  assert.ok(center+offset+lower.width/2<MEDITATION_ROOM.maxZ-1);
  assert.ok(upper.top>lower.top&&upper.width<lower.width&&upper.depth<lower.depth);
  for(const side of [-1,1]){
    const z=center+side*offset;
    assert.ok(meditationBlocked(lower.x,z,.31));
    assert.ok(!meditationBlocked(lower.x+lower.depth/2+.5,z,.31));
  }
});

test('the landing, finished ceiling, altar and walking surfaces use one shared elevation',()=>{
  const z=MEDITATION_ALTAR.z;
  assert.equal(MEDITATION_ROOM.height-MEDITATION_FLOOR,12);
  assert.equal(meditationGround(MEDITATION_STEP_X+.01,z,true),0);
  assert.equal(meditationGround(MEDITATION_STEP_X-.01,z,true),MEDITATION_FLOOR);
  assert.ok(meditationGround(MEDITATION_STEP_X,z)>0&&meditationGround(MEDITATION_STEP_X,z)<MEDITATION_FLOOR);
  for(const pad of MEDITATION_CUSHIONS){
    assert.equal(meditationGround(pad.x,pad.z),MEDITATION_FLOOR);
    assert.ok(meditationGround(pad.x,pad.z,true)>MEDITATION_FLOOR);
  }
  assert.ok(MEDITATION_TIERS.every(({x,depth},i)=>x-depth/2>MEDITATION_ROOM.minX+.50&&
    (i===0||depth<MEDITATION_TIERS[i-1].depth)));
  assert.ok(sampleMeditation(createMeditationSession(MEDITATION_CUSHIONS[0],{x:-44,z},1000),1000).y===MEDITATION_FLOOR);
});

test('footwear pairs remain on the lower floor and the removal clock is finite',()=>{
  for(const z of [MEDITATION_ROOM.minZ+.31,MEDITATION_ALTAR.z,MEDITATION_ROOM.maxZ-.31]){
    const shoes=meditationFootwearPlacement(MEDITATION_SHOE_LINE,z,-Math.PI/2);
    assert.ok(shoes.every(p=>inMeditationLanding(p.x,p.z)&&meditationGround(p.x,p.z,true)===0));
    assert.ok(Math.abs(Math.hypot(shoes[0].x-shoes[1].x,shoes[0].z-shoes[1].z)-.34)<1e-8);
    assert.ok(shoes.every(p=>p.rotation===-Math.PI/2));
  }
  const state={at:500,bare:false};
  assert.equal(meditationFootwearBusy(state,500+MEDITATION_FOOTWEAR_MS-1),true);
  assert.equal(meditationFootwearBusy(state,500+MEDITATION_FOOTWEAR_MS),false);
});

test('sitting stays idle until explicitly started and each meditation lasts thirty seconds',()=>{
  const pad=MEDITATION_CUSHIONS[138],start=10_000;
  const player={x:pad.x+1.12,z:pad.z,rotation:0};
  const session=createMeditationSession(pad,player,start);
  const startPose=sampleMeditation(session,start);
  assert.deepEqual([startPose.x,startPose.z,startPose.phase],[player.x,player.z,'approach']);
  const entering=sampleMeditation(session,session.seatedAt-1);
  assert.equal(entering.phase,'enter');assert.equal(entering.remaining,0);
  const resting=sampleMeditation(session,session.seatedAt+60000);
  assert.deepEqual([resting.phase,resting.eyeClose,resting.gesture,resting.remaining],['idle',0,0,0]);
  assert.equal(updateMeditationSession(session,'start',session.seatedAt-1),null);
  const started=updateMeditationSession(session,'start',session.seatedAt+1);
  const {activeAt,endAt}=started.action;
  assert.equal(sampleMeditation(started,activeAt-1).phase,'prepare');
  const active=sampleMeditation(started,activeAt);
  assert.deepEqual([active.x,active.z,active.rotation],[pad.x,pad.z,pad.rotation]);
  assert.equal(active.phase,'active');assert.equal(active.remaining,1);
  assert.equal(endAt-activeAt,MEDITATION_DURATION);
  assert.equal(sampleMeditation(started,activeAt+15_000).remaining,.5);
  assert.equal(sampleMeditation(started,endAt).phase,'complete');
  const idle=sampleMeditation(started,endAt+40_000);
  assert.deepEqual([idle.x,idle.z,idle.entry,idle.focus,idle.remaining,idle.phase],[pad.x,pad.z,1,0,0,'idle']);
});

test('a separate Q stops the activity before a later Q can release the cushion',()=>{
  const pad=MEDITATION_CUSHIONS[10],s=createMeditationSession(pad,{x:pad.x+1,z:pad.z},1000);
  const started=updateMeditationSession(s,'start',s.seatedAt+1),time=started.action.activeAt+20;
  assert.equal(updateMeditationSession(started,'stand',time),null);
  const stopped=updateMeditationSession(started,'stop',time);
  assert.equal(stopped.revision,2);
  assert.equal(sampleMeditation(stopped,time).remaining,0);
  assert.equal(sampleMeditation(stopped,time).entry,1);
  assert.equal(updateMeditationSession(stopped,'stand',stopped.action.returnAt-1),null);
  const next=updateMeditationSession(stopped,'start',stopped.action.returnAt);
  assert.equal(next.action.endAt-next.action.activeAt,30000);
  const stand=updateMeditationSession(stopped,'stand',stopped.action.returnAt);
  assert.equal(meditationPhase(stand,stand.exit.end),'standing');
});

test('the wooden fish has an independent seat, repeated impacts and a seated return',()=>{
  const pad=MEDITATION_FISH,s=createMeditationSession(pad,{x:pad.x+1,z:pad.z},1000);
  assert.equal(MEDITATION_CUSHIONS.some(p=>p.id===pad.id),false);
  assert.equal(MEDITATION_CARPET.width,3);
  assert.ok(MEDITATION_CARPET.start>pad.x+pad.matLength/2);
  assert.equal(MEDITATION_COLUMNS.filter(p=>p.structural).length,6);
  assert.ok(MEDITATION_COLUMNS.filter(p=>p.structural).every(p=>Math.abs(Math.abs(p.z-pad.z)-MEDITATION_COLUMN_LINE)<1e-8));
  assert.ok(s.points.every(p=>!meditationBlocked(p.x,p.z,.31)));
  const playing=updateMeditationSession(s,'start',s.seatedAt+1),{action}=playing;
  assert.equal(woodenFishPose(action,action.start+500).held,false);
  assert.equal(woodenFishPose(action,action.activeAt+FISH_IMPACT+FISH_BEAT*22).hit,1);
  assert.equal(sampleMeditation(playing,action.activeAt+100000).phase,'strike');
  assert.equal(sampleMeditation(playing,action.activeAt+100000).remaining,0);
  const returning=updateMeditationSession(playing,'stop',action.activeAt+FISH_IMPACT);
  assert.equal(meditationPhase(returning,returning.action.returnAt-1),'return');
  assert.equal(meditationPhase(returning,returning.action.returnAt),'idle');
  const pickupCancel=updateMeditationSession(playing,'stop',action.start+490);
  assert.equal(woodenFishPose(pickupCancel.action,action.start+540).held,false);
});

test('cancelling during the descent resumes from the current pose and exits before release',()=>{
  const pad=MEDITATION_CUSHIONS[80];
  const session=createMeditationSession(pad,{x:pad.x+1.12,z:pad.z,rotation:0},1000);
  const now=session.enterAt+1100,pose=sampleMeditation(session,now),exit=exitMeditationSession(session,now);
  const continuing=sampleMeditation(exit,now);
  assert.deepEqual([continuing.x,continuing.z,continuing.entry],[pose.x,pose.z,pose.entry]);
  assert.equal(continuing.remaining,0);assert.equal(continuing.phase,'exit');
  const standing=sampleMeditation(exit,exit.exit.end);
  assert.equal(standing.phase,'standing');assert.equal(standing.entry,0);
  assert.ok(!meditationBlocked(standing.x,standing.z,.31));
});
