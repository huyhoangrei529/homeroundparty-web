import * as THREE from 'three';
import {connectIcuCable} from './t1-icu-models.js';
import {icuExamFrame,ICU_EXAM,ICU_PREP} from './t1-icu-simulation.js';
import {shortestAngleDelta} from './shared.js';
import {icuEase} from './t1-icu-layout.js';

const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const progress=(age,start,end)=>icuEase((age-start)/(end-start));
const fromTo=(a,b,t)=>a.clone().lerp(b,t);
const clipByAction=new Map(ICU_PREP.slice(0,-1).map(clip=>['prep:'+clip.id,clip]));

export function prepDevice(b,model,points,clip){
  if(clip.id==='gas')return {mesh:model.gasPlug,park:model.bvmDock.clone(),target:model.oxygenOutlet.clone()};
  if(clip.id==='mask')return {mesh:model.mask,park:v(b.pump.x-.07,1.56,b.pump.z),
    target:points.face,rotation:points.faceRotation};
  if(clip.id==='tube')return {park:model.mask.position.clone().add(v(.20,-.18,0)),
    target:model.mask.position.clone().add(v(.05,-.05,0))};
  if(clip.id==='cuff')return {mesh:model.cuff,park:v(b.monitor.x,1.13,b.monitor.z),
    target:points.arm,rotation:points.armRotation};
  if(clip.id==='sensor')return {mesh:model.finger,park:v(b.monitor.x+.16,1.77,b.monitor.z),
    target:points.finger,rotation:points.fingerRotation};
  if(clip.id==='monitor')return {park:model.control.position.clone().add(v(0,-.08,-b.side*.16)),
    target:model.control.position.clone().add(v(0,0,-b.side*.0125))};
  const i=clip.electrode;
  return {mesh:model.electrodes[i],park:model.ecgRack[i].clone(),
    target:points.electrodes[i],rotation:points.torsoRotation};
}

export function prepPose(action,age,b,model,points){
  const removal=action.startsWith('remove:');
  const clip=clipByAction.get(removal?'prep:'+action.slice(7):action==='maskOff'||action==='maskBack'?'prep:mask':action);
  if(!clip)return null;
  const device=prepDevice(b,model,points,clip);
  const reversed=removal||action==='maskOff';
  if(reversed)[device.park,device.target]=[device.target,device.park];
  if(action==='maskOff'||action==='maskBack'||removal){
    const duration=removal?Math.max(1050,clip.ms*.7):action==='maskOff'?1550:1900;
    age=age*clip.ms/duration;
  }
  const start=progress(age,clip.grab,clip.lift),transfer=progress(age,clip.lift,clip.contact);
  const attach=progress(age,clip.contact,clip.attach),hold=1-progress(age,clip.attach,clip.release);
  const held=fromTo(device.park,device.target,transfer);
  if(clip.id!=='monitor')held.y+=.14*start*(1-transfer)+.11*Math.sin(Math.PI*transfer);
  const side=['mask','monitor','gas'].includes(clip.id)?1:-1,primaryIndex=side===1?1:0;
  const behind=v(.045*side,.045,-.012*b.side);
  const primary=held.clone().add(behind);
  const secure=device.target.clone().add(v(.10*side,.045,.07*b.side));
  const support=fromTo(held.clone().add(v(.007,.03,.115*b.side)),secure,transfer);
  const grip=clip.id==='monitor'?.14:progress(age,clip.grab-120,clip.grab+130)*.77;
  const secondary=['mask','cuff','sensor'].includes(clip.id);
  return {device,held,transfer,attach,grip,reversed,primaryIndex,lean:.15+transfer*.56,shift:.09+transfer*.27,
    hands:side===1?[support,primary]:[primary,support],
    weights:side===1?[secondary?hold*.8:0,hold]:[hold,secondary?hold*.76:0],
    reach:progress(age,0,clip.grab)*hold,opening:Math.sin(Math.PI*transfer)};
}
export function turnForPreparation(avatar,prep,dt){
  const {park,target}=prep.device;
  const yaw=point=>Math.atan2(point.x-avatar.position.x,point.z-avatar.position.z);
  const from=yaw(park),to=yaw(target);
  const desired=from+shortestAngleDelta(from,to)*prep.transfer;
  avatar.rotation.y+=shortestAngleDelta(avatar.rotation.y,desired)*Math.min(1,dt*14);
}

export function makeStethoscope(view){
  const group=new THREE.Group();group.name='ICU independent stethoscope';view.root.add(group);
  const tips=[-1,1].map(i=>{
    const tip=new THREE.Group();tip.name=i<0?'Left earpiece':'Right earpiece';
    view.sphere(tip,0,0,0,.025,view.m.rubber);group.add(tip);return tip;
  });
  const binaural=tips.map(()=>Array.from({length:5},()=>view.cylinder(group,0,0,0,.009,1,view.m.chrome)));
  const tube=Array.from({length:8},()=>view.cylinder(group,0,0,0,.011,1,view.m.rubber));
  const split=view.sphere(group,0,0,0,.019,view.m.rubber);
  const chest=new THREE.Group();chest.name='Independent chest piece';group.add(chest);
  view.cylinder(chest,0,.020,0,.054,.030,view.m.chrome);
  view.cylinder(chest,0,.004,0,.048,.008,view.m.navy).name='Stethoscope diaphragm';
  view.cylinder(chest,0,.034,.043,.013,.039,view.m.chrome).rotation.x=Math.PI/2;
  return {group,tips,binaural,tube,split,chest};
}

