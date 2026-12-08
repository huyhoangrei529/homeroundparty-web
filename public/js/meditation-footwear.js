import * as THREE from 'three';
import {inMeditationLanding,meditationFootwearPlacement,MEDITATION_FOOTWEAR_MS,
  MEDITATION_SHOE_RELEASE,MEDITATION_FOOTWEAR_STEP_BACK} from './meditation-layout.js?v=20261207-04';

const smooth=value=>{const t=Math.max(0,Math.min(1,value));return t*t*(3-2*t);};

function shoesFor(avatar){
  const u=avatar.userData;
  return u.avatarAppearance?.equippedItems?.includes('formal_shoes')?u.formalShoes:u.shoes;
}

function bareFeet(u){
  return u.bareFeet??=u.ankles.map(ankle=>{
    const foot=new THREE.Mesh(new THREE.CapsuleGeometry(.084,.108,4,8),new THREE.MeshStandardMaterial({roughness:.86}));
    foot.rotateX(Math.PI/2);foot.position.set(0,-.016,.045);foot.scale.set(1.28,1,.64);
    ankle.add(foot);return foot;
  });
}

export function dropMeditationShoes(parent,avatar,position){
  const placement=meditationFootwearPlacement(position.x,position.z,position.rotation);
  const objects=shoesFor(avatar).map((source,index)=>{
    const shoe=source.clone(true),root=new THREE.Group(),p=placement[index];
    root.name='Giày cá nhân cạnh bậc đá';
    root.add(shoe);shoe.visible=true;
    shoe.traverse(part=>{
      if(!part.isMesh)return;
      part.castShadow=false;part.receiveShadow=false;part.material=part.material.clone();
    });
    root.position.set(p.x,0,p.z);root.rotation.y=p.rotation;
    root.position.y=-new THREE.Box3().setFromObject(root).min.y+.002;
    root.visible=false;parent.add(root);
    return root;
  });
  return {objects,placement};
}

export function clearMeditationShoes(pair){
  for(const root of pair?.objects??[]){
    root.removeFromParent();root.traverse(part=>part.isMesh&&part.material.dispose());
  }
}

export function canRetrieveMeditationShoes(pair,{x,z}){
  return inMeditationLanding(x,z)&&pair?.placement.some(p=>Math.hypot(p.x-x,p.z-z)<.90);
}

export function updateMeditationFootwear(avatar,state,time,props,visible,rig,applyAction){
  const u=avatar.userData;
  if(u.icuFootwear)return;
  if(!state&&!u.meditationFeetActive)return;
  const age=state?(state.bare?MEDITATION_FOOTWEAR_MS:Math.max(0,time-state.at)):0;
  const selected=shoesFor(avatar),feet=state?bareFeet(u):u.bareFeet;
  u.meditationFeetActive=!!state;
  const footColor=u.avatarAppearance?.sockColor||u.avatarAppearance?.skin||'#e6b38a';
  for(let i=0;i<2;i++){
    const off=!!state&&age>=MEDITATION_SHOE_RELEASE[i];
    feet[i].visible=off;
    if(off)feet[i].material.color.set(footColor);
    u.shoes[i].visible=!off&&selected===u.shoes;
    u.formalShoes[i].visible=!off&&selected===u.formalShoes;
    if(props)props.objects[i].visible=off&&visible;
  }
  if(!state||state.bare)return;

  const targets=[[-.15,0,0],[.15,0,0]],pitches=[0,0];
  let weightShift=0;
  for(let i=0;i<2;i++){
    const side=i===0?-1:1,start=i*880;
    const shift=smooth((age-start-100)/225)*(1-smooth((age-start-805)/265));
    const press=smooth((age-start-285)/180)*(1-smooth((age-start-820)/125));
    const heel=smooth((age-start-465)/210)*(1-smooth((age-start-730)/260));
    const pull=smooth((age-start-625)/310);
    targets[i][1]+=.133*heel+.047*Math.sin(Math.PI*pull);
    targets[i][2]-=MEDITATION_FOOTWEAR_STEP_BACK*pull;
    targets[1-i][0]+=side*.143*press;
    targets[1-i][2]+=(i===0?-.14:.19)*press;
    targets[1-i][1]+=.049*Math.sin(Math.PI*press);
    pitches[i]=.36*heel;
    weightShift-=side*shift;
  }
  // The feet finish behind their shoes. The server then moves the root to this stance.
  u.body.position.z=-MEDITATION_FOOTWEAR_STEP_BACK*smooth((age-815)/1130);
  applyAction(avatar,{weight:1,handWeight:0,feet:targets,sway:.041*weightShift,
    drop:.026*Math.abs(weightShift),leanZ:-.115*weightShift,leanX:.035*Math.abs(weightShift)},1,rig);
  u.ankles.forEach((ankle,i)=>ankle.rotateX(pitches[i]));
}
