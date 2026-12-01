import * as THREE from 'three';
import {CHEST_FADE,POSTURE_DURATION,PRONE_RISE_MS,postureBusy,postureTarget} from './character-postures.js';
import {OXYGEN_STORAGE,OXYGEN_RADIUS,OXYGEN_CYCLE,OXYGEN_LOWER,OXYGEN_LIFT,OXYGEN_SET_DOWN,
  OXYGEN_STORE,OXYGEN_CONTACT,OXYGEN_PRONE_COLLECT,oxygenBreathing,oxygenNear,oxygenGrounded,proneOxygenFloor} from './oxygen.js?v=4';
import {shortestAngleDelta,indoorWallHalfWidth,indoorWorldFloor,indoorPostureFrontLimit,t1StageWalkBlocked} from './shared.js?v=20261130-03';

const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const up=v(0,1,0), grip=v(0,.895,.012), regulator=v(.103,.815,.05), outlet=v(0,-.108,.068);
const holder=v(-.122,.61,.079);
const ease=THREE.MathUtils.smoothstep;
const yaw=angle=>new THREE.Quaternion().setFromAxisAngle(up,angle);

function oxygenModelParts(){
  const steel=new THREE.MeshStandardMaterial({color:'#adbab9',metalness:.55,roughness:.32});
  const green=new THREE.MeshStandardMaterial({color:'#047646',metalness:.52,roughness:.28});
  const dark=new THREE.MeshStandardMaterial({color:'#182624',roughness:.66});
  const gauge=new THREE.MeshBasicMaterial({color:'#e4ebe6'});
  const needle=new THREE.MeshBasicMaterial({color:'#b73435'});
  const tint=new THREE.MeshPhysicalMaterial({color:'#acd9ce',transparent:true,opacity:.47,roughness:.23,depthWrite:false});
  const edge=new THREE.MeshStandardMaterial({color:'#76c3b3',transparent:true,opacity:.83,roughness:.39});
  const cylinder=new THREE.Group(),mask=new THREE.Group();
  cylinder.name='Oxygen cylinder body and regulator';mask.name='Oxygen mask';
  const part=(parent,geometry,material,x,y,z)=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  };
  const box=(parent,mat,x,y,z,w,h,d)=>part(parent,new THREE.BoxGeometry(w,h,d),mat,x,y,z);
  const lathe=points=>new THREE.LatheGeometry(points.map(([r,y])=>new THREE.Vector2(r,y)),22);
  part(cylinder,lathe([[0,0],[.08,0],[.107,.019],[.113,.052],[.113,.61]]),steel,0,0,0);
  part(cylinder,lathe([[.113,.61],[.112,.652],[.101,.685],[.072,.718],[.044,.749],[.038,.768]]),green,0,0,0);
  part(cylinder,new THREE.CylinderGeometry(.035,.037,.067,14),steel,0,.789,0);
  part(cylinder,new THREE.CylinderGeometry(.038,.038,.235,16),green,0,.822,.007).rotation.z=Math.PI/2;
  for(const x of [-.116,.116])part(cylinder,new THREE.CylinderGeometry(.039,.039,.022,14),dark,x,.822,.007).rotation.z=Math.PI/2;
  part(cylinder,new THREE.CylinderGeometry(.050,.050,.035,22),dark,0,.853,.040).rotation.x=Math.PI/2;
  part(cylinder,new THREE.CircleGeometry(.039,22),gauge,0,.853,.059);
  box(cylinder,needle,-.006,.853,.060,.029,.004,.003).rotation.z=.68;
  for(let i=0;i<7;i++){
    const angle=(i/6*1.5+.25)*Math.PI;
    box(cylinder,dark,Math.sin(angle)*.032,.853+Math.cos(angle)*.032,.060,.003,.006,.003).rotation.z=-angle;
  }
  box(cylinder,steel,0,.897,0,.152,.021,.083);
  box(cylinder,steel,-.047,.882,0,.02,.034,.05);
  box(cylinder,steel,.047,.882,0,.02,.034,.05);
  part(cylinder,new THREE.CylinderGeometry(.012,.012,.072,8),dark,.148,.822,.01).rotation.z=.55;
  box(cylinder,dark,holder.x,holder.y-.065,holder.z-.027,.09,.04,.061);
  const maskShell=part(mask,new THREE.SphereGeometry(1,20,14),tint,0,0,.009);
  maskShell.scale.set(.109,.099,.049);
  const rim=new THREE.EllipseCurve(0,0,.114,.100);
  const outline=new THREE.CatmullRomCurve3(rim.getPoints(24).slice(0,-1).map(p=>v(p.x,p.y,-.011)),true);
  part(mask,new THREE.TubeGeometry(outline,32,.006,6,true),edge,0,0,0);
  part(mask,new THREE.CylinderGeometry(.019,.015,.051,12),edge,outlet.x,outlet.y+.009,outlet.z-.005);
  for(const side of [-1,1])box(mask,dark,side*.106,-.010,-.011,.026,.021,.013);
  return {cylinder,mask,hoseMaterial:edge};
}

