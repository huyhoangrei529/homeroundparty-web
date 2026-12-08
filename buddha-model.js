import * as THREE from 'three';
import {mergeGeometries} from '/vendor-addons/utils/BufferGeometryUtils.js';

const TAU=Math.PI*2;
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const bell=(distance,radius)=>Math.exp(-((distance/radius)**2));
const ease=THREE.MathUtils.smoothstep;
const mix=THREE.MathUtils.lerp;

function goldReflectionMap(){
  const width=128,height=64,pixels=new Uint8Array(width*height*4);
  const window=v(.76,.60,-.37).normalize(),fill=v(.45,.47,.76).normalize();
  for(let row=0;row<height;row++){
    const elevation=(row+.5)/height*Math.PI-Math.PI/2;
    const y=Math.sin(elevation),radius=Math.cos(elevation);
    for(let column=0;column<width;column++){
      const azimuth=(column+.5)/width*TAU-Math.PI;
      const x=radius*Math.cos(azimuth),z=radius*Math.sin(azimuth);
      const key=Math.max(0,x*window.x+y*window.y+z*window.z)**5;
      const bounce=Math.max(0,x*fill.x+y*fill.y+z*fill.z)**3;
      const level=Math.min(1,.115+.19*ease(y,-.15,.95)+.55*key+.20*bounce);
      const offset=(row*width+column)*4;
      pixels.set([255*level,248*level,233*level,255],offset);
    }
  }
  const texture=new THREE.DataTexture(pixels,width,height);
  texture.name='Phản xạ ánh sáng mềm cho tượng đồng';
  texture.mapping=THREE.EquirectangularReflectionMapping;
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.needsUpdate=true;
  return texture;
}

function castGold(envMap,color,roughness,metalness){
  return new THREE.MeshStandardMaterial({color,roughness,metalness,envMap,
    envMapIntensity:.91,emissive:color,emissiveIntensity:.045});
}

export function createBuddhaPalette(){
  const reflection=goldReflectionMap();
  return {reflection,gold:castGold(reflection,'#d5a451',.46,.66),fabric:castGold(reflection,'#c79647',.52,.70),
    hair:castGold(reflection,'#bb883e',.51,.67),trim:castGold(reflection,'#e5b85e',.37,.72)};
}

// A closed surface with a smoothed longitudinal seam. The winding assumes
// azimuth increasing from the front through the right in an ascending section.
function sections(rings,sides,point,{cap=true,reverse=false}={}){
  const vertices=[],uv=[],indices=[];
  for(let row=0;row<=rings;row++)for(let side=0;side<=sides;side++){
    vertices.push(...point(row/rings,side/sides*TAU));uv.push(side/sides,row/rings);
    if(row<rings&&side<sides){
      const a=row*(sides+1)+side,b=a+sides+1;
      indices.push(a,a+1,b,b,a+1,b+1);
    }
  }
  if(cap)for(const row of [0,rings]){
    const first=row*(sides+1),center=v(0,0,0);
    for(let i=0;i<sides;i++)center.add(v(...vertices.slice((first+i)*3,(first+i)*3+3)));
    center.divideScalar(sides);
    const centerIndex=vertices.length/3;
    vertices.push(...center);uv.push(.5,row/rings);
    for(let side=0;side<sides;side++){
      const a=first+side;
      if(row===0)indices.push(centerIndex,a+1,a);
      else indices.push(centerIndex,a,a+1);
    }
  }
  if(reverse)for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const normals=geometry.attributes.normal;
  for(let row=0;row<=rings;row++){
    const a=row*(sides+1),b=a+sides;
    const n=v(normals.getX(a)+normals.getX(b),normals.getY(a)+normals.getY(b),normals.getZ(a)+normals.getZ(b)).normalize();
    normals.setXYZ(a,n.x,n.y,n.z);normals.setXYZ(b,n.x,n.y,n.z);
  }
  return geometry;
}

function profile(rows,y){
  let i=1;
  while(i<rows.length-1&&y>rows[i][0])i++;
  const a=rows[i-1],b=rows[i],before=rows[i-2]||a,after=rows[i+1]||b,width=b[0]-a[0];
  const t=THREE.MathUtils.clamp((y-a[0])/width,0,1),tt=t*t,ttt=tt*t;
  const values=[];
  for(let j=1;j<a.length;j++){
    const slope=(p,q,r)=>(q[j]-p[j])*(r[j]-q[j])<=0?0:(r[j]-p[j])/(r[0]-p[0]);
    const v0=before===a?(b[j]-a[j])/width:slope(before,a,b);
    const v1=after===b?(b[j]-a[j])/width:slope(a,b,after);
    values.push((2*ttt-3*tt+1)*a[j]+(ttt-2*tt+t)*width*v0+(-2*ttt+3*tt)*b[j]+(ttt-tt)*width*v1);
  }
  return values;
}

