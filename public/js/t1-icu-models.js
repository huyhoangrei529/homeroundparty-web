import * as THREE from 'three';
import {ICU_ROOM,ICU_BEDS,ICU_PASSAGE,ICU_ENTRY_Z,ICU_MATTRESS,ICU_GEAR,ICU_STAFF_ROOM,ICU_STAFF_DOOR_HALF,ICU_RECEPTION,ICU_STAFF} from './t1-icu-layout.js';

const v=(x,y,z)=>new THREE.Vector3(x,y,z);
export function buildIcuGeometry(world){
  const root=new THREE.Group();
  root.name='T1 ICU';
  world.scene.add(root);
  const mat=(color,roughness=.73)=>new THREE.MeshStandardMaterial({color,roughness});
  const m={wall:mat('#dfe6e5'),panel:mat('#eaf1ee'),trim:mat('#aec7c3'),floor:mat('#cad2cd',.68),
    ceiling:mat('#e5eceb'),white:mat('#edf2ef'),blue:mat('#4e8fa5'),navy:mat('#2d4b5d'),
    chrome:mat('#a5b0b9',.29),rubber:mat('#28333b'),dark:mat('#111e2a'),blanket:mat('#96c3cb'),
    mask:new THREE.MeshStandardMaterial({color:'#80c3cb',transparent:true,opacity:.48,roughness:.33}),
    linen:mat('#fafcf4'),tube:mat('#83b6af'),fabric:mat('#72aaa1'),
    lit:new THREE.MeshBasicMaterial({color:'#d9e6e6'}),sign:new THREE.MeshBasicMaterial({color:'#bbdedb'})};
  const box=(parent,x,y,z,w,h,d,material,name)=>{
    const mesh=world.addBox(parent,x,y,z,w,h,d,material);
    mesh.castShadow=false;mesh.receiveShadow=false;
    if(name)mesh.name=name;
    return mesh;
  };
  const cam=(...args)=>{
    const mesh=box(root,...args);
    world.cameraObstacles.push(mesh);
    return mesh;
  };
  const mount=(geometry,material,parent,x,y,z)=>{
    const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  };
  const cylinder=(parent,x,y,z,r,length,material)=>mount(new THREE.CylinderGeometry(r,r,length,10),material,parent,x,y,z);
  const sphere=(parent,x,y,z,r,material)=>mount(new THREE.SphereGeometry(r,12,8),material,parent,x,y,z);
  const label=(parent,text,x,y,z,width,height,rotation=0)=>{
    const c=document.createElement('canvas');c.width=512;c.height=104;
    const g=c.getContext('2d');g.fillStyle='#2a5765';g.fillRect(0,0,512,104);g.fillStyle='#eef7f3';
    g.font='bold 48px Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(text,256,53,470);
    const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
    const mesh=mount(new THREE.PlaneGeometry(width,height),new THREE.MeshBasicMaterial({map,side:THREE.DoubleSide}),parent,x,y,z);
    mesh.rotation.y=rotation;return mesh;
  };
  const {minX,maxX,minZ,maxZ,height}=ICU_ROOM,cx=(minX+maxX)/2,depth=maxZ-minZ,wide=maxX-minX;
  for(const b of [ICU_ROOM,ICU_PASSAGE,ICU_STAFF_ROOM]){
    const x=(b.minX+b.maxX)/2,z=(b.minZ+b.maxZ)/2;
    box(root,x,-.09,z,b.maxX-b.minX,.18,b.maxZ-b.minZ,m.floor,'ICU continuous floor');
    cam(x,height+.12,z,b.maxX-b.minX,.24,b.maxZ-b.minZ,m.ceiling);
  }
  for(const z of [minZ,maxZ]){
    cam(cx,height/2,z,wide,height,.22,m.wall);
    box(root,cx,.27,z+(z<minZ+1?.125:-.125),wide,.54,.025,m.trim);
  }
  const mid=ICU_ENTRY_Z,opening=ICU_STAFF_DOOR_HALF;
  for(const side of [-1,1]){
    const span=depth/2-opening;
    cam(maxX,height/2,mid+side*(opening+span/2),.22,height,span,m.wall);
    box(root,maxX-.12,1.65,mid+side*opening,.19,3.3,.08,m.trim);
    cam((maxX+ICU_STAFF_ROOM.maxX)/2,height/2,mid+side*depth/2,
      ICU_STAFF_ROOM.maxX-maxX,height,.22,m.wall);
  }
  cam(maxX,3.96,mid,.22,1.28,opening*2,m.wall);
  cam(ICU_STAFF_ROOM.maxX,height/2,mid,.22,height,depth,m.wall);
  label(root,'Phòng trực bác sĩ',maxX-.13,3.6,mid,2.64,.39,-Math.PI/2);
  label(root,'LỄ TÂN ICU',ICU_RECEPTION.x-.66,.90,mid,2.18,.26,-Math.PI/2);
  const desk=ICU_RECEPTION,deskDepth=2*desk.halfZ;
  box(root,desk.x,.57,mid,.92,1.14,deskDepth,m.white,'ICU reception desk');
  box(root,desk.x-.467,.52,mid,.033,.66,deskDepth-.28,m.blue);
  box(root,desk.x-.485,.20,mid,.046,.033,deskDepth-.25,m.lit);
  box(root,desk.x,1.15,mid,1.05,.11,deskDepth+.07,m.white);
  for(const clerk of ICU_STAFF.filter(n=>n.reception)){
    const z=clerk.z;
    box(root,desk.x-.05,1.43,z,.095,.43,.68,m.dark,'ICU reception monitor');
    box(root,desk.x+.007,1.43,z,.016,.356,.594,m.navy);
    box(root,desk.x,1.23,z,.12,.14,.095,m.rubber);
    box(root,desk.x+.31,1.225,z,.20,.028,.49,m.rubber,'ICU keyboard');
    box(root,desk.x+.29,1.231,z+.34,.105,.038,.065,m.dark,'ICU mouse');
    const towerZ=z+(z<mid?-.59:.59);
    box(root,desk.x-.105,1.37,towerZ,.32,.33,.17,m.dark,'ICU reception computer');
    box(root,desk.x+.06,1.44,towerZ,.015,.02,.035,m.sign);
  }
  const chairGray=mat('#7a8892'),wood=mat('#835839',.67);
  for(const actor of ICU_STAFF){
    const {x,z}=actor.seat,seat=actor.wood?wood:chairGray;
    box(root,x,.49,z,.53,.143,.56,seat,'ICU staff chair');
    box(root,x+.245,.79,z,.104,.61,.55,seat);
    if(actor.wood){
      for(const dx of [-.185,.185])for(const dz of [-.205,.205])
        box(root,x+dx,.22,z+dz,.055,.44,.055,wood);
    }else{
      cylinder(root,x,.259,z,.063,.39,m.chrome);
      box(root,x,.104,z,.57,.045,.07,m.rubber);
      box(root,x,.104,z,.067,.045,.57,m.rubber);
      for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]])
        cylinder(root,x+dx*.248,.053,z+dz*.248,.046,.036,m.rubber).rotation.z=Math.PI/2;
    }
  }
  for(const [a,b] of [[minZ,ICU_PASSAGE.minZ],[ICU_PASSAGE.maxZ,maxZ]]){
    cam(minX,height/2,(a+b)/2,.22,height,b-a,m.wall);
  }
  for(const z of [ICU_PASSAGE.minZ,ICU_PASSAGE.maxZ]){
    const near=ICU_PASSAGE.minX+.035;
    cam((near+minX)/2,height/2,z+(z<ICU_ENTRY_Z?-.116:.116),minX-near,.0+height,.22,m.panel);
  }
  cam(minX,height-.49,ICU_ENTRY_Z,.22,.98,ICU_PASSAGE.maxZ-ICU_PASSAGE.minZ,m.panel);
  label(root,'ICU · MÔ PHỎNG',minX+.13,3.94,ICU_ENTRY_Z,2.16,.37,Math.PI/2);
  for(let x=minX+1.4;x<ICU_STAFF_ROOM.maxX;x+=2.70){
    box(root,x,height-.112,ICU_ENTRY_Z,.016,.08,depth,m.trim);
    for(const z of [minZ+2.0,ICU_ENTRY_Z,maxZ-2.0]){
      box(root,x,height-.105,z,1.02,.07,1.23,m.trim);
      box(root,x,height-.150,z,.91,.032,1.11,m.lit);
    }
  }
  const lights=[];
  for(const x of [22,33,43,50]){
    const fill=new THREE.PointLight('#eef2ef',43,12.5,2);
    fill.position.set(x,4.05,ICU_ENTRY_Z);fill.visible=false;root.add(fill);lights.push(fill);
  }
  for(const side of [-1,1]){
    box(root,43.45,.94,ICU_ENTRY_Z+side*6.72,2.52,1.88,1.32,m.white,'ICU supply cabinet');
    for(const x of [42.87,43.72,44.55]){
      box(root,x,1.0,ICU_ENTRY_Z+side*6.04,.74,1.43,.044,m.trim);
      box(root,x-.23,1.05,ICU_ENTRY_Z+side*5.99,.045,.19,.051,m.chrome);
    }
  }
  function softSurface(parent,x,y,z,w,h,d,material,name){
    const geometry=new THREE.BoxGeometry(w,h,d,14,1,23);
    const mesh=mount(geometry,material,parent,x,y,z);
    mesh.name=name;
    const base=geometry.attributes.position.array.slice();
    return {mesh,base,height:h};
  }
  const beds=new Map();
  function screen(parent,x,y,z,w,h,rotation=0){
    const mesh=mount(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:'#13252e',toneMapped:false}),parent,x,y,z);
    mesh.rotation.y=rotation;return mesh;
  }
  const tvCanvas=document.createElement('canvas');tvCanvas.width=512;tvCanvas.height=288;
  const tvTexture=new THREE.CanvasTexture(tvCanvas);tvTexture.colorSpace=THREE.SRGBColorSpace;
  for(const b of ICU_BEDS){
    const bay=new THREE.Group();root.add(bay);bay.name='ICU bay '+b.id;
    const {x,z,side}=b;
    box(bay,x,.32,z,1.23,.20,2.49,m.chrome);
    const deck=new THREE.Group();deck.name='ICU height-adjustable bed deck';bay.add(deck);
    const lowered=ICU_MATTRESS-.88;
    box(deck,x,ICU_MATTRESS-.23,z,1.64,.18,3.05,m.white);
    const mattress=softSurface(deck,x,ICU_MATTRESS-.076,z,1.50,.152,2.91,m.linen,'ICU mattress');
    const pillow=softSurface(deck,x,ICU_MATTRESS+.047,z+side*1.02,.94,.094,.59,m.linen,'ICU pillow');
    const blanket=softSurface(deck,x,ICU_MATTRESS+.015,z-side*.99,1.35,.03,.65,m.blanket,'ICU blanket');
    const rail=new THREE.Group();rail.name='ICU movable side rail';deck.add(rail);
    for(const dx of [-.77,.77]){
      const parent=dx>0?rail:deck;
      box(parent,x+dx,.98+lowered,z+side*.41,.062,.13,1.0,m.white);
      box(parent,x+dx,.91+lowered,z+side*.41,.025,.22,.64,m.blue);
      for(const dz of [-1.06,1.06]){
        box(bay,x+dx*.77,.209,z+dz,.103,.36,.12,m.chrome);
        cylinder(bay,x+dx*.77,.087,z+dz,.085,.064,m.rubber).rotation.z=Math.PI/2;
      }
    }
    for(const dz of [-1.52,1.52]){
      box(deck,x,.85+lowered,z+dz,1.57,.67,.085,m.white);
      box(deck,x,.89+lowered,z+dz*1.004,1.26,.20,.089,m.blue);
    }
    const makeStand=(p,width,bodyHeight,name)=>{
      box(bay,p.x,.104,p.z,width,.122,.53,m.chrome);
      box(bay,p.x,.62,p.z,width*.30,1.05,.19,m.chrome);
      const body=box(bay,p.x,bodyHeight,p.z,width,.59,.39,m.white,name);
      return body;
    };
    makeStand(b.monitor,.52,1.48,'ICU patient monitor housing');
    makeStand(b.pump,.49,1.28,'ICU oxygen support');
    const front=-side,screenZ=b.monitor.z+front*.201;
    const monitor=screen(bay,b.monitor.x,1.51,screenZ,.467,.399,side===1?Math.PI:0);
    for(let i=0;i<3;i++){
      sphere(bay,b.pump.x-.14+i*.14,1.28,b.pump.z+front*.20,.032,i===1?m.lit:m.trim);
    }
    const indicator=box(bay,b.monitor.x+.17,1.80,b.monitor.z,.079,.025,.12,new THREE.MeshBasicMaterial({color:'#457282'}));
    const tvGray=mat('#303940'),bezel=mat('#101319');
    const tvBack=b.tv.z-side*.053;
    box(bay,x,2.91,tvBack,1.78,1.023,.14,tvGray,'ICU television rear casing');
    box(bay,x,3.64,b.tv.z-side*.23,.19,1.82,.14,m.trim,'ICU rear television support');
    box(bay,x,2.96,b.tv.z-side*.185,.46,.25,.17,tvGray);
    const tv=screen(bay,x,2.91,b.tv.z+side*.036,1.63,1.63*9/16,side===1?0:Math.PI);
    for(const dx of [-.857,.857])box(bay,x+dx,2.91,b.tv.z+side*.022,.058,1.01,.022,bezel);
    for(const dy of [-.483,.483])box(bay,x,2.91+dy,b.tv.z+side*.022,1.72,.050,.022,bezel);
    tv.name='ICU television';tv.material.color.set('#ffffff');tv.material.map=tvTexture;
    const wallZ=side===1?maxZ:minZ,faceZ=wallZ-side*.176;
    box(bay,x,1.44,wallZ-side*.137,3.02,.295,.059,m.blue,'Wall-mounted medial supply rail');
    const socket=(sx,border,body)=>{
      cylinder(bay,sx,1.44,faceZ,.065,.048,border).rotation.x=Math.PI/2;
      cylinder(bay,sx,1.44,faceZ-side*.033,.048,.041,body).rotation.x=Math.PI/2;
      cylinder(bay,sx,1.44,faceZ-side*.058,.024,.014,m.dark).rotation.x=Math.PI/2;
    };
    const oxygenOutlet=v(x+.63,1.44,faceZ-side*.077);
    socket(x+.63,mat('#4b986b'),m.chrome);
    socket(x-.34,mat('#c2a34a'),m.white);
    label(bay,'Giường '+b.id.padStart(2,'0'),x,2.19,wallZ-side*.117,1.08,.22,side===1?Math.PI:0);
    const warning=box(bay,x,2.51,wallZ-side*.16,.36,.109,.105,new THREE.MeshBasicMaterial({color:'#644552'}),'ICU bed warning light');
    for(const [i,unit] of [b.monitor,b.pump].entries()){
      const outlet=v(x+(i===0?-.70:.72),.26,wallZ-side*.168);
      box(bay,outlet.x,outlet.y,outlet.z,.166,.095,.058,m.white,'ICU wall power outlet');
      const plug=outlet.clone().add(v(0,0,-side*.04));
      box(bay,plug.x,plug.y,plug.z,.038,.048,.035,m.dark);
      const lead=Array.from({length:7},()=>cylinder(bay,0,0,0,.008,1,m.rubber));
      connectIcuCable(lead,v(unit.x,.25,unit.z+side*.16),plug,.13);
    }
    const board=label(bay,'',x,.91+lowered,z-side*1.578,.91,.37,side===1?Math.PI:0);
    deck.add(board);board.name='ICU patient board';board.userData.icuBoard=b.id;
    const curtainGeometry=new THREE.PlaneGeometry(1,1,32,10);
    const curtainMaterial=m.fabric.clone();curtainMaterial.side=THREE.DoubleSide;
    const curtain=mount(curtainGeometry,curtainMaterial,bay,x+2.16,1.78,z+side*1.45);
    curtain.name='ICU privacy curtain';
    box(bay,x+2.16,3.55,z+side*.16,.058,.065,2.85,m.chrome);
    cylinder(bay,b.iv.x,1.11,b.iv.z,.028,2.16,m.chrome);
    box(bay,b.iv.x,2.20,b.iv.z,.42,.031,.042,m.chrome);
    box(bay,b.iv.x+.12,1.98,b.iv.z,.18,.32,.073,m.mask);
    cylinder(bay,b.iv.x,.055,b.iv.z,.134,.085,m.chrome);
    const mask=sphere(bay,0,0,0,1,m.mask);mask.scale.set(.128,.115,.063);
    const strap=Array.from({length:8},()=>cylinder(bay,0,0,0,.011,1,m.tube));
    const cuff=new THREE.Group();bay.add(cuff);
    const cuffSkin=m.navy.clone();cuffSkin.side=THREE.DoubleSide;
    mount(new THREE.CylinderGeometry(.122,.116,.147,20,1,true,.35,Math.PI*1.82),cuffSkin,cuff,0,0,0);
    const tab=box(cuff,.110,0,0,.044,.12,.084,m.blue);
    const finger=new THREE.Group();bay.add(finger);
    box(finger,0,-.026,0,.072,.022,.104,m.white);
    const clip=new THREE.Group();clip.position.z=-.041;finger.add(clip);
    box(clip,0,.020,.042,.072,.026,.10,m.blue);
    const control=box(bay,b.monitor.x+.142,1.258,screenZ+front*.016,.064,.033,.025,m.trim,'ICU monitor control');
    box(bay,b.monitor.x,1.28,b.monitor.z-.32*side,.35,.042,.31,m.trim,'ECG accessory shelf');
    const ecgRack=Array.from({length:3},(_,i)=>v(b.monitor.x-.105+i*.105,1.33,b.monitor.z-.43*side));
    const electrodes=ecgRack.map(()=>sphere(bay,0,0,0,.028,m.white));
    const bvmDock=v(b.pump.x-.10,1.48,b.pump.z);
    const gasPlug=cylinder(bay,bvmDock.x,bvmDock.y,bvmDock.z,.026,.10,m.chrome);
    const gasHose=Array.from({length:9},()=>cylinder(bay,0,0,0,.010,1,m.tube));
    const hoseParts=Array.from({length:5},()=>cylinder(bay,0,0,0,.013,1,m.tube));
    const cuffTube=Array.from({length:4},()=>cylinder(bay,0,0,0,.011,1,m.rubber));
    const fingerWire=Array.from({length:4},()=>cylinder(bay,0,0,0,.0065,1,m.navy));
    const wires=electrodes.map(()=>Array.from({length:4},()=>cylinder(bay,0,0,0,.0065,1,m.navy)));
    beds.set(b.id,{bay,m,monitor,indicator,tv,mask,cuff,finger,electrodes,hoseParts,wires,mattress,pillow,blanket,rail,deck,strap,tab,clip,control,cuffTube,fingerWire,ecgRack,warning,board,curtain,oxygenOutlet,gasPlug,gasHose,bvmDock});
  }
  const gear={};
  for(const [id,p] of Object.entries(ICU_GEAR)){
    const group=new THREE.Group();group.name='ICU '+id;root.add(group);group.position.set(p.x,0,p.z);
    if(p.bag){
      const bag=sphere(group,0,.94,0,1,m.blue);bag.scale.set(.14,.12,.26);
      const ventilationMask=sphere(group,0,.90,.26,1,m.mask);ventilationMask.scale.set(.128,.115,.06);
      const parts=Array.from({length:4},()=>cylinder(group,0,0,0,.016,1,m.tube));
      connectIcuCable(parts,v(0,.94,.17),v(0,.90,.23),.014);
      gear[id]={group,bag};
      continue;
    }
    const {width,depth:cartDepth}=p;
    box(group,0,.18,0,width,.12,cartDepth,m.chrome);
    box(group,0,.57,0,width*.92,.65,cartDepth*.95,id==='emergency'?m.blue:m.white);
    for(let i=0;i<3;i++){
      box(group,0,.35+i*.18,.24,width*.87,.14,.035,m.trim);
      box(group,0,.37+i*.18,.266,.17,.022,.036,m.chrome);
    }
    box(group,0,.91,0,width,.062,cartDepth,m.chrome);
    if(id==='defib'){
      box(group,0,1.10,.02,.53,.34,.37,m.white);
      box(group,0,1.12,.212,.41,.22,.016,m.dark);
    }else if(id==='compressor'){
      for(const x of [-.20,.20])cylinder(group,x,1.1,0,.048,.42,m.chrome);
      box(group,0,1.31,0,.5,.15,.33,m.navy);
      cylinder(group,0,1.16,0,.10,.20,m.white);
    }
    const wheels=[];
    for(const x of [-1,1])for(const z of [-1,1]){
      const wheel=cylinder(group,x*(width/2-.065),.074,z*(cartDepth/2-.065),.074,.052,m.rubber);
      wheel.rotation.z=Math.PI/2;wheels.push(wheel);
    }
    gear[id]={group,wheels};
  }
  return {root,beds,gear,m,box,cylinder,sphere,label,tvTexture,lights};
}

const axis=v(0,1,0);
export function connectIcuCable(parts,start,end,sag=.15){
  for(let i=0;i<parts.length;i++){
    const t=i/parts.length,next=(i+1)/parts.length;
    const a=start.clone().lerp(end,t),b=start.clone().lerp(end,next);
    a.y-=Math.sin(t*Math.PI)*sag;b.y-=Math.sin(next*Math.PI)*sag;
    const dir=b.clone().sub(a);
    parts[i].position.copy(a).addScaledVector(dir,.5);
    parts[i].scale.y=dir.length()+.009;
    if(dir.lengthSq()>1e-7)parts[i].quaternion.setFromUnitVectors(axis,dir.normalize());
  }
}