// A fixed vertex buffer follows the two physical fittings without allocating geometries per frame.
function makeHose(material){
  const tubes=24,sides=6,positions=new Float32Array((tubes+1)*sides*3),indices=[];
  for(let i=0;i<tubes;i++)for(let s=0;s<sides;s++){
    const a=i*sides+s,b=i*sides+(s+1)%sides;
    indices.push(a,b,a+sides,a+sides,b,b+sides);
  }
  const geo=new THREE.BufferGeometry(),vertices=new THREE.BufferAttribute(positions,3);
  vertices.setUsage(THREE.DynamicDrawUsage);geo.setAttribute('position',vertices);geo.setIndex(indices);
  const mesh=new THREE.Mesh(geo,material);mesh.frustumCulled=false;mesh.name='Flexible oxygen hose';
  function update(from,to,side,bob){
    const gap=from.distanceTo(to),sag=Math.min(.27,.105+gap*.20),middle=from.clone().lerp(to,.5);
    middle.y=Math.max(Math.min(from.y,to.y)-.46,middle.y-sag);
    middle.addScaledVector(side,.105+bob*.035);
    const curve=new THREE.CatmullRomCurve3([from,from.clone().lerp(middle,.38).addScaledVector(up,-.08),middle,
      to.clone().lerp(middle,.36).addScaledVector(up,-.14),to]);
    const point=v(),tangent=v(),across=v(),normal=v(),radial=v();
    for(let i=0;i<=tubes;i++){
      curve.getPoint(i/tubes,point);curve.getTangent(i/tubes,tangent);
      across.crossVectors(Math.abs(tangent.y)>.98?v(1,0,0):up,tangent).normalize();
      normal.crossVectors(tangent,across);
      for(let s=0;s<sides;s++){
        const a=s*2*Math.PI/sides;
        radial.copy(point).addScaledVector(across,.0065*Math.cos(a)).addScaledVector(normal,.0065*Math.sin(a));
        vertices.setXYZ(i*sides+s,radial.x,radial.y,radial.z);
      }
    }
    vertices.needsUpdate=true;geo.computeVertexNormals();
  }
  return {mesh,update};
}

