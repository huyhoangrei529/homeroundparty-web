import * as THREE from 'three';
import {MEDITATION_FISH as station,MEDITATION_FLOOR as floor} from './meditation-layout.js?v=20261207-04';
import {FISH_BEAT,FISH_IMPACT} from './meditation-session.js?v=20261207-04';
import {wovenTexture} from './meditation-surfaces.js?v=20261207-02';

const v=(x,y,z)=>new THREE.Vector3(x,y,z);
const up=v(0,1,0);
const restGrip=v(.53,.395,.42),restDirection=v(-.13,-.16,.98).normalize();
const malletLength=.465;

function worldPoint(value){return v(station.x-value.z,floor+value.y,station.z+value.x);}

export function fishHandPose(frame){
  const {lift,hit,reaching,grip}=frame;
  const head=v(.067,.65+.285*(1-hit),.790-.077*(1-hit));
  const axis=v(-.422,.24-.47*hit,.89).normalize();
  const liftGrip=head.clone().addScaledVector(axis,-malletLength);
  return {gripPoint:worldPoint(restGrip.clone().lerp(liftGrip,lift)),shaft:axis.lerp(restDirection,1-lift).normalize(),reaching,grip};
}

function put(parent,geometry,material,x=0,y=0,z=0){
  const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function lathe(points,sides=32){return new THREE.LatheGeometry(points.map(([x,y])=>new THREE.Vector2(x,y)),sides);}

export function addMokugyo(parent,grain){
  const group=new THREE.Group();group.name='Vị trí gõ mõ';parent.add(group);
  group.position.set(station.x,floor,station.z);group.rotation.y=station.rotation;
  const cloth=new THREE.MeshStandardMaterial({color:'#783842',roughness:.97});
  const gold=new THREE.MeshStandardMaterial({color:'#c69856',roughness:.66});
  const wooden=new THREE.MeshStandardMaterial({color:'#965035',roughness:.69,map:grain});
  const carving=new THREE.MeshStandardMaterial({color:'#be7850',roughness:.78,map:grain});
  const cavity=new THREE.MeshStandardMaterial({color:'#2a1310',roughness:1,side:THREE.DoubleSide});
  const weave=wovenTexture('mat');weave.wrapS=weave.wrapT=THREE.RepeatWrapping;weave.repeat.set(4,3);
  put(group,new THREE.BoxGeometry(station.matWidth,.028,station.matLength),gold,0,.014);
  const mat=put(group,new THREE.PlaneGeometry(station.matWidth-.08,station.matLength-.09),
    new THREE.MeshStandardMaterial({map:weave,roughness:.98}),0,.029);mat.rotation.x=-Math.PI/2;mat.name='Chiếu cói';
  const top=station.padTop;
  const cushion=lathe([[0,.030],[.38,.03],[.51,.052],[.59,.092],[.595,.132],[.55,.177],[.44,top-.008],[.25,top],[0,top]],60);
  const points=cushion.attributes.position;
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i),r=Math.hypot(x,z),a=Math.atan2(z,x);
    const wave=.018*Math.sin(a*19)*THREE.MathUtils.smoothstep(r,.32,.60);
    points.setXYZ(i,x*(1+wave),points.getY(i)+wave*.45,z*(1+wave));
  }
  cushion.computeVertexNormals();put(group,cushion,cloth).name='Bồ đoàn gõ mõ';
  for(const [r,y] of [[.587,.105],[.542,.157],[.359,top-.005]])put(group,new THREE.TorusGeometry(r,.008,6,56),gold,0,y).rotation.x=Math.PI/2;

  const fishZ=station.x-station.instrumentX;
  put(group,lathe([[0,.030],[.36,.03],[.41,.093],[.37,.151],[.25,.173],[0,.173]]),cloth,0,0,fishZ);
  put(group,new THREE.TorusGeometry(.391,.011,6,36),gold,0,.103,fishZ).rotation.x=Math.PI/2;
  const shape=(start,length)=>new THREE.SphereGeometry(1,44,22,0,Math.PI*2,start,length).scale(.343,.245,.354);
  put(group,shape(0,Math.PI*.475),wooden,0,.385,fishZ).name='Vỏ trên của mõ';
  put(group,shape(Math.PI*.535,Math.PI*.465),wooden,0,.385,fishZ).name='Vỏ dưới của mõ';
  put(group,new THREE.SphereGeometry(1,24,14).scale(.311,.206,.31),cavity,0,.385,fishZ).name='Khe cộng hưởng';
  for(const side of [-1,1]){
    put(group,new THREE.SphereGeometry(.076,14,9).scale(.51,1,1),carving,side*.285,.460,fishZ-.126);
    put(group,new THREE.TorusGeometry(.043,.010,7,15),cavity,side*.317,.466,fishZ-.132).rotation.y=side*Math.PI/2;
    for(let k=0;k<3;k++){
      const groove=new THREE.TorusGeometry(.085-k*.015,.008,5,15,Math.PI*1.14);
      put(group,groove,carving,side*(.318-k*.030),.51,fishZ+.045+k*.074).rotation.set(.1,side*Math.PI/2,1.55);
    }
  }
  for(const [x,y,z] of [[.53,.368,.42],[.469,.262,.876]]){
    put(group,lathe([[0,.029],[.064,.03],[.059,.096],[.037,y-.04],[.052,y-.025],[0,y-.025]],12),wooden,x,0,z);
    put(group,new THREE.BoxGeometry(.090,.026,.105),carving,x,y-.013,z);
  }
  const mallet=new THREE.Group();mallet.name='Dùi mõ';parent.add(mallet);
  put(mallet,new THREE.CylinderGeometry(.024,.020,malletLength+.10,12),wooden,0,(malletLength-.10)/2);
  put(mallet,new THREE.SphereGeometry(.058,20,12).scale(.91,1,1),carving,0,malletLength);
  put(mallet,new THREE.CylinderGeometry(.027,.027,.105,12),cavity,0,-.024);
  function rest(){
    mallet.position.copy(worldPoint(restGrip));
    mallet.quaternion.setFromUnitVectors(up,v(-restDirection.z,restDirection.y,restDirection.x));
  }
  rest();
  const contact=worldPoint(v(.067,.65,.790));
  return {mallet,contact,update(actor,frame){
    if(!actor||!frame?.fish?.held){rest();return;}
    const hand=actor.userData.armJoints[1].wrist,pose=fishHandPose(frame.fish);
    mallet.position.copy(hand.localToWorld(v(0,-.079,0)));
    const dir=v(-pose.shaft.z,pose.shaft.y,pose.shaft.x);
    // At impact the mallet head follows the striking surface while the hand stays on its handle.
    const impact=frame.fish.lift*frame.fish.hit;
    dir.lerp(contact.clone().sub(mallet.position).normalize(),impact).normalize();
    mallet.quaternion.setFromUnitVectors(up,dir);
  }};
}

