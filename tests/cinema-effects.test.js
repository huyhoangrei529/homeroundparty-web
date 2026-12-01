import test from 'node:test';
import assert from 'node:assert/strict';
import {createCinemaEffects,confettiContact} from '../cinema-effects.js';
import {CINEMA_EFFECTS,BURSTS,PAPER_PER_BURST,burstTime,generateConfetti,effectsLayout,
  robotRampDeployed,spotlightTarget,cinemaLightingLevels,airbornePaper,
  cinemaTickerOffset,CINEMA_TICKER_SPEED,interpolateRobotPose} from '../public/js/cinema-effects.js';

const owner={accountId:'owner'},approved={accountId:'approved'},host={accountId:'host'},viewer={accountId:'viewer'};

test('cinema lighting groups follow the same rules during manual and confetti blackouts',()=>{
  const fixed={stage:1,frontStage:1,wallBase:1,outdoorLanterns:1,outdoorBar:1,spotlight:0};
  const normal={...fixed,general:1,stairGuides:1,stepEdges:0,stageFill:0,outdoorStrings:1,outdoorEnvironment:1};
  const dark={...fixed,general:0,stairGuides:.55,stepEdges:1,stageFill:1,outdoorStrings:0,outdoorEnvironment:.32};
  assert.deepEqual(cinemaLightingLevels(true,false,false),normal);
  assert.deepEqual(cinemaLightingLevels(false,false,false),dark);
  assert.deepEqual(cinemaLightingLevels(false,true,false),{...dark,spotlight:1});
  assert.deepEqual(cinemaLightingLevels(true,true,true),dark);
  assert.deepEqual(cinemaLightingLevels(false,true,true),dark);
  assert.deepEqual(cinemaLightingLevels(true,true,false),{...normal,spotlight:1});
});

test('intake and rotating brush reach only nearby, unobstructed paper on the same floor',()=>{
  const pose={x:0,y:0,z:0,rotation:0};
  const paper=(x,y,z)=>{const landing={x,y,z};return {width:.05,landing,parts:[landing]};};
  const open=()=>true;
  assert.equal(confettiContact(paper(.12,.009,0),pose,open),true);
  assert.equal(confettiContact(paper(.17,.009,.259),pose,open),false);
  assert.equal(confettiContact(paper(.218,.009,.221),pose,open),true);
  assert.equal(confettiContact(paper(.218,.009,.221),{...pose,rotation:Math.PI},open),false);
  assert.equal(confettiContact(paper(.12,.329,0),pose,open),false);
  assert.equal(confettiContact(paper(.12,.009,0),pose,()=>false),false);
});

test('indoor stage targeting reaches behind the old minimum and ticker phase uses the server clock',()=>{
  for(const id of ['rap1','rap2','t1']){
    const layout=effectsLayout(id);
    assert.equal(spotlightTarget(layout,{x:0,z:layout.screenZ+1.4}).y,.32);
    assert.equal(spotlightTarget(layout,{x:0,z:layout.screenZ+.5}),null);
  }
  const length=29,time=1780000000123,delta=1200;
  const start=cinemaTickerOffset(time,length),next=cinemaTickerOffset(time+delta,length);
  assert.ok(Math.abs((next-start+1)%1-CINEMA_TICKER_SPEED*delta/1000/length)<1e-8);
});

test('confetti reaches higher than the former launch profile and clears overhead fixtures and screens',()=>{
  for(const id of Object.keys(CINEMA_EFFECTS)){
    const layout=effectsLayout(id),papers=generateConfetti(layout,4252);
    let max=0;
    for(const paper of papers){
      for(let time=0;time<(paper.settlesAt-paper.offset)/1000;time+=.04){
        const point=airbornePaper(paper,time);
        assert.ok(point.z>layout.screenZ+2.44);
        assert.ok(point.y<(layout.outdoor?16:13));
        max=Math.max(max,point.y);
      }
      assert.ok(Math.abs(paper.landing.x)<layout.halfWidth-.28);
    }
    assert.ok(max>(layout.outdoor?14:11));
  }
});

test('outdoor charging dock sits beside the left speaker with symmetric clearance',()=>{
  const layout=effectsLayout('outdoor'),[left,right]=layout.speakers;
  assert.equal(left.x,-right.x);
  assert.equal(left.z,layout.dock.z);
  assert.ok(layout.dock.x+.3<left.x-left.w);
  assert.ok(layout.dock.x-.3>-layout.halfWidth+.16);
  assert.ok(layout.exit.z>left.z+left.depth+.28);
  assert.ok(right.x-right.w>layout.screenWidth/2);
});