export class OxygenView{
  constructor(scene,applyHands){
    this.applyHands=applyHands;this.models=new Map();this.states=new Map();
    const parts=oxygenModelParts();
    const group=new THREE.Group();group.name='T1 oxygen equipment';scene.add(group);
    for(const storage of OXYGEN_STORAGE){
      const cylinder=parts.cylinder.clone(),mask=parts.mask.clone(),hose=makeHose(parts.hoseMaterial);
      cylinder.userData={kind:'oxygen-cylinder',oxygenId:storage.id};
      group.add(cylinder,mask,hose.mesh);
      const model={cylinder,mask,hose,storage};this.models.set(storage.id,model);
      this.states.set(storage.id,{storage,id:storage.id,phase:'available'});
      this.store(model);
    }
  }
  store({cylinder,mask,hose,storage}){
    cylinder.position.set(storage.x,storage.y,storage.z);cylinder.rotation.set(0,storage.rotation,0);
    mask.quaternion.copy(cylinder.quaternion);
    mask.position.copy(holder).applyQuaternion(cylinder.quaternion).add(cylinder.position);
    this.hoseFor({cylinder,mask,hose},v(0,0,1),0);
  }
  sync(state){
    if(!state||state.revision<(this.revision??-1))return;
    if(state.revision===this.revision)return;
    this.revision=state.revision;this.clock={time:state.time,received:performance.now()};
    for(const item of state.cylinders){
      const previous=this.states.get(item.id);
      this.states.set(item.id,item);
      if(item.phase==='available'&&previous?.phase!=='available'){
        this.store(this.models.get(item.id));
      }
    }
  }
  owned(owner){return [...this.states.values()].find(state=>state.owner===owner&&owner);}
  nearest(avatar,time=Date.now()){
    if(!avatar)return null;
    const u=avatar.userData,posture=postureTarget(u.posture);
    if(u.seated||u.wheelchairId||u.eventFlag||u.chest?.active||time-(u.chest?.stoppedAt??-Infinity)<CHEST_FADE||
      posture==='floor'||postureBusy(u.posture,time)||this.owned(u.id))return null;
    const point={x:avatar.position.x,y:avatar.position.y,z:avatar.position.z,rotation:u.rotation??avatar.rotation.y};
    const available=[...this.states.values()].filter(state=>state.phase==='available'&&(posture==='prone'?
      proneOxygenFloor(point,state.storage,test=>Math.abs(test.x)+.19>indoorWallHalfWidth('t1')||test.z-.19<indoorPostureFrontLimit('t1',test.x)||
        t1StageWalkBlocked(test.x,test.z,.19)||this.blocks(test.x,test.z,test.y,.19,u.id,state.id)):
      oxygenNear(point,state.storage)));
    const reach=posture==='prone'?.49:0;
    const x=point.x+Math.sin(point.rotation)*reach,z=point.z+Math.cos(point.rotation)*reach;
    return available.sort((a,b)=>Math.hypot(x-a.storage.x,z-a.storage.z)-Math.hypot(x-b.storage.x,z-b.storage.z))[0]?.id??null;
  }
  blocks(x,z,y,r,owner,skipId){
    for(const state of this.states.values()){
      if(state.id===skipId||owner&&state.owner===owner)continue;
      const point=['pickingUp','storing'].includes(state.phase)?state.storage:oxygenGrounded(state)??state.placement?.floor;
      const points=state.phase==='proneCollect'?[state.storage,point]:[point];
      if(points.some(p=>p&&Math.abs(p.y-y)<.36&&Math.hypot(p.x-x,p.z-z)<r+OXYGEN_RADIUS))return true;
    }
    return false;
  }
  hoseFor({cylinder,mask,hose},side,bob){
    hose.update(regulator.clone().applyQuaternion(cylinder.quaternion).add(cylinder.position),
      outlet.clone().applyQuaternion(mask.quaternion).add(mask.position),side,bob);
  }
  update(local,remote,now){
    if(!this.clock)return;
    const time=this.clock.time+now-this.clock.received;
    for(const state of this.states.values()){
      if(!state.owner||state.phase==='reserved')continue;
      const avatar=local?.userData.id===state.owner?local:remote.get(state.owner);
      if(avatar)this.pose(this.models.get(state.id),avatar,state,Math.max(0,time-state.startedAt));
    }
  }
  poseProne(model,avatar,state,age){
    const {cylinder,mask,storage}=model,{floor,phase}=state,u=avatar.userData;
    const collecting=phase==='proneCollect';
    const slide=collecting?ease(age,460,OXYGEN_PRONE_COLLECT-235):1;
    cylinder.position.set(THREE.MathUtils.lerp(storage.x,floor.x,slide),floor.y,THREE.MathUtils.lerp(storage.z,floor.z,slide));
    cylinder.quaternion.copy(yaw(floor.rotation));
    const cycle=phase==='proneBreathing'?(1-Math.cos(age/OXYGEN_CYCLE*Math.PI*2))/2:0;
    const recovering=phase==='proneRecovery';
    const recoveringBody=recovering&&Number.isFinite(state.riseStartedAt);
    const applying=phase==='applyingMask';
    const lower=phase==='lowering'||recovering;
    const side=state.hand===0?-1:1;
    let gripWeight=phase==='proneBreathing'?1:0;
    let maskUp=gripWeight;
    if(applying){
      gripWeight=ease(age,0,405);
      maskUp=ease(age,240,950);
    }else if(lower&&!recoveringBody){
      gripWeight=(state.maskFrom||0)*(1-ease(age,325,705));
      maskUp=(state.maskFrom||0)*(1-ease(age,0,410));
    }
    if(!recoveringBody){
      const reach=collecting?ease(age,130,465)*(1-ease(age,1120,1430)):0;
      const attention=Math.max(reach,gripWeight);
      u.faceRig.apply([-1.15-.12*maskUp,.24*side*attention,-.07*side*attention],{},1);
      u.torsoAnchor.scale.z=1+.048*cycle;
      u.upperBodyRig.position.z+=.009*cycle;
      u.actionPoseApplied=true;
    }
    avatar.updateMatrixWorld(true);
    const mount=holder.clone().applyQuaternion(cylinder.quaternion).add(cylinder.position);
    const rim=u.mouth.localToWorld(v(0,.019,.051));
    const below=indoorWorldFloor(rim.x,rim.z,'t1',true);
    rim.y=Math.max(rim.y,below+.115);
    const upper=u.upperBodyRig;
    const localHold=v(side*.31,u.armJoints[state.hand].restY+.10,.18);
    const targetMask=upper.localToWorld(localHold).lerp(rim,maskUp);
    mask.position.copy(mount).lerp(targetMask,gripWeight);
    const face=u.head.parent.getWorldQuaternion(new THREE.Quaternion());
    mask.quaternion.copy(cylinder.quaternion).slerp(face,gripWeight);
    if(!recoveringBody&&(collecting||gripWeight>0)){
      const contact=collecting?v(-side*.102,.27,0).add(cylinder.position):
        v(side*.056,-.026,.031).applyQuaternion(mask.quaternion).add(mask.position);
      const wrist=upper.worldToLocal(contact.clone());
      const fingers=collecting?v(-side*.9,.25,.32):v(-side*.70,.66,.20);
      wrist.addScaledVector(fingers,-.059);
      const hands=[null,null],weights=[0,0];
      hands[state.hand]=[...wrist,...fingers,0,.28,.96,collecting?.83:.48];
      weights[state.hand]=collecting?ease(age,120,485)*(1-ease(age,1160,1430)):gripWeight;
      this.applyHands(avatar,{weight:0,handWeight:1,handWeights:weights,hands,shoulderIn:[.024,.024]});
      model.gripTargets=[contact];
      model.gripWeights=weights;
    }
    this.hoseFor(model,v(side,.10,.55).applyAxisAngle(up,avatar.rotation.y).normalize(),cycle);
    cylinder.userData.oxygenPhase=phase;
  }

