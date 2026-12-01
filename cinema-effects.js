import {randomUUID,randomInt} from 'node:crypto';
import {t1SideRailBlocked} from './public/js/oxygen.js';
import {SEAT_IDS,seatPosition,OUTDOOR_SEAT_EDGE_X,INDOOR_CHAIR_HALF_WIDTH,
  isOutdoorBarBlocked,isOutdoorRockBlocked,shortestAngleDelta} from './public/js/shared.js';
import {CINEMA_EFFECTS,EFFECT_PERMISSIONS,ROBOT_RADIUS,ROBOT_BRUSH,BURSTS,burstTime,
  effectsLayout,effectsGround,effectRank,spotlightTarget,robotRampDeployed,generateConfetti,completedBursts,
  interpolateRobotPose,robotBrushCenter} from './public/js/cinema-effects.js';

const STEP=.30, COLLECTION=.34, DOOR_MS=720, CRUISE_SPEED=1.60, PAPER_CELL=.60;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const approach=(value,target,delta)=>value+Math.max(-delta,Math.min(delta,target-value));
const phase=(robot,state,time)=>{robot.state=state;robot.changedAt=time;};
const fail=error=>({ok:false,error});
const paperCell=(x,z)=>Math.floor(x/PAPER_CELL)+','+Math.floor(z/PAPER_CELL);

export function confettiContact(paper,pose,clearPickup){
  if(Math.abs(paper.landing.y-.009-pose.y)>.065)return false;
  const brush=robotBrushCenter(pose);
  const edge=paper.width/2;
  return paper.parts.some(part=>Math.abs(part.y-.009-pose.y)<.065&&(
    distance(part,pose)<=ROBOT_RADIUS+edge&&clearPickup(pose,part,pose.y)||
    distance(part,brush)<=ROBOT_BRUSH.radius+edge&&clearPickup(brush,part,pose.y)
  ));
}

function indexConfetti(state,papers){
  state.papers=papers;
  state.remaining=new Map(papers.map(paper=>[paper.id,paper]));
  state.paperGrid=new Map();
  for(const paper of papers){
    const key=paperCell(paper.landing.x,paper.landing.z);
    if(!state.paperGrid.has(key))state.paperGrid.set(key,new Set());
    state.paperGrid.get(key).add(paper);
  }
}

function collectSweep(state,from,to,fromTime,time){
  if(!state.remaining.size)return;
  const radius=.52;
  const minX=Math.floor((Math.min(from.x,to.x)-radius)/PAPER_CELL);
  const maxX=Math.floor((Math.max(from.x,to.x)+radius)/PAPER_CELL);
  const minZ=Math.floor((Math.min(from.z,to.z)-radius)/PAPER_CELL);
  const maxZ=Math.floor((Math.max(from.z,to.z)+radius)/PAPER_CELL);
  const sweep=distance(from,to)+Math.abs(shortestAngleDelta(from.rotation,to.rotation))*.22;
  const steps=Math.max(1,Math.ceil(sweep/.025));
  for(let i=0;i<=steps;i++){
    const fraction=i/steps,pose=interpolateRobotPose(from,to,fraction);
    const at=Math.round(fromTime+(time-fromTime)*fraction);
    for(let x=minX;x<=maxX;x++)for(let z=minZ;z<=maxZ;z++){
      const cell=state.paperGrid.get(x+','+z);
      if(!cell)continue;
      for(const paper of cell){
        if(at<state.run.startedAt+paper.settlesAt||!confettiContact(paper,pose,state.nav.clearPickup))continue;
        state.remaining.delete(paper.id);
        cell.delete(paper);
        state.collections.set(paper.id,at);
        state.pendingCollections.push([paper.id,at]);
      }
    }
  }
}

