import * as THREE from 'three';

export function t1WallHalo(color,width,height,strength){
  return new THREE.Mesh(new THREE.PlaneGeometry(width,height),new THREE.ShaderMaterial({
    uniforms:{tint:{value:new THREE.Color(color)},strength:{value:strength}},
    vertexShader:`
      varying vec2 point;
      void main() {
        point = uv*2.0-1.0;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }
    `,
    fragmentShader:`
      uniform vec3 tint;
      uniform float strength;
      varying vec2 point;
      void main() {
        float r = dot(point,point);
        float glow = exp(-3.8*r)*(1.0-smoothstep(0.32,1.0,r));
        gl_FragColor = vec4(tint,glow*strength);
        #include <colorspace_fragment>
      }
    `,
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending
  }));
}

function towelGeometry(){
  // Profile follows the headrest from the front, around the crown and down the back.
  const profile=[
    [1.008,.205],[1.178,.212],[1.218,.276],[1.314,.282],[1.342,.314],
    [1.347,.416],[1.330,.491],[1.238,.502],[1.119,.494],[1.026,.479]
  ];
  const uSegments=12,rows=profile.length,stride=uSegments+1;
  const position=[],uv=[],indices=[];
  for(const layer of [0,1]){
    for(let row=0;row<rows;row++)for(let col=0;col<=uSegments;col++){
      const s=col/uSegments,v=row/(rows-1),edge=(s-.5)*2;
      const [h,z]=profile[row],fold=Math.sin(s*Math.PI*5)*.010+Math.sin(s*Math.PI*13+v*2)*.003;
      position.push(edge*(.282+.012*Math.sin(v*Math.PI)),
        h+fold*.45+.011*edge**4*(v>.6?1:-1)-layer*.009,
        z+fold*(row<4?-1:1)+layer*(row<4?.009:-.009));
      uv.push(s,1-v);
    }
  }
  const layerSize=rows*stride;
  for(let row=0;row<rows-1;row++)for(let col=0;col<uSegments;col++){
    const i=row*stride+col,j=i+stride;
    indices.push(i,i+1,j,i+1,j+1,j);
    indices.push(layerSize+i,layerSize+j,layerSize+i+1,layerSize+i+1,layerSize+j,layerSize+j+1);
  }
  const rim=[];
  for(let col=0;col<=uSegments;col++)rim.push(col);
  for(let row=1;row<rows;row++)rim.push(row*stride+uSegments);
  for(let col=uSegments-1;col>=0;col--)rim.push((rows-1)*stride+col);
  for(let row=rows-2;row>=1;row--)rim.push(row*stride);
  rim.forEach((a,i)=>{
    const b=rim[(i+1)%rim.length];
    indices.push(a,b,a+layerSize,b,b+layerSize,a+layerSize);
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function makeT1Towels(seats){
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#1a101b';ctx.fillRect(0,0,256,256);
  for(let y=0;y<256;y+=3){
    ctx.fillStyle=y%9===0?'#2d1725':'#20131f';ctx.fillRect(0,y,256,1);
  }
  ctx.strokeStyle='#92394f';ctx.lineWidth=2;ctx.strokeRect(7,7,242,242);
  ctx.fillStyle='#6a203a';ctx.fillRect(10,234,236,9);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  const logo=new Image();
  logo.onload=()=>{
    const width=132,height=width*logo.naturalHeight/logo.naturalWidth;
    ctx.drawImage(logo,(256-width)/2,205-height/2,width,height);
    map.needsUpdate=true;
  };
  logo.src='/assets/event/t1-logo.svg';
  const count=seats.reduce((total,seat)=>total+(seat.userData.unitId?2:1),0);
  const towels=new THREE.InstancedMesh(towelGeometry(),
    new THREE.MeshStandardMaterial({map,roughness:.97,side:THREE.DoubleSide}),count);
  towels.name='T1 loomed backrest towels';
  const matrix=new THREE.Matrix4();
  let index=0;
  for(const seat of seats){
    const {x,y,z}=seat.position;
    const offsets=seat.userData.unitId?[-.49,.49]:[0];
    for(const offset of offsets)towels.setMatrixAt(index++,
      matrix.makeTranslation(x+offset,y+(seat.userData.unitId?.06:0),z));
  }
  towels.instanceMatrix.needsUpdate=true;
  towels.computeBoundingSphere();
  towels.receiveShadow=true;
  return towels;
}
