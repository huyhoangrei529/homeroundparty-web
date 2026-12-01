import * as THREE from 'three';
import {makeStethoscope,prepPose,stethoscopePose,turnForPreparation,makeSyringe} from './t1-icu-medical-view.js';
import {solveTwoBone,UPPER_ARM,FOREARM} from './avatar-actions.js?v=20261130-01';
import {ICU_BEDS,ICU_STAFF,ICU_ENTRY_Z,ICU_RECEPTION,ICU_BAG_IDS,icuCurtainAmount,icuCurtainBlocked,ICU_MATTRESS,ICU_PATIENT_HIP_ABOVE_MATTRESS,ICU_GEAR,icuBed,inIcu,nearIcuBed,
  sampleIcuTrack,sampleIcuCart,icuCartPosition,icuEquipmentBlocked,icuBedMotion,icuBedFootwear,ICU_BED_TIMING} from './t1-icu-layout.js';
import {ICU_CONFIG,icuVitals,icuCpr,icuCprActive,icuCprTime,ICU_PREP,ICU_MONITOR_BOOT_MS,clampIcu} from './t1-icu-simulation.js';
import {buildIcuGeometry,connectIcuCable} from './t1-icu-models.js';
import {shortestAngleDelta} from './shared.js';

const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const up=v(0,1,0),forward=v(0,0,1);
const ease=t=>{t=clampIcu(t);return t*t*(3-2*t);};
function monitorTexture(){
  const canvas=document.createElement('canvas');canvas.width=320;canvas.height=230;
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  return map;
}
function drawMonitor(model,data,now,age){
  const c=model.monitor.material.map.image,g=c.getContext('2d');
  g.fillStyle='#071526';g.fillRect(0,0,c.width,c.height);
  g.fillStyle='#99b5c7';g.font='12px monospace';g.fillText('ICU · MÔ PHỎNG',12,19);
  g.strokeStyle='#153447';g.lineWidth=1;
  for(let x=12;x<214;x+=16){g.beginPath();g.moveTo(x,33);g.lineTo(x,186);g.stroke();}
  for(let y=33;y<186;y+=13){g.beginPath();g.moveTo(12,y);g.lineTo(214,y);g.stroke();}
  if(data){
    const colors=['#a9ef99','#63d6f5'];
    const baseline=[81,145];
    const spike=(phase,peak,width,amp)=>Math.max(0,1-Math.abs(phase-peak)/width)*amp;
    const wave=(x,channel)=>{
      const t=age/1000-(202-x)/63,pr=channel?data.pr:data.hr;
      const phase=((t*(pr||66)/60)%1+1)%1;
      if(channel)return data.signal?(Math.sin(Math.PI*phase)**3-.32)*20*data.perfusion:0;
      if(data.rhythm==='vf')return (Math.sin(t*24)+Math.sin(t*38.5)*.37+Math.sin(t*59)*.21)*10;
      if(data.rhythm==='pvt')return (Math.sin(phase*Math.PI*2)+Math.sin(phase*Math.PI*4)*.22)*14;
      if(data.rhythm==='asystole'||!data.hr)return 0;
      return spike(phase,.19,.08,3)+spike(phase,.41,.025,-6)+spike(phase,.44,.023,29)-
        spike(phase,.49,.04,7)+spike(phase,.72,.10,5);
    };
    for(let i=0;i<2;i++){
      if(!(i?data.pleth:data.ecg))continue;
      g.strokeStyle=colors[i];g.lineWidth=1.8;g.beginPath();
      for(let x=0;x<202;x++)g[x?'lineTo':'moveTo'](12+x,baseline[i]-wave(x,i));
      g.stroke();
    }
    g.fillStyle=colors[0];g.font='bold 24px monospace';g.fillText(data.ecg?String(data.hr):'—',230,66);
    g.font='12px monospace';g.fillText('HR / bpm',230,83);
    g.fillStyle=colors[1];g.font='bold 24px monospace';g.fillText(data.signal&&data.pleth?data.sp+'%':'—',230,124);
    g.font='12px monospace';g.fillText(data.signal&&data.pleth?'SpO₂ · PR '+data.pr:'SpO₂ · Mất tín hiệu',222,144,92);
    g.fillStyle='#e4cff7';g.font='bold 18px monospace';g.fillText(data.measurable&&data.cuff?`${data.sys}/${data.dia}`:data.cuff?'— / —':'Đang đo',225,177);
    g.font='10px monospace';g.fillText('NIBP / mmHg',231,194);
    g.fillStyle=data.alarm?'#ff7e85':'#a4e19c';g.font='bold 13px monospace';
    g.fillText(data.alarm?'KỊCH BẢN ĐANG CHẠY':'ĐANG THEO DÕI',12,213);
  }else{
    g.font='15px Arial';g.fillStyle='#9eadb8';g.fillText(model.booting?'Đang khởi động máy theo dõi…':'Chờ kết nối cảm biến',22,113);
  }
  model.monitor.material.map.needsUpdate=true;
  model.indicator.material.color.set(data?.alarm?(Math.floor(now/290)%2?'#e7314c':'#4c1627'):data?'#6edd86':'#457282');
}
const pivotTargetY=ICU_MATTRESS+ICU_PATIENT_HIP_ABOVE_MATTRESS;
export class IcuView {
  constructor(world,applyHands,rig){
    this.world=world;this.applyHands=applyHands;this.rig=rig;
    Object.assign(this,buildIcuGeometry(world));
    this.patients=new Map();this.byPlayer=new Map();this.staffState=new Map();
    this.revision=-1;this.receivedAt=performance.now();this.serverTime=Date.now();
    this.staff=new Map();
    for(const item of ICU_STAFF)this.addClinician(item);
    for(const model of this.beds.values()){
      model.monitor.material.map=monitorTexture();
      model.monitor.material.color.set('#ffffff');
      drawMonitor(model,null,0,0);
    }
    this.paintTv(null);
  }
  addClinician(item){
    const world=this.world,a=world.createAvatar('icu:'+item.id,item.name,item.doctor?'#eff4ef':'#4e9899',false);
    world.remote.delete('icu:'+item.id);
    this.root.add(a);a.position.set(item.x,0,item.z);
    world.setAvatarAppearance(a,{gender:item.gender,femaleLowerOutfit:'shorts',
      shirtColor:item.shirt,pantsColor:item.doctor?'#243846':'#397d80',shoeColor:'#dbe8e4',
      marking:''});
    a.userData.skirtRig.visible=false;
    a.userData.shorts.forEach(mesh=>mesh.visible=false);
    if(!item.doctor)for(const leg of a.userData.legClothes){
      leg.visible=true;leg.material.color.set('#397d80');leg.name='ICU nursing trousers';
    }
    const u=a.userData,coat=item.doctor?this.m.white:this.m.blue,torso=u.torsoAnchor;
    if(item.doctor){
      for(const side of [-1,1]){
        this.box(torso,side*.211,-.045,.008,.216,.70,.431,coat);
        this.box(torso,side*.146,.188,.233,.128,.25,.030,this.m.linen).rotation.z=side*.24;
        this.box(torso,side*.246,-.13,.234,.106,.082,.021,this.m.linen);
      }
      this.box(torso,0,-.04,-.19,.528,.65,.112,coat);
      // The lower coat follows the thigh and shin joints so it moves with the stance.
      for(const [i,leg] of u.legs.entries()){
        const side=i===0?-1:1;
        this.box(leg,side*.105,-.16,-.051,.083,.34,.243,coat);
        this.box(leg,0,-.17,-.102,.237,.342,.091,coat);
        this.box(u.knees[i],side*.082,-.091,-.045,.088,.185,.239,coat);
        this.box(u.knees[i],0,-.086,-.106,.213,.17,.055,coat);
        u.armJoints[i].cloth.color.set('#eff4ef');
      }
    }else{
      this.box(torso,-.155,.19,.218,.26,.027,.019,this.m.linen).rotation.z=-.20;
      this.box(torso,.155,.19,.218,.26,.027,.019,this.m.linen).rotation.z=.20;
    }
    const badge=this.label(torso,item.doctor?'Bác sĩ':'Điều dưỡng',.20,.153,.233,.147,.061);
    badge.name='ICU clinician badge';
    const scope=item.doctor?makeStethoscope(this):null;
    const paddles=[-1,1].map(()=>this.box(this.root,0,0,0,.13,.065,.089,this.m.white,'Defibrillator paddle'));
    const leads=paddles.map(()=>Array.from({length:4},()=>this.cylinder(this.root,0,0,0,.007,1,this.m.rubber)));
    const medication=makeSyringe(this);
    const dialogue=this.label(this.root,'',item.x,2.37,item.z,2.48,.49);
    dialogue.material.transparent=true;dialogue.material.depthWrite=false;
    dialogue.visible=false;dialogue.name='ICU text dialogue';
    this.staff.set(item.id,{avatar:a,prev:a.position.clone(),item,scope,paddles,leads,medication,dialogue});
  }
  time(now=performance.now()){return this.serverTime+now-this.receivedAt;}
  sync(state){
    if(!state||state.revision<=this.revision)return;
    this.state=state;this.revision=state.revision;this.serverTime=state.time;this.receivedAt=performance.now();
    this.patients=new Map(state.patients.map(p=>[p.id,p]));
    this.byPlayer=new Map(state.patients.map(p=>[p.owner,p]));
    this.staffState=new Map(state.staff.map(s=>[s.id,s]));
  }
  patient(id){return this.byPlayer.get(id);}
  blocks(x,z,r){return icuCurtainBlocked(this.state?.curtains,this.time(),x,z,r)||icuEquipmentBlocked(this.state,this.time(),x,z,r);}
  nearby(avatar){
    return ICU_BEDS.filter(b=>!this.patients.has(b.id)&&nearIcuBed(avatar.position,b))
      .sort((a,b)=>avatar.position.distanceToSquared(v(a.approach.x,0,a.approach.z))-
        avatar.position.distanceToSquared(v(b.approach.x,0,b.approach.z)))[0]?.id;
  }
  nearbyCurtain(avatar){
    return ICU_BEDS.filter(b=>!this.patients.get(b.id)?.emergencyCurtain).find(b=>
      Math.hypot(avatar.position.x-b.tasks.curtain.x,avatar.position.z-b.tasks.curtain.z)<.70)?.id;
  }