function navigation(layout){
  const boxes=SEAT_IDS.map(id=>{
    const seat=seatPosition(id,layout.id);
    return {x:seat.x,z:seat.z,w:layout.outdoor?OUTDOOR_SEAT_EDGE_X:INDOOR_CHAIR_HALF_WIDTH,
      front:layout.outdoor?1.06:.82,back:.69};
  });
  const floor=(x,z)=>effectsGround(layout,x,z);
  const noObstacle=()=>false;
  const blocked=(x,z,margin=.028)=>{
    const radius=ROBOT_RADIUS+margin;
    const rect=(point,w,front,back=front)=>Math.abs(x-point.x)<w+radius&&
      z-point.z>-front-radius&&z-point.z<back+radius;
    if(Math.abs(x)>layout.halfWidth-radius||z<layout.screenZ+.88||z>layout.rear-.43)return true;
    if(layout.id==='t1'&&t1SideRailBlocked(x,z,radius))return true;
    if(layout.cannons.some(c=>rect(c,.39,.35))||layout.floorLuminaires.some(lamp=>rect(lamp,.55,.35)))return true;
    if(layout.outdoor){
      if(layout.speakers.some(speaker=>rect(speaker,speaker.w,speaker.depth))||
          isOutdoorBarBlocked(x,z)||isOutdoorRockBlocked(x,z,radius))return true;
      if(rect({...layout.dock,z:layout.dock.z-.32},.32,.09))return true;
    }
    if(boxes.some(box=>rect(box,box.w,box.front,box.back)))return true;
    const y=floor(x,z);
    return [[0,-1],[0,1],[1,0],[-1,0]].some(([dx,dz])=>
      Math.abs(y-floor(x+dx*radius,z+dz*radius))>.115);
  };
  const cells=new Map(),key=(x,z)=>x+','+z;
  for(let ix=Math.ceil(-layout.halfWidth/STEP);ix<=layout.halfWidth/STEP;ix++){
    for(let iz=Math.ceil((layout.screenZ+.8)/STEP);iz<layout.rear/STEP;iz++){
      const x=ix*STEP,z=iz*STEP;
      if(!blocked(x,z))cells.set(key(ix,iz),{x,z,y:floor(x,z),ix,iz,neighbors:[]});
    }
  }
  for(const cell of cells.values()){
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const next=cells.get(key(cell.ix+dx,cell.iz+dz));
      if(next&&Math.abs(next.y-cell.y)<.115&&clearSegment(cell,next,noObstacle))cell.neighbors.push(next);
    }
  }
  function nearby(point,radius=COLLECTION){
    const ix=Math.round(point.x/STEP),iz=Math.round(point.z/STEP),near=[];
    for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){
      const cell=cells.get(key(ix+dx,iz+dz));
      if(cell&&distance(point,cell)<=radius&&Math.abs(cell.y-point.y)<.085)near.push(cell);
    }
    return near.sort((a,b)=>distance(a,point)-distance(b,point));
  }
  function clearSegment(from,to,blockedNow,margin){
    const steps=Math.ceil(distance(from,to)/.075);
    let height=from.y;
    for(let i=1;i<=steps;i++){
      const x=from.x+(to.x-from.x)*i/steps,z=from.z+(to.z-from.z)*i/steps,y=floor(x,z);
      if(Math.abs(y-height)>.115||blocked(x,z,margin)||blockedNow({x,y,z}))return false;
      height=y;
    }
    return true;
  }
  const apparentGoals=new WeakMap();
  function approaches(point){
    const cached=apparentGoals.get(point);
    if(cached)return cached;
    const result=nearby(point,.269).map(cell=>({cell}));
    // A piece close to a nosing may only be reachable between grid points.
    if(!result.length)for(let i=0;i<16;i++){
      const angle=i*Math.PI/8,x=point.x+.292*Math.sin(angle),z=point.z+.292*Math.cos(angle),y=floor(x,z);
      if(blocked(x,z)||Math.abs(y-point.y)>.085)continue;
      const approach={x,y,z};
      for(const cell of nearby(approach)){
        if(clearSegment(cell,approach,noObstacle))result.push({cell,approach});
      }
    }
    apparentGoals.set(point,result);
    return result;
  }
  function path(from,points,blockedNow){
    const goals=new Map();
    for(const point of points){
      for(const goal of approaches(point)){
        const {cell,approach}=goal;
        if(goals.has(cell)||blockedNow(cell)||approach&&!clearSegment(cell,approach,blockedNow))continue;
        goals.set(cell,goal);
      }
    }
    if(!goals.size)return null;
    let directTarget=null,nearDistance=1.2;
    for(const {cell,approach} of goals.values()){
      const target=approach??cell,gap=distance(from,target);
      if(gap<nearDistance&&clearSegment(from,target,blockedNow)){
        nearDistance=gap;directTarget=target;
      }
    }
    if(directTarget)return [directTarget];
    const queue=nearby(from).filter(cell=>clearSegment(from,cell,blockedNow));
    const seen=new Map(queue.map(cell=>[cell,null]));
    for(let i=0;i<queue.length;i++){
      const cell=queue[i],goal=goals.get(cell);
      if(goal){
        const route=[];
        for(let current=cell;current;current=seen.get(current))route.push(current);
        route.reverse();
        const direct=[];
        let last=from;
        for(let start=0;start<route.length;){
          let end=Math.min(route.length-1,start+18);
          while(end>start&&!clearSegment(last,route[end],blockedNow))end--;
          last=route[end];direct.push(last);start=end+1;
        }
        if(goal.approach)direct.push(goal.approach);
        return direct;
      }
      for(const next of cell.neighbors){
        if(seen.has(next)||blockedNow(next))continue;
        seen.set(next,cell);
        queue.push(next);
      }
    }
    return null;
  }
  function clearPickup(from,to,height){
    const steps=Math.max(1,Math.ceil(distance(from,to)/.04));
    for(let i=0;i<=steps;i++){
      const x=from.x+(to.x-from.x)*i/steps,z=from.z+(to.z-from.z)*i/steps;
      if(blocked(x,z,-ROBOT_RADIUS)||Math.abs(floor(x,z)-height)>.067)return false;
    }
    return true;
  }
  return {path,clearSegment,clearPickup,floor};
}

