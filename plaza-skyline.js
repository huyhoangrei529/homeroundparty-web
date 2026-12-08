
import * as THREE from 'three';
import {PLAZA_SKYLINE_FRONT_Z} from './shared.js?v=20261204-01';
import {CLASSIC_BUILDINGS,createClassicBuildingFactory} from './plaza-classic-buildings.js?v=20261204-01';

const buildings=[
  {name:'Glass courtyard',type:'courtyard',width:8.5,depth:6.3,floors:10,color:'#526b72',glass:'#284e62'},
  {name:'Crowned annex',type:'crown',width:5.4,depth:5.1,floors:9,color:'#829396',glass:'#374f62'},
  {name:'North spire',type:'spire',width:6.2,depth:5.9,floors:15,color:'#798e9d',glass:'#274d6a'},
  {name:'South spire',type:'spire',width:5.7,depth:5.4,floors:13,color:'#68808e',glass:'#305877',roofOffset:.23},
  {name:'Setback offices',type:'setback',width:7.8,depth:6.1,floors:10,color:'#708086',glass:'#314e5d'},
  {name:'Stone arcade',type:'arcade',width:6.1,depth:5.8,floors:9,color:'#827e72',glass:'#2c4857'},
  {name:'Corner atrium',type:'terrace',width:8.3,depth:6.9,floors:11,color:'#4d6672',glass:'#27495d'},
  {name:'Ribbed tower',type:'ribbed',width:5.5,depth:5.6,floors:12,color:'#74858c',glass:'#31566b'},
  {name:'Stepped offices',type:'steps',width:6.0,depth:5.2,floors:10,color:'#748389',glass:'#355567'}
];

export function plazaSkylineLayout(){
  // A fixed ordering keeps the upper floors staggered across the three rows.
  const gap=.38,lanes=3,seed=52887;
  const heightOrdered=[...CLASSIC_BUILDINGS,...buildings.map(building=>({...building,roofline:1.76+1.64*building.floors}))]
    .sort((a,b)=>a.roofline-b.roofline);
  const widthOf=building=>building.width+gap;
  const laneWidth=heightOrdered.reduce((sum,building)=>sum+widthOf(building),0)/lanes;
  const rows=[[]];
  let assignedWidth=0;
  for(const building of heightOrdered){
    if(rows.length<lanes&&assignedWidth+widthOf(building)/2>laneWidth*rows.length)rows.push([]);
    rows.at(-1).push(building);
    assignedWidth+=widthOf(building);
  }
  const sortKey=name=>{
    const hash=Array.from(name).reduce((sum,char)=>Math.imul(sum,31)+char.charCodeAt(0),0);
    const mixed=Math.imul(hash^seed,0x45d9f3b);
    return (Math.imul(mixed^(mixed>>>16),0x45d9f3b)>>>0);
  };
  let frontage=PLAZA_SKYLINE_FRONT_Z;
  return rows.flatMap((row,rowIndex)=>{
    const ordered=row.slice().sort((a,b)=>sortKey(a.name)-sortKey(b.name));
    for(let i=1;i<ordered.length;i++){
      const previous=ordered[i-1].type;
      if(ordered[i].type!==previous)continue;
      const different=ordered.findIndex((building,index)=>index>i&&building.type!==previous);
      if(different>=0)[ordered[i],ordered[different]]=[ordered[different],ordered[i]];
    }
    const span=ordered.reduce((sum,building)=>sum+widthOf(building),-gap);
    let edge=-span/2+[0,-1.3,1.75][rowIndex];
    const positions=ordered.map((building,i)=>{
      const x=edge+building.width/2;
      edge+=widthOf(building);
      return {...building,row:rowIndex,x,z:frontage-building.depth/2-(i%3)*.20};
    });
    frontage-=Math.max(...row.map(building=>building.depth))+1.05;
    return positions;
  });
}