  poseCurtain(avatar,now){
    if(!avatar)return;
    const time=this.time(now);
    const entry=Object.entries(this.state?.curtains??{}).find(([,state])=>state.actor===avatar.userData.id&&time-state.at<1320);
    if(!entry)return;
    const [id,state]=entry,b=icuBed(id),t=(time-state.at)/1320;
    const point=v(b.x+2.16,1.12,b.z+b.side*(1.45-2.9*icuCurtainAmount(state,time)));
    const weight=ease(t*5)*ease((1-t)*5),local=avatar.userData.upperBodyRig.worldToLocal(point);
    this.applyHands(avatar,{weight:0,handWeight:weight,hands:[null,[...local,0,-.6,.8,0,.8,.6,.8]]});
    avatar.userData.actionPoseApplied=true;
  }

  playerRoot(avatar,now){
    const patient=this.patient(avatar.userData.id);
    if(!patient)return null;
    return icuBedMotion(icuBed(patient.id),patient,this.time(now));
  }

  posePatient(avatar,now){
    const u=avatar.userData,p=this.patient(u.id);
    if(!p){if(u.icuFootwear)restoreFeet(u);if(u.icuSleeveRoll)this.rollSleeves(avatar,0);return;}
    const time=this.time(now),b=icuBed(p.id),model=this.beds.get(b.id),rigHip=this.rig.hip;
    const state=icuBedMotion(b,p,time);
    if(['releaseQueue','releaseCare','leaving'].includes(p.phase)&&!(p.attachments&4))this.rollSleeves(avatar,0);
    if(state.approach){
      this.syncFootwear(avatar,p,model,b,state);
      return;
    }
    const weight=state.lay,hip=v(0,rigHip,0);
    const rotation=new THREE.Quaternion().setFromAxisAngle(v(1,0,0),-Math.PI/2*weight);
    const seatedHeight=ICU_MATTRESS-state.deck+.09;
    const height=THREE.MathUtils.lerp(THREE.MathUtils.lerp(rigHip,seatedHeight,state.seat),
      pivotTargetY-state.deck,Math.max(state.turn*.55,weight))+.035*Math.sin(Math.PI*state.turn);
    u.body.quaternion.copy(rotation);
    u.body.position.copy(v(0,height,0)).sub(hip.applyQuaternion(rotation));
    u.icuPose=weight;
    u.actionPoseApplied=true;
    if(!state.stable&&(!state.exiting||state.exitMove)){
      this.poseBedTransition(avatar,p,model,b,state);
      return;
    }
    this.syncFootwear(avatar,p,model,b,state);
    const age=(time-p.conditionAt)/1000,irregular=Math.sin(age*11.12)*.71+Math.sin(age*16.47)*.29;
    const recovery=p.condition==='recovering'&&p.recoveredFrom==='shock'?Math.max(0,1-age/2.6)*.46:0;
    const active=p.condition==='shock'?ease(age/.62)*(.82+.18*Math.sin(age*2.81)):recovery;
    const jitter=(time-p.enteredAt)/1000,convulsionAge=p.condition==='recovering'?3:age;
    u.head.parent.rotation.z=.053*active*ease((convulsionAge-2.3)/.55)*
      (.6*Math.sin(jitter*5.3)+.4*Math.sin(jitter*9.1));
    const ripple=(p.condition==='normal'||p.condition==='recovering')?.008*Math.sin(time*.0030):0;
    const shock=p.defib?.shockAt?Math.max(0,1-Math.abs(time-p.defib.shockAt-90)/155):0;
    const cpr=icuCprActive(p,time)?icuCpr(icuCprTime(p,time),p.cprSince):null;
    const pressure=cpr&&!cpr.ventilation?Math.sin(cpr.phase*Math.PI)*.105:
      cpr?.ventilation&&time>=(p.bagAt??Infinity)+850?-.072*Math.sin(cpr.phase*Math.PI):0;
    const nurse=this.staffState.get(p.staff?.nurse),prep=nurse&&sampleIcuTrack(nurse.track,time,nurse);
    const clip=p.phase==='preparing'?ICU_PREP.find(item=>'prep:'+item.id===prep?.action):null;
    const sensorAttached=Boolean(p.attachments&8);
    const cuffAttached=Boolean(p.attachments&4);
    const sleeveRoll=cuffAttached?1:clip?.id==='cuff'?ease((prep.age-50)/730):0;
    this.rollSleeves(avatar,sleeveRoll);
    const armSupport=clip&&['cuff','sensor'].includes(clip.id)?
      ease((prep.age-clip.lift)/580)*(1-ease((prep.age-clip.attach)/380)):0;
    u.torsoAnchor.scale.z=1+ripple+.018*active*irregular+.042*shock-pressure;
    u.upperBodyRig.position.y=.02*active*ease((convulsionAge-1.65)/.65)*Math.sin(jitter*10.2);
    u.legs.forEach((leg,i)=>{
      const limb=active*ease((convulsionAge-1.15)/.9)*weight;
      leg.rotation.set(-limb*(.09+.13*Math.sin(jitter*(i?11:13)+i*2.1)**2),0,(i?-1:1)*.026*weight);
      u.knees[i].rotation.x=limb*(.08+.17*Math.sin(jitter*10.1+i*1.9)**2);
      u.ankles[i].rotation.x=.10*weight;
      const arm=u.armJoints[i],spasm=active*weight*(.54+.39*ease((convulsionAge-.68)/.48)*Math.sin(jitter*(i?13.8:11.3)+i));
      arm.shoulder.rotation.set(-.05*weight-.23*spasm,0,(i===0?-1:1)*(.055*weight+.10*spasm));
      arm.elbow.rotation.x=-spasm*.70;
      if(i===(b.side===1?1:0)&&armSupport){
        arm.shoulder.rotation.set(-.06-.12*armSupport,0,(i===0?-1:1)*(.055+.15*armSupport));
        arm.elbow.rotation.x=-.26*armSupport;
        arm.wrist.rotation.x=.12*armSupport;
      }
      const indexPose=i===(b.side===1?1:0)&&(sensorAttached||clip?.id==='sensor');
      if(active>.025||indexPose){
        arm.restingHand.visible=false;arm.articulatedHand.visible=true;
        arm.fingers.forEach(({base,tip},digit)=>{
          base.rotation.x=indexPose?digit===0?-.04:-.65:-.68*spasm;
          tip.rotation.x=indexPose?digit===0?-.035:-.82:-.78*spasm;
        });
      }
    });
    u.faceRig.apply([.08*weight,.14*active*irregular,0],{squint:.30*active,furrow:.24*active},weight);
    u.actionPoseApplied=true;
    u.icuPose=weight;
  }
  rollSleeves(avatar,weight){
    const u=avatar.userData;
    if(!weight&&!u.icuSleeveRoll)return;
    u.icuSleeveRoll=weight;
    for(const arm of u.armJoints){
      if(!arm.icuSleeves){
        const segments=[arm.upper,arm.lower,arm.joint,arm.sleeve,arm.sleeveEnd,arm.cuff,arm.gold,...arm.formalParts,arm.sleeveButton];
        const skinUpper=this.box(arm.shoulder,0,-.122,0,.193,.216,.236,arm.skin);
        const skinLower=this.box(arm.elbow,0,-.094,0,.180,.218,.215,arm.skin);
        arm.icuSleeves={skinUpper,skinLower,parts:segments.map(mesh=>({mesh,y:mesh.position.y,scale:mesh.scale.y}))};
      }
      const {skinUpper,skinLower,parts}=arm.icuSleeves;
      skinUpper.visible=skinLower.visible=weight>.02;
      for(const {mesh,y,scale} of parts){
        const onShoulder=mesh.parent===arm.shoulder;
        mesh.scale.y=scale*(1-weight*(onShoulder?.67:.96));
        mesh.position.y=onShoulder?y+.072*weight:y+.095*weight;
      }
    }
  }