export function createCinemaEffects({moderation,rooms,send,notifyPermissions,wheelchairs,floorEquipment=()=>[],
  now=Date.now,seed=()=>randomInt(2**32)}){
  const saved=moderation.cinemaEffects();
  const states=new Map(Object.keys(CINEMA_EFFECTS).map(id=>{
    const layout=effectsLayout(id);
    return [id,{layout,config:{lighting:{on:true,rank:0},spotlight:{on:false,rank:0,target:null},
      hostConfetti:false,grants:{},...saved?.[id]},
      robot:{...layout.dock,state:'charging',changedAt:now(),speed:0,door:0},
      run:null,papers:[],remaining:new Map(),route:[],collections:new Map(),pendingCollections:[],robotFrames:[],publishedAt:0}];
  }));
  const grantsFor=(id,account)=>account?states.get(id)?.config.grants['user:'+account.accountId]??{}:{};
  const permissions=account=>Object.fromEntries([...states.keys()].map(id=>[id,grantsFor(id,account)]));
  function snapshot(id,complete=true,time=now()){
    const state=states.get(id);
    if(!state)return null;
    const {config,robot,run}=state;
    const firing=!!run&&time<run.firingUntil;
    const {spotlight}=config;
    const rampDeployed=robotRampDeployed(state.layout,robot);
    const target=spotlight.target?spotlightTarget(state.layout,spotlight.target,rampDeployed):null;
    return {id,time,lighting:config.lighting,spotlight:{...spotlight,target},hostConfetti:config.hostConfetti,
      firing,bursts:completedBursts(run,time),run:run?{...run}:null,robot:{...robot},
      remaining:state.remaining.size,unreachable:state.unreachable??0,total:state.papers.length,
      ...(run?{robotFrames:state.robotFrames.filter(frame=>complete||frame[0]>state.publishedAt)}:{}),
      ...(complete&&run?{collected:[...state.collections.keys()],
        collections:[...state.collections].filter(([,at])=>time-at<=450)}:
        state.pendingCollections.length?{collections:[...state.pendingCollections]}:{})};
  }
  function adminState(id){
    const state=states.get(id);
    if(!state)return null;
    return {...snapshot(id),grants:Object.entries(state.config.grants).map(([key,permissions])=>({
      ...moderation.registered(key.slice(5)),permissions
    }))};
  }
  function publish(state,time=now()){
    send(state.layout.id,'cinema:effects',snapshot(state.layout.id,false,time));
    state.pendingCollections.length=0;
    state.publishedAt=time;
  }
  function configure(room,account,socketId,input){
    const state=states.get(room?.id);
    if(!state||!account)return fail('EFFECT_FORBIDDEN');
    const {config}=state,{action}=input??{},time=now();
    const administrator=moderation.isPrivileged(account);
    const ranks={administrator,grants:grantsFor(room.id,account),
      host:!!socketId&&socketId===room.hostId&&room.players.get(socketId)?.accountId===account.accountId,
      hostConfetti:config.hostConfetti};
    const rank=effectRank(ranks,action);
    if(!rank)return fail('EFFECT_FORBIDDEN');
    const firing=state.run&&time<state.run.firingUntil;
    const save=(before,after,patch)=>{
      const next=patch?{...config,...patch}:null;
      moderation.recordCinemaEffects(account,room.id,action,rank,before,after,next);
      if(next)state.config=next;
    };
    if(action==='lighting'||action==='spotlight'||action==='releaseSpot'){
      if(firing)return fail('EFFECT_BUSY');
      const key=action==='lighting'?'lighting':'spotlight',before=config[key];
      if(rank<before.rank)return fail('EFFECT_LOCKED');
      let after;
      if(action==='releaseSpot')after={...before,rank:0,changedAt:time};
      else if(Object.hasOwn(input,'target')&&key==='spotlight'){
        if(!before.on)return fail('EFFECT_DISABLED');
        const target=input.target===null?null:spotlightTarget(state.layout,input.target,robotRampDeployed(state.layout,state.robot));
        if(input.target!==null&&!target)return fail('EFFECT_TARGET');
        after={...before,target,rank,changedAt:time};
      }else{
        if(typeof input.on!=='boolean')return fail('INVALID_ACTION');
        after={on:input.on,rank:key==='lighting'&&input.on?0:rank,changedAt:time,
          ...(key==='spotlight'?{target:input.on?before.target:null}:{})};
      }
      save(before,after,{[key]:after});
    }else if(action==='hostConfetti'){
      if(typeof input.enabled!=='boolean')return fail('INVALID_ACTION');
      save(config.hostConfetti,input.enabled,{hostConfetti:input.enabled});
    }else if(action==='grant'){
      if(typeof input.accountId!=='string'||!moderation.registered(input.accountId)||
          !Object.hasOwn(EFFECT_PERMISSIONS,input.permission)||typeof input.enabled!=='boolean')return fail('INVALID_ACTION');
      const key='user:'+input.accountId,grants={...config.grants},before=grants[key]??{};
      const after={...before};
      if(input.enabled)after[input.permission]=true;
      else delete after[input.permission];
      if(Object.keys(after).length)grants[key]=after;
      else delete grants[key];
      save({accountId:input.accountId,permissions:before},{accountId:input.accountId,permissions:after},{grants});
      notifyPermissions(input.accountId,permissions({accountId:input.accountId}));
    }else if(action==='confetti'){
      if(state.run||state.robot.state!=='charging')return fail('EFFECT_BUSY');
      const run={id:randomUUID(),seed:seed(),startedAt:time,bursts:BURSTS,firingUntil:time+burstTime(BURSTS-1)+180};
      const papers=generateConfetti(state.layout,run.seed);
      save({lighting:config.lighting,spotlight:config.spotlight},run);
      state.run=run;
      indexConfetti(state,papers);
      state.restored=null;
      state.lastBurst=0;
      state.collections.clear();state.pendingCollections.length=0;state.robotFrames.length=0;
      state.settlesAt=time+Math.max(...papers.map(paper=>paper.settlesAt));
      state.unreachable=0;
    }else if(action==='cancel'){
      if(!firing)return fail('EFFECT_IDLE');
      const {bursts}=snapshot(room.id);
      const run={...state.run,bursts,firingUntil:time};
      save(state.run,run);
      state.run=run;
      indexConfetti(state,state.papers.filter(paper=>paper.burst<bursts));
      state.settlesAt=Math.max(time,...state.papers.map(paper=>run.startedAt+paper.settlesAt));
      if(!bursts)state.run=null;
    }else if(action==='retry'){
      if(state.robot.state!=='recovery')return fail('EFFECT_IDLE');
      save({state:'recovery'},{state:'recalculating'});
      state.unreachable=0;
      state.blockedAt=null;
      state.retryAt=0;
      if(state.recoverPhase){
        phase(state.robot,state.recoverPhase,time);state.recoverPhase=null;
      }else if(distance(state.robot,state.layout.dock)<.06){
        state.goingHome=false;
        phase(state.robot,'preparing',time);
      }else phase(state.robot,state.goingHome?'returning':'recalculating',time);
    }else return fail('INVALID_ACTION');
    publish(state,time);
    return {ok:true,state:snapshot(room.id)};
  }

  function tickRoom(state,time,dt){
    const {layout,robot,run}=state;
    if(!run)return;
    if(robot.state==='charging'){
      if(time>=state.settlesAt&&state.remaining.size){
        state.nav??=navigation(layout);
        state.goingHome=false;state.blockedAt=null;state.retryAt=0;
        phase(robot,'preparing',time);
      }else{
        const bursts=completedBursts(run,time);
        if(!state.restored&&time>=run.firingUntil){
          state.lastBurst=bursts;state.restored=run.id;publish(state,time);
        }else if(bursts!==state.lastBurst){
          state.lastBurst=bursts;publish(state,time);
        }
        return;
      }
    }
    if(robot.state==='recovery'&&(!state.recoverPhase||time<(state.recoveryCheckAt??0)))return;
    const nearByPlayer=[...rooms.get(layout.id).players.values()];
    const chairs=wheelchairs(layout.id);
    const equipment=floorEquipment(layout.id);
    const isOccupied=point=>nearByPlayer.some(player=>Math.abs(player.y-point.y)<.65&&distance(player,point)<.63)||
      chairs.some(chair=>Math.abs(chair.y-point.y)<.65&&distance(chair,point)<.98)||
      equipment.some(prop=>Math.abs(prop.y-point.y)<.18&&distance(prop,point)<ROBOT_RADIUS+prop.radius+.025);
    if(robot.state==='recovery'){
      state.recoveryCheckAt=time+500;
      const target=state.recoverPhase==='docking'?layout.dock:layout.exit;
      if([0,.25,.50,.75,1].some(fraction=>isOccupied({
        x:robot.x+(target.x-robot.x)*fraction,y:target.y,z:robot.z+(target.z-robot.z)*fraction
      })))return;
      phase(robot,state.recoverPhase,time);
      state.recoverPhase=null;state.blockedAt=null;
    }
    const previous={...robot};
    const previousTime=state.robotFrames.at(-1)?.[0]??time;
    const amount=Math.max(0,Math.min(1,(time-robot.changedAt)/DOOR_MS));
    const move=(target,limit,cruise=false,compartment=false)=>{
      const gap=distance(robot,target),heading=Math.atan2(target.x-robot.x,target.z-robot.z);
      if(gap<.002){robot.speed=0;return true;}
      const turn=shortestAngleDelta(robot.rotation,heading);
      robot.rotation+=Math.sign(turn)*Math.min(Math.abs(turn),4.5*dt);
      const speed=approach(robot.speed,Math.abs(turn)<.5?(cruise?limit:Math.min(limit,.24+gap*2.4)):0,2.9*dt);
      const step=Math.min(gap,speed*dt),x=robot.x+(target.x-robot.x)/gap*step,z=robot.z+(target.z-robot.z)/gap*step;
      const p={x,z,y:state.nav.floor(x,z)};
      const clear=compartment?!isOccupied(p):state.nav.clearSegment(robot,p,isOccupied,0);
      if(!clear){robot.speed=approach(robot.speed,0,4*dt);return null;}
      Object.assign(robot,p,{speed});
      return gap-step<.002;
    };
    const moveInCompartment=(target,speed)=>{
      const result=move(target,speed,false,true);
      if(result!==null)state.blockedAt=null;
      else{
        state.blockedAt??=time;
        if(time-state.blockedAt>14000){
          state.recoverPhase=robot.state;
          state.recoveryCheckAt=time+500;
          phase(robot,'recovery',time);
        }
      }
      return result===true;
    };
    const stopAtDock=()=>{
      state.route=[];state.blockedAt=null;
      if(state.remaining.size)phase(robot,'recovery',time);
      else{
        phase(robot,'charging',time);
        state.run=null;state.papers=[];state.restored=null;
      }
    };
    if(robot.state==='preparing'){
      if(time-robot.changedAt>170)phase(robot,layout.outdoor?'leaving':'opening',time);
    }else if(robot.state==='opening'){
      robot.door=amount;
      if(amount===1)phase(robot,state.goingHome?'docking':'leaving',time);
    }else if(robot.state==='leaving'){
      if(moveInCompartment(layout.exit,.66)){
        if(layout.outdoor)phase(robot,'navigating',time);
        else phase(robot,'closing',time);
      }
    }else if(robot.state==='docking'){
      if(moveInCompartment(layout.dock,.55)){
        const turn=shortestAngleDelta(robot.rotation,layout.dock.rotation);
        robot.rotation+=Math.sign(turn)*Math.min(Math.abs(turn),2.9*dt);
        if(Math.abs(turn)<.04){
          robot.rotation=layout.dock.rotation;
          if(layout.outdoor)stopAtDock();
          else phase(robot,'closing',time);
        }
      }
    }else if(robot.state==='closing'){
      robot.door=1-amount;
      if(amount===1){
        if(state.goingHome)stopAtDock();
        else phase(robot,'navigating',time);
      }
    }else{
      if(!state.remaining.size&&!state.goingHome){state.goingHome=true;state.route=[];state.retryAt=0;state.blockedAt=null;}
      if(state.goingHome&&distance(robot,layout.exit)<.10){
        phase(robot,layout.outdoor?'docking':'opening',time);
      }else{
        if(!state.route.length&&time>=(state.retryAt??0)){
          const targets=state.goingHome?[layout.exit]:[...state.remaining.values()].map(paper=>paper.landing);
          phase(robot,'recalculating',time);
          const plan=state.nav.path(robot,targets,isOccupied);
          if(plan){
            state.route=state.goingHome?[...plan,layout.exit]:plan;
            state.blockedAt=null;
            if(!state.goingHome)state.unreachable=0;
          }else{
            state.blockedAt??=time;
            state.retryAt=time+540;
            const staticPath=state.nav.path(robot,targets,()=>false);
            if(!staticPath||time-state.blockedAt>14000){
              state.unreachable=state.remaining.size;
              if(state.goingHome)phase(robot,'recovery',time);
              else{state.goingHome=true;state.blockedAt=null;state.retryAt=0;phase(robot,'returning',time);}
            }
          }
        }
        if(state.route.length){
          const waypoint=state.route[0],result=move(waypoint,CRUISE_SPEED,state.route.length>1);
          if(result===null){
            state.route=[];state.retryAt=time+240;
            phase(robot,'avoiding',time);
          }else{
            if(result)state.route.shift();
            const next=state.goingHome?'returning':state.collections.size?'cleaning':'navigating';
            if(robot.state!==next)phase(robot,next,time);
          }
        }
      }
    }
    if(state.run){
      if(!state.goingHome&&['leaving','navigating','cleaning','avoiding','recalculating'].includes(robot.state)){
        collectSweep(state,previous,robot,previousTime,time);
      }
      state.robotFrames.push([time,robot.x,robot.y,robot.z,robot.rotation,robot.speed,robot.door]);
      while(state.robotFrames.length>1&&time-state.robotFrames[0][0]>450)state.robotFrames.shift();
    }
    if(time-state.publishedAt>115||!state.run)publish(state,time);
  }
  function tick(dt){
    const time=now();
    for(const state of states.values())tickRoom(state,time,dt);
  }
  return {snapshot,adminState,permissions,configure,tick};
}
