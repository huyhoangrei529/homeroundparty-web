import * as THREE from 'three';
import {effectsLayout,spotlightTarget,robotRampDeployed,cannonMouth,generateConfetti,airbornePaper,
  ROBOT_RADIUS,ROBOT_BRUSH,ROBOT_RENDER_DELAY,BURSTS,PAPER_PER_BURST,LIGHT_FADE,cinemaLightingLevels,
  cinemaTickerOffset,interpolateRobotPose} from './cinema-effects.js?v=7';

export const CINEMA_BEAM_LAYER=7;
const down=new THREE.Vector3(0,-1,0),up=new THREE.Vector3(0,1,0);
const colors=['#ff456a','#f9df51','#43d8fd','#73ed82','#a78bff','#ff973a','#ff88d0','#fffcdd'];
const mat=(color,roughness=.55,metalness=.25)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
const clamp=value=>Math.max(0,Math.min(1,value));
const easing=value=>{const t=clamp(value);return t*t*(3-2*t);};

function stageRig(world,layout){
  const {screenWidth,screenZ,outdoor}=layout;
  const count=7,section=screenWidth*.40,barZ=screenZ+1.38,screenTop=2.42+screenWidth*9/16;
  const barY=outdoor?screenTop+1.10:15.16;
  const rig=new THREE.Group();rig.name='Cinema stage spotlight bar';
  const mounts=new THREE.Group();rig.add(mounts);
  const iron=mat('#131920',.46,.72),rim=mat('#606873',.32,.76);
  const v=(...values)=>new THREE.Vector3(...values);
  const beam=(from,to,size)=>world.addBeam(mounts,from,to,size,iron);
  for(const z of [barZ-.16,barZ+.16]){
    for(const y of [barY-.13,barY+.13])beam(v(-section,y,z),v(section,y,z),.07);
    for(let i=0;i<16;i++){
      const x=section*(i/8-1),next=x+section/8;
      const direction=i%2===0?1:-1;
      beam(v(x,barY+.13*direction,z),v(next,barY-.13*direction,z),.045);
    }
  }
  for(const x of [-section,-section*.52,0,section*.52,section]){
    beam(v(x,barY,barZ-.2),v(x,barY,barZ+.2),.054);
    if(outdoor)beam(v(x,screenTop+.43,screenZ-.25),v(x,barY+.09,barZ),.10);
    else beam(v(x,barY+.12,barZ),v(x,15.75,barZ),.082);
  }
  const cone=new THREE.ConeGeometry(1,1,22,1,true);
  const volume=new THREE.ShaderMaterial({
    uniforms:{strength:{value:0}},transparent:true,depthWrite:false,side:THREE.FrontSide,
    blending:THREE.AdditiveBlending,
    vertexShader:`
      varying vec2 beamUv;varying vec3 beamNormal;varying vec3 viewDir;
      void main(){vec4 p=modelViewMatrix*vec4(position,1.0);viewDir=normalize(-p.xyz);
        beamUv=uv;beamNormal=normalize(normalMatrix*normal);gl_Position=projectionMatrix*p;}
    `,
    fragmentShader:`
      uniform float strength;varying vec2 beamUv;varying vec3 beamNormal;varying vec3 viewDir;
      void main(){float edge=pow(abs(dot(normalize(beamNormal),normalize(viewDir))),1.75);
        float fade=smoothstep(0.0,0.30,beamUv.y);
        gl_FragColor=vec4(vec3(0.96,0.98,1.0),edge*fade*strength);
        #include <colorspace_fragment>
      }
    `
  });
  const lens=new THREE.MeshStandardMaterial({color:'#bbc7ce',emissive:'#ffffff',emissiveIntensity:0,roughness:.25,metalness:.12});
  const body=new THREE.CylinderGeometry(.169,.22,.39,16),lensGeometry=new THREE.CylinderGeometry(.182,.182,.022,22);
  const fixtures=[];
  for(let i=0;i<count;i++){
    const x=section*.92*(i/(count-1)*2-1),y=barY-.34;
    const pivot=new THREE.Group();pivot.name='Moving stage spotlight';pivot.position.set(x,y,barZ);
    world.addBox(mounts,x,y+.16,barZ,.44,.05,.28,rim);
    for(const sign of [-1,1])world.addBox(mounts,x+sign*.227,y+.07,barZ,.052,.27,.064,iron);
    pivot.add(new THREE.Mesh(body,iron));
    const lensMesh=new THREE.Mesh(lensGeometry,lens);lensMesh.position.y=-.215;pivot.add(lensMesh);
    const surround=new THREE.Mesh(new THREE.TorusGeometry(.19,.019,6,22),rim);
    surround.rotation.x=Math.PI/2;surround.position.y=-.217;pivot.add(surround);
    const visibleBeam=new THREE.Mesh(cone,volume);visibleBeam.layers.set(CINEMA_BEAM_LAYER);pivot.add(visibleBeam);
    const light=new THREE.SpotLight('#ffffff',0,42,.105,.52,2);
    light.position.set(x,y,barZ);
    rig.add(pivot,light,light.target);
    fixtures.push({pivot,light,visibleBeam,defaultTarget:v(x*.78,.34,layout.stageFront-.58)});
  }
  world.mergeStaticAssembly(mounts);
  mounts.traverse(part=>{part.castShadow=false;});
  world.scene.add(rig);
  return {fixtures,lens,volume};
}

