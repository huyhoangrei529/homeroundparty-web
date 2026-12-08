import {Vector3,Quaternion} from 'three';
import {solveTwoBone} from './avatar-actions.js?v=20261130-01';
import {MEDITATION_PAD_TOP} from './meditation-layout.js';
import {meditationEase} from './meditation-session.js?v=20261207-04';
import {fishHandPose} from './meditation-mokugyo.js?v=20261207-02';

const up=new Vector3(0,1,0);
const v=(x,y,z)=>new Vector3(x,y,z);
const mix=(a,b,t)=>a+(b-a)*t;

function crossLegs(avatar,rig,entry,extraClearance){
  const u=avatar.userData;
  if(entry===1&&u.meditationLegPose){
    u.meditationLegPose.forEach(([leg,knee,ankle],i)=>{
      u.legs[i].quaternion.copy(leg);u.knees[i].quaternion.copy(knee);u.ankles[i].quaternion.copy(ankle);
    });
    return;
  }
  const saved=[];
  for(let i=0;i<2;i++){
    const side=i===0?-1:1,leg=u.legs[i],delay=i*.136;
    const fold=meditationEase((entry-.28-delay)/.32),plant=meditationEase((entry-.08)/.23);
    const root=meditationEase(entry/.42),step=meditationEase((entry-i*.16)/.255);
    const forward=mix(.22*plant+(step-root)*1.02,.51-i*.115-extraClearance,fold);
    const onPad=1-meditationEase((Math.hypot(.19,forward+(root-1)*1.02)-.36)/.20);
    const rise=Math.sin(step*Math.PI)*.12+Math.sin(fold*Math.PI)*.13;
    const height=mix(onPad*.12,.132+i*.073,fold)+rise;
    const ankle=v(mix(side*.19,-side*.19,fold),rig.ankle+height,forward).sub(u.body.position);
    const pole=v(side*(.14+.86*fold),.02,.90-.39*fold);
    const [thigh,knee,shin]=solveTwoBone(leg.position,ankle,pole,rig.thigh,rig.shin);
    const toes=new Quaternion().setFromAxisAngle(up,-side*1.02*fold);
    leg.quaternion.copy(thigh);u.knees[i].quaternion.copy(knee);u.ankles[i].quaternion.copy(shin.invert().multiply(toes));
    if(entry===1)saved.push([thigh,knee,u.ankles[i].quaternion.clone()]);
  }
  if(saved.length)u.meditationLegPose=saved;
}

function pinch(arm,side,weight){
  if(weight<.002)return;
  const index=arm.fingers[0],thumb=arm.fingers[4];
  const contact=thumb.base.position.clone().add(v(side*.010,-.045,.023));
  for(const [digit,length,pole] of [[index,.070,v(-side*.60,-.12,.75)],[thumb,.058,v(side*.68,-.18,-.43)]]){
    const [base,tip]=solveTwoBone(digit.base.position,contact,pole,length*.55,length*.45);
    digit.base.quaternion.slerp(base,weight);digit.tip.quaternion.slerp(tip,weight);
  }
}

function poseProstration(avatar,frame,rig,apply){
  const u=avatar.userData,t=frame.entry,{hands,bow}=frame.prostration;
  const weight=meditationEase((t-.16)/.67);
  const kneeY=MEDITATION_PAD_TOP+.082,kneeZ=.12;
  const shinDrop=.133,ankleZ=kneeZ-Math.sqrt(rig.shin**2-shinDrop**2);
  const hipLift=.235,hipZ=kneeZ-Math.sqrt(rig.thigh**2-hipLift**2);
  u.floorPose=weight;
  u.body.position.set(0,(kneeY+hipLift-rig.hip)*weight,hipZ*weight);
  for(let i=0;i<2;i++){
    const side=i===0?-1:1;
    const fold=meditationEase((t-(i===0?.24:.41))/.47);
    const root=meditationEase(t/.42);
    const step=meditationEase((t-i*.105)/.36);
    const stepBack=(step-root)*1.02;
    const push=frame.standingUp&&i===1?Math.sin(Math.PI*fold)*.25:0;
    const lift=Math.sin(Math.PI*fold)*.115+Math.sin(Math.PI*step)*.099;
    const foot=v(side*.15,mix(rig.ankle,kneeY-shinDrop,fold)+lift,mix(stepBack,ankleZ,fold)+push);
    const [hip,knee,shin]=solveTwoBone(u.legs[i].position,foot.sub(u.body.position),v(side*.06,.02,1),rig.thigh,rig.shin);
    const toeDown=new Quaternion().setFromAxisAngle(v(1,0,0),.88*fold);
    u.legs[i].quaternion.copy(hip);u.knees[i].quaternion.copy(knee);
    u.ankles[i].quaternion.copy(shin.invert().multiply(toeDown));
  }
  const support=meditationEase((bow-.17)/.53);
  const lean=.10*Math.sin(t*Math.PI)+.066*weight+1.49*bow;
  apply(avatar,{weight:1,handWeight:0,leanX:lean,head:[.16*bow,0,0],face:{},
    upperBodyBob:-.072*bow,shoulderBounce:[-.036*weight,-.036*weight]},1,rig);
  const reach=meditationEase((t-.41)/.35);
  const palms=u.armJoints.map((arm,i)=>{
    const side=i===0?-1:1;
    const chest=v(side*.087,-.202,.359).add(v(0,arm.restY,0));
    const thigh=v(side*.155,kneeY+hipLift+.103,-.076);
    const ground=v(side*.212,.101,.693);
    const toRig=point=>u.upperBodyRig.worldToLocal(avatar.localToWorld(point));
    const wrist=toRig(thigh).lerp(chest,hands).lerp(toRig(ground),support);
    const forward=v(side*.07,-.43,.91).lerp(v(-side*.29,.95,.083),hands).lerp(v(0,-.035,1),support).normalize();
    const normal=v(0,-1,-.12).lerp(v(-side,0,0),hands).lerp(v(0,-1,0),support);
    // Transform avatar-space support vectors to the bent torso's coordinates.
    const undo=u.upperBodyRig.quaternion.clone().invert();
    forward.applyQuaternion(undo);normal.applyQuaternion(undo);
    return [...wrist,...forward,...normal,.06];
  });
  const fingers={curl:[.035,.040,.045,.055,.15],spread:[0,0,0,0,0]};
  apply(avatar,{weight:0,handWeight:reach,hands:palms,fingerPoses:[fingers,fingers],
    shoulderIn:[.062*reach,.062*reach],elbowPoles:[[-.65,-1,-.40],[.65,-1,-.40]]},1,rig);
  if(u.skirtRig.visible)for(const mesh of u.skirtRig.children)mesh.morphTargetInfluences[0]=weight;
  u.actionPoseApplied=true;
}

