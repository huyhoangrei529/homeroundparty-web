import * as THREE from 'three';
import {CHAIR_SEAT_TOP,CHAIR_REAR_RADIUS,CHAIR_CASTER_RADIUS,CHAIR_HALF_TRACK,PORTAL_RADIUS,portalFrame} from './event-items.js?v=20261128-01';

const up=new THREE.Vector3(0,1,0);
let flagTexture;
function flagMap(){
  if(flagTexture)return flagTexture;
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=256;
  const context=canvas.getContext('2d');
  context.fillStyle='#121317';context.fillRect(0,0,512,256);
  context.strokeStyle='#2a2b31';context.lineWidth=3;
  context.strokeRect(5,5,502,246);
  flagTexture=new THREE.CanvasTexture(canvas);
  flagTexture.colorSpace=THREE.SRGBColorSpace;
  flagTexture.anisotropy=4;
  const logo=new Image();
  logo.onload=()=>{
    const width=337,height=width*logo.naturalHeight/logo.naturalWidth;
    context.drawImage(logo,(512-width)/2,(256-height)/2,width,height);
    flagTexture.needsUpdate=true;
  };
  logo.src='/assets/event/t1-logo.svg';
  return flagTexture;
}

function standard(color,roughness=.55,metalness=.15){
  return new THREE.MeshStandardMaterial({color,roughness,metalness});
}
function mesh(parent,geometry,material,x=0,y=0,z=0){
  const part=new THREE.Mesh(geometry,material);
  part.position.set(x,y,z);
  parent.add(part);
  return part;
}
function beam(parent,from,to,radius,material){
  const a=new THREE.Vector3(...from),b=new THREE.Vector3(...to),delta=b.clone().sub(a);
  const part=mesh(parent,new THREE.CylinderGeometry(radius,radius,delta.length(),8),material);
  part.position.copy(a).addScaledVector(delta,.5);
  part.quaternion.setFromUnitVectors(up,delta.normalize());
  return part;
}
function box(parent,w,h,d,mat,x,y,z){
  return mesh(parent,new THREE.BoxGeometry(w,h,d),mat,x,y,z);
}
function tube(parent,points,radius,material,closed=false){
  const curve=new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point)),closed);
  return mesh(parent,new THREE.TubeGeometry(curve,closed?32:14,radius,5,closed),material);
}

export function makeEventGlasses(){
  const g=new THREE.Group();
  g.name='Round-frame T1 event glasses';
  const alloy=standard('#19181c',.32,.70);
  const lens=new THREE.MeshPhysicalMaterial({color:'#d1e8ef',transparent:true,opacity:.065,
    roughness:.16,metalness:.05,side:THREE.DoubleSide,depthWrite:false});
  const pads=standard('#a8a4a5',.45,.1);
  for(const side of [-1,1]){
    const cx=side*.12;
    const outline=Array.from({length:24},(_,i)=>{
      const t=i/24*2*Math.PI;
      return [cx+.105*Math.cos(t)*(1+.045*Math.sin(t)),.092*Math.sin(t),-.017*Math.cos(t)**2];
    });
    tube(g,outline,.006,alloy,true);
    const pane=mesh(g,new THREE.CircleGeometry(1,28),lens,cx,0,-.011);
    pane.scale.set(.103,.09,1);
    tube(g,[[side*.22,.014,-.017],[side*.257,.015,-.031],[side*.277,.013,-.17],
      [side*.271,.009,-.29],[side*.259,-.022,-.335]],.005,alloy);
    beam(g,[side*.024,-.005,-.012],[side*.032,-.024,-.035],.003,pads);
    mesh(g,new THREE.SphereGeometry(.009,8,6),pads,side*.032,-.024,-.035).scale.y=1.45;
  }
  tube(g,[[-.025,.023,-.009],[-.016,.047,-.002],[0,.052,.002],
    [.016,.047,-.002],[.025,.023,-.009]],.006,alloy);
  return g;
}

