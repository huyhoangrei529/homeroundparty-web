import * as THREE from 'three';
import {createBuddhaPalette,createMainBuddha,createSecondaryBuddha} from './buddha-model.js?v=20261207-04';
import {MEDITATION_FLOOR,MEDITATION_TIERS,MEDITATION_SECONDARY_ALTAR} from './meditation-layout.js?v=20261207-04';

const lathe=(points,sides=24)=>new THREE.LatheGeometry(points.map(([x,y])=>new THREE.Vector2(x,y)),sides);
const material=(color,roughness=.7,metalness=0)=>new THREE.MeshStandardMaterial({color,roughness,metalness});
const flameMaterial=color=>new THREE.MeshBasicMaterial({color,toneMapped:false});

function mesh(parent,geometry,mat,x=0,y=0,z=0){
  const part=new THREE.Mesh(geometry,mat);part.position.set(x,y,z);parent.add(part);return part;
}

function batch(parent,geo,mat,points){
  const data=new THREE.InstancedMesh(geo,mat,points.length),dummy=new THREE.Object3D();
  for(const [i,p] of points.entries()){
    dummy.position.set(p.x,p.y,p.z);dummy.scale.set(p.sx??1,p.sy??1,p.sz??1);
    dummy.rotation.set(p.rx??0,p.ry??0,p.rz??0);dummy.updateMatrix();data.setMatrixAt(i,dummy.matrix);
  }
  data.computeBoundingSphere();parent.add(data);return data;
}

function stem(parent,geo,mat,origin,end){
  const center=origin.clone().lerp(end,.5),part=mesh(parent,geo,mat,center.x,center.y,center.z);
  const direction=end.clone().sub(origin);part.scale.y=direction.length();
  part.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
}

function createVase(glaze,bronze){
  const vase=new THREE.Group();vase.name='Bình hoa sen';
  mesh(vase,lathe([[0,0],[.32,0],[.38,.10],[.39,.17],[.48,.38],[.52,.56],[.47,.76],[.34,.94],
    [.27,1.04],[.27,1.19],[.33,1.22],[.33,1.29],[.25,1.29],[.23,1.19],[.23,1.03],[0,.96]],32),glaze);
  for(const [y,r] of [[.11,.381],[.42,.497],[1.245,.324]]){
    const ring=mesh(vase,new THREE.TorusGeometry(r,.018,6,32),bronze,0,y);ring.rotation.x=Math.PI/2;
  }
  const stalk=material('#496347'),leaf=material('#799255'),petal=material('#c48094',.76),inner=material('#e6acb7',.8);
  const stalkGeo=new THREE.CylinderGeometry(.014,.019,1,6);
  const blossoms=[],leaves=[];
  for(const [i,[x,y,z]] of [[.00,2.59,0],[.39,2.03,.30],[-.41,2.18,.21],[.12,2.27,-.34],[-.27,1.73,-.32]].entries()){
    stem(vase,stalkGeo,stalk,new THREE.Vector3(0,1.03,0),new THREE.Vector3(x,y,z));
    leaves.push({x:x*.78,y:y-.47,z:z*.81,sx:.17,sy:.035,sz:.25,rz:i%2?.45:-.47,ry:i*.88});
    for(let j=0;j<7;j++){
      const a=j*Math.PI*2/7+i*.32;
      blossoms.push({x:x+Math.cos(a)*.115,y:y+.058,z:z+Math.sin(a)*.115,
        sx:.092,sy:.144,sz:.055,ry:-a,rz:-.66});
    }
    mesh(vase,new THREE.SphereGeometry(.072,9,7),inner,x,y+.115,z);
  }
  batch(vase,new THREE.SphereGeometry(1,10,8),petal,blossoms);
  batch(vase,new THREE.SphereGeometry(1,9,6),leaf,leaves);
  return vase;
}

function incense(parent,x,y,z,bronze,scale=1){
  const censer=new THREE.Group();censer.name='Lư hương chính giữa';censer.position.set(x,y,z);parent.add(censer);
  censer.scale.setScalar(scale);
  mesh(censer,lathe([[0,0],[.29,0],[.34,.06],[.32,.13],[.37,.20],[.53,.29],[.57,.43],
    [.54,.57],[.55,.63],[.60,.65],[.60,.71],[.51,.72],[.50,.64],[.47,.52],[.43,.43],[0,.42]],36),bronze);
  const ringGeo=new THREE.TorusGeometry(.154,.036,8,18);
  const ornament=material('#cf9e51',.55,.61);
  for(const side of [-1,1])mesh(censer,ringGeo,ornament,0,.57,side*.58).rotation.y=Math.PI/2;
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6,r=.555;
    mesh(censer,new THREE.SphereGeometry(.038,8,6),ornament,Math.cos(angle)*r,.55,Math.sin(angle)*r);
  }
  mesh(censer,new THREE.CylinderGeometry(.492,.46,.045,28),material('#413027'),0,.542);
  const glowing=[],wood=material('#82452d'),ember=flameMaterial('#fd8246');
  const stemGeo=new THREE.CylinderGeometry(.011,.014,1,6),tipGeo=new THREE.SphereGeometry(.017,7,5);
  for(const [dx,dz,h] of [[0,0,.92],[.09,.10,.71],[-.12,.11,.78],[.10,-.12,.84],[-.13,-.10,.67]]){
    const top=new THREE.Vector3(dx*1.38,.555+h,dz*1.30);
    stem(censer,stemGeo,wood,new THREE.Vector3(dx,.553,dz),top);
    mesh(censer,tipGeo,ember,top.x,top.y,top.z);glowing.push({x:x+top.x*scale,y:y+top.y*scale,z:z+top.z*scale});
  }
  return glowing;
}