function sweep(knots,rings,sides,radius){
  const curve=new THREE.CatmullRomCurve3(knots.map(p=>v(...p)));
  const frames=curve.computeFrenetFrames(rings,false);
  const centers=Array.from({length:rings+1},(_,i)=>curve.getPointAt(i/rings));
  return sections(rings,sides,(t,angle)=>{
    const index=Math.round(t*rings),[w,d]=radius(t,angle);
    return centers[index].clone().addScaledVector(frames.normals[index],w*Math.cos(angle))
      .addScaledVector(frames.binormals[index],d*Math.sin(angle));
  });
}

const faceProfile=[
  [2.806,.006,.013,.059],[2.829,.086,.087,.060],[2.861,.154,.148,.055],
  [2.913,.185,.191,.040],[2.984,.218,.215,.023],[3.070,.245,.224,.006],
  [3.158,.252,.221,-.009],[3.247,.259,.224,-.017],[3.324,.256,.214,-.025],
  [3.382,.206,.174,-.023],[3.422,.134,.122,-.021],[3.451,.012,.015,-.018]
];

function faceRelief(x,y){
  const side=Math.abs(x),eye=(side-.044)/.153;
  const eyeWidth=ease(eye,0,.18)*(1-ease(eye,.76,1));
  const lid=3.161-.021*Math.sin(Math.PI*THREE.MathUtils.clamp(eye,0,1))+.012*eye;
  const brow=3.194+.026*bell(side-.116,.063)-.025*ease(side,.157,.211);
  const lips=2.945+.004*bell(x,.041)+.008*ease(side,.039,.079);
  const mouthWidth=1-ease(side,.046,.078);
  const cheeks=.025*bell(side-.139,.072)*bell(y-3.077,.080);
  const lids=eyeWidth*(.016*bell(y-lid-.017,.024)-.014*bell(y-lid,.0065)
    +.008*bell(y-lid+.013,.022)-.007*bell(y-lid-.047,.020));
  const nose=bell(x,.043)*(.039*bell(y-3.124,.084)+.060*bell(y-3.047,.041))
    +.023*bell(side-.038,.024)*bell(y-3.027,.025)-.014*bell(side-.031,.012)*bell(y-3.010,.009)
    +.014*bell(x,.018)*bell(y-3.012,.019)-.006*bell(x,.028)*bell(y-2.991,.013);
  const mouth=mouthWidth*(.010*bell(y-lips-.012,.013)-.012*bell(y-lips,.0055)
    +.013*bell(y-lips+.012,.013)-.006*bell(y-lips+.035,.018));
  return cheeks+lids+nose+mouth+.017*bell(side-.105,.073)*bell(y-brow,.017)
    +.021*bell(x,.098)*bell(y-2.875,.033);
}
function headPoint(y,a,[w,d,cz]){
  const c=Math.cos(a),x=w*Math.sin(a);
  const frontShape=c>0?Math.pow(c,.73):c;
  return v(x,y,cz+d*frontShape+faceRelief(x,y)*ease(c,.18,.68));
}

function headGeometry(rings,sides,scaleX=1,scaleZ=1){
  const yAt=t=>mix(faceProfile[0][0],faceProfile.at(-1)[0],t);
  const rows=Array.from({length:rings+1},(_,i)=>profile(faceProfile,yAt(i/rings)));
  return sections(rings,sides,(t,a)=>{
    const point=headPoint(yAt(t),a,rows[Math.round(t*rings)]);
    point.x*=scaleX;point.z*=scaleZ;
    return point;
  });
}