function confettiMachines(world,layout){
  const dark=mat('#151b22',.54,.58),hardware=mat('#85929c',.32,.76);
  const bore=new THREE.MeshBasicMaterial({color:'#0a0b0d',side:THREE.DoubleSide});
  return layout.cannons.map(cannon=>{
    const base=new THREE.Group();base.name='Confetti machine';base.position.set(cannon.x,cannon.y,cannon.z);
    world.addBox(base,0,.235,0,.70,.40,.62,dark);
    for(const y of [.044,.423])world.addBox(base,0,y,0,.735,.033,.653,hardware);
    for(const x of [-.343,.343])for(const z of [-.302,.302])world.addBox(base,x,.233,z,.043,.385,.041,hardware);
    for(const x of [-.23,.23])world.addBox(base,x,.232,.327,.082,.088,.024,hardware);
    const tube=new THREE.Group();tube.position.y=.48;
    tube.quaternion.setFromUnitVectors(up,new THREE.Vector3(cannon.direction.x,cannon.direction.y,cannon.direction.z).normalize());
    const shell=new THREE.Mesh(new THREE.CylinderGeometry(.207,.117,.79,20,1,true),dark);
    shell.position.y=.505;tube.add(shell);
    const inside=new THREE.Mesh(new THREE.CircleGeometry(.179,20),bore);inside.rotation.x=-Math.PI/2;
    inside.position.y=.885;tube.add(inside);
    const lip=new THREE.Mesh(new THREE.TorusGeometry(.197,.024,7,20),hardware);
    lip.rotation.x=-Math.PI/2;lip.position.y=.90;tube.add(lip);
    base.add(tube);world.scene.add(base);
    const mouth=cannonMouth(cannon);
    const flash=new THREE.Mesh(new THREE.SphereGeometry(.095,8,6),
      new THREE.MeshBasicMaterial({color:'#ffebae',transparent:true,opacity:0,depthWrite:false}));
    flash.position.set(mouth.x,mouth.y,mouth.z);flash.visible=false;world.scene.add(flash);
    world.addSolidBounds(cannon.x-.38,cannon.x+.38,cannon.z-.35,cannon.z+.35);
    return flash;
  });
}