export function stethoscopePose(view,model,points,step,now){
  const {avatar:a,scope}=model,u=a.userData;
  const active=step.action==='exam'||step.action==='scopeStow';
  const frame=icuExamFrame(step.action==='scopeStow'?(step.detail?.from??0):step.age);
  const aborted=step.action==='scopeStow'?progress(step.age,0,ICU_EXAM.abort):0;
  let earMix=0,grip=0,take=0,contact=0,tilt=0,index=null,travel=0,hover=0,returnChest=0;
  if(active){
    const {phase,t}=frame;
    if(phase==='wear'){
      earMix=progress(t,.21,.77);
      grip=progress(t,0,.18)*(1-progress(t,.81,1));
    }else if(phase==='listen'){
      earMix=1;index=frame.index;
      const first=index===0,last=index===ICU_EXAM.count-1;
      take=(first?progress(t,0,.14):1)*(last?1-progress(t,.93,1):1);
      travel=progress(t,first?.13:0,.24);
      contact=progress(t,.22,.37)*(1-progress(t,.72,.87));
      hover=first?progress(t,.11,.22):1;
      if(last)returnChest=progress(t,.87,1);
      tilt=contact*.105;
    }else{
      earMix=1-progress(t,.44,.82);
      grip=progress(t,.12,.42)*(1-progress(t,.85,1));
    }
  }
  earMix*=1-aborted;grip=Math.max(grip*(1-aborted),Math.sin(aborted*Math.PI));
  take*=1-aborted;contact*=1-aborted;
  if(tilt){u.head.parent.rotation.z=tilt*(1-aborted);model.scopeHead=true;}
  const earPoint=i=>u.ears[i].localToWorld(v(i===0?-.044:.044,0,.020));
  const collar=i=>u.upperBodyRig.localToWorld(v(i===0?-.185:.185,1.24,.245));
  const storage=()=>u.upperBodyRig.localToWorld(v(.11,1.03,.32));
  const contactPoint=()=>{
    if(index===null||!points)return storage();
    const from=index===0?storage():points.exam[index-1];
    const point=fromTo(from,points.exam[index],travel);
    point.y+=.129*hover*(1-contact);
    return point.lerp(storage(),Math.max(returnChest,aborted));
  };
  const earGuide=i=>fromTo(collar(i),earPoint(i),earMix);
  let wristTarget;
  if(grip>.001||take>.001){
    if(grip>.001){
      const hands=[earGuide(0).add(v(-.039,.01,.065)),earGuide(1).add(v(.039,.01,.065))];
      view.reach(model,hands,1,0,{weights:[grip,grip],curl:.82,shift:0,drop:0,inward:.045});
    }else{
      const target=contactPoint();
      const toward=Math.atan2(target.x-a.position.x,target.z-a.position.z);
      a.rotation.y+=shortestAngleDelta(a.rotation.y,toward)*take*.92;
      wristTarget=target.clone().add(v(.018,.063,0));
      const distance=Math.hypot(target.x-a.position.x,target.z-a.position.z);
      const shift=Math.min(.60,Math.max(.02,distance-.48))*take;
      view.reach(model,[null,wristTarget],1,.43*take,{weights:[0,take],curl:.79,
        shift,drop:.27*take,inward:.146,feet:[[-.15,0,.18],[.15,0,.32]]});
    }
  }
  const ears=[earGuide(0),earGuide(1)];
  const chest=contactPoint();
  if(wristTarget){
    const distance=u.armJoints[1].wrist.getWorldPosition(v()).sub(wristTarget);
    chest.addScaledVector(distance,take*(1-contact));
  }
  // Preserve the continuous shape while the headset and diaphragm change anchors.
  scope.chest.position.copy(chest);
  scope.chest.quaternion.identity().slerp(new THREE.Quaternion().setFromAxisAngle(v(1,0,0),Math.PI*.5),1-contact);
  const neck=u.upperBodyRig.localToWorld(v(.01,1.12,.26+earMix*.07));
  const junction=neck.clone().lerp(chest,.19);
  scope.split.position.copy(junction);
  const update=now-(scope.lastCable??-Infinity)>(view.world.camera.position.distanceTo(a.position)>13?95:20);
  if(update||!active&&!scope.drawn){
    for(const [i,tip] of scope.tips.entries()){
      tip.position.copy(ears[i]);
      connectIcuCable(scope.binaural[i],ears[i],junction,.03);
    }
    const connector=scope.chest.localToWorld(v(0,.034,.058));
    if(index!==null&&points){
      const guide=junction.clone().lerp(connector,.52);
      guide.y=Math.max(guide.y,connector.y+.10);
      connectIcuCable(scope.tube.slice(0,4),junction,guide,.062);
      connectIcuCable(scope.tube.slice(4),guide,connector,-.016);
    }else connectIcuCable(scope.tube,junction,connector,.10+earMix*.06);
    scope.lastCable=now;scope.drawn=true;
  }
  scope.phase=active?frame.phase:'stored';
  scope.index=index;
}

export function makeSyringe(view){
  const model=new THREE.Group();model.name='ICU syringe';view.root.add(model);
  view.cylinder(model,0,.026,0,.031,.146,view.m.mask);
  view.box(model,0,.107,0,.095,.016,.042,view.m.white);
  const plunger=new THREE.Group();model.add(plunger);
  view.cylinder(plunger,0,.138,0,.012,.115,view.m.white);
  view.cylinder(plunger,0,.191,0,.037,.013,view.m.chrome);
  view.cylinder(model,0,-.063,0,.015,.037,view.m.blue);
  view.cylinder(model,0,-.095,0,.003,.036,view.m.chrome);
  model.userData.plunger=plunger;return model;
}