const robeProfile=[
  [1.465,.32,.31,.033],[1.505,.56,.36,.024],[1.635,.63,.393,.018],
  [1.805,.527,.368,.014],[1.995,.459,.354,.014],[2.180,.447,.316,.012],
  [2.382,.453,.287,.008],[2.555,.484,.268,-.017],[2.678,.460,.247,-.030],
  [2.759,.376,.203,-.030],[2.804,.260,.176,-.025],[2.852,.159,.151,-.020]
];
const robeOpening=[
  [1.852,.107],[2.014,.168],[2.154,.222],[2.338,.250],[2.564,.249],[2.700,.230],[2.820,.196]
];
function robePoint(y,a){
  const [w,d,cz]=profile(robeProfile,y),sin=Math.sin(a),cos=Math.cos(a),x=w*sin;
  const p=Math.abs(x),edge=profile(robeOpening,y)[0]+.007*Math.sin(9*y+3.6*x);
  const trim=.060*bell(p-edge,.026)-.027*bell(p-edge+.024,.016);
  const cloth=.030*bell(p-edge-.053,.028)+.020*bell(p-edge-.112,.036)
    +.012*Math.sin(56*y+9*x)*bell(y-1.905,.176)*ease(p,.09,.24);
  const front=ease(cos,.09,.51)*(trim+cloth)*ease(y,1.58,1.88)*(1-ease(y,2.77,2.852));
  const spread=x+.057+.16*(y-2.18),sag=.53*(spread/.57)**2;
  const drapeBand=y-sag-.34*x;
  const folds=30*drapeBand+4.1*(y-2.21)**2;
  const back=ease(-cos,.08,.76)*(.025*Math.cos(folds)+.021*Math.max(0,Math.cos(folds+.82))**3)
    *ease(y,1.58,1.75)*(1-ease(y,2.59,2.82));
  const shoulderFold=.023*bell(Math.abs(sin)-.96,.19)*Math.sin(29*a+3.9*y+.59*Math.cos(11*y));
  return v(x+sin*shoulderFold,y,cz+d*cos+cos*(front+back+shoulderFold));
}

function leafPetal({base,length,width,reach,lip,flare=1,descending=false}){
  return sections(20,18,(t,angle)=>{
    const bulge=Math.max(.003,Math.sin(Math.PI*t))**.63;
    const u=Math.sin(angle),face=Math.cos(angle),edge=Math.abs(u);
    const x=u*width*bulge*(.72+.29*t);
    const rise=.84*Math.sin(t*Math.PI*.62)+.16*t;
    const r=base+reach*rise**flare+lip*ease(t,.70,1);
    const lobes=bell(u-.53,.29)+bell(u+.53,.29);
    const rounded=length*(t+(.05*edge*edge+.15*lobes)*bell(t-.83,.20)*(1-t)*4.8);
    const cusp=.074*bell(t-.94,.17)*bell(edge,.33);
    const y=(descending?-1:1)*(rounded-cusp);
    const rim=.024*bell(edge-.84,.14)*Math.sin(Math.PI*t);
    return v(x,y,r+bulge*(face*(.072+.033*Math.sin(Math.PI*t))-.036*edge*edge)+rim);
  },{reverse:descending});
}

function addPetals(parent,mat,options){
  const {count,y,offset,...shape}=options;
  const geo=leafPetal(shape),mesh=new THREE.InstancedMesh(geo,mat,count),pivot=new THREE.Object3D();
  for(let n=0;n<count;n++){
    pivot.rotation.y=(n+offset)/count*TAU;pivot.position.y=y;
    pivot.updateMatrix();mesh.setMatrixAt(n,pivot.matrix);
  }
  mesh.name=options.descending?'Cánh sen úp quanh chân đế':'Cánh sen ngửa quanh đài';
  parent.add(mesh);
}

function lotusPedestal(envMap){
  const group=new THREE.Group();group.name='Đài sen tròn ba tầng';group.scale.z=.815;
  const base=castGold(envMap,'#a97830',.56,.68),top=castGold(envMap,'#c99843',.46,.72);
  const rolls=[
    [0,.01],[1.076,.01],[1.143,.033],[1.149,.078],[1.115,.102],[1.098,.126],
    [.983,.218],[.815,.337],[.768,.396],[.854,.439],[.865,.479],[.838,.515],
    [.809,.551],[.830,.592],[.871,.662],[.984,.779],[1.013,.921],[.992,1.052],
    [.981,1.154],[.983,1.251],[1.020,1.333],[1.006,1.392],[.966,1.433],[0,1.433]
  ];
  const body=new THREE.Mesh(new THREE.LatheGeometry(rolls.map(([x,y])=>new THREE.Vector2(x,y)),64),base);
  body.name='Thân đài và các vành đỡ';group.add(body);
  addPetals(group,top,{count:16,offset:0,y:.407,base:.748,length:.341,width:.265,reach:.388,lip:.023,descending:true});
  addPetals(group,top,{count:12,offset:.50,y:.518,base:.801,length:.552,width:.308,reach:.295,lip:-.012,flare:2.1});
  addPetals(group,top,{count:12,offset:0,y:.854,base:.926,length:.539,width:.311,reach:.153,lip:.022});
  return group;
}