function vacuumModel(world,layout,door){
  const {dock,outdoor,ramp}=layout;
  const white=mat('#e3e8eb',.34,.20),chrome=mat('#a2a8ab',.29,.62),rubber=mat('#1d2228',.83,.03);
  const robot=new THREE.Group();robot.name='Automatic robot vacuum';
  const body=new THREE.Mesh(new THREE.CylinderGeometry(ROBOT_RADIUS,ROBOT_RADIUS*.98,.107,32),white);
  body.position.y=.091;robot.add(body);
  const lip=new THREE.Mesh(new THREE.CylinderGeometry(.282,.278,.029,32),chrome);
  lip.position.y=.118;robot.add(lip);
  const lidar=new THREE.Mesh(new THREE.CylinderGeometry(.067,.067,.034,18),white);
  lidar.position.set(.082,.158,-.087);robot.add(lidar);
  const ring=new THREE.Mesh(new THREE.CylinderGeometry(.065,.065,.010,18),
    new THREE.MeshStandardMaterial({color:'#398eff',emissive:'#2265d1',emissiveIntensity:.7}));
  ring.position.set(.082,.143,-.087);robot.add(ring);
  for(const side of [-1,1]){
    const wheel=new THREE.Mesh(new THREE.CylinderGeometry(.047,.047,.045,10),rubber);
    wheel.rotation.z=Math.PI/2;wheel.position.set(side*.19,.047,-.047);robot.add(wheel);
    world.addBox(robot,side*.133,.095,.231,.066,.034,.022,rubber);
  }
  const brush=new THREE.Group();brush.position.set(ROBOT_BRUSH.x,.022,ROBOT_BRUSH.z);
  for(let i=0;i<3;i++){
    const arm=world.addBox(brush,0,0,0,.155,.012,.017,rubber);arm.rotation.y=i*Math.PI*2/3;
  }
  robot.add(brush);world.scene.add(robot);
  const station=new THREE.Group();station.name='Robot charging station';station.position.set(dock.x,dock.y,dock.z);
  station.rotation.y=dock.rotation;
  world.addBox(station,0,.012,0,.60,.026,.65,rubber);
  if(outdoor){
    world.addBox(station,0,.10,-.34,.56,.2,.16,rubber);
    world.addBox(station,0,.156,-.256,.19,.017,.012,chrome);
  }
  world.scene.add(station);
  const length=ramp.end-ramp.z,w=ramp.half,h=.32;
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute([
    -w,h,0,-w,0,length,w,0,length,w,h,0
  ],3));geo.setIndex([0,1,2,0,2,3]);geo.computeVertexNormals();
  const surface=new THREE.Mesh(geo,mat(outdoor?'#674d37':'#303746',.82,.08));
  surface.name='Shallow robot access ramp';surface.position.set(ramp.x,.003,ramp.z);
  surface.visible=false;surface.receiveShadow=true;world.scene.add(surface);
  return {robot,brush,door,ramp:surface};
}