export function makeEventFlag({vehicle=false}={}){
  const group=new THREE.Group(), width=vehicle?.80:.98,height=vehicle?.43:.56;
  const top=vehicle?1.51:1.26,bottom=vehicle?0:-.34,mid=top-height/2-.09;
  group.name=vehicle?'Wheelchair T1 flag':'Handheld T1 flag';
  const rod=standard('#242838',.40,.64);
  const hardware=standard('#a4a9b3',.36,.66);
  beam(group,[0,bottom,0],[0,top,0],vehicle?.018:.021,rod);
  mesh(group,new THREE.SphereGeometry(.031,10,8),hardware,0,top+.012,0);
  if(vehicle){
    box(group,.077,.105,.07,hardware,0,.12,0);
    box(group,.077,.105,.07,hardware,0,.32,0);
  }else{
    beam(group,[0,-.20,0],[0,.07,0],.026,standard('#17181d',.87,.05));
  }
  for(const y of [mid-height/2+.014,mid+height/2-.014]){
    mesh(group,new THREE.TorusGeometry(.024,.005,5,10),hardware,.014,y,0).rotation.x=Math.PI/2;
  }
  const geometry=new THREE.PlaneGeometry(width,height,15,8);
  geometry.translate(width/2+.013,mid,0);
  const rearGeometry=geometry.clone(),rearUv=rearGeometry.attributes.uv;
  for(let i=0;i<rearUv.count;i++)rearUv.setX(i,1-rearUv.getX(i));
  const map=flagMap();
  const frontMat=new THREE.MeshStandardMaterial({map,roughness:.9,side:THREE.FrontSide});
  const backMat=new THREE.MeshStandardMaterial({map,roughness:.9,side:THREE.BackSide});
  const front=mesh(group,geometry,frontMat),back=mesh(group,rearGeometry,backMat);
  front.geometry.computeBoundingSphere();back.geometry.computeBoundingSphere();
  front.geometry.boundingSphere.radius+=.35;back.geometry.boundingSphere.radius+=.35;
  group.userData.cloth={front,back,width,height,base:geometry.attributes.position.array.slice(),mid,
    energy:0,drag:0,last:-Infinity};
  return group;
}

export function moveFlag(flag,time,dt,speed,turn){
  const cloth=flag.userData.cloth;
  cloth.energy=THREE.MathUtils.damp(cloth.energy,Math.min(1,Math.abs(speed)*.41+Math.abs(turn)*.45),3,dt);
  cloth.drag=THREE.MathUtils.damp(cloth.drag,THREE.MathUtils.clamp(speed*.08+turn*.12,-.30,.30),5,dt);
  if(time-cloth.last<37)return;
  cloth.last=time;
  const p=cloth.front.geometry.attributes.position,q=cloth.back.geometry.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=cloth.base[i*3],y=cloth.base[i*3+1],edge=(x-.013)/cloth.width;
    const phase=time*.006-edge*5+(y-cloth.mid)*3;
    const wave=Math.sin(phase)*(.042+cloth.energy*.12)+Math.sin(phase*1.87+edge*2)*.022;
    const z=edge*(wave-cloth.drag*edge);
    const fall=edge*edge*(-.038+Math.sin(phase)*.018);
    const along=x-edge*.10*cloth.energy*Math.abs(Math.sin(phase*.5));
    p.setXYZ(i,along,y+fall,z);q.setXYZ(i,along,y+fall,z);
  }
  p.needsUpdate=q.needsUpdate=true;
  cloth.front.geometry.computeVertexNormals();
  cloth.back.geometry.attributes.normal.array.set(cloth.front.geometry.attributes.normal.array);
  cloth.back.geometry.attributes.normal.needsUpdate=true;
}

function wheel(parent,x,y,z,r,tire,metal,rim,large){
  const wheel=new THREE.Group();
  wheel.position.set(x,y,z);
  parent.add(wheel);
  const torus=(radius,thickness,material,offset=0)=>{
    mesh(wheel,new THREE.TorusGeometry(radius,thickness,7,large?32:18),material,offset,0,0).rotation.y=Math.PI/2;
  };
  torus(r-(large?.027:.016),large?.027:.016,tire);
  torus(r*.87,large?.013:.009,metal);
  if(large)torus(r*.80,.012,rim,Math.sign(x)*.064);
  for(let i=0;i<(large?12:5);i++){
    const angle=i*Math.PI*2/(large?12:5);
    beam(wheel,[0,0,0],[0,Math.cos(angle)*r*.86,Math.sin(angle)*r*.86],large?.006:.009,metal);
  }
  const hub=mesh(wheel,new THREE.CylinderGeometry(large?.053:.029,large?.053:.029,.066,10),rim);
  hub.rotation.z=Math.PI/2;
  return wheel;
}