function addHair(parent,mat,compact){
  const minimum=a=>3.091+.213*Math.cos(a)-.015*Math.cos(a*2);
  const crown=[[2.85,.185,.183,-.031],[2.94,.232,.214,-.034],[3.08,.270,.237,-.038],
    [3.241,.285,.245,-.041],[3.323,.293,.239,-.032],[3.385,.276,.218,-.034],
    [3.445,.220,.177,-.040],[3.503,.164,.147,-.045],[3.570,.150,.131,-.042],
    [3.624,.106,.095,-.039],[3.655,.058,.055,-.038],[3.674,.003,.003,-.037]];
  const surface=(y,a)=>{
    const [x,z,cz]=profile(crown,y);
    return v(x*Math.sin(a),y,cz+z*Math.cos(a));
  };
  const cap=new THREE.Mesh(sections(40,64,(t,a)=>surface(mix(minimum(a),3.674,t),a)),mat);
  cap.name='Khối tóc ôm gáy và nhục kế';parent.add(cap);
  const curls=[];
  for(let row=0;row<23;row++){
    const y=2.876+row*.0355,[r]=profile(crown,y);
    const count=Math.max(7,Math.round(TAU*r/.036));
    for(let i=0;i<count;i++){
      const angle=(i+(row%2)*.5)/count*TAU;
      if(y<minimum(angle)+.006)continue;
      const stagger=.004*Math.sin((i+row*3)*2.13);
      curls.push([surface(y+stagger,angle),angle,row]);
    }
  }
  const curl=sections(7,12,(t,a)=>{
    const theta=t*Math.PI-Math.PI/2,r=.024*Math.cos(theta);
    const ridge=.0038*Math.cos(2*a-8*t)*Math.sin(Math.PI*t);
    return v((r+ridge)*Math.sin(a),.020*Math.sin(theta),(r+ridge)*Math.cos(a)*.75);
  });
  const pivot=new THREE.Object3D(),lod=new THREE.LOD();lod.position.y=3.22;
  function curlInstances(geometry){
    const mesh=new THREE.InstancedMesh(geometry,mat,curls.length);mesh.name='Tóc xoắn dạng lọn quanh đầu';
    curls.forEach(([point,a,row],index)=>{
      const scale=1-.003*row-.19*ease(row,17,23)+.045*Math.sin(index*2.4);
      pivot.position.copy(point).add(v(-.004*Math.sin(a),-lod.position.y,-.004*Math.cos(a)));
      pivot.rotation.y=a;pivot.scale.setScalar(scale);pivot.updateMatrix();mesh.setMatrixAt(index,pivot.matrix);
    });
    return mesh;
  }
  if(compact){
    curl.dispose();parent.add(curlInstances(new THREE.SphereGeometry(.020,5,4)).translateY(lod.position.y));return;
  }
  lod.addLevel(curlInstances(curl),0);
  lod.addLevel(curlInstances(new THREE.SphereGeometry(.020,5,4)),17,.08);
  lod.addLevel(new THREE.Group(),39,.08);parent.add(lod);
}

function earGeometry(side){
  const shape=[
    [2.849,.002,.003,.267],[2.861,.022,.025,.270],[2.901,.032,.037,.266],
    [2.955,.026,.042,.260],[3.019,.030,.044,.258],[3.089,.039,.047,.254],
    [3.160,.035,.044,.252],[3.207,.011,.017,.241],[3.224,.002,.003,.235]
  ];
  return sections(42,32,(t,a)=>{
    const y=mix(shape[0][0],shape.at(-1)[0],t),[w,d,center]=profile(shape,y);
    const front=Math.cos(a),horizontal=Math.sin(a);
    const hollow=.020*bell(horizontal-.32,.39)*bell(y-3.084,.076)*Math.max(0,front);
    const ridge=.007*bell(horizontal+.40,.15)*bell(y-3.020,.101)*Math.max(0,front);
    return v(side*(center+w*horizontal),y,.037+.06*(y-3.03)+d*front-hollow+ridge);
  },{reverse:side<0});
}