  pose(model,avatar,state,age){
    const u=avatar.userData,{cylinder,mask,storage}=model,{phase,floor}=state;
    const picking=phase==='pickingUp',storing=phase==='storing',placing=phase==='sittingTransition';
    const proneRecover=phase==='proneRecovery';
    const standing=phase==='standingTransition'||proneRecover;
    const liftStart=proneRecover?(Number.isFinite(state.riseStartedAt)?state.riseStartedAt-state.startedAt+PRONE_RISE_MS:Infinity):
      OXYGEN_LOWER+(state.floorMode?POSTURE_DURATION.standing:0);
    const lifting=standing&&age>=liftStart;
    if(state.proneMode&&!lifting){
      this.poseProne(model,avatar,state,age);
      return;
    }
    const onFloor=Boolean(floor),hand=state.hand,side=hand===0?-1:1,maskSide=-side;
    const setDown=storing||placing&&age<OXYGEN_SET_DOWN;
    const pickupAge=picking?age:age-liftStart;
    const pickup=picking||lifting;
    let shift=null;
    if(picking||storing){
      const from=storing?state.fromHeading:state.originHeading;
      const turn=ease(age,0,480),restore=storing?ease(age,OXYGEN_SET_DOWN,OXYGEN_STORE):0;
      avatar.rotation.y=from+shortestAngleDelta(from,state.heading)*turn+
        shortestAngleDelta(state.heading,state.originHeading)*restore;
      if(u.local)u.rotation=avatar.rotation.y;
    }else if(placing&&!u.seated&&age<OXYGEN_SET_DOWN){
      const transition=ease(age,0,525);
      const settle=state.floorMode?ease(age,1840,OXYGEN_SET_DOWN):0;
      avatar.rotation.y=state.actor.rotation+shortestAngleDelta(state.actor.rotation,state.stance.rotation)*transition;
      if(state.floorMode){
        avatar.rotation.y+=shortestAngleDelta(state.stance.rotation,state.floorHeading)*settle;
        if(u.local)u.rotation=avatar.rotation.y;
      }
      avatar.updateMatrixWorld(true);
      shift=avatar.worldToLocal(v(state.stance.x,state.stance.y,state.stance.z)).multiplyScalar(transition);
      u.body.position.add(shift);
      u.oxygenPoseShift=v(state.stance.x-avatar.position.x,state.stance.y-avatar.position.y,
        state.stance.z-avatar.position.z).multiplyScalar(transition);
    }else if(standing&&state.floorMode&&age>=OXYGEN_LOWER){
      avatar.rotation.y=state.actor.rotation+shortestAngleDelta(state.actor.rotation,state.stance.rotation)*ease(age,OXYGEN_LOWER,liftStart);
      if(u.local)u.rotation=avatar.rotation.y;
    }else if(proneRecover&&lifting){
      avatar.rotation.y=state.originHeading+shortestAngleDelta(state.originHeading,state.stance.rotation)*ease(pickupAge,0,485);
      if(u.local)u.rotation=avatar.rotation.y;
    }
    const cycle=oxygenBreathing(state)?(1-Math.cos(age/OXYGEN_CYCLE*Math.PI*2))/2:0;
    const bend=pickup?ease(pickupAge,410,1080)*(1-ease(pickupAge,1320,2230)):
      setDown?ease(age,515,1280)*(1-ease(age,1760,2290)):0;
    u.body.position.z+=(proneRecover?.13:.052)*bend;
    this.applyHands(avatar,{weight:1,handWeight:0,drop:.31*bend,leanX:.59*bend,
      feet:shift&&bend>0?[[-.15+shift.x,shift.y,shift.z],[.15+shift.x,shift.y,shift.z]]:undefined,
      seatedUpperBody:1,upperBodyBob:.019*cycle,shoulderBounce:[.017*cycle,.017*cycle]});
    if(bend>0){u.head.parent.rotation.x=.28*bend;u.oxygenHeadTilt=true;}
    u.torsoAnchor.scale.z=1+.024*cycle;
    u.actionPoseApplied=true;
    avatar.updateMatrixWorld(true);

    const angle=avatar.rotation.y,rotation=yaw(angle),upper=u.upperBodyRig;
    const handoff=phase==='applyingMask'?ease(age,0,330):phase==='standingBreathing'?1:
      phase==='lowering'&&!floor?1-ease(age,505,OXYGEN_LOWER):0;
    const twoCarry=u.body.localToWorld(v(0,.29,.34));
    const oneCarry=upper.localToWorld(v(side*.43,u.armJoints[hand].restY-.33-.071-grip.y,.20-grip.z));
    const held=twoCarry.lerp(oneCarry,handoff);
    const rest=storing||picking?storage:floor;
    const restPos=rest?v(rest.x,rest.y,rest.z):null;
    const floorRotation=rest?yaw(rest.rotation):rotation;
    let lift=1;
    if(pickup)lift=ease(pickupAge,1150,2210);
    else if(setDown)lift=1-ease(age,815,OXYGEN_CONTACT);
    else if(onFloor)lift=0;
    cylinder.position.copy(restPos?restPos.lerp(held,lift):held);
    if(lift>0&&lift<1)cylinder.position.y+=.026*Math.sin(lift*Math.PI);
    cylinder.quaternion.copy(floorRotation).slerp(rotation,lift);
    if(lift>0&&lift<1)cylinder.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(v(1,0,0),.095*Math.sin(lift*Math.PI)));

