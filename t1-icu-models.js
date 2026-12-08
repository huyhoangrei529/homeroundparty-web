import * as THREE from 'three';
import {ICU_ROOM,ICU_BEDS,ICU_PASSAGE,ICU_ENTRY_Z,ICU_MATTRESS,ICU_CART_IDS,ICU_SUPPLIES,ICU_BAG_IDS,ICU_HANDLE_BACK,
  ICU_STAFF_ROOM,ICU_STAFF_DOOR_HALF,ICU_RECEPTION,ICU_MEETING,ICU_STAFF} from './t1-icu-layout.js';
import {ICU_MEDICATION_PROPS} from './t1-icu-simulation.js';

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
  m.ceiling.emissive.set('#b9cbd0');
  m.ceiling.emissiveIntensity=.12;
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
  const cylinders=new Map(),spheres=new Map();
  const cylinder=(parent,x,y,z,r,length,material)=>{
    const key=`${r}:${length}`;
    if(!cylinders.has(key))cylinders.set(key,new THREE.CylinderGeometry(r,r,length,10));
    return mount(cylinders.get(key),material,parent,x,y,z);
  };
  const sphere=(parent,x,y,z,r,material)=>{
    if(!spheres.has(r))spheres.set(r,new THREE.SphereGeometry(r,12,8));
    return mount(spheres.get(r),material,parent,x,y,z);
  };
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
    box(root,x,-.09,z,b.maxX-b.minX,.18,b.maxZ-b.minZ,m.floor,'ICU continuous floor').userData.walkSurface=true;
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
  label(root,'PHÒNG GIAO BAN',maxX-.13,3.6,mid,2.64,.39,-Math.PI/2);
  const desk=ICU_RECEPTION,deskDepth=2*desk.halfZ;
  box(root,desk.x-.45,.71,mid,.23,1.42,deskDepth,m.white,'ICU reception front counter');
  box(root,desk.x-.584,.50,mid,.042,.65,deskDepth-.25,m.blue);
  box(root,desk.x-.611,.20,mid,.018,.026,deskDepth-.25,m.lit);
  box(root,desk.x-.45,desk.frontY-.04,mid,.32,.08,deskDepth+.03,m.white);
  box(root,desk.x+.11,desk.workY-.036,mid,1,.072,deskDepth,m.white,'ICU reception worktop');
  for(const dz of [-1.99,0,1.99])box(root,desk.x+.08,.40,mid+dz,.93,.80,.07,m.panel);
  label(root,'QUẦY TIẾP ĐÓN · ICU',desk.x-.566,1.12,mid,2.45,.29,-Math.PI/2);
  for(const clerk of ICU_STAFF.filter(n=>n.reception)){
    const z=clerk.seat.z,y=desk.workY;
    box(root,desk.x-.05,y+.36,z,.041,.37,.62,m.dark,'ICU reception monitor');
    box(root,desk.x-.026,y+.36,z,.008,.335,.584,m.navy);
    box(root,desk.x-.092,y+.14,z,.06,.25,.055,m.rubber);
    box(root,desk.x-.07,y+.018,z,.21,.036,.29,m.rubber);
    box(root,desk.keysX,y+.015,z,.19,.03,.46,m.rubber,'ICU keyboard');
    for(const dx of [-.054,0,.054])box(root,desk.keysX+dx,y+.032,z,.038,.013,.40,m.navy);
    box(root,desk.keysX+.013,y+.022,z+.31,.12,.044,.074,m.dark,'ICU mouse');
    const towerZ=z+(z<mid?-.59:.59);
    box(root,desk.x-.105,y+.128,towerZ,.27,.256,.16,m.dark,'ICU reception computer');
    box(root,desk.x+.036,y+.177,towerZ,.008,.015,.029,m.sign);
  }
  const table=ICU_MEETING,tableMaterial=mat('#645449',.63);
  box(root,table.x,table.height-.055,mid,2*table.halfX,.11,2*table.halfZ,tableMaterial,'ICU meeting table');
  for(const end of [-1,1]){
    box(root,table.x,.42,mid+end*4.34,.84,.84,.15,m.dark);
    box(root,table.x,.052,mid+end*4.34,1.25,.104,.37,m.dark);
  }
  const screenZ=minZ+.15;
  box(root,table.x,2.52,screenZ,3.48,1.98,.09,m.dark,'ICU decorative presentation screen');
  box(root,table.x,2.52,screenZ+.053,3.34,1.85,.021,m.panel);
  const chairGray=mat('#7a8892'),wood=mat('#835839',.67);
  for(const actor of ICU_STAFF){
    const {x,z}=actor.seat,seat=actor.wood?wood:chairGray;
    const chair=new THREE.Group();chair.position.set(x,0,z);chair.rotation.y=actor.seat.rotation;root.add(chair);
    box(chair,0,.49,0,.54,.143,.55,seat,'ICU staff chair');
    box(chair,0,.79,-.244,.54,.61,.104,seat);
    if(actor.wood){
      for(const dx of [-.185,.185])for(const dz of [-.205,.205])
        box(chair,dx,.22,dz,.055,.44,.055,wood);
    }else{
      cylinder(chair,0,.259,0,.063,.39,m.chrome);
      box(chair,0,.104,0,.57,.045,.07,m.rubber);
      box(chair,0,.104,0,.067,.045,.57,m.rubber);
      for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]])
        cylinder(chair,dx*.248,.053,dz*.248,.046,.036,m.rubber).rotation.z=Math.PI/2;
    }
    if(actor.meeting){
      const side=Math.sign(x-table.x),mx=table.x+side*.47;
      box(root,mx,table.height+.015,z,.18,.03,.088,m.dark,'ICU conference microphone');
      const points=[v(mx,table.height+.024,z),v(mx,table.height+.19,z),v(mx+side*.09,table.height+.25,z)];
      const curve=new THREE.CatmullRomCurve3(points);
      mount(new THREE.TubeGeometry(curve,7,.012,5,false),m.rubber,root,0,0,0);
      sphere(root,mx+side*.09,table.height+.25,z,.024,m.dark);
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
  label(root,'KHU VỰC HỒI SỨC · ICU',minX+.13,3.94,ICU_ENTRY_Z,2.16,.37,Math.PI/2);
  for(let x=minX+1.4;x<ICU_STAFF_ROOM.maxX;x+=2.70){
    box(root,x,height-.112,ICU_ENTRY_Z,.016,.08,depth,m.trim);
    for(const z of [minZ+2.0,ICU_ENTRY_Z,maxZ-2.0]){
      box(root,x,height-.105,z,1.02,.07,1.23,m.trim);
      box(root,x,height-.150,z,.91,.032,1.11,m.lit);
    }
  }
  const lights=[];
  for(const x of [22,33,43,50]){
    const fill=new THREE.SpotLight('#eef2ef',22,12.5,Math.PI/3,.82,1.65);
    fill.position.set(x,4.2,ICU_ENTRY_Z);
    fill.target.position.set(x,.3,ICU_ENTRY_Z);
    fill.visible=false;
    root.add(fill,fill.target);
    lights.push(fill);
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
    const rails=[new THREE.Group(),new THREE.Group()];
    for(const rail of rails){rail.name='ICU movable side rail';deck.add(rail);}
    for(const dx of [-.77,.77]){
      const parent=rails[dx>0?1:0];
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
    tv.name='ICU television';tv.material.color.set('#000000');tv.material.toneMapped=false;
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
    const holder=box(deck,x-.34,.74+lowered,z-side*1.632,.23,.045,.077,m.trim,'ICU pen holder');
    const pen=cylinder(deck,holder.position.x,.774+lowered,holder.position.z,.009,.136,m.navy);
    pen.rotation.z=Math.PI/2;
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
    beds.set(b.id,{bay,m,monitor,indicator,tv,mask,cuff,finger,electrodes,hoseParts,wires,mattress,pillow,blanket,rails,deck,strap,tab,clip,control,cuffTube,fingerWire,ecgRack,warning,board,pen,curtain,oxygenOutlet,gasPlug,gasHose,bvmDock});
  }
  const {gear,supplies}=buildIcuSupplies({root,m,box,cylinder,sphere,mount,mat,label});
  return {root,beds,gear,supplies,m,box,cylinder,sphere,label,lights};
}

function buildIcuSupplies({root,m,box,cylinder,sphere,mount,mat,label}){
  const gear={},supplies={};
  const blue=mat('#216aaf',.52),glass=mat('#cee1e9',.30),amber=mat('#a37652',.44);
  const attach=(parent,x=0,y=0,z=0)=>{
    const group=new THREE.Group();group.position.set(x,y,z);parent.add(group);return group;
  };
  const bar=(parent,a,b,r,material)=>{
    const delta=b.clone().sub(a),p=a.clone().lerp(b,.5),mesh=cylinder(parent,p.x,p.y,p.z,r,delta.length(),material);
    mesh.quaternion.setFromUnitVectors(v(0,1,0),delta.normalize());
    return mesh;
  };
  const tubing=(parent,points,r,material)=>mount(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),13,r,6,false),material,parent,0,0,0);
  function stashSyringe(parent,x,z,size){
    const needle=size===5?.092:.127,length=size===5?.126:.162;
    const group=attach(parent,x,.034,z);
    cylinder(group,0,0,0,.017,length,glass).rotation.x=Math.PI/2;
    cylinder(group,0,0,-length*.63,.009,.052,m.white).rotation.x=Math.PI/2;
    box(group,0,0,-length*.83,.043,.011,.012,m.white);
    cylinder(group,0,0,length*.5+needle/2,.006,needle,m.chrome).rotation.x=Math.PI/2;
    cylinder(group,0,0,length*.55,.011,.033,blue).rotation.x=Math.PI/2;
    for(const k of [-2,-1,0,1,2])box(group,0,.016,k*.017,.015,.003,.003,m.dark);
    group.name=`ICU ${size} mL display syringe`;
    return group;
  }
  const vialLabels=new Map();
  const medicationNames=[...new Set(Object.values(ICU_MEDICATION_PROPS))];
  function medicine(parent,wide=false){
    const syringes={5:stashSyringe(parent,wide?-.46:-.17,-.02,5),10:stashSyringe(parent,wide?-.25:-.066,.014,10)};
    box(parent,wide?-.12:-.033,.015,-.015,.01,.043,.43,m.trim);
    for(const [i,name] of medicationNames.entries()){
      const x=wide?.10+.18*i:.011+.071*i;
      cylinder(parent,x,.048,-.05,.025,.080,i%2?glass:amber);
      cylinder(parent,x,.092,-.05,.019,.018,i%2?blue:m.chrome);
      cylinder(parent,x,.045,.093,.015,.073,amber);
      cylinder(parent,x,.091,.093,.009,.034,glass);
      const original=vialLabels.get(name);
      const tag=original?mount(original.geometry,original.material,parent,x,.019,.176):
        label(parent,name,x,.019,.176,.066,.026);
      tag.rotation.x=-Math.PI/2;
      tag.name=`ICU medication prop: ${name}`;
      if(!original)vialLabels.set(name,tag);
    }
    return syringes;
  }
  function airway(parent){
    const tube=attach(parent,.145,.038,-.028);
    tubing(tube,[v(-.09,0,-.11),v(-.025,0,0),v(.043,0,.088),v(.12,0,.10)],.011,glass);
    tubing(tube,[v(-.12,0,-.08),v(-.085,0,.034),v(-.009,0,.118)],.007,m.tube);
    const scope=attach(parent,.14,.047,-.06);
    cylinder(scope,0,0,-.067,.021,.10,m.chrome).rotation.x=Math.PI/2;
    tubing(scope,[v(0,0,-.113),v(.058,0,-.10),v(.092,0,-.059),v(.13,0,.018)],.012,m.chrome);
    sphere(scope,.128,0,.014,.012,m.white);
  }
  const bagGeometry=new THREE.SphereGeometry(1,20,12);
  bagGeometry.scale(.132,.103,.195);
  const positions=bagGeometry.attributes.position,pinched=positions.array.slice();
  for(let i=0;i<positions.count;i++){
    const pinch=Math.max(0,1-(positions.getZ(i)/.195)**2);
    pinched[i*3]*=1-.51*pinch;pinched[i*3+1]*=1-.37*pinch;
  }
  bagGeometry.morphAttributes.position=[new THREE.Float32BufferAttribute(pinched,3)];
  for(const id of ICU_BAG_IDS){
    const group=attach(root),bag=mount(bagGeometry,blue,group,0,.018,-.255);
    const mask=sphere(group,0,0,0,1,m.mask);mask.scale.set(.115,.092,.047);
    const valve=cylinder(group,0,.014,-.086,.037,.11,m.chrome);valve.rotation.x=Math.PI/2;
    cylinder(group,0,.018,-.419,.031,.065,m.tube).rotation.x=Math.PI/2;
    group.name='ICU Ambu bag '+id;group.visible=false;
    gear[id]={group,bag};
  }
  for(const id of ICU_CART_IDS){
    const spec=ICU_SUPPLIES[id],{width:w,depth:d}=spec,group=attach(root,spec.x,0,spec.z);
    group.rotation.y=spec.rotation;group.name='ICU emergency crash cart';
    box(group,0,.15,0,w,.075,d,m.chrome);
    box(group,0,.604,-d/2,w,.90,.04,m.white);
    for(const x of [-w/2,w/2]){
      box(group,x,.60,0,.042,.89,d,m.white);
      box(group,x,.56,d/2-.012,.034,.78,.043,m.chrome);
    }
    box(group,0,1.03,0,w+.034,.067,d+.037,m.white);
    for(const x of [-w/2,w/2])box(group,x,1.074,0,.028,.036,d,m.chrome);
    for(const x of [-.23,.23])bar(group,v(x,1.00,-.306),v(x,1.10,-ICU_HANDLE_BACK),.026,m.chrome);
    bar(group,v(-.26,1.10,-ICU_HANDLE_BACK),v(.26,1.10,-ICU_HANDLE_BACK),.030,m.rubber);
    for(const x of [-.18,.18])box(group,x,1.183,-.145,.045,.268,.07,m.chrome);
    box(group,0,1.325,-.13,.53,.043,.37,m.chrome,'ICU defibrillator shelf');
    box(group,0,1.48,-.13,.47,.27,.32,m.white,'ICU mounted defibrillator');
    const canvas=document.createElement('canvas');canvas.width=256;canvas.height=132;
    const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
    const display=mount(new THREE.PlaneGeometry(.29,.138),new THREE.MeshBasicMaterial({map,toneMapped:false}),group,-.05,1.52,.034);
    const power=box(group,.145,1.55,.04,.056,.036,.02,m.dark);
    const selector=cylinder(group,.148,1.46,.053,.032,.025,m.rubber);selector.rotation.x=Math.PI/2;
    const docks=[-.24,.24].map(x=>v(x,1.365,.102));
    const paddles=docks.map(p=>{
      const holder=attach(group,p.x,p.y,p.z);
      box(holder,0,.016,0,.12,.036,.11,m.chrome);
      box(holder,0,.054,0,.10,.042,.072,m.rubber);
      return holder;
    });
    const wheels=[];
    for(const x of [-1,1])for(const z of [-1,1]){
      const caster=attach(group,x*(w/2-.068),.075,z*(d/2-.087));
      const axle=attach(caster);cylinder(axle,0,0,0,.065,.048,m.rubber).rotation.z=Math.PI/2;
      cylinder(axle,0,0,0,.036,.052,m.chrome).rotation.z=Math.PI/2;
      wheels.push({caster,axle});
    }
    const drawers=[];
    for(const [index,y] of [.92,.747,.574,.335].entries()){
      const drawer=attach(group,0,y,0),inside=attach(drawer,0,index===3?-.08:-.048,-.04);
      const height=index===3?.273:.147;
      box(drawer,0,-.035,.316,w-.06,height,.045,blue).userData.icuSupply={id,index};
      box(drawer,0,-.027,.350,.157,.039,.045,m.chrome).userData.icuSupply={id,index};
      box(drawer,0,-height/2,0,w-.08,.027,.57,m.panel);
      box(inside,0,0,-.265,w-.095,.09,.026,m.panel);
      const syringes=index===3?null:medicine(inside);
      if(index===3)airway(inside);
      inside.visible=false;
      drawers.push({drawer,inside,syringes,slot:v(-.13,.067,.12)});
    }
    supplies[id]={group,drawers,wheels,display,power,selector,docks,paddles};
  }
  const spec=ICU_SUPPLIES.backup,group=attach(root,spec.x,0,spec.z);
  group.rotation.y=spec.rotation;group.name='ICU backup equipment cabinet';
  for(const x of [-.86,.86])box(group,x,.90,0,.064,1.8,.80,m.white);
  box(group,0,.9,-.391,1.72,1.8,.042,m.white);
  for(const y of [.12,.91,1.82])box(group,0,y,0,1.8,.075,.815,m.panel);
  const drawers=[];
  for(const [index,y] of [1.36,.54].entries()){
    const drawer=attach(group,0,y,0),inside=attach(drawer,0,-.34,-.035);
    box(drawer,0,0,.414,1.71,.77,.041,index?m.panel:m.trim).userData.icuSupply={id:'backup',index};
    box(drawer,0,0,.459,.27,.046,.048,m.chrome).userData.icuSupply={id:'backup',index};
    box(inside,0,-.025,-.045,1.66,.056,.72,m.white);
    for(const x of [-.817,.817])box(inside,x,.085,-.045,.035,.18,.72,m.panel);
    const syringes=index?null:medicine(inside,true);
    if(index)airway(inside);
    inside.visible=false;
    drawers.push({drawer,inside,syringes,slot:v(-.54,.13,.12),handle:v(0,0,.459)});
  }
  supplies.backup={group,drawers};
  return {gear,supplies};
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