function foldedLap(segments){
  const geometry=new THREE.SphereGeometry(1,segments(96),segments(58)),positions=geometry.attributes.position;
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i),width=Math.abs(x);
    const knee=bell(width-.67,.23);
    const raise=knee*(.096+.067*Math.max(0,y))*ease(y,-.48,.60)-.049*bell(x,.22)*ease(y,-.10,.72);
    const drape=y+.59*Math.pow((width-.68)/.67,2)+.093*x+.152*z;
    const rib=.014*Math.cos(24*drape)+.006*Math.max(0,Math.cos(24*drape+.85))**3;
    const pleats=rib*ease(z,.05,.58)*ease(width,.05,.27)*ease(y,-.82,-.50)*(1-ease(y,.58,.86));
    const frontHem=.033*bell(x,.13)*bell(y+.43,.34)*ease(z,.25,.80);
    positions.setXYZ(i,x*1.005*(1+.018*knee),1.564+y*.244+raise-frontHem,
      .119+.568*z*(1+.11*knee)+.032*x+pleats+frontHem);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function robeFall(side,back){
  return sections(44,32,(t,a)=>{
    const width=.240*Math.sin(Math.PI*t)**.66+.013;
    const angle=side*((back?mix(2.04,1.55,t):mix(.65,1.33,t))+width*Math.sin(a));
    const drape=back?mix(1.884,.810,t):mix(1.597,.816,t);
    const thickness=.046*Math.sin(Math.PI*t)+.014;
    const fold=.026*Math.sin(7.2*a+20*t)*Math.sin(Math.PI*t)*(Math.cos(a)*.5+.5);
    const radial=back?.68+.420*ease(t,.06,.79):.84+.267*ease(t,.10,.63);
    const r=radial+(thickness+fold)*Math.cos(a);
    const y=drape+.115*Math.sin(a)*Math.sin(Math.PI*t)+.023*Math.cos(3*a+12*t)*Math.sin(Math.PI*t);
    return v(r*Math.sin(angle),y,.815*r*Math.cos(angle));
  },{reverse:side>0});
}

const handProfile=[
  [0,.491,.050,.043],[.13,.525,.064,.046],[.30,.549,.093,.047],
  [.49,.550,.092,.036],[.67,.548,.089,.026],[.86,.551,.081,.021],
  [.95,.555,.075,.017],[.985,.557,.065,.009],[1,.557,.057,.002]
];

function meditationHand(side,segments){
  const right=side<0,away=right?1:-1,rings=segments(68);
  const crossSections=Array.from({length:rings+1},(_,row)=>profile(handProfile,row/rings));
  return sections(rings,segments(72),(t,a)=>{
    const [depth,width,thickness]=crossSections[Math.round(t*rings)];
    const across=Math.sin(a),vertical=Math.cos(a);
    const seams=bell(across+.51,.048)+bell(across+.015,.046)+bell(across-.48,.052);
    // A shared surface keeps the long fingers close, including where the rounded tips separate visually.
    const tipShape=.021*bell(across+.25,.48)-.019*seams-.021*ease(Math.abs(across),.61,1);
    const thumb=ease(t,.10,.34)*(1-ease(t,.48,.72))*ease(across,.52,.99);
    const x=side*(.309-.476*t-tipShape*ease(t,.73,1));
    const z=depth+width*across+.049*thumb;
    // Matching flat contact faces prevent either hand from crossing the shared support plane.
    const contactY=1.785;
    const restFacing=away*vertical<0;
    const edgeSlope=.59*Math.abs(vertical);
    const roll=ease(Math.abs(across),.45,.97);
    const roundness=restFacing?roll*(1-edgeSlope):1+edgeSlope+.41*vertical*vertical;
    const fingers=.007*seams*ease(t,.49,.66)*(1-ease(t,.96,1));
    const thumbCrease=.014*bell(across-.73,.085)*bell(t-.47,.15);
    const palmShape=roundness*Math.max(.002,thickness-fingers-thumbCrease);
    const wristLift=(right?.051:.059)*ease(Math.abs(x),.193,.301);
    const fingerCurl=right?.018*ease(t,.77,1):0;
    const thumbRidge=right?.024*thumb*ease(vertical,.05,.52):0;
    return v(x,contactY+away*palmShape+wristLift+fingerCurl+thumbRidge,z);
  },{reverse:!right});
}