    let maskUp=oxygenBreathing(state)?1:0,maskGrip=oxygenBreathing(state)||phase==='seatedResting'&&!state.floorMode?1:0;
    if(phase==='applyingMask'){
      maskGrip=ease(age,onFloor?0:320,onFloor?390:640);
      maskUp=ease(age,onFloor?250:530,onFloor?840:950);
    }else if(phase==='lowering'){
      maskUp=1-ease(age,0,395);
      maskGrip=onFloor&&!state.floorMode?1:1-ease(age,325,585);
    }else if(standing&&!lifting){
      maskUp=state.maskWasUp?1-ease(age,0,340):0;
      maskGrip=(state.maskWasUp||!state.floorMode)?1-ease(age,325,675):0;
    }else if(placing&&age>=OXYGEN_SET_DOWN&&!state.floorMode){
      const seatedAge=age-OXYGEN_SET_DOWN;
      maskGrip=ease(seatedAge,230,565);maskUp=ease(seatedAge,460,950);
    }
    const maskCarry=upper.localToWorld(v(maskSide*.35,u.armJoints[1-hand].restY-.26,.32));
    const face=u.mouth.localToWorld(v(0,.019,.051));
    const targetMask=maskCarry.lerp(face,maskUp);
    const mount=holder.clone().applyQuaternion(cylinder.quaternion).add(cylinder.position);
    mask.position.copy(mount).lerp(targetMask,maskGrip);
    const faceQuaternion=u.head.parent.getWorldQuaternion(new THREE.Quaternion());
    mask.quaternion.copy(cylinder.quaternion).slerp(rotation.clone().slerp(faceQuaternion,maskUp),maskGrip);

