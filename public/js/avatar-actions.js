import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import {FLAG_WAVE_MS} from './event-items.js';
import {T1_ACTIONS,isT1Action} from './t1-cinema.js';

export const ACTION_DURATIONS = Object.freeze({
  greet: 3100, jump: 1500, dance: 9400, wave: 3300, clap: 4200, laugh: 6500, jumpControl: 1500,
  flagWave: FLAG_WAVE_MS,
  ...Object.fromEntries(Object.entries(T1_ACTIONS).map(([id,{duration}])=>[id,duration]))
});
export const isSeatedGesture = kind => ['greet','wave','clap'].includes(kind)||isT1Action(kind);
export function entersSeatActionSpace(walker,candidate,performer){
  if(Math.abs((walker.y||0)-(performer.y||0))>.8)return false;
  const distance=Math.hypot(candidate.x-performer.x,candidate.z-performer.z);
  return distance<1.04&&distance<Math.hypot(walker.x-performer.x,walker.z-performer.z);
}
export const UPPER_ARM = .235;
export const FOREARM = .18;

const mix = (a,b,t) => a+(b-a)*t;
const smooth = t => {
  t = Math.max(0,Math.min(1,t));
  return t*t*(3-2*t);
};
const range = (t,from,to) => smooth((t-from)/(to-from));
const ramp = (t,end,up=.4,down=.45) => range(t,0,up)*(1-range(t,end-down,end));
const track = (t,frames) => {
  const next = frames.findIndex(([time])=>time>t);
  if(next<=0)return frames[next===0?0:frames.length-1][1];
  const [start,a]=frames[next-1], [end,b]=frames[next];
  const f=range(t,start,end);
  return a.map((v,i)=>mix(v,b[i],f));
};
// Each hand track stores wrist position, finger direction, palm normal, and grip.
const hand = (x,y,z,fx,fy,fz,px,py,pz,grip=0) => [x,y,z,fx,fy,fz,px,py,pz,grip];
const mirror = p => p.map((v,i)=>[0,3,6].includes(i)?-v:v);
const salute=hand(-.442,1.735,.204,.62,.77,.16,.06,-.62,.78);
const flick=hand(-.495,1.68,.27,-.26,.87,.42,-.20,-.60,.77,.06);
const danceSide=hand(-.718,1.45,.105,-.92,.25,.21,-.16,-.45,.88,.15);
const danceHigh=hand(-.49,1.845,.115,-.24,.95,.18,-.55,-.20,.80,.12);
const danceSweep=hand(-.184,1.37,.295,.70,.35,.54,.42,-.76,.55,.19);
const danceLow=hand(-.56,1.27,.22,-.65,-.3,.69,-.34,-.85,.40,.21);
const danceRight=[[0,danceSide],[1.1,danceSide],[2.12,danceHigh],[3.24,danceSweep],[4.28,danceLow],
  [5.31,danceSide],[6.31,danceHigh],[7.38,danceSweep],[8.05,danceSide],[9.4,danceSide]];
const danceLeft=[[0,danceSide],[1.1,danceSide],[2.14,danceLow],[3.24,danceHigh],[4.28,danceSweep],
  [5.31,danceHigh],[6.31,danceLow],[7.38,danceSweep],[8.05,danceSide],[9.4,danceSide]];
const clapGap=[[0,.205],[.62,.205]];
for(let i=0;i<5;i++){
  const time=.88+i*.55;
  clapGap.push([time,.100]);
  if(i<4)clapGap.push([time+.275,.205]);
}
clapGap.push([3.35,.116],[4.2,.116]);

const laughCover=hand(-.181,1.598,.332,.96,.27,-.03,.025,.05,-1,.32);
const laughLower=hand(-.306,1.347,.284,.28,-.62,.73,.78,-.29,-.52,.50);
const laughPoint=hand(-.249,1.287,.352,.15,.015,.99,.80,.58,-.12,.91);
const laughHands=[[0,laughCover],[1.79,laughCover],[2.62,laughLower],[3.16,laughLower],
  [3.71,laughPoint],[4.83,laughPoint],[5.43,laughLower],[6.5,laughLower]];