export function createMainBuddha(compact=false,palette=createBuddhaPalette()){
  const statue=new THREE.Group();statue.name='Tượng Phật tọa thiền trên tòa sen';
  const {reflection,gold,fabric,hair,trim:edges}=palette;
  const parts=new Map();
  const segments=value=>compact?Math.max(8,Math.round(value*.48)):value;
  function add(geometry,material,x=0,y=0,z=0){
    geometry.translate(x,y,z);
    if(!geometry.index){
      geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i));
    }
    if(!parts.has(material))parts.set(material,[]);
    parts.get(material).push(geometry);
  }
  statue.add(lotusPedestal(reflection));
  add(foldedLap(segments),fabric);
  add(sections(segments(100),segments(112),(t,a)=>robePoint(mix(1.465,2.852,t),a)),fabric);
  add(sections(34,48,(t,a)=>{
    const y=mix(2.748,2.960,t),r=.153+.018*Math.sin(Math.PI*t);
    const collar=.012*bell(y-2.795,.013)+.010*bell(y-2.830,.012);
    return v(r*Math.sin(a),y,-.010+(r*.97+collar)*Math.cos(a));
  }),gold);
  add(headGeometry(segments(132),segments(128)),gold);

  for(const side of [-1,1]){
    add(earGeometry(side),gold);

    const wristY=side<0?1.871:1.807;
    const sleeve=[[.206,2.730,-.026],[.360,2.695,-.019],[.475,2.548,.027],
      [.537,2.296,.079],[.569,2.075,.137],[.515,1.938,.262],[.378,wristY+.046,.414],[.274,wristY,.493]];
    add(sweep(sleeve.map(([x,y,z])=>[side*x,y,z]),segments(66),segments(42),(t,a)=>{
      const r=.106+.055*Math.sin(Math.PI*t)**.88-.019*ease(t,.87,1);
      const drape=.019*Math.cos(64*t+3.2*Math.sin(a+side*t))*ease(t,.45,.60)*(1-ease(t,.91,1));
      const longFold=.013*Math.cos(7*a+2.7*t)*ease(t,.08,.24)*(1-ease(t,.69,.88));
      return [r+drape+longFold,r*.89+drape*.72+longFold*.82];
    }),fabric);
    add(robeFall(side,false),fabric);add(robeFall(side,true),fabric);
  }

  for(const side of [-1,1]){
    const hand=new THREE.Mesh(meditationHand(side,segments),gold);
    hand.name=side<0?'Bàn tay phải đặt trên':'Bàn tay trái đỡ dưới';
    statue.add(hand);
  }

  // Upright Buddhist emblem carved in relief on the exposed center of the robe.
  const outline=[[-2.5,-2.5],[-1.5,-2.5],[-1.5,-.5],[-.5,-.5],[-.5,-2.5],
    [2.5,-2.5],[2.5,-1.5],[.5,-1.5],[.5,-.5],[2.5,-.5],[2.5,2.5],[1.5,2.5],
    [1.5,.5],[.5,.5],[.5,2.5],[-2.5,2.5],[-2.5,1.5],[-.5,1.5],[-.5,.5],[-2.5,.5]];
  const mark=new THREE.Shape(outline.map(([x,y])=>new THREE.Vector2(x*.029,y*.029)));
  const relief=new THREE.ExtrudeGeometry(mark,{depth:.011,bevelEnabled:true,bevelThickness:.004,bevelSize:.005,bevelSegments:2});
  const reliefPositions=relief.attributes.position;
  for(let i=0;i<reliefPositions.count;i++){
    const y=2.424+reliefPositions.getY(i),x=reliefPositions.getX(i),a=Math.asin(x/profile(robeProfile,y)[0]);
    reliefPositions.setXYZ(i,x,y,robePoint(y,a).z+reliefPositions.getZ(i)-.005);
  }
  relief.computeVertexNormals();add(relief,edges);

  for(const [material,geometry] of parts){
    const mesh=new THREE.Mesh(mergeGeometries(geometry),material);
    mesh.name=material===fabric?'Áo, nếp lưng và tà phủ đài sen':'Chi tiết tượng đồng vàng';
    statue.add(mesh);geometry.forEach(part=>part.dispose());
  }
  addHair(statue,hair,compact);
  return statue;
}