    const down=v(0,-1,0),handTarget=(point,curl,axis=down)=>{
      const wrist=upper.worldToLocal(point.clone()).addScaledVector(axis,-.071);
      return [wrist.x,wrist.y,wrist.z,axis.x,axis.y,axis.z,0,0,1,curl];
    };
    let weights=[1,1];
    if(pickup)weights=[ease(pickupAge,620,990),ease(pickupAge,755,1100)];
    if(setDown)weights=weights.map(()=>1-ease(age,OXYGEN_CONTACT,1775));
    if(onFloor&&!pickup&&!setDown)weights=[0,0];
    const tankMix=ease(handoff,.3,1);
    const gripAxis=v(1,0,0).applyQuaternion(cylinder.quaternion).dot(v(1,0,0).applyQuaternion(rotation))>=0?1:-1;
    const contacts=[-1,1].map(direction=>grip.clone().add(v(direction*gripAxis*.070*(1-tankMix),0,0))
      .applyQuaternion(cylinder.quaternion).add(cylinder.position));
    const hands=contacts.map(point=>handTarget(point,.90));
    const maskHand=1-hand;
    if(!onFloor&&!pickup&&!setDown){
      weights[maskHand]=1-ease(handoff,.50,1);
      if(phase==='lowering')weights[maskHand]*=ease(age,485,740);
    }
    if(maskGrip>0){
      const lip=v(maskSide*.079,-.034,.031).applyQuaternion(mask.quaternion).add(mask.position);
      hands[maskHand]=handTarget(lip,.59,down.clone().lerp(v(0,.99,.14),maskUp).normalize());
      weights[maskHand]=Math.max(onFloor?0:weights[maskHand]*(1-maskGrip),maskGrip);
    }
    if(onFloor&&weights[hand]===0&&(u.seated||u.floorPose>.80)&&(!state.floorMode||!standing)){
      hands[hand]=state.floorMode&&u.floorKneeHands?.[hand]||[side*.17,.89,.32,0,-.30,.95,0,.95,.3,.24];
      weights[hand]=1;
    }
    this.applyHands(avatar,{weight:0,handWeight:1,handWeights:weights,hands,
      shoulderIn:weights.map((_,i)=>i===maskHand&&maskGrip>0?.075*maskUp:.067),
      shoulderLift:weights.map((_,i)=>i===maskHand?.055*maskUp:0)});
    avatar.updateMatrixWorld(true);
    model.gripTargets=contacts;model.gripWeights=weights;
    const outward=v(maskSide,0,.55).applyQuaternion(rotation).normalize();
    this.hoseFor(model,outward,cycle);
    cylinder.userData.oxygenPhase=phase;
  }
}