const laughHead=[[0,[0,0,0]],[.52,[.145,0,.014]],[1.74,[.116,0,.021]],
  [2.71,[-.116,-.025,.019]],[3.24,[-.071,.012,-.014]],[4.65,[-.038,.045,.029]],
  [5.49,[.032,.064,.053]],[5.95,[.027,.056,.043]],[6.5,[0,0,0]]];

// Hand order follows the avatar rig: anatomical right, then left.
const ready=[
  hand(-.29,1.38,.235,-.10,.88,.44,0,-.42,.90,.60),
  hand(.29,1.38,.235,.10,.88,.44,0,-.42,.90,.60)
];
const celebrations={
  t1Shh:{
    // The bent right forearm lifts a vertical index to the center of the lips.
    // The back of the hand faces outward, with the thumb beside the folded fingers.
    hands:[hand(-.054,1.476,.287,0,1,0,-.27,0,-.963)],
    fingers:[{curl:[0,1.15,1.18,1.18,.56],spread:[0,0,0,0,.13]}],
    inward:[.09,0],lift:[.032,0],elbowPoles:[[-.72,-1.35,.13]],
    head:[.053,-.022,-.018],face:{smile:.02,squint:.13}
  },
  t1Keria:{
    // Right palm faces the camera. Its two extended fingers cross the chest
    // toward the left, with the left fist underneath the small sideways V.
    hands:[hand(-.167,1.427,.315,.96,.27,-.028,0,0,1),
      hand(.145,1.331,.318,-.84,.51,.07,0,.14,-1)],
    fingers:[{curl:[.015,.025,1.26,1.25,.82],spread:[.16,-.10,0,0,.09]},
      {curl:[.72,.79,.83,.87,.59]}],
    inward:[.065,.072],lift:[.022,.008],elbowPoles:[[-1,.55,-.28],[1,-.71,-.19]],
    head:[-.018,.009,-.047],face:{smile:.16,squint:.09,smirk:.07}
  },
  t1Oner:{
    // The right forearm crosses in front of the left at the upper chest.
    // With their backs outward, both hands fan up toward the opposite shoulders.
    hands:[hand(.016,1.416,.383,.61,.792,.015,.06,0,-1),
      hand(-.029,1.391,.258,-.63,.777,.012,-.06,0,-1)],
    fingers:[{curl:[.023,.022,.026,.038,.10],spread:[.019,.006,-.006,-.018,.16]},
      {curl:[.024,.022,.025,.036,.10],spread:[-.019,-.006,.006,.018,-.16]}],
    inward:[.185,.115],lift:[.014,.024],elbowPoles:[[-.66,-1.12,.31],[.67,-1.07,.18]],
    head:[-.009,0,0],face:{smile:.08,squint:.10}
  },
  t1Zeus:{
    // The anatomical left hand is above the right. The left index points
    // diagonally up and the right down, with opposing thumbs at the center.
    hands:[hand(-.133,1.330,.328,.662,-.750,.03,0,0,1),
      hand(.121,1.381,.307,-.700,.714,.02,0,0,-1)],
    fingers:[{curl:[.02,1.20,1.22,1.22,.025],spread:[-.13,0,0,0,.63]},
      {curl:[.02,1.20,1.22,1.22,.025],spread:[.16,0,0,0,-.57]}],
    inward:[.075,.08],lift:[.012,.017],elbowPoles:[[-1,-.65,-.2],[1,-.49,-.22]],
    head:[-.013,0,.006],face:{smile:.12,squint:.09,smirk:.07}
  }
};

function celebrationPose(kind,t,end){
  const target=celebrations[kind],shh=kind==='t1Shh';
  const approach=range(t,.27,.85),release=range(t,end-.64,end-.19);
  const placed=approach*(1-release),weight=ramp(t,end,.58,.70);
  const breath=Math.sin(t*2*Math.PI*.62)*.003*placed;
  return {weight,hands:target.hands.map((pose,i)=>{
    const wrist=ready[i].map((value,j)=>mix(value,pose[j],placed));
    wrist[1]+=breath;
    return wrist;
  }),fingerPoses:target.fingers.map(pose=>({
    curl:pose.curl.map(value=>mix(.58,value,placed)),
    spread:pose.spread?.map(value=>value*placed)
  })),shoulderLift:target.lift,shoulderIn:target.inward,elbowPoles:target.elbowPoles,
  head:target.head.map(value=>value*placed),
  face:target.face,leanX:shh?.015:.022,upperBodyBob:breath*.30,
  seatedUpperBody:.65,seatedHandDepth:shh?0:.014};
}