  poseBedTransition(avatar,patient,model,b,motion){
    const u=avatar.userData,{age,turn,lay,seat,exiting,sideZ}=motion,m=ICU_BED_TIMING;
    const activity=Math.sin(Math.PI*turn);
    const shoes=this.syncFootwear(avatar,patient,model,b,motion);
    const bending=Math.max(...shoes.map(shoe=>shoe.lift??0));
    const bodyLean=(.21*seat+.49*bending)*(1-lay)*(1-turn);
    const roll=.19*activity*(exiting?-.8:1);
    this.applyHands(avatar,{weight:1,handWeight:0,leanX:bodyLean,leanZ:roll},1);
    avatar.updateMatrixWorld(true);
    const floor=b.side;
    for(const [i,leg] of u.legs.entries()){
      const phaseStart=exiting?(i?2170:1750):(i?4950:4460);
      const switchLeg=ease((age-phaseStart)/(exiting?810:880));
      const onBed=exiting?1-switchLeg:switchLeg;
      const lateral=i===0?-.15:.15,footY=this.rig.ankle;
      const lift=Math.sin(Math.PI*onBed)*.39;
      const start=v(b.x+1.0,footY+(shoes[i].lift??0)*.14,sideZ-lateral);
      const end=v(b.x-floor*lateral,pivotTargetY-motion.deck,b.patient.z-floor*(this.rig.thigh+this.rig.shin));
      const point=start.lerp(end,onBed);point.y+=lift;
      point.y=THREE.MathUtils.lerp(footY,point.y,Math.max(seat,turn,lay));
      if(seat<.99&&turn<.01){
        const blend=ease(seat);
        point.x=THREE.MathUtils.lerp(avatar.position.x+.03,point.x,blend);
        point.z=THREE.MathUtils.lerp(avatar.position.z-lateral,point.z,blend);
      }
      const target=u.body.worldToLocal(point);
      const [upper,knee,lower]=solveTwoBone(leg.position,target,v(0,0,1),this.rig.thigh,this.rig.shin);
      leg.quaternion.copy(upper);u.knees[i].quaternion.copy(knee);
      u.ankles[i].quaternion.copy(lower).invert().multiply(new THREE.Quaternion()
        .setFromAxisAngle(v(1,0,0),lay*.10));
    }
    const support=ease((seat-.40)/.60)*(1-ease((lay-.70)/.30));
    const hands=u.armJoints.map((_,i)=>{
      if(shoes[i].active){
        const point=this.footwearPoint(avatar,b,i,shoes[i]).add(v(0,.06,0));
        return [...u.upperBodyRig.worldToLocal(point),0,-.87,.48,0,.48,.87,.86];
      }
      const x=THREE.MathUtils.lerp(b.x+.58,b.x+(i===0?-.32:.43),turn);
      const z=THREE.MathUtils.lerp(sideZ+(i===0?-.285:.30),b.z+(i===0?.41:-.23)*b.side,turn);
      return [...u.upperBodyRig.worldToLocal(v(x,ICU_MATTRESS-motion.deck+.074,z)),0,0,1,0,1,0,.04];
    });
    const weights=shoes.map(shoe=>shoe.active?ease(shoe.lift*2):support);
    this.applyHands(avatar,{weight:0,handWeight:1,hands,handWeights:weights,thumbGrip:.45,
      elbowPoles:[[-1,-.55,-.16],[1,-.55,-.16]]});
    this.positionFootwear(avatar,model,b,shoes);
  }

