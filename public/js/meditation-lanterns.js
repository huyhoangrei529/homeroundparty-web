import * as THREE from 'three';
import {mergeGeometries} from '/vendor-addons/utils/BufferGeometryUtils.js';

function lanternPaper(){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=512;
  const g=canvas.getContext('2d'),glow=g.createRadialGradient(125,240,25,124,244,270);
  glow.addColorStop(0,'#f7d89a');glow.addColorStop(.70,'#eab86c');glow.addColorStop(1,'#ae6b32');
  g.fillStyle=glow;g.fillRect(0,0,256,512);
  g.lineWidth=5;g.strokeStyle='#7c452b';g.strokeRect(17,19,222,474);g.lineWidth=2;g.strokeRect(24,28,208,456);
  g.strokeStyle='#6e432b';g.lineWidth=8;g.beginPath();g.moveTo(26,460);
  g.bezierCurveTo(52,382,142,332,217,190);g.stroke();
  for(let i=0;i<6;i++){
    const x=52+i*28,y=400-i*32;
    g.lineWidth=3;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+12,y-37,x-7,y-64);g.stroke();
    for(let j=0;j<5;j++){
      const a=j*Math.PI*2/5;
      g.fillStyle=i%2?'#bc744f':'#994d3a';g.beginPath();g.ellipse(x-7+7*Math.cos(a),y-64+7*Math.sin(a),4,6,a,0,Math.PI*2);g.fill();
    }
  }
  g.fillStyle='#61402e';g.beginPath();g.moveTo(158,309);g.bezierCurveTo(131,294,101,269,106,237);
  g.quadraticCurveTo(101,206,126,213);g.lineTo(143,222);g.lineTo(120,227);
  g.quadraticCurveTo(154,253,156,291);g.lineTo(181,332);g.closePath();g.fill();
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;return map;
}

export function addHangingLanterns(parent,positions,grain){
  const map=lanternPaper();
  const timber=new THREE.MeshStandardMaterial({color:'#623223',map:grain,roughness:.65,emissive:'#431e11',emissiveIntensity:.16});
  const chain=new THREE.MeshStandardMaterial({color:'#765138',roughness:.50,metalness:.34});
  const silk=new THREE.MeshBasicMaterial({map,color:'#ffe0af',toneMapped:false});
  const cord=new THREE.MeshStandardMaterial({color:'#703a31',roughness:.88});
  const parts=new Map();
  function add(geo,material,matrix){
    if(matrix)geo.applyMatrix4(matrix);
    if(!geo.index)geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i));
    if(!parts.has(material))parts.set(material,[]);
    parts.get(material).push(geo);
  }
  const block=(w,h,d,x,y,z)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z);
  const hex=(r,h,y)=>new THREE.CylinderGeometry(r,r,h,6,1).rotateY(Math.PI/6).translate(0,y,0);
  for(const [radius,height,y] of [[.70,.082,-.47],[.70,.10,-.94],[.505,.075,-1.03],[.505,.075,-2.42]])add(hex(radius,height,y),timber);
  add(new THREE.CylinderGeometry(.14,.14,.053,14).translate(0,-.029,0),chain);
  for(let j=0;j<4;j++)add(new THREE.TorusGeometry(.037,.009,5,12).rotateY(j%2*Math.PI/2).translate(0,-.113-j*.084,0),chain);
  for(let side=0;side<6;side++){
    const angle=side*Math.PI/3,matrix=new THREE.Matrix4().makeRotationY(angle);
    for(const [r,y,w,h] of [[.606,-.70,.684,.414],[.436,-1.71,.491,1.34]]){
      add(block(w-.052,h-.053,.017,0,y,r-.020),silk,matrix);
      for(const sign of [-1,1]){
        add(block(.049,h,.065,sign*w/2,y,r),timber,matrix);
        add(block(w,.049,.068,0,y+sign*h/2,r),timber,matrix);
      }
    }
    for(const y of [-.70,-1.16,-2.24]){
      const w=y===-.70?.64:.454,r=y===-.70?.616:.456,cell=w/5;
      for(const dy of [-.083,.083])add(block(w,.022,.026,0,y+dy,r),timber,matrix);
      for(let k=-2;k<=2;k++){
        const x=k*cell,sign=k%2===0?1:-1;
        add(block(.023,.15,.026,x,y,r),timber,matrix);
        add(block(cell*.64,.021,.025,x+cell*.26,y+.042*sign,r),timber,matrix);
      }
      if(y===-.70)add(new THREE.TorusGeometry(.106,.012,6,20).translate(0,y,r+.026),timber,matrix);
    }
    const points=[new THREE.Vector3(.27,-.88,.61),new THREE.Vector3(.34,-.70,.65),new THREE.Vector3(.30,-.55,.66),new THREE.Vector3(.36,-.41,.65)];
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),10,.026,6),timber,matrix);
    if(side%2===0){
      add(new THREE.CylinderGeometry(.009,.009,.89,6).translate(.30,-1.37,.63),cord,matrix);
      add(new THREE.CylinderGeometry(.036,.061,.65,9).translate(.30,-2.12,.63),cord,matrix);
    }
  }
  add(new THREE.CylinderGeometry(.013,.013,.22,7).translate(0,-2.53,0),chain);
  add(new THREE.CylinderGeometry(.038,.073,.43,9).translate(0,-2.80,0),cord);
  const cluster=new THREE.Group();cluster.name='Đèn lồng gỗ lục giác';parent.add(cluster);
  const matrix=new THREE.Matrix4();
  for(const [material,geometries] of parts){
    const mesh=new THREE.InstancedMesh(mergeGeometries(geometries),material,positions.length);
    positions.forEach(({x,y,z},i)=>mesh.setMatrixAt(i,matrix.makeTranslation(x,y,z)));
    mesh.computeBoundingSphere();cluster.add(mesh);geometries.forEach(geometry=>geometry.dispose());
  }
  return cluster;
}