export function sampleAvatarAction(kind,t){
  const end=ACTION_DURATIONS[kind]/1000;
  if(!(t>=0&&t<end))return null;
  if(isT1Action(kind))return celebrationPose(kind,t,end);
  const phase=2*Math.PI*t;
  if(kind==='greet'){
    return {weight:ramp(t,end,.74,.64),hands:[track(t,[[0,salute],[1.44,salute],[1.82,flick],[2.27,flick]])]};
  }
  if(kind==='wave'){
    const swing=ramp(t-.63,2.08,.23,.25)*Math.sin((t-.63)*2*Math.PI*4/2.08);
    return {weight:ramp(t,end,.62,.65),hands:[hand(-.592+.006*swing,1.52,.145,
      -.10+.39*swing,.96,.12,.045*swing,-.08,1,.07)]};
  }
  if(kind==='clap'){
    const gap=track(t,clapGap.map(([time,value])=>[time,[value]]))[0];
    const close=(.205-gap)/.105;
    const wrist=hand(-gap,1.348,.276,0,.87,.49,1,0,0,.02);
    return {weight:ramp(t,end,.52,.68),hands:[wrist,mirror(wrist)],drop:.016+.019*close,
      leanX:.03+.035*close,seatedUpperBody:.36};
  }
  if(kind==='laugh'){
    const covered=range(t,.55,1.15)*(1-range(t,1.75,2.51));
    const open=range(t,1.71,2.51)*(1-range(t,4.68,5.47));
    const point=range(t,3.16,3.73)*(1-range(t,4.83,5.44));
    const smirk=range(t,4.93,5.51)*(1-range(t,6.02,6.5));
    const pulse=range(t,.97,1.39)*(1-range(t,4.48,5.57))*Math.sin(2*Math.PI*3.45*t);
    const head=track(t,laughHead);
    const wrist=track(t,laughHands);
    wrist[1]+=.006*pulse;
    return {
      weight:ramp(t,end,.32,.28),handWeight:range(t,.45,1.21)*(1-range(t,4.91,5.96)),
      hands:[wrist],shoulderLift:.045*covered,shoulderBounce:[.006*pulse,.007*pulse],
      head:[head[0]+.019*pulse,head[1],head[2]+.010*pulse],
      leanX:.035*covered-.024*open,leanZ:.013*pulse,upperBodyBob:.009*pulse,
      indexPoint:point,thumbGrip:.32+.073*point,
      face:{
        jaw:open*(.74+.17*pulse)+.14*covered*(1+pulse),
        smile:.48*covered+.94*open+.64*smirk,
        squint:.28*covered+.52*open+.14*smirk,
        smirk
      }
    };
  }
  if(kind==='jump'||kind==='jumpControl'){
    const flight=Math.max(0,Math.min(1,(t-.34)/.64));
    const air=1.24*flight*(1-flight);
    const bend=track(t,[[0,[0]],[.22,[.123]],[.34,[0]],[.98,[0]],[1.10,[.095]],[1.5,[0]]])[0];
    const reach=range(t,.23,.57)*(1-range(t,.87,1.48));
    const wrist=hand(-.449,1.875,.085,-.18,.96,.17,-.14,.19,.98,.7);
    return {weight:1,handWeight:reach,hands:[wrist,mirror(wrist)],shoulderLift:.098,
      air,drop:bend,feet:[[-.15,air+.070*Math.sin(Math.PI*flight),.052*Math.sin(Math.PI*flight)],
        [.15,air+.070*Math.sin(Math.PI*flight),.052*Math.sin(Math.PI*flight)]]};
  }
  if(kind==='dance'){
    const rhythm=Math.sin(phase/2.15);
    const step=range(t,7.4,8.02)*(1-range(t,8.85,9.4));
    const lift=.065*(Math.sin(Math.PI*range(t,7.4,8.02))+Math.sin(Math.PI*range(t,8.85,9.4)));
    const hands=[track(t,danceRight),mirror(track(t,danceLeft))];
    return {weight:ramp(t,end,.92,.53),hands,shoulderLift:hands.map(wrist=>Math.max(0,wrist[1]-1.54)*.30),
      sway:.052*rhythm,drop:.046+.02*Math.cos(phase/.98),leanZ:.09*rhythm,twist:.074*Math.sin(phase/2.35),
      hipYaw:.056*Math.sin(phase/2.35+.45),toeYaw:[0,.22*step],
      feet:[[-.15,0,0],[.15+.14*step,lift,.10*step]]};
  }
  return null;
}