function smokeEffect(parent,tips){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=48;
  const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(23,26,2,24,24,23);
  gradient.addColorStop(0,'rgba(229,215,198,.62)');gradient.addColorStop(.55,'rgba(212,207,197,.22)');
  gradient.addColorStop(1,'rgba(212,206,195,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,48,48);
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  const puffs=tips.flatMap(({points,count,scale=1})=>Array.from({length:count},(_,i)=>{
    const smoke=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false}));
    const tip=points[i%points.length];smoke.position.set(tip.x,tip.y,tip.z);parent.add(smoke);
    return {smoke,tip,scale,offset:i*.617};
  }));
  return seconds=>{
    for(const {smoke,tip,scale,offset} of puffs){
      const t=((seconds+offset)/4.9)%1;
      smoke.position.set(tip.x+.17*Math.sin(t*5+offset)*t,tip.y+t*1.42,tip.z+.28*Math.sin(t*4+offset)*t);
      smoke.scale.set((.13+.45*t)*scale,(.16+.55*t)*scale,1);smoke.material.opacity=.35*Math.sin(Math.PI*t)*(1-t*.62);
    }
  };
}

function addSecondaryAltars(parent,box,centerZ,wood,vermilion,trim,bronze,vase,palette,candle){
  const {offset,tiers}=MEDITATION_SECONDARY_ALTAR;
  return [1,-1].map(side=>{
    // Facing the altar along -X puts +Z to the viewer's left.
    const z=centerZ+side*offset,lotus=side===1;
    const group=new THREE.Group();
    group.name=lotus?'Bàn thờ phụ trái':'Bàn thờ phụ phải';parent.add(group);
    let bottom=MEDITATION_FLOOR;
    for(const [i,tier] of tiers.entries()){
      const top=MEDITATION_FLOOR+tier.top,front=tier.x+tier.depth/2;
      const block=box(tier.x,(bottom+top)/2,z,tier.depth,top-bottom,tier.width,i===0?wood:vermilion,true);
      block.name=i===0?'Hạ cấp bàn thờ phụ':'Thượng cấp bàn thờ phụ';
      group.add(block);
      group.add(box(front+.009,top-.071,z,.031,.053,tier.width-.08,trim));
      group.add(box(front+.007,bottom+.072,z,.024,.030,tier.width-.10,trim));
      bottom=top;
    }
    const lowerY=MEDITATION_FLOOR+tiers[0].top,displayX=-51.92;
    const tips=incense(group,displayX,lowerY,z,bronze,.52);
    for(const side of [-1,1]){
      candle(displayX,lowerY,z+side*.94,.093,.20,false,group);
      const flowers=vase.clone(true);
      flowers.name='Chậu sen nhỏ';flowers.scale.setScalar(.43);
      flowers.position.set(displayX,lowerY,z+side*1.91);flowers.rotation.y=side*.18;group.add(flowers);
    }
    const statue=createSecondaryBuddha(lotus?'lotus':'staff',palette);
    statue.position.set(tiers[1].x,bottom,z);statue.rotation.y=Math.PI/2;statue.scale.setScalar(lotus?1.04:.99);
    group.add(statue);
    return {points:tips,count:3,scale:.58};
  });
}

