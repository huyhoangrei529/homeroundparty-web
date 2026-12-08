import * as THREE from 'three';

function roundedFloorGeometry(){
  const shape=new THREE.Shape(),edge=.5,r=.26;
  shape.moveTo(-edge+r,-edge);
  shape.lineTo(edge-r,-edge);shape.quadraticCurveTo(edge,-edge,edge,-edge+r);
  shape.lineTo(edge,edge-r);shape.quadraticCurveTo(edge,edge,edge-r,edge);
  shape.lineTo(-edge+r,edge);shape.quadraticCurveTo(-edge,edge,-edge,edge-r);
  shape.lineTo(-edge,-edge+r);shape.quadraticCurveTo(-edge,-edge,-edge+r,-edge);
  return new THREE.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false,curveSegments:4})
    .translate(0,0,-.5).rotateX(-Math.PI/2);
}

// Keep the dimensions of all eighteen models from the original district.
export const CLASSIC_BUILDINGS=[
  ['bands',9,6.4,9],['terraces',8,6.8,8],['balconies',6.6,5.7,7],
  ['ribbon',7.6,6.6,8],['bands',8.3,6.7,8],['terraces',9,7,10],
  ['terraces',8.8,7.2,11],['ribbon',7.8,7.1,10],['bands',9,7,9],
  ['terraces',8,7.1,8],['ribbon',8.4,7.4,10],['bands',9,7.2,10],
  ...[0,1].flatMap(()=>[['ribbon',7.3,6.4,9],['bands',9,7,8],['balconies',7.7,6.4,7]])
].map(([type,width,depth,floors],i)=>({
  name:'Classic '+type+' '+(i+1),type,width,depth,floors,classic:true,
  roofline:type==='balconies'?1.59+floors*1.72:2.8+floors*2.06
}));