  syncFootwear(avatar,patient,model,b,motion){
    const u=avatar.userData,shoeStates=[0,1].map(i=>icuBedFootwear(motion,i));
    const formal=patient.footwear?.id==='formal_shoes';
    if(!u.bareFeet){
      u.bareFeet=u.ankles.map(ankle=>{
        const material=new THREE.MeshStandardMaterial({roughness:.86});
        const foot=new THREE.Mesh(new THREE.CapsuleGeometry(.084,.108,4,8),material);
        foot.rotateX(Math.PI/2);foot.position.set(0,-.016,.045);foot.scale.set(1.28,1,.64);
        ankle.add(foot);return foot;
      });
    }
    u.icuFootwear=true;
    if(model.shoeOwner!==patient.owner){
      this.clearFootwear(model);
      model.shoeOwner=patient.owner;
      model.shoeProps=(formal?u.formalShoes:u.shoes).map(shoe=>{
        const container=new THREE.Group();container.name='Removed ICU footwear';
        const prop=shoe.clone(true);prop.visible=true;
        const materials=[];
        prop.traverse(part=>{
          if(!part.isMesh)return;
          if(part.material===u.formalShoeMaterial||!formal){
            part.material=part.material.clone();
            part.material.color.set(formal?patient.footwear.formalColor:patient.footwear?.color??'#f5f0e7');
            materials.push(part.material);
          }
        });
        container.add(prop);this.root.add(container);return {container,materials};
      });
    }
    for(const [i,state] of shoeStates.entries()){
      u.bareFeet[i].material.color.set(u.avatarAppearance?.skin??'#e6b38a');
      u.bareFeet[i].visible=state.where!=='foot';
      u.shoes[i].visible=state.where==='foot'&&!formal;
      u.formalShoes[i].visible=state.where==='foot'&&formal;
    }
    if(!shoeStates.some(shoe=>shoe.active))this.positionFootwear(avatar,model,b,shoeStates);
    return shoeStates;
  }

  footwearPoint(avatar,b,i,state){
    const base=v(b.x+1.52,.069,b.z-(.53+(i===0?.20:-.20))*b.side);
    if(!state.active)return base;
    const ankle=avatar.userData.ankles[i];
    const start=ankle.localToWorld(v(0,.025,.07));
    const t=state.blend;
    return start.lerp(base,t).add(v(0,Math.sin(Math.PI*t)*.19,0));
  }

  positionFootwear(avatar,model,b,states){
    for(const [i,state] of states.entries()){
      const container=model.shoeProps[i].container;
      container.visible=state.where!=='foot';
      if(!container.visible)continue;
      container.position.copy(this.footwearPoint(avatar,b,i,state));
      const angle=state.active?(.25*Math.sin(Math.PI*state.blend)):0;
      container.rotation.set(angle,Math.PI/2,0);
    }
  }

  clearFootwear(model){
    for(const {container,materials} of model.shoeProps??[]){
      container.removeFromParent();
      for(const material of materials)material.dispose();
    }
    model.shoeProps=null;model.shoeOwner=null;
  }