function setup(seed=4252){
  let time=10000,chairs=[],saved={};
  const logs=[],packets=[];
  const rooms=new Map(Object.keys(CINEMA_EFFECTS).map(id=>[id,{id,hostId:'host-socket',
    players:new Map([['host-socket',{accountId:'host',x:0,y:8,z:0}]])}]));
  const make=()=>createCinemaEffects({rooms,seed:()=>seed,now:()=>time,wheelchairs:()=>chairs,
    moderation:{isPrivileged:actor=>actor===owner,registered:id=>({id,name:id}),cinemaEffects:()=>saved,
      recordCinemaEffects(actor,id,action,rank,before,after,config){
        logs.push({actor,id,action,rank,before,after});
        if(config)saved={...saved,[id]:config};
      }},
    notifyPermissions(){},send:(id,event,data)=>{packets.push({id,event,data});}});
  let fx=make();
  return {rooms,logs,packets,get time(){return time;},get fx(){return fx;},
    restart:()=>{fx=make();},obstacles:values=>{chairs=values;},
    action:(id,actor,data,socketId)=>fx.configure(rooms.get(id),actor,socketId,data),
    step:(n=1)=>{for(let i=0;i<n;i++){time+=40;fx.tick(.04);}}};
}

test('lighting, spotlight and confetti rights are independent and locks persist across host change and restart',()=>{
  const f=setup(),act=(actor,data,socketId)=>f.action('t1',actor,data,socketId);
  assert.equal(act(viewer,{action:'lighting',on:false}).error,'EFFECT_FORBIDDEN');
  assert.equal(act(host,{action:'lighting',on:false},'host-socket').ok,true);
  assert.equal(act(host,{action:'spotlight',on:true},'host-socket').error,'EFFECT_FORBIDDEN');
  assert.equal(act(host,{action:'confetti'},'host-socket').error,'EFFECT_FORBIDDEN');
  assert.equal(act(owner,{action:'grant',accountId:'approved',permission:'lighting',enabled:true}).ok,true);
  assert.equal(act(approved,{action:'lighting',on:false}).state.lighting.rank,2);
  assert.equal(act(host,{action:'lighting',on:true},'host-socket').error,'EFFECT_LOCKED');
  assert.equal(act(owner,{action:'lighting',on:false}).state.lighting.rank,3);
  assert.equal(act(approved,{action:'lighting',on:true}).error,'EFFECT_LOCKED');
  f.rooms.get('t1').hostId='other';
  f.restart();
  assert.equal(f.fx.snapshot('t1').lighting.rank,3);
  assert.equal(f.fx.snapshot('rap1').lighting.on,true);
  assert.equal(act(owner,{action:'lighting',on:true}).state.lighting.rank,0);
  assert.equal(act(owner,{action:'grant',accountId:'approved',permission:'spotlight',enabled:true}).ok,true);
  assert.equal(act(approved,{action:'spotlight',on:true}).ok,true);
  assert.equal(act(approved,{action:'spotlight',target:{x:0,z:-23}}).error,'EFFECT_TARGET');
  assert.equal(act(approved,{action:'spotlight',target:{x:1,z:-16,y:500}}).state.spotlight.target.y,0);
  assert.equal(act(owner,{action:'spotlight',on:false}).ok,true);
  assert.equal(act(approved,{action:'spotlight',on:true}).error,'EFFECT_LOCKED');
  assert.equal(act(owner,{action:'releaseSpot'}).ok,true);
  assert.equal(act(approved,{action:'spotlight',on:true}).ok,true);
  assert.equal(act(approved,{action:'confetti'}).error,'EFFECT_FORBIDDEN');
  assert.equal(act(owner,{action:'grant',accountId:'approved',permission:'confetti',enabled:true}).ok,true);
  assert.equal(act(approved,{action:'confetti'}).ok,true);
  assert.equal(f.logs.at(-1).rank,2);
});

test('cancel stops future bursts, conserves launched paper and restores independent lighting',()=>{
  const f=setup();
  f.action('rap1',owner,{action:'lighting',on:false});
  f.action('rap1',owner,{action:'spotlight',on:true});
  const start=f.action('rap1',owner,{action:'confetti'}).state;
  f.step(Math.ceil((burstTime(1)+100)/40));
  const during=f.fx.snapshot('rap1');
  assert.equal(during.bursts,2);
  assert.equal(during.run.seed,start.run.seed);
  assert.ok(during.firing);
  assert.equal(f.action('rap1',owner,{action:'lighting',on:true}).error,'EFFECT_BUSY');
  const ended=f.action('rap1',owner,{action:'cancel'}).state;
  assert.equal(ended.firing,false);
  assert.equal(ended.lighting.on,false);
  assert.equal(ended.spotlight.on,true);
  assert.equal(ended.remaining,2*PAPER_PER_BURST);
  assert.equal(f.action('rap1',owner,{action:'confetti'}).error,'EFFECT_BUSY');
});