const down=new Vector3(0,-1,0), up=new Vector3(0,1,0);
const segment=(direction)=>new Quaternion().setFromUnitVectors(down,direction.normalize());

// The pole picks the plane in which the elbow or knee bends. Only rotations
// are applied to the fixed-length bones.
export function solveTwoBone(start,target,pole,upper,lower){
  const direction=target.clone().sub(start);
  const distance=Math.max(Math.abs(upper-lower)+.0001,Math.min(direction.length(),upper+lower-.0001));
  direction.normalize();
  const bend=pole.clone().addScaledVector(direction,-pole.dot(direction)).normalize();
  const along=(upper*upper+distance*distance-lower*lower)/(2*distance);
  const middle=start.clone().addScaledVector(direction,along).addScaledVector(bend,Math.sqrt(Math.max(0,upper*upper-along*along)));
  const first=segment(middle.clone().sub(start));
  const second=segment(start.clone().addScaledVector(direction,distance).sub(middle));
  return [first,first.clone().invert().multiply(second),second];
}

function palmOrientation(p){
  const y=new Vector3(-p[3],-p[4],-p[5]).normalize();
  const z=new Vector3(p[6],p[7],p[8]);
  z.addScaledVector(y,-z.dot(y)).normalize();
  const x=new Vector3().crossVectors(y,z);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z));
}

export function resetArmJoints(avatar){
  for(const limb of avatar.armJoints){
    limb.shoulder.position.y=limb.restY;
    limb.shoulder.rotation.y=limb.shoulder.rotation.z=0;
    limb.elbow.quaternion.identity();
    limb.wrist.quaternion.identity();
    limb.clavicle.visible=false;
    limb.restingHand.visible=true;
    limb.articulatedHand.visible=false;
    for(const {base,tip,restAngle} of limb.fingers){base.rotation.x=0;tip.rotation.x=0;base.rotation.z=restAngle??0;}
  }
  avatar.upperBodyRig.position.set(0,0,0);
  avatar.upperBodyRig.quaternion.identity();
  if(avatar.faceRig?.acting)avatar.faceRig.reset();
  for(const leg of avatar.legs)leg.position.set(Math.sign(leg.position.x)*.15,leg.position.y,0);
}