export function createSecondaryBuddha(design,palette){
  const lotus=design==='lotus',statue=new THREE.Group();
  statue.name=lotus?'Tượng Phật nâng hoa sen':'Tượng Địa Tạng cầm tích trượng';
  const {reflection,gold,fabric,hair,trim}=palette;
  const base=castGold(reflection,'#a97830',.56,.68);
  const parts=new Map([[gold,[]],[fabric,[]],[base,[]],[hair,[]],[trim,[]]]);
  const add=(geometry,mat,x=0,y=0,z=0)=>{
    geometry.translate(x,y,z);
    if(!geometry.index)geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,i)=>i));
    parts.get(mat).push(geometry);
  };
  const shape=(rows,n)=>new THREE.LatheGeometry(rows.map(([x,y])=>new THREE.Vector2(x,y)),n);
  const sphere=(x,y,z)=>new THREE.SphereGeometry(1,20,14).scale(x,y,z);
  const circle=(r,w)=>new THREE.TorusGeometry(r,w,8,48);
  const line=(points,r,w=r,segments=30)=>sweep(points,segments,10,()=>[r,w]);

  if(lotus){
    add(shape([[0,0],[.95,0],[1.08,.052],[1.16,.22],[1.17,.45],[1.14,.66],
      [1.13,.88],[1.17,1.02],[1.18,1.15],[1.12,1.22],[.99,1.38],[0,1.38]],64).scale(1,1,.80),base);
    for(let i=0;i<12;i++){
      const ornament=line([[0,.25,1.13],[-.14,.37,1.16],[-.18,.56,1.17],[0,.82,1.15],[.18,.56,1.17],
        [.14,.37,1.16],[0,.25,1.13]],.034,.035,32).rotateY(i*TAU/12).scale(1,1,.80);
      add(ornament,trim);
    }
  }else{
    add(shape([[0,0],[1.18,0],[1.18,.095],[1.12,.13],[1.08,.30],[1.17,.34],
      [1.17,.41],[1.02,.44],[.94,.75],[1.015,1.10],[1.12,1.32],[1.17,1.40],[0,1.40]],8)
      .rotateY(Math.PI/8).scale(1,1,.82),base);
    const petals=new THREE.Group();petals.scale.z=.82;statue.add(petals);
    for(const tier of [{y:.54,n:10,r:.77,offset:.5,h:.36,f:.37},{y:.81,n:12,r:.84,offset:0,h:.53,f:.27}]){
      addPetals(petals,trim,{count:tier.n,y:tier.y,offset:tier.offset,base:tier.r,length:tier.h,
        width:.26,reach:tier.f,lip:.021});
    }
  }
  const medallion=new THREE.CylinderGeometry(lotus?.79:.66,lotus?.79:.66,.127,72).rotateX(Math.PI/2);
  const haloY=lotus?3.35:3.41,haloZ=lotus?-.65:-.56;
  add(medallion,base,0,haloY,haloZ);
  add(circle(lotus?.775:.648,.023),trim,0,haloY,haloZ+.071);
  for(const side of [-1,1]){
    const arch=[[1.04,1.27,-.45],[1.12,1.93,-.52],[1.10,2.47,-.57],[.95,3.02,-.62],[.74,3.39,-.65]];
    add(line(arch.map(([x,y,z])=>[side*x,y,z]),.145,.095,38),base);
    for(let i=0;i<7;i++){
      const height=1.48+i*.27,center=side*(1.02-.30*ease(height,2.50,3.22));
      const curls=Array.from({length:12},(_,step)=>{
        const t=step/11,a=t*Math.PI*(lotus?2.35:1.80),r=.12*(1-t)+.028;
        return [center+side*r*Math.cos(a),height+r*Math.sin(a)+(!lotus?t*.16:0),-.364-.065*ease(height,2.1,3.3)];
      });
      add(line(curls,lotus?.023:.031,.021,22),trim);
    }
  }
  // The lower drape seats the folded legs on the top of the plinth.
  add(sphere(.914,.122,.550),fabric,0,1.419,.108);
  add(foldedLap(n=>Math.round(n*.63)),fabric);
  add(sections(72,72,(t,a)=>{
    const y=mix(1.465,2.852,t),[x,,z]=robePoint(y,a);
    const front=ease(Math.cos(a),.24,.70);
    const sweepY=lotus?2.26+.76*x+.46*x*x:2.37+.64*x+.34*x*x;
    const pleat=lotus?.009:.023;
    const folds=front*(.036*bell(y-sweepY,.043)+pleat*Math.cos(39*(y-sweepY))*bell(y-sweepY+.22,.19));
    return v(x*(lotus?1.026:.95),y,z+folds);
  }),fabric);
  const sash=lotus?[[-.43,2.278,.126],[-.32,2.28,.238],[-.13,2.31,.304],
    [.04,2.371,.318],[.23,2.50,.28],[.38,2.69,.149]]:
    [[-.43,2.262,.110],[-.27,2.294,.274],[-.05,2.399,.315],[.14,2.533,.294],[.30,2.680,.222],[.405,2.72,.127]];
  add(line(sash,.033,.026,36),trim);
  add(line(sash.map(([x,y,z])=>[x,y-.073,z+.008]),.021,.017,36),base);
  add(sphere(.151,.151,.150),gold,0,2.83,-.007);
  add(headGeometry(90,86,lotus?1.027:.967,lotus?.985:1.035),gold);
  for(const side of [-1,1]){
    add(earGeometry(side),gold);
    add(robeFall(side,false),fabric);add(robeFall(side,true),fabric);
  }
  if(lotus)addHair(statue,hair,true);
  else{
    add(sphere(.263,.285,.227),hair,0,3.189,-.027);
    add(sections(26,48,(t,a)=>{
      const front=Math.cos(a),peak=.5+.5*Math.cos(5*a);
      const y=3.285+t*(.235+.135*peak+.085*Math.max(0,front));
      return v((.267+.056*t)*Math.sin(a),y,-.022+(.247+.033*t)*front);
    },{cap:false}),trim);
    for(let i=-2;i<=2;i++){
      const a=i*.58;
      add(sphere(.051,.078,.026).rotateY(a),base,Math.sin(a)*.304,3.46,Math.cos(a)*.28-.022);
      add(line([[.268*Math.sin(a),3.33,.245*Math.cos(a)],
        [.302*Math.sin(a),3.48,.284*Math.cos(a)],[.311*Math.sin(a),3.63,.279*Math.cos(a)]],.014),gold);
    }
  }

  function arm(knots,material,sleeve){
    add(sweep(knots,43,26,(t,a)=>{
      const r=mix(.139,.070,t)+.036*Math.sin(t*Math.PI);
      const pleat=sleeve?.016*Math.cos(63*t+1.8*Math.cos(a))*ease(t,.12,.35):0;
      return [r+pleat,r*.88+pleat];
    }),material);
  }
  function cuppedHand(side,x,y,z,length){
    const tip=t=>x-side*length*t;
    add(sweep([[x,y+.018,z],[tip(.25),y,z+.020],[tip(.65),y-.022,z+.025]],22,24,
      t=>[.064+.023*Math.sin(t*Math.PI),.040-.014*t]),gold);
    for(let i=0;i<4;i++){
      const depth=z-.030+i*.036,reach=.90-i*.056;
      add(sweep([[tip(.49),y-.011,depth],[tip(.72),y-.022,depth+.008],
        [tip(reach),y+.012,depth+.004],[tip(reach+.084),y+.079-i*.004,depth-.010]],17,10,
        t=>[.020*(1-.25*t),.023*(1-.34*t)]),gold);
    }
    add(sweep([[tip(.21),y+.012,z+.081],[tip(.41),y+.060,z+.091],[tip(.64),y+.101,z+.082]],
      20,12,t=>[.027*(1-.38*t),.033*(1-.42*t)]),gold);
  }
  if(lotus){
    arm([[-.28,2.718,-.014],[-.47,2.55,.01],[-.568,2.18,.13],[-.49,1.992,.29],[-.251,1.871,.522]],gold,false);
    arm([[.29,2.71,-.024],[.45,2.58,.02],[.56,2.24,.13],[.469,1.967,.32],[.244,1.852,.529]],fabric,true);
    for(const side of [-1,1])cuppedHand(side,side*.247,1.86,.526,.235);
    const flower=new THREE.Group();flower.name='Hoa sen được nâng bằng hai bàn tay';flower.position.set(0,1.877,.550);
    flower.scale.setScalar(.26);statue.add(flower);
    addPetals(flower,trim,{count:8,y:0,offset:0,base:.10,length:.86,width:.36,reach:.62,lip:.01});
    addPetals(flower,gold,{count:6,y:.05,offset:.4,base:.09,length:1.01,width:.31,reach:.41,lip:.016});
  }else{
    arm([[-.276,2.713,-.015],[-.421,2.604,.022],[-.532,2.191,.20],[-.572,2.21,.373],[-.514,2.29,.562]],fabric,true);
    arm([[.267,2.718,-.023],[.43,2.608,.00],[.539,2.230,.142],[.451,1.932,.348],[.266,1.865,.508]],fabric,true);
    cuppedHand(1,.265,1.86,.521,.26);
    add(sphere(.109,.11,.109),trim,.127,1.958,.55);
    const staffX=y=>mix(-.19,-.66,(y-1.40)/(4.18-1.40));
    const staffZ=y=>.635+(2.29-y)*.257;
    add(line([[staffX(1.40),1.40,staffZ(1.40)],[staffX(4.18),4.18,staffZ(4.18)]],.026,.026,16),trim);
    add(sphere(.043,.097,.036),trim,staffX(4.17),4.19,staffZ(4.17));
    add(circle(.17,.019),base,staffX(3.81),3.81,staffZ(3.81));
    for(const side of [-1,1])for(const [y,r] of [[3.84,.131],[3.52,.105],[3.28,.081]]){
      add(circle(r,.014),trim,staffX(y)+side*(r+.019),y,staffZ(y)+side*.025);
    }
    add(sphere(.073,.099,.060),gold,-.484,2.285,.569);
    for(let i=0;i<4;i++){
      const y=2.348-i*.045,x=staffX(y);
      add(sweep([[x-.10,y,.571],[x-.054,y,.607],[x-.033,y,.669],[x+.012,y-.003,.681],
        [x+.047,y-.009,.644]],20,10,t=>[.024-.008*t,.023-.006*t]),gold);
    }
    add(line([[-.524,2.355,.560],[-.447,2.377,.580],[-.390,2.382,.625]],.025,.024,18),gold);
  }
  for(const [material,geometry] of parts){
    if(!geometry.length)continue;
    statue.add(new THREE.Mesh(mergeGeometries(geometry),material));
    geometry.forEach(part=>part.dispose());
  }
  return statue;
}