export function makePlazaSkyline(){
  const skyline=new THREE.Group();skyline.name='Plaza skyline';
  const box=new THREE.BoxGeometry(1,1,1);
  const cap=new THREE.CylinderGeometry(.36,.7071,1,4).rotateY(Math.PI/4);
  const concrete=new THREE.MeshStandardMaterial({roughness:.79});
  const glazing=new THREE.MeshStandardMaterial({roughness:.34,metalness:.25,emissive:'#294b63',emissiveIntensity:.22});
  const interior=new THREE.MeshStandardMaterial({roughness:.6,emissive:'#e3a350',emissiveIntensity:.34});
  const whiteInterior=new THREE.MeshStandardMaterial({roughness:.6,emissive:'#a7c8d1',emissiveIntensity:.21});
  const matrix=new THREE.Matrix4(),tint=new THREE.Color();
  const layout=plazaSkylineLayout();
  const classicBuilding=createClassicBuildingFactory(box);

  function makeBuilding(spec,index,details){
    const group=new THREE.Group();
    const batches=new Map();
    function part(material,color,x,y,z,w,h,d,geometry=box){
      const key=material.id+':'+geometry.id;
      if(!batches.has(key))batches.set(key,{material,geometry,parts:[]});
      batches.get(key).parts.push({color,x,y,z,w,h,d});
    }
    const shell=(...args)=>part(concrete,...args);
    const {type,width:w,depth:d,floors,color,glass}=spec;
    const plinth=1.58,story=1.64;
    const windowColor=(floor,column)=>[(floor*17+column*7+index*11)%19,
      (floor*13+column*11+index*3)%21];
    shell('#384d59',0,.22,0,w,.44,d);
    part(glazing,glass,0,(plinth+.35)/2,0,w*.92,plinth-.35,d*.92);
    shell(color,0,plinth,0,w*.97,.22,d*.97);

    function section({x=0,z=0,width,depth,start=0,count,columns=5,sideColumns=3,style=type}){
      const base=plinth+start*story,top=base+count*story;
      shell(glass,x,(base+top)/2,z,width,count*story,depth);
      for(let floor=start;floor<start+count;floor++){
        const y=plinth+floor*story;
        const ribbon=style==='spire'||style==='ribbed';
        const band=style==='spire'?(floor%5===0?.16:.065):style==='terrace'?.19:.12;
        for(const face of [-1,1]){
          const front=z+face*(depth/2+.018),side=x+face*(width/2+.018);
          shell(color,x,y+band/2,front,width,band,.075);
          shell(color,side,y+band/2,z,.075,band,depth);
          if(!details&&ribbon){
            part(glazing,glass,x,y+story*.56,front,width*.92,story*.78,.045);
            part(glazing,glass,side,y+story*.56,z,.045,story*.78,depth*.92);
            continue;
          }
          const drawWindows=(lateral,cells,length)=>{
            const spacing=length/cells,winWidth=spacing*(style==='crown'?.50:ribbon?.90:.74);
            const h=story*(style==='crown'?.49:style==='arcade'&&floor<2?.77:.68);
            for(let column=0;column<cells;column++){
              const offset=(column+.5)*spacing-length/2;
              const [warm,cool]=windowColor(floor,column+(face+1)*5+(lateral?13:0));
              const pane=warm<(type==='courtyard'?4:2)?interior:cool<4?whiteInterior:glazing;
              const hue=pane===interior?'#8e735b':pane===whiteInterior?'#69838e':glass;
              const winY=y+story*.57;
              const winX=lateral?side:x+offset,winZ=lateral?z+offset:front;
              shell('#283b48',winX,winY,winZ,lateral?.066:winWidth+.083,h+.09,lateral?winWidth+.083:.066);
              part(pane,hue,winX+(lateral?face*.041:0),winY,winZ+(lateral?0:face*.041),
                lateral?.045:winWidth,h,lateral?winWidth:.045);
              if(details&&ribbon) shell(color,winX+(lateral?face*.068:0),winY,winZ+(lateral?0:face*.068),
                lateral?.028:.039,h,lateral?.039:.028);
            }
          };
          drawWindows(false,details?columns:Math.max(2,Math.ceil(columns/2)),width*.91);
          drawWindows(true,details?sideColumns:Math.max(2,Math.ceil(sideColumns/2)),depth*.88);
        }
      }
      for(const corner of [-1,1])for(const end of [-1,1]){
        shell(color,x+corner*(width/2-.07),(base+top)/2,z+end*(depth/2-.07),.18,top-base,.18);
      }
      shell(color,x,top+.09,z,width+.16,.18,depth+.16);
      return top+.18;
    }

    if(type==='courtyard'||type==='terrace'){
      const wide=w*.54,narrow=w*.32;
      const left=type==='courtyard'?-1:1;
      section({x:left*(w*.5-wide*.5-.09),z:.15,width:wide,depth:d*.92,count:floors,columns:4});
      section({x:-left*(w*.5-narrow*.5-.09),z:-d*.1,width:narrow,depth:d*.70,count:floors-2,columns:3});
      const atriumWidth=w*.14,x=-left*w*.107,z=-d*.16;
      shell('#465966',x,(plinth*2+(floors-2)*story)/2,z,atriumWidth,(floors-2)*story,d*.61);
      for(let floor=0;floor<floors-2;floor++){
        part(interior,'#a88860',x,plinth+(floor+.62)*story,z+d*.31,atriumWidth*.94,story*.56,.06);
      }
    }else if(type==='setback'||type==='steps'){
      const mainFloors=floors-3;
      section({width:w*.94,depth:d*.90,count:mainFloors,columns:5});
      section({x:type==='steps'?w*.13:-w*.09,z:-d*.09,width:w*.64,depth:d*.65,start:mainFloors,count:2,columns:4});
      section({x:type==='steps'?w*.24:-w*.19,z:-d*.15,width:w*.37,depth:d*.45,start:floors-1,count:1,columns:2});
    }else{
      const top=section({width:w*.92,depth:d*.88,count:floors,
        columns:type==='spire'?5:type==='crown'?6:4,sideColumns:type==='crown'?5:4});
      if(type==='spire'){
        const x=w*(spec.roofOffset??-.11);
        shell('#809399',x,top+.46,-d*.11,w*.35,.92,d*.33,cap);
        shell('#536e7e',x,top+1.40,-d*.11,.10,2.35,.10);
        shell('#657f90',x,top+2.39,-d*.11,.028,.69,.028);
      }else if(type==='crown'){
        shell('#435866',0,top+.48,0,w*.87,.96,d*.83,cap);
      }else if(type==='arcade'){
        shell('#918b7d',0,top+.16,0,w*.92,.32,d*.89);
        shell('#697c84',w*.20,top+.53,-d*.16,w*.25,.46,d*.27);
      }else{
        for(const side of [-1,1])for(const offset of [-.24,0,.24]){
          shell('#839ba6',w*offset,(top+plinth)/2,side*d*.453,.097,top-plinth,.1);
        }
        shell('#587686',0,top+.30,0,w*.78,.60,d*.66);
      }
    }

    for(const {material,geometry,parts} of batches.values()){
      const mesh=new THREE.InstancedMesh(geometry,material,parts.length);
      parts.forEach(({color,x,y,z,w,h,d},i)=>{
        matrix.makeScale(w,h,d).setPosition(x,y,z);
        mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint.set(color));
      });
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    return group;
  }

  layout.forEach((building,index)=>{
    const lod=new THREE.LOD();lod.name=building.name;
    lod.position.set(building.x,0,building.z);
    lod.userData.skylineRow=building.row;
    const makeDetail=detailed=>building.classic?classicBuilding(building,detailed):makeBuilding(building,index,detailed);
    lod.addLevel(makeDetail(true),0);
    lod.addLevel(makeDetail(false),58,.08);
    skyline.add(lod);
  });
  const left=Math.min(...layout.map(building=>building.x-building.width/2))-1.4;
  const right=Math.max(...layout.map(building=>building.x+building.width/2))+1.4;
  const back=Math.min(...layout.map(building=>building.z-building.depth/2))-1.4;
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(right-left,PLAZA_SKYLINE_FRONT_Z-back+2),
    new THREE.MeshStandardMaterial({color:'#243a4a',roughness:.93}));
  ground.rotation.x=-Math.PI/2;
  ground.position.set((left+right)/2,-.075,(PLAZA_SKYLINE_FRONT_Z+2+back)/2);
  skyline.add(ground);
  return skyline;
}