export function poseMeditation(avatar,frame,rig,applyAvatarAction){
  const u=avatar.userData,t=frame.entry;
  if(t<=.005){u.floorPose=0;return;}
  if(frame.prostration){poseProstration(avatar,frame,rig,applyAvatarAction);return;}
  const lowering=meditationEase((t-.12)/.55),upright=meditationEase((t-.52)/.18);
  u.floorPose=lowering;
  u.body.position.set(0,((frame.padTop??MEDITATION_PAD_TOP)+.171-rig.hip)*lowering,0);
  crossLegs(avatar,rig,t,frame.padTop?.065:0);
  const reachWeight=meditationEase((t-.51)/.24);
  const fish=frame.fish?fishHandPose(frame.fish):null;
  const bend=fish?fish.reaching*(1-frame.fish.lift)*.35:0;
  applyAvatarAction(avatar,{weight:1,handWeight:0,leanX:.23*lowering-.13*upright+bend,
    shoulderBounce:[-.071*reachWeight,-.071*reachWeight],upperBodyBob:frame.breath*.0035},1,rig);
  u.torsoAnchor.scale.z=1+frame.breath*.023;
  u.torsoAnchor.scale.x=1+frame.breath*.006;
  const hands=u.knees.map((knee,i)=>{
    const side=i===0?-1:1;
    const top=knee.getWorldPosition(v(0,0,0));top.y+=.126;
    top.add(v(-side*.026,0,-.060).applyAxisAngle(up,avatar.rotation.y));
    const wrist=u.upperBodyRig.worldToLocal(top);
    const rotation=Math.PI*(1-frame.gesture);
    return [...wrist,side*.26,-.02,.96,side*Math.sin(rotation),Math.cos(rotation),.04,.14];
  });
  const resting={curl:[.20,.29,.32,.37,.25],spread:[0,.025,0,-.025,0]};
  applyAvatarAction(avatar,{weight:0,handWeight:reachWeight,hands,fingerPoses:[resting,resting],
    elbowPoles:[[-1,-.6,-.65],[1,-.6,-.65]]},1,rig);
  if(fish){
    const direction=v(.025,-.28,.96).normalize().applyAxisAngle(up,avatar.rotation.y);
    const wrist=u.upperBodyRig.worldToLocal(fish.gripPoint.clone().addScaledVector(direction,-.079));
    const handDirection=u.upperBodyRig.worldToLocal(fish.gripPoint.clone()).sub(wrist).normalize();
    const pose=[...wrist,...handDirection,.29,-.94,.10,.19+.70*fish.grip];
    applyAvatarAction(avatar,{weight:0,handWeight:fish.reaching,hands:[null,pose],
      elbowPoles:[[-1,-.6,-.65],[1,-.72,-.36]],thumbGrip:.24+.65*fish.grip},1,rig);
  }
  u.armJoints.forEach((arm,i)=>pinch(arm,i===0?-1:1,frame.gesture*reachWeight));
  u.faceRig.apply([.035*lowering-.020*upright,0,0],{},1);
  for(const eye of u.eyes)eye.scale.y=1-.965*frame.eyeClose;
  if(u.skirtRig.visible)for(const mesh of u.skirtRig.children)mesh.morphTargetInfluences[0]=lowering;
  u.actionPoseApplied=true;
}