export function addMeditationAltar(parent,box,centerZ,rear,wood,vermilion,trim){
  const group=new THREE.Group();group.name='Bàn thờ Phật ba cấp';parent.add(group);
  const bronze=material('#8b5a2b',.53,.56),glaze=material('#32655d',.44,.10);
  let bottom=MEDITATION_FLOOR;
  for(const [i,tier] of MEDITATION_TIERS.entries()){
    const top=MEDITATION_FLOOR+tier.top,thickness=top-bottom;
    const face=box(tier.x,bottom+thickness/2,centerZ,tier.depth,thickness,tier.width,i===1?vermilion:wood,true);
    face.name=['Hạ cấp','Trung cấp','Thượng cấp'][i];
    box(tier.x+tier.depth/2+.014,top-.069,centerZ,.04,.065,tier.width-.10,trim);
    box(tier.x+tier.depth/2+.011,bottom+.065,centerZ,.028,.033,tier.width-.14,trim);
    bottom=top;
  }
  const [low,middle,upper]=MEDITATION_TIERS;
  const lowY=MEDITATION_FLOOR+low.top,midY=MEDITATION_FLOOR+middle.top,upperY=MEDITATION_FLOOR+upper.top;
  const palette=createBuddhaPalette(),main=createMainBuddha(false,palette),small=createMainBuddha(true,palette);
  main.position.set(upper.x,upperY-.0148,centerZ);main.rotation.y=Math.PI/2;main.scale.setScalar(1.48);group.add(main);
  const silhouette=box(upper.x,upperY+2.70,centerZ,2.94,5.42,3.57,new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}),true);
  silhouette.name='Va chạm đơn giản của tượng';silhouette.visible=false;
  const nimbus=mesh(group,new THREE.TorusGeometry(2.42,.030,8,88),trim,rear+.59,upperY+3.00,centerZ);
  nimbus.rotation.y=Math.PI/2;
  const vase=createVase(glaze,bronze);
  for(const side of [-1,1]){
    const model=side===-1?small:small.clone(true);
    model.name='Tượng Phật nhỏ';model.position.set(-50.70,midY-.0064,centerZ+3.21*side);
    model.rotation.y=Math.PI/2;model.scale.setScalar(.64);group.add(model);
    const flowers=side===-1?vase:vase.clone(true);
    flowers.position.set(-50.73,midY,centerZ+7.10*side);flowers.rotation.y=side*.22;group.add(flowers);
  }

  const flames=[],wax=material('#d9ba81',.77),redWax=material('#a7232b',.72),wick=material('#3d2619');
  const holder=lathe([[0,0],[1,0],[1,.20],[.72,.27],[.61,.48],[.81,.61],[.78,.71],[0,.71]],20);
  const wickGeo=new THREE.CylinderGeometry(.013,.012,1,6);
  const smallWax=new THREE.CylinderGeometry(.093*.96,.093,.20,20);
  const candle=(x,y,z,r,h,big,parent=group)=>{
    const base=mesh(parent,holder,bronze,x,y,z);base.scale.set(r*1.65,big?.36:.092,r*1.65);
    base.name=big?'Chân nến lớn':'Chân nến nhỏ';
    const bottom=y+.71*base.scale.y;
    mesh(parent,big?new THREE.CylinderGeometry(r*.96,r,h,20):smallWax,big?redWax:wax,x,bottom+h/2,z);
    mesh(parent,wickGeo,wick,x,bottom+h+.022,z).scale.y=.05;
    flames.push({x,y:bottom+h+.047,z,size:big?1.38:.72});
  };
  for(const side of [-1,1]){
    candle(-50.69,midY,centerZ+side*5.41,.177,.99,true);
    for(let i=0;i<7;i++){
      candle(-49.39,lowY,centerZ+side*(1.16+i*1.18),.093,.20,false);
    }
  }
  const wickTips=incense(group,-49.48,lowY,centerZ,bronze);
  const secondary=addSecondaryAltars(parent,box,centerZ,wood,vermilion,trim,bronze,vase,palette,candle);
  const fire=lathe([[0,0],[.032,.027],[.04,.065],[.026,.117],[.010,.155],[0,.185]],10);
  const outer=batch(group,fire,flameMaterial('#ffab40'),flames),inner=batch(group,fire,flameMaterial('#ffe8a1'),flames);
  outer.name='Ngọn nến';inner.name='Lõi sáng ngọn nến';
  const smoke=smokeEffect(group,[{points:wickTips,count:8},...secondary]),dummy=new THREE.Object3D();
  const light=new THREE.PointLight('#ffbd70',12,8,2);light.position.set(-49.20,lowY+1.53,centerZ);group.add(light);
  let updated=-Infinity;
  return (now,camera)=>{
    const near=Math.hypot(camera.x+51,camera.z-centerZ)<35;
    if(now-updated<(near?42:170))return;
    updated=now;const seconds=now/1000;
    flames.forEach(({x,y,z,size},i)=>{
      const t=seconds*5+i*1.83,sway=Math.sin(t)*.063;
      dummy.position.set(x,y,z);dummy.rotation.z=sway;
      dummy.scale.set(size*(1+.05*Math.sin(t)),size*(1+.068*Math.cos(t*.93)),size);dummy.updateMatrix();outer.setMatrixAt(i,dummy.matrix);
      dummy.position.y=y+.008;dummy.scale.multiplyScalar(.64);dummy.updateMatrix();inner.setMatrixAt(i,dummy.matrix);
    });
    outer.instanceMatrix.needsUpdate=inner.instanceMatrix.needsUpdate=true;
    smoke(seconds);
  };
}