  deformBed(b,model,patient,time,near){
    if(!patient&&!model.deformed)return;
    const motion=patient&&icuBedMotion(b,patient,time);
    const seat=motion?.seat??0,lay=motion?.lay??0,turn=motion?.turn??0;
    const age=motion?.age??0,m=ICU_BED_TIMING;
    const lower=motion?.exiting?ease(age/500)*(1-ease((age-m.standing)/550)):
      motion?ease((age-m.approach+550)/550)*(1-ease((age-m.shoulders)/550)):0;
    model.rail.position.y=-.245*lower;
    model.deck.position.y=-(motion?.deck??0);
    const key=[seat,lay,turn].map(n=>Math.round(n*(near?45:16))).join(':')+':'+near;
    if(model.deformationKey===key)return;
    model.deformationKey=key;model.deformed=Boolean(patient);
    const floor=b.side,side=motion?.sideZ??b.z;
    const contacts=[
      [b.x+.68,side,.037*seat*(1-turn),.21,.34],
      [b.x+.56,side-.27,.024*seat*(1-lay),.15,.18],
      [b.x+.56,side+.31,.024*seat*(1-lay),.15,.18],
      [b.x,b.z+.46*floor,.042*lay,.46,.44],
      [b.x,b.z-.12*floor,.032*lay,.41,.33],
      [b.x,b.z-.74*floor,.020*lay,.33,.46]
    ];
    softDeform(model.mattress,contacts);
    softDeform(model.pillow,[[b.x,b.z+1.02*floor,.044*lay,.32,.25]]);
    softDeform(model.blanket,[[b.x,b.z-.77*floor,.022*Math.max(lay,turn),.36,.39]]);
  }
  patientPoints(b,p){
    const avatar=p?.owner===this.world.local?.userData.id?this.world.local:this.world.remote.get(p?.owner);
    const flip=b.side===1?-1:1;
    const chestPins=[[-.13,.145],[.13,.145],[.145,-.16]],examPins=[[-.145,.116],[.18,.075],[-.10,-.096]];
    if(!avatar){
      const point=(x,y,z)=>v(b.x+x*flip,pivotTargetY+z,b.patient.z+b.side*(.23+y));
      const faceRotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI/2,b.rotation,0));
      return {face:v(b.x,pivotTargetY+.30,b.patient.z+b.side*.77),chest:point(0,.055,.212),
        sternum:point(0,.015,.205),iv:point(-.34,-.13,.14),exam:examPins.map(([x,y])=>point(x,y,.205)),
        electrodes:chestPins.map(([x,y])=>point(x,y,.205)),arm:v(b.x-.36,pivotTargetY,b.patient.z+b.side*.17),
        finger:v(b.x-.35,pivotTargetY+.03,b.patient.z-.12*b.side),faceRotation,torsoRotation:faceRotation};
    }
    const u=avatar.userData,arm=u.armJoints[b.side===1?1:0];
    avatar.updateMatrixWorld(true);
    const surface=u.jacket.visible?.229:u.jerseyMesh.visible?.213:.197;
    const chest=(x,y,offset=0)=>u.torsoAnchor.localToWorld(v(x,y,surface+offset));
    return {face:u.mouth.localToWorld(v(0,.060,.050)),chest:chest(0,.055,.012),sternum:chest(0,.009,.004),
      exam:examPins.map(([x,y])=>chest(x,y,.005)),electrodes:chestPins.map(([x,y])=>chest(x,y,.013)),
      arm:arm.shoulder.localToWorld(v(0,-.145,.0)),iv:arm.elbow.localToWorld(v(0,-.13,.118)),
      finger:arm.fingers[0].tip.localToWorld(v(0,-.012,.013)),
      faceRotation:u.head.getWorldQuaternion(new THREE.Quaternion()),
      torsoRotation:u.torsoAnchor.getWorldQuaternion(new THREE.Quaternion()),
      armRotation:arm.shoulder.getWorldQuaternion(new THREE.Quaternion()),
      fingerRotation:arm.fingers[0].tip.getWorldQuaternion(new THREE.Quaternion())
        .multiply(new THREE.Quaternion().setFromAxisAngle(v(1,0,0),Math.PI/2))};
  }
  updateAttachments(b,model,p,time,points){
    const flag=(id,offset=0)=>{
      if(p?.attachments&id)return 1;
      if(!(p?.releasedAttachments&id)||p.phase!=='release')return 0;
      return 1-ease((time-p.releaseAt-offset)/320);
    };
    const removed=p?.maskOffAt==null?0:ease((time-p.maskOffAt)/1550);
    const restored=p?.maskBackAt==null?0:ease((time-p.maskBackAt)/1900);
    const mask=flag(1)*(1-removed*(1-restored)),cuff=flag(4,135),finger=flag(8,200);
    let active=model.prepMotion;
    if(!active&&p?.phase==='release'&&p.interruptedPrep){
      const {action,age}=p.interruptedPrep;
      active=prepPose(action,age,b,model,points);
      if(active){
        const retreat=ease((time-p.releaseAt)/460);
        active.held.lerp(active.device.park,retreat);
        active.transfer*=1-retreat;active.opening*=1-retreat;
      }
    }
    const place=(mesh,park,target,weight,quaternion)=>{
      const holding=active?.device.mesh===mesh&&active.transfer>0;
      mesh.position.copy(holding?active.held:park.clone().lerp(target,weight));
      mesh.quaternion.identity();
      if(quaternion)mesh.quaternion.slerp(quaternion,holding?(active.reversed?1-active.transfer:active.transfer):weight);
    };
    place(model.mask,v(b.pump.x-.07,1.56,b.pump.z),points.face,mask,points.faceRotation);
    place(model.cuff,v(b.monitor.x,1.13,b.monitor.z),points.arm,cuff,points.armRotation);
    place(model.finger,v(b.monitor.x+.16,1.77,b.monitor.z),points.finger,finger,points.fingerRotation);
    const staging=active?.device.mesh;
    model.tab.rotation.y=staging===model.cuff?active.opening*.95:0;
    model.clip.rotation.x=staging===model.finger?-active.opening*.52:0;
    place(model.gasPlug,model.bvmDock,model.oxygenOutlet,flag(2));
    model.gasPlug.rotation.x=Math.PI/2;
    connectIcuCable(model.gasHose,model.gasPlug.position,v(b.pump.x,1.31,b.pump.z-.19*b.side),.27);
    model.mask.updateMatrixWorld(true);
    const hoseAnchor=model.mask.localToWorld(v(0,-.52,.51));
    connectIcuCable(model.hoseParts,v(b.pump.x,1.31,b.pump.z-.19*b.side),hoseAnchor,.24);
    for(let i=0;i<2;i++){
      const side=i===0?-1:1;
      const forward=model.mask.localToWorld(v(side*.85,.10,0));
      const ear=model.mask.localToWorld(v(side*1.25,.50,-2.3));
      const behind=model.mask.localToWorld(v(0,.40,-3.25));
      connectIcuCable(model.strap.slice(i*4,i*4+2),forward,ear,.014);
      connectIcuCable(model.strap.slice(i*4+2,i*4+4),ear,behind,.014);
    }
    for(const piece of model.strap)piece.visible=mask>0||active?.device.mesh===model.mask;
    connectIcuCable(model.cuffTube,v(b.monitor.x,1.43,b.monitor.z),model.cuff.position,.19);
    connectIcuCable(model.fingerWire,v(b.monitor.x+.15,1.63,b.monitor.z),model.finger.position,.26);
    model.electrodes.forEach((electrode,i)=>{
      const lead=(p?.electrodes??0)>i?1:
        p?.phase==='release'&&(p.releasedElectrodes??0)>i?1-ease((time-p.releaseAt-275-i*30)/295):0;
      place(electrode,model.ecgRack[i],points.electrodes[i],lead,points.torsoRotation);
      connectIcuCable(model.wires[i],v(b.monitor.x,1.61,b.monitor.z),electrode.position,.18);
      for(const piece of model.wires[i])piece.visible=lead>0||active?.device.mesh===electrode;
    });
  }
  poseStaff(model,state,p,b,now,dt){
    const {avatar:a,item}=model,u=a.userData,time=this.time(now);
    const step=sampleIcuTrack(state?.track,time,item),action=step.action;
    const prior=a.position.clone();
    const seat=step.action==='standStaff'?1-ease(step.age/740):step.action==='sitStaff'?ease(step.age/900):
      ['rest','reception'].includes(step.action)?1:0;
    a.position.set(step.x+.54*seat,0,step.z);
    u.sitTarget=seat;u.sitProgress=seat;u.seated=seat>.01;
    u.sitHipShift=.49+.15-this.rig.hip;
    a.rotation.y+=shortestAngleDelta(a.rotation.y,step.rotation??0)*Math.min(1,dt*14);
    const distance=this.world.camera.position.distanceTo(a.position);
    if(p||step.gear||!model.lastPose||now-model.lastPose>(distance>23?120:distance>13?55:14)){
      this.world.poseAvatar(a,a.position.x-model.prev.x,a.position.z-model.prev.z,
        Math.max(.016,Math.min(.115,(now-(model.lastPose??now))/1000)),now);
      model.prev.copy(a.position);model.lastPose=now;
    }else if(distance>13)return;
    const points=p&&b?this.patientPoints(b,p):null;
    model.medication.visible=false;if(model.pen)model.pen.visible=false;model.medication.userData.plunger.position.y=0;model.paddles.forEach(o=>{o.visible=false;});
    model.leads.flat().forEach(o=>{o.visible=false;});
    if(model.scopeHead){u.head.parent.rotation.z=0;model.scopeHead=false;}
    const sway=Math.sin(time*.009),movement=Math.hypot(a.position.x-prior.x,a.position.z-prior.z);
    const bedModel=b&&this.beds.get(b.id);
    const prep=points&&prepPose(action,step.age,b,bedModel,points);
    if(model.scope)stethoscopePose(this,model,points,step,now);
    if(prep){
      bedModel.prepMotion=prep;
      turnForPreparation(a,prep,dt);
      this.reach(model,prep.hands,prep.reach,prep.lean,{weights:prep.weights,curl:prep.grip,
        shift:prep.shift,drop:.02+prep.transfer*.12,inward:.11,indexPoint:action==='prep:monitor'?1:0});
      if(prep.device.mesh&&prep.transfer>0&&prep.transfer<1){
        const hand=u.armJoints[prep.primaryIndex].wrist.getWorldPosition(v());
        const offset=prep.hands[prep.primaryIndex].clone().sub(prep.held);
        const follow=ease(prep.transfer*5)*ease((1-prep.transfer)*4);
        prep.held.lerp(hand.sub(offset),follow);
      }
      if(action==='prep:monitor')bedModel.control.scale.setScalar(1-.17*prep.attach*prep.reach);
    }else if(action==='reception'&&distance<13){
      const keys=v(ICU_RECEPTION.x+.31,1.27,a.position.z+.03),mouse=v(ICU_RECEPTION.x+.29,1.27,a.position.z+.34);
      keys.y+=.025*Math.sin(time*.009);
      this.reach(model,[keys,mouse],.71,.16,{shift:.05,drop:0,inward:.11});
    }else if(action==='writeBoard'&&b){
      const tip=bedModel.board.getWorldPosition(v()).add(v(.14*Math.sin(step.age*.010),.085-step.age*.000067,-.06*b.side));
      this.reach(model,[null,tip],.94,.28,{shift:.15,curl:.80});
      model.medication.visible=false;
      if(!model.pen)model.pen=this.cylinder(this.root,0,0,0,.009,.136,this.m.navy);
      model.pen.position.copy(tip);model.pen.rotation.z=-.51;model.pen.visible=true;
    }else if(points&&action==='administer'){
      const target=points.iv.clone(),transfer=ease(step.age/390)*ease((1450-step.age)/370);
      const wrist=target.clone().add(v(.06,.091+.16*(1-transfer),-.048*b.side));
      this.reach(model,[null,wrist],ease(step.age/310),.46,{shift:.41,drop:.16,curl:.8,inward:.12});
      model.medication.visible=true;
      model.medication.position.copy(target).lerp(wrist,1-transfer);
      model.medication.rotation.set(.26,0,.5);
      model.medication.userData.plunger.position.y=-.086*ease((step.age-535)/670);
    
    }else if(points&&action==='cpr'&&icuCprActive(p,time)){
      const cpr=icuCpr(icuCprTime(p,time),p.cprSince);
      if(!cpr.ventilation)this.poseCompression(model,points.sternum,cpr);
    }else if(points&&action==='defib'&&p.defib){
      const age=time-p.defib.at,cart=p.gear?.defib??ICU_GEAR.defib,center=points.chest;
      const release=1-ease((age-8700)/2000);
      const targets=[center.clone().add(v(-.162,.048,.171*b.side)),center.clone().add(v(.166,.047,-.165*b.side))];
      const contacts=targets.map((target,i)=>{
        const dock=v(cart.x+(i?.15:-.15),1.21,cart.z),lift=dock.clone().add(v(0,.18,0));
        const t=ease((age-(i?3050:2350))/1450)*release;
        return dock.lerp(lift,ease(age/1650)*release).lerp(target,t);
      });
      this.reach(model,contacts,ease(age/1050)*release,.78);
      model.paddles.forEach((part,i)=>{
        part.visible=true;part.position.copy(contacts[i]);
        for(const wire of model.leads[i])wire.visible=true;
        connectIcuCable(model.leads[i],v(cart.x,1.11,cart.z),part.position,.22);
      });
    }else if(action==='medPrepare'||action==='retrieve'){
      const geometry=ICU_GEAR[step.gear]??ICU_GEAR.defib;
      const work=v(geometry.x-.20,1.01+.041*sway,geometry.z);
      this.reach(model,[work,work.clone().add(v(.02,.04,.13))],.94,.43);
      if(action==='medPrepare'){model.medication.visible=true;model.medication.position.copy(work);}
    }else if(action==='walk'&&step.gear==='defib'){
      const sampled=sampleIcuCart(state.track,time);
      const cart=v(sampled.x,.91,sampled.z);
      this.reach(model,[cart.clone().add(v(-.15,0,0)),cart.clone().add(v(.15,0,0))],.90,.35);
      this.gear.defib.group.position.copy(cart).setY(0);this.gear.defib.group.rotation.y=a.rotation.y;
      for(const w of this.gear.defib.wheels)w.rotation.x+=movement/.074;
      this.defibDriven=true;
      this.cartSound=Math.max(0,1-this.world.camera.position.distanceTo(cart)/8);
    }
    if(action==='walk'&&step.gear==='medication'){
      model.medication.visible=true;
      model.medication.position.copy(u.armJoints[1].wrist.localToWorld(v(0,-.08,.05)));
      model.medication.quaternion.copy(u.armJoints[1].wrist.getWorldQuaternion(new THREE.Quaternion()));
    }
    if(ICU_BAG_IDS.includes(step.gear)&&action==='walk'){
      const bag=this.gear[step.gear],held=u.armJoints[1].wrist.localToWorld(v(0,-.06,.05));
      bag.group.position.copy(held).sub(v(0,.94,0));bag.group.rotation.y=a.rotation.y;this.bagDriven.add(step.gear);
    }
    if(points&&['ventilate','bagOn'].includes(action)&&p.cprSince&&this.gear[step.gear]){
      const c=icuCpr(icuCprTime(p,time),p.cprSince),bag=this.gear[step.gear],mouth=points.face.clone();
      const active=icuCprActive(p,time);
      const squeeze=active&&c.ventilation&&action==='ventilate'?Math.sin(Math.PI*c.phase):0;
      if(action==='bagOn')mouth.add(v(.36,.24,.17*b.side).multiplyScalar(1-ease(step.age/850)));
      if(!active)mouth.add(v(.37,.16,.23*b.side));
      bag.group.position.copy(mouth).sub(v(0,.90,.26*b.side));bag.group.rotation.y=b.side===1?0:Math.PI;
      bag.bag.scale.set(.14*(1-.33*squeeze),.12*(1-.43*squeeze),.26);
      const hold=mouth.clone().add(v(.045,.12,-.24*b.side));
      this.reach(model,[mouth.clone().add(v(-.076,.102,0)),hold],.98,.74);this.bagDriven.add(step.gear);
    }
    const defib=action==='defib'&&p?.defib;
    const dialogue=defib&&time>=defib.clearAt?{staff:item.id,until:defib.resumeAt,
      text:defib.shockAt?defib.line:defib.authorized?'Chuẩn bị khử rung':'Nhịp mô phỏng · bỏ qua sự kiện sốc.'}:
      defib?{staff:item.id,until:defib.clearAt,text:'Đang phân tích nhịp mô phỏng.'}:
        p?.dialogue?.staff===item.id&&time<p.dialogue.until?p.dialogue:state?.advisory;
    const own=this.patient(this.world.local?.userData.id);
    model.dialogue.visible=!!(dialogue&&dialogue.staff===item.id&&time>=(dialogue.from??0)&&time<dialogue.until&&
      (p?.id===own?.id||distance<8.5));
    if(model.dialogue.visible){
      model.dialogue.quaternion.copy(this.world.camera.quaternion);
      model.dialogue.position.copy(a.position).add(v(0,2.35,0));
      if(model.text!==dialogue.text){
        model.text=dialogue.text;
        const map=model.dialogue.material.map,c=map.image,g=c.getContext('2d');
        g.clearRect(0,0,c.width,c.height);
        g.fillStyle='rgba(17,36,44,.30)';g.beginPath();g.roundRect(5,4,502,80,16);g.fill();
        if(!dialogue.narrative){g.beginPath();g.moveTo(238,84);g.lineTo(247,100);g.lineTo(263,84);g.fill();}
        g.font='bold 26px Arial';g.fillStyle='#f6fcff';g.textAlign='center';g.textBaseline='middle';
        g.fillText(dialogue.text,256,44,470);map.needsUpdate=true;
      }
    }
  }
  poseCompression(model,sternum,cpr){
    const beat=Math.sin(Math.PI*cpr.phase),a=model.avatar,u=a.userData;
    const distance=Math.hypot(sternum.x-a.position.x,sternum.z-a.position.z);
    a.rotation.y=Math.atan2(sternum.x-a.position.x,sternum.z-a.position.z);
    const fingers=v(0,0,1).applyAxisAngle(up,a.rotation.y);
    const lower=sternum.clone().add(v(0,.023,0)),upper=lower.clone().add(v(0,.044,0));
    const wrist1=lower.clone().addScaledVector(fingers,-.044);
    const wrist2=upper.clone().addScaledVector(fingers,-.044);

    // Solve torso translation before solving the arms. Keep both wrists within
    // the actual arm lengths, with the lower hand close to full extension.
    const lean=.70+.039*beat,drop=.039+.025*beat,inward=.138;
    const shoulder=u.armJoints[0],upperBody=shoulder.restY-this.rig.hip;
    const shoulderHeight=this.rig.hip-drop+upperBody*Math.cos(lean)+a.position.y;
    const lateral=Math.abs(shoulder.shoulder.position.x)-inward;
    const length=UPPER_ARM+FOREARM-.003;
    const vertical=Math.max(Math.abs(shoulderHeight-lower.y),Math.abs(shoulderHeight-upper.y));
    const forwardReach=Math.sqrt(Math.max(.014,length*length-lateral*lateral-vertical*vertical));
    const shift=THREE.MathUtils.clamp(distance-.044-upperBody*Math.sin(lean)-forwardReach,.24,.55);
    this.reach(model,[wrist1,wrist2],1,lean,
      {shift,drop,inward,curl:.10,flat:true,feet:[[-.17,0,.21],[.17,0,.28]]});
  }
  reach(model,contacts,weight,lean,options={}){
    if(weight<=0)return;
    const a=model.avatar,u=a.userData;
    const {shift=.19,drop=.085,feet=[[-.15,0,0],[.15,0,0]],weights,curl=.36,inward=0,flat=false,indexPoint=0}=options;
    u.upperBodyRig.position.set(0,0,0);u.upperBodyRig.quaternion.identity();
    u.body.position.z=shift*weight;
    this.applyHands(a,{weight,handWeight:0,drop,leanX:lean,feet});
    u.upperBodyRig.updateWorldMatrix(true,false);
    const inverse=u.upperBodyRig.getWorldQuaternion(new THREE.Quaternion()).invert();
    const distal=v(0,0,1).applyAxisAngle(up,a.rotation.y).applyQuaternion(inverse);
    const dorsal=up.clone().applyQuaternion(inverse);
    const hands=contacts.map(point=>{
      if(!point)return null;
      const wrist=u.upperBodyRig.worldToLocal(point.clone());
      return flat?[...wrist,...distal,...dorsal,curl]:[...wrist,0,-.70,.71,0,.71,.70,curl];
    });
    this.applyHands(a,{weight:0,handWeight:weight,handWeights:weights,hands,indexPoint,
      shoulderIn:[inward,inward],elbowPoles:[[-1,-.4,.15],[1,-.4,.15]]});
    u.actionPoseApplied=true;
  }
  paintTv(media){
    const c=this.tvTexture.image,g=c.getContext('2d');
    g.fillStyle='#132532';g.fillRect(0,0,c.width,c.height);
    g.fillStyle='#b5e3dc';g.textAlign='center';g.font='bold 31px Arial';g.fillText('RẠP T1',256,112);
    g.fillStyle='#dee9ee';g.font='21px Arial';
    g.fillText(media?.title||'Chờ nội dung từ màn chiếu',256,169,462);this.tvTexture.needsUpdate=true;
  }
  setTvMedia(media){
    const key=media?.id??media?.url??null;
    if(key===this.mediaKey)return;
    this.mediaKey=key;this.paintTv(media);
  }
  setVideo(texture){
    for(const {tv} of this.beds.values()){tv.material.map=texture??this.tvTexture;tv.material.needsUpdate=true;}
  }
  findFocusTv(){
    const world=this.world,avatar=world.local;
    if(!avatar||!inIcu(avatar.position.x,avatar.position.z))return null;
    const patient=this.patient(avatar.userData.id);
    if(patient)return this.beds.get(patient.id)?.tv??null;
    const origin=avatar.position.clone().add(v(0,1.69,0));
    const ray=this.focusRay??=new THREE.Raycaster();
    let tv=null,nearest=9.5;
    for(const model of this.beds.values()){
      const p=model.tv.position,delta=p.clone().sub(origin),distance=delta.length();
      if(distance>nearest||Math.cos(model.tv.rotation.y)*(origin.z-p.z)<.12)continue;
      ray.set(origin,delta.normalize());ray.far=distance-.07;
      if(ray.intersectObjects(world.cameraObstacles,false).length)continue;
      tv=model.tv;nearest=distance;
    }
    return tv;
  }
  updateEmbed(inside){
    const world=this.world,object=world.cinemaSurfaceObject,screen=world.cinemaScreenMesh;
    if(!object||!screen)return;
    let tv=null;
    if(inside&&world.cssActive&&!world.cinemaVideoTexture){
      const camera=world.camera,look=camera.getWorldDirection(v()),origin=camera.position;
      let best=Infinity;
      for(const model of this.beds.values()){
        const p=model.tv.position,delta=p.clone().sub(origin),distance=delta.length();
        if(distance>8.8||distance>best||look.dot(delta.normalize())<.28||origin.z-model.tv.position.z===0)continue;
        const front=forward.clone().applyAxisAngle(up,model.tv.rotation.y);
        if(front.dot(origin.clone().sub(p))<=0)continue;
        tv=model.tv;best=distance;
      }
      if(this.focus?.tv)tv=this.focus.tv;
    }
    if(this.embedTv===tv)return;
    if(this.embedTv){
      const m=this.embedTv.material;m.opacity=1;m.blending=THREE.NormalBlending;m.needsUpdate=true;
    }
    this.embedTv=tv;
    if(tv){
      const m=tv.material;m.opacity=0;m.blending=THREE.NoBlending;m.needsUpdate=true;
      object.position.copy(tv.position);object.rotation.copy(tv.rotation);
      object.scale.setScalar(tv.geometry.parameters.width/(world.cinemaScreenWidth*100));
    }else{
      object.position.copy(screen.position);object.rotation.copy(screen.rotation);object.scale.setScalar(.01);
    }
  }
  unlockAudio(){
    if(!window.AudioContext)return;
    if(this.audio?.state==='running')return;
    this.audio??=new AudioContext();
    this.audio.resume().catch(()=>{});
  }
  audioTick(now,alarms,normal){
    if(this.audio?.state!=='running')return;
    const want=alarms.length>0;
    const level=want?alarms[0]:normal;
    if(!level||now<(this.nextTone??0))return;
    this.nextTone=now+(want?540:1250);
    const ctx=this.audio,start=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.frequency.setValueAtTime(want?770:520,start);gain.gain.setValueAtTime(Math.min(.075,level*(want?.071:.022)),start);
    gain.gain.exponentialRampToValueAtTime(.001,start+.10);osc.connect(gain);gain.connect(ctx.destination);
    osc.start(start);osc.stop(start+.105);
  }
  update(now,dt){
    const world=this.world,local=world.local;
    if(!local)return;
    const inside=inIcu(local.position.x,local.position.z),atDoor=local.position.x>13.6&&Math.abs(local.position.z-ICU_ENTRY_Z)<4.9;
    if(now-(this.embedCheckedAt??-Infinity)>80){this.embedCheckedAt=now;this.updateEmbed(inside);}
    for(const light of this.lights)light.visible=inside||atDoor;
    if(!inside&&!atDoor)return;
    const time=this.time(now),alarms=[];
    let heartbeat=0;
    this.bagDriven=new Set();this.defibDriven=false;this.cartSound=0;
    for(const id of ICU_BAG_IDS)this.gear[id].bag.scale.set(.14,.12,.26);
    for(const model of this.beds.values()){
      if(model.prepMotion)model.control.scale.setScalar(1);
      model.prepMotion=null;
    }
    for(const [id,actor] of this.staff){
      const state=this.staffState.get(id),p=this.patients.get(state?.bed),bed=icuBed(state?.bed);
      this.poseStaff(actor,state,p,bed,now,dt);
    }
    if(!this.defibDriven){
      const position=icuCartPosition(this.state,time);
      this.gear.defib.group.position.set(position.x,0,position.z);
      this.gear.defib.group.rotation.y=position.rotation??0;
    }
    for(const id of ICU_BAG_IDS)if(!this.bagDriven.has(id)){
      const bag=this.gear[id],site=ICU_GEAR[id];bag.group.position.set(site.x,0,site.z);bag.group.rotation.y=0;
    }
    for(const b of ICU_BEDS){
      const model=this.beds.get(b.id),p=this.patients.get(b.id),distance=world.camera.position.distanceTo(model.monitor.position);
      if((model.lastOwner||p)&&distance<22){
        this.updateAttachments(b,model,p,time,this.patientPoints(b,p));model.lastOwner=p?.owner;
      }else if(!model.placed){
        this.updateAttachments(b,model,null,time,this.patientPoints(b,null));model.placed=true;
      }
      if(!p&&model.shoeOwner)this.clearFootwear(model);
      if(distance<20||!p)this.deformBed(b,model,p,time,distance<9);
      if(distance<24)this.updateBedRoomProps(b,model,p,time,dt);
      const powered=p&&(p.attachments&32)&&p.phase!=='leaving';
      const sincePower=time-(p?.powerAt??0);
      model.booting=Boolean(powered&&sincePower<ICU_MONITOR_BOOT_MS);
      const initialized=powered&&!model.booting;
      const data=initialized?icuVitals(p,time):null;
      if(data){
        data.ecg=Boolean(p.attachments&16);data.pleth=Boolean(p.attachments&8)&&sincePower>=ICU_MONITOR_BOOT_MS+360;
        data.cuff=Boolean(p.attachments&4)&&time>=(p.pressureAt??0);
      }
      const cadence=distance<8?1000/ICU_CONFIG.monitorHz:distance<15?240:650;
      if(now-(model.drawnAt??-Infinity)>cadence&&distance<23){
        drawMonitor(model,data,time,time-(p?.enteredAt??time));model.drawnAt=now;
      }
      if(inside&&distance<11){
        const level=(1-distance/11)**2;
        if(['arrest','shock'].includes(p?.condition))alarms.push(level);
        else if(data)heartbeat=Math.max(heartbeat,level);
      }
    }
    alarms.sort((a,b)=>b-a);this.audioTick(now,alarms,heartbeat);
    if(inside&&this.cartSound&&now>(this.nextCartTone??0)){
      this.nextCartTone=now+290;
      this.equipmentTone(155,this.cartSound*.014,.065);
    }
    for(const patient of this.patients.values()){
      const defib=patient.defib;
      if(!inside||!defib||time<defib.clearAt||time>defib.clearAt+240||
        this.lastDefibTone===defib.at)continue;
      this.lastDefibTone=defib.at;
      const bed=icuBed(patient.id);
      this.equipmentTone(980,Math.max(0,1-Math.hypot(bed.x-world.camera.position.x,
        bed.z-world.camera.position.z)/9)*.028,.125);
    }
  }
  updateBedRoomProps(b,model,p,time,dt){
    const alarm=['arrest','shock'].includes(p?.condition);
    model.warning.material.color.set(alarm?(Math.floor(time/520)%2?'#f55456':'#872634'):'#644552');
    const board=p?.board;
    const key=board?JSON.stringify([board.name,board.gender,board.lines]):'empty';
    if(model.boardKey!==key){
      model.boardKey=key;
      const map=model.board.material.map,g=map.image.getContext('2d');
      g.fillStyle='#e2eeec';g.fillRect(0,0,512,104);
      g.textAlign='left';g.textBaseline='middle';g.fillStyle='#214253';g.font='19px Arial';
      const lines=board?['Tên '+board.name,'Giới tính '+board.gender,'Tiền sử bệnh tim · Mô phỏng']:['Giường '+b.id.padStart(2,'0')+' · Trống'];
      lines.slice(0,board?.lines??1).forEach((line,i)=>g.fillText(line,16,24+i*28,474));
      map.needsUpdate=true;
    }
    const state=this.state?.curtains?.[b.id],amount=icuCurtainAmount(state,time);
    const length=.42+amount*2.48,curtainX=model.curtain.position.x;
    const edgeZ=model.curtain.position.z-b.side*length;
    const touching=[this.world.local,...this.world.remote.values()].find(avatar=>
      avatar&&Math.abs(avatar.position.x-curtainX)<.41&&Math.abs(avatar.position.z-edgeZ)<.35);
    model.fabricBend=THREE.MathUtils.damp(model.fabricBend??0,touching?(touching.position.x<curtainX?.30:-.30):0,7,dt);
    const fabricKey=Math.round(amount*200)+':'+Math.round(model.fabricBend*100);
    if(model.fabricKey===fabricKey)return;
    model.fabricKey=fabricKey;
    const geometry=model.curtain.geometry,attr=geometry.attributes.position,uv=geometry.attributes.uv;
    for(let i=0;i<attr.count;i++){
      const u=uv.getX(i),v=uv.getY(i);
      const fold=Math.sin(u*Math.PI*30)*(.025+.025*(1-amount));
      attr.setXYZ(i,fold+model.fabricBend*u**5*Math.sin(v*Math.PI),v*3.38-1.69,-b.side*u*length);
    }
    attr.needsUpdate=true;geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
  }
  equipmentTone(frequency,volume,duration){
    if(this.audio?.state!=='running'||volume<=0)return;
    const ctx=this.audio,time=ctx.currentTime,osc=ctx.createOscillator(),gain=ctx.createGain();
    osc.frequency.setValueAtTime(frequency,time);
    gain.gain.setValueAtTime(volume,time);
    gain.gain.exponentialRampToValueAtTime(.0005,time+duration);
    osc.connect(gain);gain.connect(ctx.destination);osc.start(time);osc.stop(time+duration);
  }
  dispose(){for(const model of this.beds.values())this.clearFootwear(model);if(this.audio)this.audio.close().catch(()=>{});}
}

function restoreFeet(u){
  const formal=u.avatarAppearance?.equippedItems?.includes('formal_shoes')??false;
  u.bareFeet?.forEach(foot=>{foot.visible=false;});
  u.shoes.forEach(shoe=>{shoe.visible=!formal;});
  u.formalShoes.forEach(shoe=>{shoe.visible=formal;});
  u.icuFootwear=false;
}

function softDeform(surface,contacts){
  const {mesh,base,height}=surface,geometry=mesh.geometry,attr=geometry.attributes.position;
  for(let i=0;i<attr.count;i++){
    const x=base[i*3],y=base[i*3+1],z=base[i*3+2];
    if(y<=0)continue;
    let amount=0;
    for(const [cx,cz,depth,rx,rz] of contacts){
      const dx=(x+mesh.position.x-cx)/rx,dz=(z+mesh.position.z-cz)/rz;
      amount+=Math.max(0,1-dx*dx-dz*dz)**2*depth;
    }
    attr.setY(i,y-Math.min(height*.68,amount));
  }
  attr.needsUpdate=true;geometry.computeVertexNormals();
}