export class WoodenFishAudio{
  unlock(){
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    if(!this.context){
      this.context=new Audio();
      this.bus=this.context.createGain();
      this.bus.gain.value=0;
      this.bus.connect(this.context.destination);
    }
    if(this.context.state!=='running')this.context.resume().catch(()=>{});
  }
  setVolume(volume){
    if(this.bus&&this.bus.gain.value!==volume)this.bus.gain.value=volume;
  }
  update(action,now,position,volume){
    this.setVolume(volume);
    if(!action||!position||!volume)return;
    const stamp=action.activeAt,age=Math.min(now,action.stopAt??now)-stamp-FISH_IMPACT;
    const strike=Math.floor(age/FISH_BEAT);
    if(strike<0||this.start===stamp&&this.strike>=strike)return;
    this.start=stamp;this.strike=strike;
    const context=this.context;
    if(!context||context.state!=='running'||now-(stamp+FISH_IMPACT+strike*FISH_BEAT)>200)return;
    const time=context.currentTime,source=worldPoint(v(0,.60,station.x-station.instrumentX));
    const panner=context.createPanner();panner.distanceModel='inverse';panner.refDistance=1.7;panner.rolloffFactor=1.45;
    panner.positionX.value=source.x;panner.positionY.value=source.y;panner.positionZ.value=source.z;
    context.listener.positionX.value=position.x;context.listener.positionY.value=position.y+1.10;context.listener.positionZ.value=position.z;
    const output=context.createGain();output.gain.value=.24;output.connect(panner);panner.connect(this.bus);
    // Short, inharmonic resonances and the dry transient of a hollow wooden body.
    if(!this.attack){
      this.attack=context.createBuffer(1,Math.ceil(context.sampleRate*.026),context.sampleRate);
      const noise=this.attack.getChannelData(0);
      for(let i=0;i<noise.length;i++)noise[i]=(Math.random()*2-1)*Math.exp(-7*i/noise.length);
    }
    const knock=context.createBufferSource(),filter=context.createBiquadFilter(),click=context.createGain();
    knock.buffer=this.attack;filter.type='bandpass';filter.frequency.value=1450;filter.Q.value=.78;
    click.gain.value=.26;knock.connect(filter);filter.connect(click);click.connect(output);knock.start(time);
    [[364,.42,.15],[623,.35,.105],[984,.18,.077],[1473,.105,.044],[2160,.06,.026]].forEach(([hz,amplitude,duration])=>{
      const voice=context.createOscillator(),envelope=context.createGain();voice.frequency.value=hz;
      envelope.gain.setValueAtTime(.001,time);envelope.gain.linearRampToValueAtTime(amplitude,time+.004);
      envelope.gain.exponentialRampToValueAtTime(.0001,time+duration);voice.connect(envelope);envelope.connect(output);
      voice.start(time);voice.stop(time+duration+.012);
    });
    setTimeout(()=>{output.disconnect();panner.disconnect();},300);
  }
}