export function makeEventWheelchair(){
  const g=new THREE.Group();
  g.name='T1 manual wheelchair';
  const navy=standard('#192335',.42,.58),seat=standard('#191e2d',.92,.02),seams=standard('#2b3447',.90,.03),
    chrome=standard('#555f70',.35,.68),rim=standard('#9396a3',.38,.71),tire=standard('#14151b',.96,.02);
  const rear=[],casters=[],front=[];
  box(g,.71,.072,.61,seat,0,CHAIR_SEAT_TOP-.036,.065);
  box(g,.72,.027,.026,seams,0,CHAIR_SEAT_TOP-.015,.365);
  const back=box(g,.70,.55,.044,seat,0,.91,-.277);
  back.rotation.x=.105;
  for(const side of [-1,1]){
    const x=side*.37;
    tube(g,[[x,1.165,-.43],[x,1.17,-.34],[x,1.13,-.30],[x,.68,-.26],
      [x,.38,-.27],[x,.32,.25],[x,.30,.48],[x,.20,.53]],.024,navy);
    beam(g,[x,1.165,-.485],[x,1.165,-.392],.034,tire);
    beam(g,[x,.59,-.26],[x,.59,.34],.025,navy);
    beam(g,[x,.32,-.19],[x,.58,.32],.017,chrome);
    beam(g,[x,.66,.12],[x,.87,.12],.018,navy);
    beam(g,[x,.62,-.21],[x,.87,-.21],.021,navy);
    box(g,.077,.045,.39,seat,x,.89,-.077);
    box(g,.044,.22,.30,seams,x,.735,-.065);
    beam(g,[x,.57,.30],[x*.80,.38,.52],.022,navy);
    box(g,.27,.034,.23,navy,side*.167,.337,.55);
    box(g,.23,.012,.19,tire,side*.167,.357,.56);
    rear.push(wheel(g,side*CHAIR_HALF_TRACK,CHAIR_REAR_RADIUS,-.20,CHAIR_REAR_RADIUS,tire,navy,rim,true));
    const caster=new THREE.Group();
    caster.position.set(side*.345,0,.39);g.add(caster);
    beam(caster,[0,.275,0],[.055,.19,.027],.018,chrome);
    beam(caster,[.055,.19,.027],[.055,.124,.073],.018,chrome);
    beam(caster,[0,.275,0],[-.055,.19,.027],.018,chrome);
    beam(caster,[-.055,.19,.027],[-.055,.124,.073],.018,chrome);
    front.push(wheel(caster,0,CHAIR_CASTER_RADIUS,.073,CHAIR_CASTER_RADIUS,tire,navy,chrome,false));
    casters.push(caster);
  }
  beam(g,[-.38,.32,-.15],[.38,.57,.21],.021,navy);
  beam(g,[.38,.32,-.15],[-.38,.57,.21],.021,navy);
  beam(g,[-.46,CHAIR_REAR_RADIUS,-.20],[.46,CHAIR_REAR_RADIUS,-.20],.016,chrome);
  box(g,.51,.085,.027,seams,0,.46,.488);
  const flag=makeEventFlag({vehicle:true});
  flag.position.set(-.31,.56,-.34);g.add(flag);
  const clip=new THREE.Plane();
  const materials=new Set();
  g.traverse(part=>{if(part.isMesh)materials.add(part.material);});
  g.userData.rig={flag,rear,front,casters,clip,materials,clipping:false};
  return g;
}

export function clipWheelchair(model,portal,rotation){
  const rig=model.userData.rig;
  if(rig.clipping!==!!portal){
    for(const material of rig.materials){
      material.clippingPlanes=portal?[rig.clip]:null;
      material.clipShadows=!!portal;
      material.needsUpdate=true;
    }
    rig.clipping=!!portal;
  }
  if(portal){
    const returning=portal.phase==='return',direction=returning?-1:1;
    const normal=portal.type==='horizontal'?new THREE.Vector3(0,-direction,0):
      new THREE.Vector3(Math.sin(rotation)*direction,0,Math.cos(rotation)*direction);
    rig.clip.setFromNormalAndCoplanarPoint(normal,new THREE.Vector3(portal.x,portal.y,portal.z));
  }
}