export function applyAvatarAction(avatar,pose,fade,rig,{seated=false,externalAir=0}={}){
  const u=avatar.userData;
  const weight=pose.weight*fade;
  const handsWeight=(pose.handWeight??pose.weight)*fade;
  if(weight<=0&&handsWeight<=0)return;
  if(!seated&&(pose.sway||pose.drop||pose.air||pose.feet)){
    const base=u.body.position.clone();
    u.body.position.x+=(pose.sway||0)*weight;
    u.body.position.y+=((pose.air||0)-externalAir-(pose.drop||0))*weight;
    for(const [i,leg] of u.legs.entries()){
      const desired=pose.feet?.[i]||[leg.position.x,0,0];
      const target=new Vector3(0,-rig.shin,0).applyQuaternion(u.knees[i].quaternion);
      target.y-=rig.thigh;
      target.applyQuaternion(leg.quaternion).add(leg.position).add(base);
      target.lerp(new Vector3(desired[0],rig.ankle+desired[1]-externalAir,desired[2]),weight).sub(u.body.position);
      if(pose.hipYaw)leg.position.applyAxisAngle(up,pose.hipYaw*weight);
      const [upper,knee,lower]=solveTwoBone(leg.position,target,new Vector3(0,0,1),rig.thigh,rig.shin);
      leg.quaternion.copy(upper);
      u.knees[i].quaternion.copy(knee);
      u.ankles[i].quaternion.copy(lower).invert();
      if(pose.toeYaw?.[i])u.ankles[i].quaternion.multiply(new Quaternion().setFromAxisAngle(up,pose.toeYaw[i]*weight));
    }
  }
  const torsoWeight=weight*(seated?(pose.seatedUpperBody||0):1);
  if(torsoWeight&&(pose.leanX||pose.leanZ||pose.twist||pose.upperBodyBob)){
    const pivot=new Vector3(0,rig.hip,0);
    u.upperBodyRig.quaternion.setFromEuler(new Euler((pose.leanX||0)*torsoWeight,(pose.twist||0)*torsoWeight,(pose.leanZ||0)*torsoWeight));
    u.upperBodyRig.position.copy(pivot).sub(pivot.clone().applyQuaternion(u.upperBodyRig.quaternion));
    u.upperBodyRig.position.y+=(pose.upperBodyBob||0)*torsoWeight;
  }
  if(pose.face)u.faceRig.apply(pose.head,pose.face,weight);
  if(pose.shoulderBounce){
    const shoulderWeight=seated?weight*.58:weight;
    u.armJoints.forEach((arm,i)=>{arm.shoulder.position.y+=pose.shoulderBounce[i]*shoulderWeight;});
  }
  if(handsWeight<=0)return;
  for(const [i,p] of (pose.hands||[]).entries()){
    const handWeight=handsWeight*(pose.handWeights?.[i]??1);
    if(!p||handWeight<=.001)continue;
    const arm=u.armJoints[i], sign=Math.sign(arm.shoulder.position.x);
    arm.restingHand.visible=false;
    arm.articulatedHand.visible=true;
    const lift=Array.isArray(pose.shoulderLift)?pose.shoulderLift[i]:pose.shoulderLift||0;
    const raise=lift*handWeight;
    arm.shoulder.position.y+=raise;
    // A raised shoulder moves inward with the clavicle so the sleeve
    // remains attached as the arm reaches overhead.
    arm.shoulder.position.x-=sign*raise*.92;
    const start=arm.shoulder.position;
    const inward=(pose.shoulderIn?.[i]??0)*handWeight;
    arm.shoulder.position.x-=sign*inward;
    if(raise>.003||inward>.003){
      const torsoAnchor=new Vector3(sign*.263,arm.restY-.045,0);
      const collarAxis=start.clone().sub(torsoAnchor);
      arm.clavicle.position.copy(torsoAnchor).addScaledVector(collarAxis,.5);
      arm.clavicle.scale.y=(collarAxis.length()+.112)/.264;
      arm.clavicle.quaternion.setFromUnitVectors(up,collarAxis.normalize());
      arm.clavicle.visible=true;
    }
    const wrist=new Vector3(p[0],p[1],p[2]);
    if(seated)wrist.z+=pose.seatedHandDepth??0;
    const pole=pose.elbowPoles?.[i]??[sign,-.55,-.13];
    const [upper,elbow,lower]=solveTwoBone(start,wrist,new Vector3(...pole),UPPER_ARM,FOREARM);
    arm.shoulder.quaternion.slerp(upper,handWeight);
    arm.elbow.quaternion.slerp(elbow,handWeight);
    arm.wrist.quaternion.slerp(lower.clone().invert().multiply(palmOrientation(p)),handWeight);
    const fingerPose=pose.fingerPoses?.[i];
    for(const [finger,{base,tip,restAngle}] of arm.fingers.entries()){
      // Index is the first digit beside the thumb on both mirrored hands.
      const grip=fingerPose?.curl[finger]??(finger===0?p[9]*(1-(pose.indexPoint||0)):finger===4?(pose.thumbGrip??p[9]):p[9]);
      const curl=grip*handWeight*(1+.07*finger);
      base.rotation.x=-curl*.82;
      tip.rotation.x=-curl*1.10;
      if(fingerPose)base.rotation.z=(restAngle??0)+(fingerPose.spread?.[finger]??0)*handWeight;
    }
  }
}