export class CinemaEffectsView{
  constructor(world,id,door,ticker){
    this.world=world;this.layout=effectsLayout(id);
    this.ticker=ticker;
    this.lights=[];this.emission=new Map();this.halos=new Map();this.panels=new Map();
    world.scene.traverse(object=>{
      const materials=Array.isArray(object.material)?object.material:object.material?[object.material]:[];
      if(!object.isLight&&!materials.length)return;
      let source=object;
      while(source&&!source.userData.cinemaLightingGroup)source=source.parent;
      const group=source?.userData.cinemaLightingGroup??'general';
      if(object.isLight)this.lights.push({object,intensity:object.intensity,group});
      for(const material of materials){
        if(material.emissive?.getHex()&&!this.emission.has(material)){
          const emissionGroup=material.userData.cinemaLightingGroup??group;
          const darkLens=emissionGroup==='stepEdges'||emissionGroup==='outdoorStrings';
          this.emission.set(material,{intensity:material.emissiveIntensity,group:emissionGroup,
            lensColor:darkLens?material.color.clone():null});
        }
        if(material.uniforms?.strength&&object.userData.cinemaHalo)this.halos.set(material,{strength:material.uniforms.strength.value,group});
        if(material.userData.cinemaStageFace)this.panels.set(material,material.color.clone());
      }
    });
    this.rig=stageRig(world,this.layout);
    this.flashes=confettiMachines(world,this.layout);
    this.vacuum=vacuumModel(world,this.layout,door);
    this.paperPool=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),
      new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),BURSTS*PAPER_PER_BURST*5);
    this.paperPool.name='Instanced cinema confetti';
    this.paperPool.frustumCulled=false;this.paperPool.count=0;
    this.paperPool.instanceMatrix.setUsage(THREE.DynamicDrawUsage);world.scene.add(this.paperPool);
    this.dummy=new THREE.Object3D();this.color=new THREE.Color();
    this.removed=new Set();this.pendingCollections=new Map();this.robotPoses=[];this.papers=[];
    this.aim=new THREE.Vector3();this.direction=new THREE.Vector3();this.orientation=new THREE.Quaternion();
    this.vacuum.robot.position.set(this.layout.dock.x,this.layout.dock.y,this.layout.dock.z);
    this.vacuum.robot.visible=this.layout.outdoor;
  }
  sync(state){
    if(state?.id!==this.layout.id)return;
    const initial=!this.state;
    if(this.state&&state.time<this.state.time)return;
    if(state.run?.id!==this.state?.run?.id){
      this.removed.clear();this.pendingCollections.clear();this.robotPoses.length=0;
      this.papers=state.run?generateConfetti(this.layout,state.run.seed):[];
      if(!state.run)this.paperPool.count=0;
    }
    if(state.run?.bursts!==this.state?.run?.bursts){
      this.lastLanding=Math.max(0,...this.papers.filter(p=>p.burst<state.run?.bursts).map(p=>p.settlesAt));
      this.paperDirty=true;
    }
    for(const [id,time] of state.collections??[]){
      if(!this.removed.has(id))this.pendingCollections.set(id,time);
    }
    for(const id of state.collected??[]){
      if(this.removed.has(id)||!initial&&this.pendingCollections.has(id))continue;
      this.pendingCollections.delete(id);
      this.removed.add(id);this.paperDirty=true;
    }
    for(const [time,x,y,z,rotation,speed,door] of state.robotFrames??[]){
      if(time>(this.robotPoses.at(-1)?.time??-Infinity))this.robotPoses.push({time,x,y,z,rotation,speed,door});
    }
    if(!state.robotFrames?.length&&(!this.robotPoses.length||!state.run))this.robotPoses=[{time:state.time,...state.robot}];
    this.state=state;this.received=performance.now();
    this.vacuum.ramp.visible=robotRampDeployed(this.layout,state.robot);
    if(initial){
      this.robotVisualTime=state.time;
      this.vacuum.robot.position.set(state.robot.x,state.robot.y,state.robot.z);
      this.vacuum.robot.rotation.y=state.robot.rotation;
      this.update(this.received,.016,true);
    }
  }
  updateRobot(time,dt){
    const {robot}=this.state,vacuum=this.vacuum.robot,poses=this.robotPoses;
    const latest=poses.at(-1)?.time??this.state.time;
    const visualTime=Math.min(latest,Math.max(this.robotVisualTime??-Infinity,time-ROBOT_RENDER_DELAY));
    this.robotVisualTime=visualTime;
    while(poses.length>1&&poses[1].time<=visualTime)poses.shift();
    const [from,to]=poses;
    const pose=to?interpolateRobotPose(from,to,clamp((visualTime-from.time)/(to.time-from.time))):from??robot;
    vacuum.position.set(pose.x,pose.y,pose.z);
    vacuum.rotation.y=pose.rotation;
    vacuum.visible=this.layout.outdoor||robot.state!=='charging'&&distanceFromDock(this.layout,pose)>.07||pose.door>.16;
    if(this.vacuum.door)this.vacuum.door.rotation.y=-easing(pose.door)*Math.PI/2;
    this.vacuum.brush.rotation.y+=pose.speed*dt*12;
    for(const [id,at] of this.pendingCollections){
      if(at>visualTime)continue;
      this.pendingCollections.delete(id);this.removed.add(id);this.paperDirty=true;
    }
  }
  update(now,dt,initial=false){
    if(!this.state)return;
    const {lighting,spotlight,run}=this.state;
    const time=this.state.time+now-this.received;
    if(this.ticker){
      const elapsed=Math.max(0,now-(this.tickerFrame??now));
      const estimated=(this.tickerTime??time)+elapsed;
      this.tickerTime=estimated+THREE.MathUtils.clamp(time-estimated,-elapsed*.08,elapsed*.08);
      this.tickerFrame=now;
      this.ticker.texture.offset.x=cinemaTickerOffset(this.tickerTime,this.ticker.length);
    }
    const blackout=!!run&&time<run.firingUntil;
    if(this.lightsOn!==lighting.on||this.spotlightsOn!==spotlight.on||this.blackout!==blackout){
      this.lightsOn=lighting.on;this.spotlightsOn=spotlight.on;this.blackout=blackout;
      const targets=cinemaLightingLevels(lighting.on,spotlight.on,blackout);
      if(!this.levels)this.levels=targets;
      this.lightFades??={};
      for(const [group,to] of Object.entries(targets)){
        const from=this.levels[group];
        if((this.lightFades[group]?.to??from)===to)continue;
        this.lightFades[group]={from,to,started:now};
      }
    }
    const levels=this.levels;
    for(const [group,{from,to,started}] of Object.entries(this.lightFades)){
      const progress=easing((now-started)/LIGHT_FADE);
      levels[group]=THREE.MathUtils.lerp(from,to,progress);
      if(progress===1)delete this.lightFades[group];
    }
    for(const {object,intensity,group} of this.lights){
      object.intensity=intensity*levels[group];
      object.visible=levels[group]>0&&(!object.userData.performanceOptional||this.world.graphicsQuality!=='performance');
    }
    for(const [material,{intensity,group,lensColor}] of this.emission){
      const power=levels[group];
      material.emissiveIntensity=intensity*power;
      if(lensColor)material.color.copy(lensColor).multiplyScalar(.075+.925*clamp(power/.45));
    }
    for(const [material,{strength,group}] of this.halos)material.uniforms.strength.value=strength*levels[group];
    for(const [material,color] of this.panels)material.color.copy(color).multiplyScalar(.075+levels.general*.925);
    const spot=levels.spotlight;
    this.rig.lens.emissiveIntensity=spot*1.4;
    this.rig.volume.uniforms.strength.value=spot*.105;
    for(const {pivot,light,visibleBeam,defaultTarget} of this.rig.fixtures){
      this.aim.copy(spotlight.target??defaultTarget);
      this.direction.subVectors(this.aim,pivot.position);
      const distance=this.direction.length();
      const to=this.orientation.setFromUnitVectors(down,this.direction.normalize());
      pivot.quaternion.slerp(to,initial?1:Math.min(1,dt*3.8));
      this.direction.copy(down).applyQuaternion(pivot.quaternion);
      light.position.copy(pivot.position).addScaledVector(this.direction,.22);
      light.target.position.copy(pivot.position).addScaledVector(this.direction,distance);
      light.intensity=spot*178;
      light.visible=visibleBeam.visible=spot>0;
      const length=Math.max(.01,distance-.24);
      const radius=Math.tan(light.angle)*length;
      visibleBeam.position.y=-.22-length/2;visibleBeam.scale.set(radius,length,radius);
    }
    this.updateRobot(time,dt);
    if(run){
      const settled=time>=run.startedAt+this.lastLanding;
      if(!settled||!this.paperSettled||this.paperDirty)this.drawConfetti(run,time);
      this.paperDirty=false;this.paperSettled=settled;
    }
  }
  drawConfetti(run,time){
    const age=time-run.startedAt;
    let count=0,flash=0;
    for(const paper of this.papers){
      if(paper.burst>=run.bursts||this.removed.has(paper.id)||age<paper.offset)continue;
      const seconds=(age-paper.offset)/1000,settled=age>=paper.settlesAt;
      flash=Math.max(flash,Math.max(0,1-seconds*8));
      const p=settled?null:airbornePaper(paper,seconds);
      const pieceCount=paper.streamer?5:1;
      for(let segment=0;segment<pieceCount;segment++){
        const curve=segment*(paper.streamer?.076:0),wave=Math.sin(paper.phase+seconds*8+segment*.65);
        const yaw=settled?paper.yaw:paper.phase+seconds*1.6;
        if(settled){
          const part=paper.parts[segment];
          this.dummy.position.set(part.x,part.y,part.z);
          this.dummy.rotation.set(-Math.PI/2,0,yaw);
        }else{
          this.dummy.position.set(p.x+curve*Math.sin(yaw),p.y-curve*.54,p.z+curve*Math.cos(yaw));
          this.dummy.rotation.set(wave,yaw,seconds*2+segment*.39);
        }
        this.dummy.scale.set(paper.width,paper.streamer?.085:paper.width*.67,1);
        this.dummy.updateMatrix();this.paperPool.setMatrixAt(count,this.dummy.matrix);
        this.paperPool.setColorAt(count,this.color.set(colors[paper.color]));count++;
      }
    }
    for(const part of this.flashes){part.visible=flash>0;part.material.opacity=flash*.8;}
    this.paperPool.count=count;this.paperPool.instanceMatrix.needsUpdate=true;
    if(this.paperPool.instanceColor)this.paperPool.instanceColor.needsUpdate=true;
  }
  pick(ray){
    let nearest=null,distance=Infinity;
    if(ray.direction.y>=-.001)return null;
    const point=new THREE.Vector3();
    for(let level=0;level<=9;level++){
      const y=level*.32,step=(y-ray.origin.y)/ray.direction.y;
      if(step<0||step>=distance)continue;
      ray.at(step,point);
      const target=spotlightTarget(this.layout,point,this.vacuum.ramp.visible);
      if(target&&Math.abs(target.y-y)<.11){nearest=target;distance=step;}
    }
    return nearest;
  }
}

function distanceFromDock(layout,robot){return Math.hypot(layout.dock.x-robot.x,layout.dock.z-robot.z);}