export function rollWheelchair(model,left,right,speed,turn,time,dt){
  const rig=model.userData.rig;
  rig.rear[0].rotation.x=(left/CHAIR_REAR_RADIUS)%(Math.PI*2);
  rig.rear[1].rotation.x=(right/CHAIR_REAR_RADIUS)%(Math.PI*2);
  const deltaLeft=left-(rig.lastLeft??left),deltaRight=right-(rig.lastRight??right);
  const translation=(deltaLeft+deltaRight)*.5;
  const rotation=(deltaRight-deltaLeft)/(2*CHAIR_HALF_TRACK);
  rig.lastLeft=left;
  rig.lastRight=right;
  for(const i of [0,1]){
    const x=i===0?-.345:.345;
    const aim=Math.abs(speed)+Math.abs(turn)<.025?rig.casters[i].rotation.y:
      Math.atan2(turn*.39,speed-turn*x);
    const from=rig.casters[i].rotation.y;
    const delta=Math.atan2(Math.sin(aim-from),Math.cos(aim-from));
    const angle=from+delta*Math.min(1,dt*10);
    rig.casters[i].rotation.y=angle;
    const projected=(translation-rotation*x)*Math.cos(angle)+rotation*.39*Math.sin(angle);
    rig.front[i].rotation.x=(rig.front[i].rotation.x+projected/CHAIR_CASTER_RADIUS)%(Math.PI*2);
  }
  moveFlag(rig.flag,time,dt,speed,turn);
}

export function makeEventPortal(position){
  const root=new THREE.Group();
  const opening=new THREE.Group(),horizontal=position.type==='horizontal';
  root.name='Opaque event portal';
  root.position.set(position.x,position.y+(horizontal?0:PORTAL_RADIUS+.014),position.z);
  root.rotation.set(horizontal?-Math.PI/2:0,horizontal?0:position.rotation,0);
  root.add(opening);
  mesh(opening,new THREE.CircleGeometry(PORTAL_RADIUS,64),
    new THREE.MeshBasicMaterial({color:'#100b18',side:THREE.DoubleSide}));
  mesh(opening,new THREE.TorusGeometry(PORTAL_RADIUS,.022,6,64),
    new THREE.MeshBasicMaterial({color:'#ffd08d',toneMapped:false}));
  for(const [radius,color,opacity] of [[.09,'#ff751f',.22],[.052,'#ff9836',.42]]){
    mesh(opening,new THREE.TorusGeometry(PORTAL_RADIUS,radius,6,64),
      new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,
        blending:THREE.AdditiveBlending,toneMapped:false}));
  }
  const arcMaterial=new THREE.MeshBasicMaterial({color:'#ffb85e',side:THREE.DoubleSide,toneMapped:false});
  for(const [angle,span] of [[.16,.9],[2.65,.57],[4.37,1.15]]){
    const arc=mesh(opening,new THREE.RingGeometry(PORTAL_RADIUS-.043,PORTAL_RADIUS+.014,22,1,angle,span),arcMaterial,0,0,.024);
    arc.renderOrder=1;
  }
  const count=18,geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3));
  const material=new THREE.PointsMaterial({color:'#ff8a2d',size:.031,transparent:true,depthWrite:false,
    blending:THREE.AdditiveBlending,toneMapped:false});
  const points=new THREE.Points(geometry,material);
  points.frustumCulled=false;
  root.add(points);
  root.userData.opening=opening;
  root.userData.sparks=points;
  return root;
}

export function updateEventPortal(root,elapsed,portal){
  const frame=portalFrame(elapsed,portal),{opening,sparks}=root.userData;
  opening.visible=frame.size>.006&&!frame.finished;
  opening.scale.setScalar(Math.max(.005,frame.size));
  opening.rotation.z=frame.rotation;
  const age=(frame.closing-.62)/.38;
  sparks.visible=portal.type==='vertical'&&age>=0&&age<1;
  if(sparks.visible){
    const positions=sparks.geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      const angle=i*2.399963,r=.33+age*(.27+(i%5)*.065);
      positions.setXYZ(i,r*Math.cos(angle),r*Math.sin(angle)-age*age*.24,Math.sin(i*6.8)*age*.13);
    }
    positions.needsUpdate=true;
    sparks.material.opacity=(1-age)*.8;
  }
  root.visible=opening.visible||sparks.visible;
  return frame;
}

export function orientFlagInHand(flag,avatar,lift,sweep){
  const orientation=avatar.getWorldQuaternion(new THREE.Quaternion());
  const tilt=new THREE.Quaternion().setFromEuler(new THREE.Euler(-.11+.19*lift,.12*sweep,.10+lift*.28*sweep));
  const wrist=flag.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
  flag.quaternion.copy(wrist.multiply(orientation).multiply(tilt));
}

export function disposeEventModel(root){
  root.removeFromParent();
  const geometries=new Set(),materials=new Set();
  root.traverse(part=>{
    if(part.geometry)geometries.add(part.geometry);
    if(part.material)materials.add(part.material);
  });
  for(const geometry of geometries)geometry.dispose();
  for(const material of materials)material.dispose();
}