export function createClassicBuildingFactory(box){
  const rounded=roundedFloorGeometry(),
    drum=new THREE.CylinderGeometry(.5,.5,1,20);
  const stone=new THREE.MeshStandardMaterial({roughness:.79});
  const glass=new THREE.MeshStandardMaterial({roughness:.34,metalness:.25,emissive:'#31546a',emissiveIntensity:.09});
  const lit=new THREE.MeshStandardMaterial({roughness:.52,emissive:'#b49969',emissiveIntensity:.17});
  const matrix=new THREE.Matrix4(),color=new THREE.Color();

  function model(style,width,depth,floors,detailed){
    const root=new THREE.Group(),batches=new Map();
    const add=(geometry,material,tint,x,y,z,w,h,d)=>{
      const key=geometry.id+':'+material.id;
      if(!batches.has(key))batches.set(key,{geometry,material,parts:[]});
      batches.get(key).parts.push({tint,x,y,z,w,h,d});
    };
    const tier=style==='terraces',banded=style==='bands',cylinder=style==='ribbon',apartments=style==='balconies';
    const profile=cylinder?drum:banded?rounded:box;
    const siding=apartments?'#c8a477':cylinder?'#788e9a':'#a8c0c6';
    const glazing=tier?'#326971':cylinder?'#233f52':'#426477';
    const frame=apartments?'#cec6af':'#b5cbd0';
    const story=apartments?1.72:2.06,base=apartments?.55:1.75,roof=base+floors*story;
    const facadeWidth=width*(tier?.77:cylinder?.88:.94),facadeDepth=depth*.88;

    add(box,stone,'#536472',0,.16,0,width,.32,depth);
    add(profile,apartments?stone:glass,apartments?siding:glazing,0,base/2,0,width*.96,base,depth*.96);
    for(let level=0;level<floors;level++){
      const y=base+level*story;
      const terrace=level>=floors-2&&tier;
      const w=facadeWidth*(terrace?.82:1),d=facadeDepth*(terrace?.73:1),offsetZ=terrace?-depth*.1:0;
      if(banded||cylinder){
        add(profile,glass,glazing,0,y+story/2,0,w,story,d);
        const ribbonHeight=cylinder?(level%3===1?.49:.12):.34;
        add(profile,stone,frame,0,y+(cylinder?story*.28:.17),0,w+.32,ribbonHeight,d+.31);
        if(detailed)for(let pane=0;pane<(cylinder?12:10);pane++){
          const angle=pane*2*Math.PI/(cylinder?12:10);
          const mx=cylinder?Math.sin(angle)*w/2:Math.max(-.35,Math.min(.35,Math.sin(angle)*.46))*w;
          const mz=cylinder?Math.cos(angle)*d/2:Math.sign(Math.cos(angle))*d/2;
          add(box,stone,'#527182',mx,y+story/2,mz,.049,story,.058);
        }
        if(detailed&&level%3===0){
          add(box,lit,'#846f61',w*.21,y+story*.65,d*.455,.4,.56,.06);
        }
      }else{
        add(box,stone,siding,0,y+story/2,offsetZ,w,story,d);
        add(box,stone,frame,0,y+.085,offsetZ,w+.22,.17,d+.22);
        const columns=detailed?(apartments?3:5):3;
        for(const side of [-1,1])for(let pane=0;pane<columns;pane++){
          const x=((pane+.5)/columns-.5)*w*.88;
          const windowWidth=w/columns*(apartments?.57:.79),windowY=y+story*.57;
          const z=offsetZ+side*(d/2+.018),windowHeight=story*(apartments?.58:.53);
          add(box,stone,frame,x,windowY,z,windowWidth+.12,windowHeight+.12,.053);
          add(box,level%3===pane%5?lit:glass,glazing,x,windowY,z+side*.037,windowWidth,windowHeight,.035);
          if(detailed)add(box,stone,frame,x,windowY,z+side*.061,.041,windowHeight,.029);
          if(apartments&&level>0&&pane>0){
            add(box,stone,frame,x,y+.16,z+side*.25,windowWidth+.36,.18,.59);
            add(box,stone,'#9ea9a8',x,y+.34,z+side*.54,windowWidth+.30,.22,.065);
          }
        }
        for(const side of [-1,1]){
          add(box,glass,glazing,side*(w/2+.016),y+story*.58,offsetZ,.05,story*.47,d*.78);
          if(detailed)add(box,stone,frame,side*(w/2+.048),y+story*.58,offsetZ,.025,story*.47,.06);
        }
      }
    }
    if(tier||banded){
      const shaftWidth=width*(tier?.19:.21),shaftX=-width*.34;
      const shaftHeight=roof+(tier?.58:1.06);
      add(box,stone,frame,shaftX,shaftHeight/2,-depth*.14,shaftWidth,shaftHeight,depth*.63);
      add(box,glass,glazing,shaftX,shaftHeight/2,depth*.178,shaftWidth*.43,shaftHeight*.88,.08);
    }
    const capWidth=facadeWidth*(tier?.86:1),capDepth=facadeDepth*(tier?.76:1),capZ=tier?-depth*.1:0;
    add(profile,stone,frame,0,roof+.11,capZ,capWidth+.25,.22,capDepth+.25);
    if(apartments||tier){
      add(box,stone,siding,width*.18,roof+.55,capZ-depth*.19,width*.33,.84,depth*.32);
      add(box,stone,frame,width*.18,roof+.98,capZ-depth*.19,width*.36,.12,depth*.35);
    }else if(cylinder){
      add(drum,glass,glazing,0,roof+.68,0,width*.77,.92,depth*.76);
      add(drum,stone,frame,0,roof+1.17,0,width*.82,.15,depth*.81);
    }
    for(const {geometry,material,parts} of batches.values()){
      const mesh=new THREE.InstancedMesh(geometry,material,parts.length);
      parts.forEach(({tint,x,y,z,w,h,d},i)=>{
        matrix.makeScale(w,h,d).setPosition(x,y,z);
        mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.set(tint));
      });
      mesh.computeBoundingSphere();
      root.add(mesh);
    }
    return root;
  }

  return ({type,width,depth,floors},detailed)=>model(type,width,depth,floors,detailed);
}