test('four distinct rooms collect real pieces at brush range, cross the stage edge over ramps and return to dock',()=>{
  const f=setup();
  const ids=Object.keys(CINEMA_EFFECTS),states=new Map(ids.map(id=>[id,new Set()]));
  const pattern=new Map(ids.map(id=>[id,generateConfetti(effectsLayout(id),4252)]));
  const ramps=new Map(ids.map(id=>[id,new Set()]));
  const layouts=new Map(ids.map(id=>[id,effectsLayout(id)]));
  for(const id of ids){
    const start=f.action(id,owner,{action:'confetti'}).state;
    assert.equal(start.total,BURSTS*PAPER_PER_BURST);
    assert.equal(robotRampDeployed(layouts.get(id),start.robot),false);
  }
  for(let i=0;i<1300;i++){
    f.step(10);
    for(const id of ids){
      const {robot}=f.fx.snapshot(id,false);
      states.get(id).add(robot.state);
      if(robotRampDeployed(layouts.get(id),robot))ramps.get(id).add(robot.state);
    }
  }
  for(const id of ids){
    const view=f.fx.snapshot(id);
    assert.equal(view.run,null,id);
    assert.equal(view.robot.state,'charging',id);
    assert.equal(view.remaining,0,id);
    assert.ok(Math.abs(view.robot.z-effectsLayout(id).dock.z)<.005);
    assert.equal(view.robot.door,0);
    assert.equal(robotRampDeployed(layouts.get(id),view.robot),false);
    assert.ok(!ramps.get(id).has('preparing'));
    for(const phase of ['leaving','cleaning','returning'])assert.ok(ramps.get(id).has(phase),id+' ramp '+phase);
    for(const phase of ['leaving','cleaning','returning','docking'])assert.ok(states.get(id).has(phase),id+' '+phase);
    assert.equal(states.get(id).has('opening'),id!=='outdoor');
  }
  const frames=new Map(ids.map(id=>[id,[]])),seen=new Map(ids.map(id=>[id,new Set()]));
  const unpack=([time,x,y,z,rotation,speed,door])=>({time,x,y,z,rotation,speed,door});
  for(const {id,data} of f.packets){
    const history=frames.get(id);history.push(...(data.robotFrames??[]).map(unpack));
    for(const [piece,at] of data.collections??[]){
      const paper=pattern.get(id)[piece],end=history.findLastIndex(frame=>frame.time<=at);
      const a=history[end],b=history[end+1]??a;
      const pose=a===b?a:interpolateRobotPose(a,b,(at-a.time)/(b.time-a.time));
      assert.equal(seen.get(id).has(piece),false);
      seen.get(id).add(piece);
      assert.ok(at>=data.run.startedAt+paper.settlesAt);
      assert.ok(confettiContact(paper,pose,()=>true),JSON.stringify({id,piece,at,pose,landing:paper.landing}));
    }
  }
  for(const id of ids)assert.equal(seen.get(id).size,BURSTS*PAPER_PER_BURST);
});

test('a stowed robot ramp does not change the floor used for spotlight targeting',()=>{
  for(const id of Object.keys(CINEMA_EFFECTS)){
    const layout=effectsLayout(id);
    const point={x:layout.ramp.x,z:layout.ramp.z+.4};
    assert.equal(spotlightTarget(layout,point,false).y,0);
    assert.ok(spotlightTarget(layout,point,true).y>.2);
  }
});

test('robot waits behind characters and wheelchairs at its door, and can recover when the route clears',()=>{
  const f=setup();
  const layout=effectsLayout('t1'),room=f.rooms.get('t1');
  room.players.set('blocker',{x:layout.exit.x,y:layout.exit.y,z:layout.exit.z});
  f.action('t1',owner,{action:'confetti'});
  f.step(750);
  const blocked=f.fx.snapshot('t1');
  assert.equal(blocked.robot.state,'recovery');
  assert.ok(Math.hypot(blocked.robot.x-layout.exit.x,blocked.robot.z-layout.exit.z)>.60);
  assert.equal(blocked.remaining,BURSTS*PAPER_PER_BURST);
  room.players.delete('blocker');
  f.obstacles([layout.exit]);
  assert.equal(f.action('t1',owner,{action:'retry'}).ok,true);
  f.step(455);
  assert.equal(f.fx.snapshot('t1').robot.state,'recovery');
  f.obstacles([]);
  f.step(1000);
  assert.ok(f.fx.snapshot('t1').remaining<blocked.remaining);
});
