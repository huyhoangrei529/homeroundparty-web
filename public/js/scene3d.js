import * as THREE from '/vendor/three.module.js';
import {mergeGeometries} from '/vendor-addons/utils/BufferGeometryUtils.js';
import {makeTowerScreenCabinet} from './tower-screen.js?v=3';
import {makePlazaSkyline} from './plaza-skyline.js?v=20261204-01';
import {drawPlazaTicketBoard,TICKET_BOARD_WIDTH,TICKET_BOARD_HEIGHT,TICKET_BOARD_WORLD_WIDTH,TICKET_BOARD_WORLD_HEIGHT} from './plaza-ticket.js?v=20261204-02';
import {PLAZA_TICKET_Z,PLAZA_TICKET_HALF_WIDTH} from './shared.js?v=20261208-02';
import {TowerFaceVideo} from './tower-video.js?v=20261203-03';
import {OUTDOOR_BAR_STOOL_TOP,OUTDOOR_BAR_STOOL_RADIUS,OUTDOOR_BAR_AWNING_Y,seatInteractionDistance,DIRECTION_KEYS,movementInput} from './shared.js?v=20261208-02';
import { CSS3DObject, CSS3DRenderer } from '/vendor-addons/renderers/CSS3DRenderer.js';
import {SVGLoader} from '/vendor-addons/loaders/SVGLoader.js';
import {ACTION_DURATIONS,UPPER_ARM,FOREARM,sampleAvatarAction,resetArmJoints,applyAvatarAction,solveTwoBone,isSeatedGesture,entersSeatActionSpace} from './avatar-actions.js?v=20261130-01';
import {CHAIR_SEAT_TOP,CHAIR_COLLISION_RADIUS,PORTAL_RADIUS,PORTAL_OPEN_MS,flagWaveFrame,smooth} from './event-items.js?v=20261128-01';
import {makeEventGlasses,makeEventFlag,makeEventWheelchair,makeEventPortal,clipWheelchair,rollWheelchair,
  updateEventPortal,orientFlagInHand,moveFlag,disposeEventModel} from './event-models.js?v=20261128-01';
import {T1_CINEMA_ID,isT1Action} from './t1-cinema.js';
import {makeT1Towels,t1WallHalo} from './t1-interior.js';
import {CinemaEffectsView,CINEMA_BEAM_LAYER} from './cinema-effects-3d.js?v=7';
import {effectsLayout,CINEMA_TICKER_MESSAGE} from './cinema-effects.js?v=7';
import {indoorWallHalfWidth,indoorWorldFloor,indoorPostureFrontLimit,t1StageWalkBlocked,t1StageRouteBlocked} from './shared.js?v=20261130-03';
import {CHEST_FADE,CRAWL_SPEED,CRAWL_STRIDE,smoothPose,postureBusy,postureTarget,samplePosture,activePostureStep,sampleProneTransition,crawlRouteClear} from './character-postures.js';
import {oxygenCanMove,t1SideRailBlocked} from './oxygen.js?v=4';
import {OxygenView} from './oxygen-3d.js?v=4';
import {IcuView} from './t1-icu-view.js?v=20261207-07';
import {ICU_ROOM,ICU_BOUNDS,ICU_ENTRY_X,ICU_ENTRY_Z,ICU_PASSAGE,inIcu} from './t1-icu-layout.js';
import {T1_DOORS,T1_INNER_WALL,T1_WALL_BAYS,T1_WALL_THICKNESS,initialT1DoorStates,
  t1DoorPose,t1DoorInRange,t1DoorsBlock,t1DoorActor} from './t1-doors.js?v=20261207-04';
import {MEDITATION_ROOM,MEDITATION_ENTRY,MEDITATION_STEP_X,MEDITATION_SHOE_LINE,MEDITATION_FISH,inMeditation,meditationGround,
  meditationOccupantBlocked,meditationFootwearReady,meditationAudioInside,isMeditationCinemaPreset} from './meditation-layout.js?v=20261207-04';
import {addMeditationRoom} from './meditation-view.js?v=20261207-07';
import {createSceneTouch,joystickMovement,planTapRoute,WALK_SPEED,RUN_SPEED,TAP_RUN_DISTANCE} from './scene-touch.js?v=20261208-02';
import {sampleMeditation} from './meditation-session.js?v=20261207-04';
import {dropMeditationShoes,clearMeditationShoes,updateMeditationFootwear} from './meditation-footwear.js?v=20261207-04';
import {poseMeditation} from './meditation-pose.js?v=20261207-04';
import {WoodenFishAudio} from './meditation-mokugyo.js?v=20261207-04';
import {MEDITATION_WALL_WOOD,woodGrain} from './meditation-surfaces.js?v=20261207-04';
import {cinemaFloorHeight,cinemaTreadStart,seatPosition,rowJUnitId,rowJSeatIds,seatApproachPosition,seatSittingPosition,indoorAisleCenters,outdoorAisleCenters,roomSpawnPosition,SEAT_IDS,GATHERING_BOUNDS,GATHERING_STAGE,GATHERING_PEDESTAL,GATHERING_SEAT_IDS,GATHERING_TABLE_X,GATHERING_TABLE_HALF_WIDTH,GATHERING_TABLE_HALF_DEPTH,gatheringBlocked,gatheringFloorHeight,CINEMA_SCREEN_Z,CINEMA_SCREEN_WIDTH,CINEMA_SCREEN_HEIGHT,CINEMA_SCREEN_BOTTOM,CINEMA_STAGE_TOP,CINEMA_STAGE_BACK_OFFSET,CINEMA_STAGE_FRONT_Z,SEAT_FOOTREST_DEPTH,INDOOR_SEAT_FRONT_OFFSET,OUTDOOR_SEAT_FRONT_OFFSET,INDOOR_WALL_INNER_X,INDOOR_ROOM_WALL_X,INDOOR_SEAT_WIDTH,INDOOR_ROW_J_UNIT_WIDTH,INDOOR_ROW_J_REAR_OFFSET,INDOOR_REAR_WALL_Z,OUTDOOR_SCREEN_Z,OUTDOOR_WALK_ROCKS,outdoorRockRim,outdoorGroundHeight,isOutdoorRockBlocked,isOutdoorRailBlocked,OUTDOOR_FLOOR_WIDTH,OUTDOOR_FLOOR_HALF_WIDTH,OUTDOOR_SEATING_ROW_WIDTH,OUTDOOR_SCREEN_TO_STAGE_CLEARANCE,OUTDOOR_STAGE_TOP,OUTDOOR_STAGE_BACK_Z,OUTDOOR_STAGE_FRONT_Z,OUTDOOR_DECK_START,OUTDOOR_DECK_END,OUTDOOR_REAR_AISLE_WIDTH,OUTDOOR_REAR_AISLE_START_Z,OUTDOOR_REAR_RAIL_Z,OUTDOOR_BAR_STOOL_IDS,OUTDOOR_BAR_CLEARANCE,OUTDOOR_BAR_GATE_HALF_WIDTH,OUTDOOR_WORLD_MIN_X,OUTDOOR_BAR_CENTER_X,OUTDOOR_BAR_COUNTER_CENTER_X,OUTDOOR_BAR_MENU_CENTER_X,OUTDOOR_BAR_MENU_CENTER_Z,OUTDOOR_BAR_FOOTPRINT_X,OUTDOOR_BAR_CENTER_Z,OUTDOOR_BAR_DEPTH_X,OUTDOOR_BAR_LENGTH_Z,OUTDOOR_ROW_J_Z,OUTDOOR_SEAT_WIDTH,OUTDOOR_ROW_J_SEAT_WIDTH,OUTDOOR_ROW_J_UNIT_WIDTH,OUTDOOR_SEAT_EDGE_X,OUTDOOR_ROW_J_EDGE_X,OUTDOOR_ROW_J_OUTER_SEAT_X,OUTDOOR_ROW_SEAT_PITCH,OUTDOOR_SECTION_AISLE_WIDTH,OUTDOOR_SIDE_AISLE_WIDTH,PLAZA_CHARACTER_HEIGHT,walkVector,viewRelativeHeading,shortestAngleDelta,firstPersonMovement,footrestAmount,footrestBlocks,FOOTREST_TRAVEL,FOOTREST_DURATION,findWalkPath,unpackDepthRGBA,screenFragmentVisible,PLAZA_GRID_UNIT,PLAZA_INTERACTIVE_HALF,PLAZA_FRONT_BOUNDARY,PLAZA_SIDE_WALL_REAR_Z,PLAZA_SIDE_WALL_FRONT_Z,PLAZA_BENCH_WIDTH,PLAZA_BENCH_DEPTH,PLAZA_BENCH_SEAT_Y,plazaBenchPosition,plazaBenchLocation,plazaPlanterLocation,plazaFurnitureBlocked,PLAZA_LAMP_X,PLAZA_LAMP_Z,PLAZA_BENCH_COUNT_PER_SIDE,PLAZA_BUILDING_WIDTH,PLAZA_BUILDING_INNER_X,PLAZA_BUILDING_CENTER_X,PLAZA_REAR_WALL_HEIGHT,PLAZA_SCREEN_CLEARANCE,PLAZA_STREET_LAMP_HEIGHT,PLAZA_TOWER_SCREEN_WIDTH,PLAZA_TOWER_SCREEN_HEIGHT,PLAZA_SIGN_CENTER_X,PLAZA_SIGN_WIDTH,PLAZA_REAR_WALL_Z,PLAZA_REAR_WALK_LIMIT,PLAZA_REAR_WALL_SIGN_TEXT} from './shared.js?v=20261208-02';

function roundedBoxGeometry(width,height,depth,radius=.07,segments=6){
  const geometry=new THREE.BoxGeometry(width,height,depth,segments,segments,segments),p=geometry.attributes.position,half=[width/2,height/2,depth/2],core=half.map(v=>Math.max(0,v-radius));
  for(let i=0;i<p.count;i++){const v=[p.getX(i),p.getY(i),p.getZ(i)],q=v.map((n,k)=>THREE.MathUtils.clamp(n,-core[k],core[k])),d=v.map((n,k)=>n-q[k]),length=Math.hypot(...d)||1;p.setXYZ(i,q[0]+d[0]/length*radius,q[1]+d[1]/length*radius,q[2]+d[2]/length*radius);}
  geometry.computeVertexNormals();return geometry;
}
const casualFootwearGeometries=new Map();
function casualFootwearGeometry(style='shoes'){
  if(style!=='sandals'&&style!=='slippers')style='shoes';
  if(casualFootwearGeometries.has(style))return casualFootwearGeometries.get(style);
  let geometry;
  if(style==='sandals'||style==='slippers'){
    const sole=roundedBoxGeometry(.27,.046,.39,.022,3).translate(0,-.047,0);
    const upper=style==='sandals'?new THREE.TorusGeometry(.102,.021,7,14,Math.PI).translate(0,-.018,.055):
      roundedBoxGeometry(.24,.09,.15,.035,4).translate(0,.012,.079);
    geometry=mergeGeometries([sole,upper]);sole.dispose();upper.dispose();
  }else geometry=roundedBoxGeometry(.29,.14,.39,.04,3);
  casualFootwearGeometries.set(style,geometry);return geometry;
}
let sharedFormalShoeUpperGeometry=null,sharedFormalShoeSoleGeometry=null,sharedFormalLaceGeometry=null;
function formalShoeFootprint(scale=1){
  const shape=new THREE.Shape();shape.moveTo(-.085*scale,-.17*scale);shape.quadraticCurveTo(-.13*scale,-.15*scale,-.13*scale,-.09*scale);shape.lineTo(-.12*scale,.07*scale);shape.quadraticCurveTo(-.105*scale,.225*scale,0,.35*scale);shape.quadraticCurveTo(.105*scale,.225*scale,.12*scale,.07*scale);shape.lineTo(.13*scale,-.09*scale);shape.quadraticCurveTo(.13*scale,-.15*scale,.085*scale,-.17*scale);shape.quadraticCurveTo(0,-.19*scale,-.085*scale,-.17*scale);shape.closePath();return shape;
}
function formalShoeGeometry(kind){
  if(kind==='upper'&&!sharedFormalShoeUpperGeometry){sharedFormalShoeUpperGeometry=new THREE.ExtrudeGeometry(formalShoeFootprint(),{depth:.13,steps:1,bevelEnabled:true,bevelSegments:2,bevelSize:.006,bevelThickness:.006});sharedFormalShoeUpperGeometry.rotateX(Math.PI/2);sharedFormalShoeUpperGeometry.computeVertexNormals();}
  if(kind==='sole'&&!sharedFormalShoeSoleGeometry){sharedFormalShoeSoleGeometry=new THREE.ExtrudeGeometry(formalShoeFootprint(1.08),{depth:.035,steps:1,bevelEnabled:false});sharedFormalShoeSoleGeometry.rotateX(Math.PI/2);sharedFormalShoeSoleGeometry.computeVertexNormals();}
  if(kind==='lace'&&!sharedFormalLaceGeometry)sharedFormalLaceGeometry=new THREE.CylinderGeometry(.0035,.0035,1,6);
  return kind==='upper'?sharedFormalShoeUpperGeometry:kind==='sole'?sharedFormalShoeSoleGeometry:sharedFormalLaceGeometry;
}
const HEAD_CENTER_Y = 1.68;
const HEAD_HALF_HEIGHT = .56 / 2;
const HEAD_SCALE = .91;
const UPPER_BODY_LIFT = PLAZA_CHARACTER_HEIGHT - HEAD_CENTER_Y - HEAD_HALF_HEIGHT * HEAD_SCALE;
const LEG_LENGTH = .36 + UPPER_BODY_LIFT + .31;
const THIGH_LENGTH = LEG_LENGTH / 2;
const SHIN_LENGTH = LEG_LENGTH / 2;
const ANKLE_ABOVE_SOLE = .07;
const STANDING_HIP_Y = LEG_LENGTH + ANKLE_ABOVE_SOLE;
const SEATED_HIP_ABOVE_CUSHION = .15;
const ACTION_LEG_RIG = {hip:STANDING_HIP_Y,ankle:ANKLE_ABOVE_SOLE,thigh:THIGH_LENGTH,shin:SHIN_LENGTH};
const seatFootrestY = seatTop => seatTop + SEATED_HIP_ABOVE_CUSHION - SHIN_LENGTH - ANKLE_ABOVE_SOLE;
const STANDING_TORSO_Y = 1.03;
const SKIRT_HEM_Y = .405;
const SKIRT_WAIST_Y = .795;
const SKIRT_HEIGHT = SKIRT_WAIST_Y - SKIRT_HEM_Y;
const SKIRT_TOP_RADIUS = .31;
const SKIRT_HEM_RADIUS = .46;

function createArmRig(side,skin,shirt,buttonMaterial){
  const shoulder=new THREE.Group(), elbow=new THREE.Group(), wrist=new THREE.Group();
  shoulder.position.set(.37*side,1.32,0);
  elbow.position.y=-UPPER_ARM;
  wrist.position.y=-FOREARM;
  shoulder.add(elbow);
  elbow.add(wrist);
  const box=(parent,width,height,depth,radius,material,y)=>{
    const mesh=new THREE.Mesh(roundedBoxGeometry(width,height,depth,radius,3),material);
    mesh.position.y=y;
    parent.add(mesh);
    return mesh;
  };
  const cloth=new THREE.MeshStandardMaterial({color:shirt,roughness:.82});
  const clavicle=new THREE.Mesh(new THREE.CapsuleGeometry(.082,.10,4,8),cloth);
  clavicle.visible=false;
  clavicle.castShadow=true;
  const upper=box(shoulder,.21,.250,.27,.048,cloth,-.120);
  const lower=box(elbow,.21,.245,.27,.046,cloth,-.108);
  const joint=box(elbow,.195,.10,.245,.047,cloth,0);
  const jersey=new THREE.MeshStandardMaterial({color:'#17191b',roughness:.88});
  const sleeve=box(shoulder,.27,.262,.315,.052,jersey,-.111);
  const sleeveEnd=box(elbow,.263,.108,.307,.042,jersey,-.039);
  const cuff=box(elbow,.275,.045,.32,.012,new THREE.MeshStandardMaterial({color:'#25282b',roughness:.78}),-.070);
  const gold=box(elbow,.275,.014,.322,.004,new THREE.MeshStandardMaterial({color:'#d5b45d',roughness:.72}),-.038);
  const formal=new THREE.MeshStandardMaterial({color:'#c8102e',roughness:.76});
  const formalParts=[box(shoulder,.245,.263,.305,.045,formal,-.113),
    box(elbow,.245,.248,.305,.045,formal,-.111),box(elbow,.23,.12,.288,.052,formal,0)];
  const sleeveButton=new THREE.Mesh(new THREE.CylinderGeometry(.012,.012,.006,10),buttonMaterial);
  sleeveButton.rotation.x=Math.PI/2;
  sleeveButton.position.set(-side*.04,-.185,.155);
  elbow.add(sleeveButton);
  for(const piece of [sleeve,sleeveEnd,cuff,gold,...formalParts,sleeveButton])piece.visible=false;
  for(const piece of [upper,lower,joint,sleeve,sleeveEnd,...formalParts])piece.castShadow=true;

  const restingHand=box(wrist,.18,.18,.20,.05,skin,-.085);
  const articulatedHand=new THREE.Group();
  articulatedHand.visible=false;
  wrist.add(articulatedHand);
  box(articulatedHand,.18,.095,.20,.043,skin,-.0425);
  const fingers=[];
  const digit=(x,y,width,length,angle=0)=>{
    const base=new THREE.Group(),tip=new THREE.Group();
    base.position.set(x,y,0);
    base.rotation.z=angle;
    const first=length*.55,second=length-first;
    tip.position.y=-first;
    box(base,width,first+.009,.068,.015,skin,-first/2);
    box(tip,width*.94,second+.008,.062,.013,skin,-second/2);
    base.add(tip);
    articulatedHand.add(base);
    fingers.push({base,tip,restAngle:angle});
  };
  [.070,.084,.081,.069].forEach((length,i)=>digit(side*(i-1.5)*.038,-.087,.041,length));
  digit(-side*.051,-.036,.042,.058,-side*.22);
  return {shoulder,elbow,wrist,clavicle,restY:1.32+UPPER_BODY_LIFT,cloth,skin,upper,lower,joint,sleeve,sleeveEnd,cuff,
    gold,formalParts,sleeveButton,restingHand,articulatedHand,fingers};
}

function shapeSkirt(geometry, dropAt) {
  const positions = geometry.attributes.position;
  const seated = positions.clone();
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const radius = Math.hypot(x, z);
    if (radius < 1e-6) continue;
    // Buffer attributes round the top ring's Y. Clamp before the fractional
    // power so those vertices still form a closed waist.
    const drop = THREE.MathUtils.clamp(dropAt(y), 0, 1);
    const angle = Math.atan2(x, z);
    const fold = (.012 * Math.cos(angle * 9) + .004 * Math.sin(angle * 5)) * drop ** 1.4;
    const pleat = 1 + fold / radius;
    const flare = THREE.MathUtils.smoothstep(drop, .14, .38);
    // Tuck the flatter waist inside the rounded shirt, then blend it into
    // the circular, pleated silhouette below the hips.
    const waist = (Math.abs(x / radius) ** 3 + Math.abs(z / radius) ** 3) ** (-1 / 3);
    const shapedX = x * pleat * THREE.MathUtils.lerp(.92 * waist, 1, flare);
    const shapedZ = z * pleat * THREE.MathUtils.lerp(.57 * waist, 1, flare);
    positions.setXYZ(i, shapedX, y, shapedZ);
    // When the knees come forward, drape the front of the skirt over them.
    const front = THREE.MathUtils.smoothstep(z / radius, .08, .86);
    const drape = .26 * front * THREE.MathUtils.smoothstep(drop, .08, .62);
    // The upper fabric covers the horizontal lap, then drops in front
    // of the knees. Pull the rear hem up onto the cushion behind it.
    const waistLift = .10 * (1 - THREE.MathUtils.smoothstep(drop, 0, .48));
    const lap = .25 * front * THREE.MathUtils.smoothstep(drop, .04, .27) *
      (1 - THREE.MathUtils.smoothstep(drop, .47, .96));
    const gather = .35 * Math.max(0, drop - .4) * (1 - front);
    seated.setXYZ(i, shapedX, y + waistLift + lap + gather, shapedZ + drape);
  }
  geometry.setAttribute('position', seated);
  geometry.computeVertexNormals();
  geometry.morphAttributes.normal = [geometry.attributes.normal.clone()];
  geometry.setAttribute('position', positions);
  geometry.computeVertexNormals();
  geometry.morphAttributes.position = [seated];
  return geometry;
}

function skirtGeometry() {
  const geometry = new THREE.CylinderGeometry(SKIRT_TOP_RADIUS, SKIRT_HEM_RADIUS, SKIRT_HEIGHT, 72, 6);
  return shapeSkirt(geometry, y => .5 - y / SKIRT_HEIGHT);
}

function skirtStripeGeometry(drop) {
  const radius = THREE.MathUtils.lerp(SKIRT_TOP_RADIUS, SKIRT_HEM_RADIUS, drop);
  const geometry = new THREE.TorusGeometry(radius + .003, .012, 6, 72);
  geometry.rotateX(Math.PI / 2);
  return shapeSkirt(geometry, y => drop - y / SKIRT_HEIGHT);
}

function trouserUpperLegGeometry(){
  if(sharedTrouserUpperLegGeometry)return sharedTrouserUpperLegGeometry;
  sharedTrouserUpperLegGeometry=roundedBoxGeometry(.25,THIGH_LENGTH+.02,.27,.045,3);return sharedTrouserUpperLegGeometry;
}
const THIRD_PERSON_DISTANCE = 9;
const MIN_ORBIT_DISTANCE = 5;
const PLAZA_MAX_CAMERA_DISTANCE = 32;
const TOWER_START_SECONDS=Object.freeze({north:2520,east:7620,west:16200,south:18540});
function faceGeometry(shape){
  const geometry=shape==='square'?roundedBoxGeometry(.58,HEAD_HALF_HEIGHT*2,.5,.07,5):new THREE.SphereGeometry(1,24,18);
  if(shape!=='square')geometry.scale(shape==='oval'?.27:.29,shape==='oval'?.36:.30,.255);
  const positions=geometry.attributes.position;
  const jaw=new Float32Array(positions.array.length),cheeks=new Float32Array(positions.array.length);
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i),y=positions.getY(i),z=positions.getZ(i);
    const front=THREE.MathUtils.smoothstep(z,.09,.21);
    const chin=front*(1-THREE.MathUtils.smoothstep(y,-.226,-.077));
    const cheek=front*Math.exp(-((Math.abs(x)-.148)**2)/.004-((y+.029)**2)/.004);
    jaw[3*i+1]=-.024*chin;
    jaw[3*i+2]=.006*chin;
    cheeks[3*i+1]=.013*cheek;
    cheeks[3*i+2]=.008*cheek;
  }
  geometry.morphTargetsRelative=true;
  geometry.morphAttributes.position=[new THREE.BufferAttribute(jaw,3),new THREE.BufferAttribute(cheeks,3)];
  return geometry;
}

function createFaceRig(pivot,head,eyes,restMouth){
  const expression=new THREE.Group();
  expression.position.copy(restMouth.position);
  expression.position.z+=.009;
  pivot.add(expression);

  const columns=13;
  const positions=new THREE.BufferAttribute(new Float32Array(columns*6),3);
  positions.setUsage(THREE.DynamicDrawUsage);
  const indices=[];
  for(let i=0;i<columns-1;i++){
    const top=i*2;
    indices.push(top,top+1,top+2,top+1,top+3,top+2);
  }
  const opening=new THREE.BufferGeometry();
  opening.setAttribute('position',positions);
  opening.setIndex(indices);
  const neutralLip=restMouth.material.color;
  const innerColor=new THREE.Color('#432019');
  const mouth=new THREE.Mesh(opening,new THREE.MeshBasicMaterial());
  mouth.frustumCulled=false;
  const makeOval=color=>new THREE.Mesh(new THREE.SphereGeometry(1,12,8),new THREE.MeshStandardMaterial({color,roughness:.82}));
  const teeth=makeOval('#f3e2cd');
  const tongue=makeOval('#b85f62');
  expression.add(mouth,teeth,tongue);
  expression.visible=false;

  const brows=eyes.map((eye,i)=>{
    const brow=makeOval('#372821');
    brow.position.set(eye.position.x,eye.position.y+.057,eye.position.z+.008);
    brow.scale.set(.023,.006,.007);
    brow.visible=false;
    pivot.add(brow);
    return {brow,restY:brow.position.y,side:i===0?-1:1};
  });
  return {
    acting:false,
    apply(angles,face,weight){
      this.acting=true;
      pivot.rotation.set(angles[0]*weight,angles[1]*weight,angles[2]*weight);
      const jaw=THREE.MathUtils.clamp((face.jaw??0)*weight,0,1);
      const smile=THREE.MathUtils.clamp((face.smile??0)*weight,0,1);
      const squint=(face.squint??0)*weight,smirk=(face.smirk??0)*weight,furrow=(face.furrow??0)*weight;
      head.morphTargetInfluences[0]=jaw;
      head.morphTargetInfluences[1]=Math.min(1,smile*.70+squint*.62);
      for(let i=0;i<eyes.length;i++){
        const {brow,restY,side}=brows[i];
        eyes[i].scale.y=1-squint*.78;
        brow.visible=smile+squint+furrow>.08;
        brow.scale.y=.006*THREE.MathUtils.smoothstep(smile+squint+furrow,.08,.4);
        brow.position.x=side*(Math.abs(eyes[i].position.x)-.014*furrow);
        brow.position.y=restY+.010*jaw+(.008+side*.006)*smirk-.024*furrow;
        brow.rotation.z=side*(.13*squint+.36*furrow)+.12*smirk;
      }
      expression.visible=jaw+smile+smirk>.015;
      restMouth.visible=!expression.visible;
      if(!expression.visible)return;
      const halfWidth=.0275+.030*smile;
      for(let i=0;i<columns;i++){
        const x=i/(columns-1)*2-1;
        const arch=1-x*x;
        const corner=(1-arch)*(.013*smile)+x*.011*smirk;
        positions.setXYZ(i*2,halfWidth*x,corner+(.006+.010*jaw)*arch,.004*arch);
        positions.setXYZ(i*2+1,halfWidth*x,corner-(.006+.044*jaw)*arch,.004*arch);
      }
      positions.needsUpdate=true;
      mouth.material.color.copy(neutralLip).lerp(innerColor,Math.min(1,jaw*3.3+smile*.30));
      teeth.visible=jaw>.26;
      teeth.scale.set(halfWidth*.68,.0065*jaw,.003);
      teeth.position.set(0,.004+.003*jaw,.006);
      tongue.visible=jaw>.51;
      tongue.scale.set(halfWidth*.48,.010*jaw,.003);
      tongue.position.set(0,-.028*jaw,.006);
    },
    reset(){
      this.acting=false;
      pivot.rotation.set(0,0,0);
      head.morphTargetInfluences.fill(0);
      for(let i=0;i<eyes.length;i++){
        eyes[i].scale.y=1;
        brows[i].brow.visible=false;
      }
      expression.visible=false;
      restMouth.visible=true;
    }
  };
}
const garmentTextureCache=new Map();
const garmentCanvasCache=new Map(),referenceImageCache=new Map(),garmentRefreshListeners=new Set();
let sharedJerseyGeometry=null,sharedTrouserUpperLegGeometry=null;
function garmentTexture(key,draw){if(garmentTextureCache.has(key))return garmentTextureCache.get(key);const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;draw(canvas.getContext('2d'));const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.needsUpdate=true;garmentTextureCache.set(key,texture);return texture;}
function drawJerseyTexture(itemId,side){return garmentTexture(`${itemId}:${side}`,ctx=>{
  const year=itemId.match(/20\d\d/)?.[0]||'2023',white=year==='2024',gold='#d5b45d',red='#c9233d';
  ctx.fillStyle=white?'#f5f4f1':'#17191b';ctx.fillRect(0,0,512,512);
  if(year==='2023'){
    if(side==='front'){
      ctx.strokeStyle='#303438';ctx.lineWidth=3;for(let y=-100;y<600;y+=30){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(512,y-90);ctx.stroke();ctx.beginPath();ctx.moveTo(0,y+14);ctx.lineTo(512,y-76);ctx.stroke();}
      ctx.strokeStyle=gold;ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(10,30);ctx.lineTo(160,90);ctx.moveTo(502,30);ctx.lineTo(352,90);ctx.stroke();
      ctx.fillStyle='#f5f5f5';ctx.font='bold 70px Arial';ctx.textAlign='center';ctx.fillText('ifland',256,290);ctx.font='bold 25px Arial';ctx.fillStyle=gold;ctx.fillText('T1  â—‡  T1',256,150);ctx.fillText('GALSTUDIO',185,190);ctx.fillText('T1',332,190);
      ctx.strokeStyle='#e5e5e5';ctx.lineWidth=10;ctx.beginPath();ctx.arc(256,186,27,0,Math.PI*2);ctx.stroke();ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(256,159);ctx.lineTo(256,211);ctx.moveTo(233,199);ctx.lineTo(278,173);ctx.moveTo(234,173);ctx.lineTo(279,199);ctx.stroke();
      ctx.fillStyle='#c7a65a';ctx.fillRect(390,420,46,58);ctx.fillStyle='#16191b';ctx.font='18px Arial';ctx.fillText('T1',413,455);
    }else{
      ctx.strokeStyle=gold;ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(24,42);ctx.lineTo(256,86);ctx.lineTo(488,42);ctx.stroke();
      ctx.fillStyle='#eceeef';ctx.textAlign='center';ctx.font='bold 29px Arial';ctx.fillText('LEGA',256,142);ctx.font='bold 23px Arial';ctx.fillText('SK telecom',256,190);
      ctx.strokeStyle=gold;ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(48,155);ctx.lineTo(155,500);ctx.stroke();
      ctx.fillStyle='#292d30';ctx.beginPath();ctx.moveTo(378,0);ctx.lineTo(512,0);ctx.lineTo(512,512);ctx.lineTo(408,512);ctx.closePath();ctx.fill();ctx.strokeStyle='#454a4d';ctx.lineWidth=2;for(let y=20;y<512;y+=28){ctx.beginPath();ctx.moveTo(410,y);ctx.lineTo(512,y+28);ctx.stroke();}
      ctx.fillStyle='#dc293d';ctx.fillRect(0,35,18,62);ctx.fillRect(494,35,18,62);
    }
  }else if(year==='2024'){
    if(side==='front'){
      ctx.fillStyle=red;ctx.fillRect(150,0,212,38);ctx.fillRect(164,0,184,15);
      ctx.strokeStyle=red;ctx.lineWidth=8;for(const x of [334,367,400]){ctx.beginPath();ctx.moveTo(x,132);ctx.lineTo(x,480);ctx.stroke();}
      ctx.fillStyle='#181b20';ctx.fillRect(0,468,118,44);ctx.fillRect(394,468,118,44);ctx.strokeStyle='#17191b';ctx.lineWidth=10;ctx.beginPath();ctx.moveTo(0,76);ctx.lineTo(512,76);ctx.stroke();
      ctx.fillStyle='#24272b';ctx.textAlign='center';ctx.font='bold 24px Arial';ctx.fillText('GALSTUDIO',120,176);ctx.fillText('T1',385,176);ctx.font='18px Arial';ctx.fillText('Mercedes-Benz',255,180);
      ctx.fillStyle='#c82940';ctx.fillRect(0,65,20,32);ctx.fillRect(492,65,20,32);
    }else{
      ctx.strokeStyle='#bd3345';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(35,52);ctx.quadraticCurveTo(256,152,477,52);ctx.stroke();
      ctx.strokeStyle=red;ctx.lineWidth=7;for(const x of [224,245,267,288]){ctx.beginPath();ctx.moveTo(x,210);ctx.lineTo(x,478);ctx.stroke();}
      ctx.fillStyle='#202328';ctx.textAlign='center';ctx.font='bold 25px Arial';ctx.fillText('LEGA',256,140);ctx.font='bold 22px Arial';ctx.fillText('SK telecom',256,177);
      ctx.fillStyle='#171a1e';ctx.beginPath();ctx.moveTo(0,423);ctx.lineTo(112,470);ctx.lineTo(112,512);ctx.lineTo(0,512);ctx.fill();ctx.beginPath();ctx.moveTo(512,423);ctx.lineTo(400,470);ctx.lineTo(400,512);ctx.lineTo(512,512);ctx.fill();
    }
  }else{
    if(side==='front'){
      ctx.strokeStyle=gold;ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(18,45);ctx.lineTo(180,92);ctx.moveTo(494,45);ctx.lineTo(332,92);ctx.stroke();
      ctx.fillStyle='#f4f0e6';ctx.font='bold 20px Arial';ctx.textAlign='center';ctx.fillText('T1',112,124);ctx.fillText('T1',400,124);
      ctx.strokeStyle='#e6e2d9';ctx.lineWidth=8;ctx.beginPath();ctx.arc(203,152,31,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#d9d6ce';ctx.font='bold 34px Arial';ctx.fillText('â—‰',203,164);
      ctx.fillStyle='#f1ede3';ctx.font='bold 36px Arial';ctx.fillText('AMBALA',315,166);
      ctx.strokeStyle='#282c30';ctx.lineWidth=2;for(let y=190;y<500;y+=32){ctx.beginPath();ctx.moveTo(160,y);ctx.lineTo(370,y);ctx.stroke();}
      ctx.fillStyle='#bc1e38';ctx.fillRect(0,42,19,65);ctx.fillRect(493,42,19,65);
    }else{
      ctx.strokeStyle=gold;ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(24,45);ctx.lineTo(256,88);ctx.lineTo(488,45);ctx.stroke();
      ctx.fillStyle=gold;ctx.textAlign='center';ctx.font='bold 38px Arial';ctx.fillText('FAKER',256,224);
      ctx.strokeStyle='#393d40';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(256,86);ctx.lineTo(256,512);ctx.stroke();
      ctx.fillStyle='#ece8df';ctx.font='bold 21px Arial';ctx.fillText('T1',256,126);
      ctx.fillStyle='#bd1e38';ctx.fillRect(0,40,18,64);ctx.fillRect(494,40,18,64);
    }
  }
});}
function drawFormalTexture(side,color){return garmentTexture(`formal:${side}:${color}`,ctx=>{
  // Tailored red blazer cloth, not a projection of the product photo. The
  // photo informs the cut and panel placement; the jacket remains volumetric.
  ctx.fillStyle=color;ctx.fillRect(0,0,512,512);
  const seam=(points,width=5,stroke='#841027')=>{ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);for(const [x,y] of points.slice(1))ctx.lineTo(x,y);ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();};
  if(side==='front'){
    // Dark inner shirt/lining opening with the characteristic open red lapels.
    ctx.fillStyle='#303943';ctx.beginPath();ctx.moveTo(191,0);ctx.lineTo(321,0);ctx.lineTo(294,255);ctx.lineTo(256,360);ctx.lineTo(218,255);ctx.closePath();ctx.fill();
    ctx.fillStyle='#f8f7f3';ctx.beginPath();ctx.moveTo(232,0);ctx.lineTo(280,0);ctx.lineTo(256,244);ctx.closePath();ctx.fill();
    // Interior facing and restrained tailoring seams.
    seam([[196,8],[224,117],[256,191],[288,117],[316,8]],4,'#df5264');
    seam([[42,40],[72,420],[128,490]],3,'#e1465a');seam([[470,40],[440,420],[384,490]],3,'#e1465a');
    // Welt breast pocket and lower flap pockets.
    ctx.fillStyle='#9d1730';ctx.fillRect(344,196,84,13);ctx.fillStyle='#df5264';ctx.fillRect(344,196,84,4);
    for(const x of [52,366]){ctx.fillStyle='#b51d38';ctx.beginPath();ctx.moveTo(x,337);ctx.lineTo(x+96,337);ctx.lineTo(x+89,381);ctx.lineTo(x+5,381);ctx.closePath();ctx.fill();ctx.fillStyle='#e34a5e';ctx.fillRect(x+3,337,90,4);}
  }else{
    // Clean back with center seam, shoulder seams and shaped side panels.
    seam([[256,6],[256,506]],6,'#8e1730');seam([[120,28],[184,80],[196,492]],4,'#a51a34');seam([[392,28],[328,80],[316,492]],4,'#a51a34');
    seam([[104,70],[184,96]],3,'#e34a5e');seam([[408,70],[328,96]],3,'#e34a5e');
    seam([[126,455],[194,475],[256,480],[318,475],[386,455]],3,'#e34a5e');
  }
});}
function sixFaceMaterials(makeMaterial){return Array.from({length:6},()=>makeMaterial());}
function applyBoxTextures(materials,baseColor,front=null,back=null){for(const material of materials){material.map=null;material.color.set(baseColor);material.needsUpdate=true;}if(front){materials[4].map=front;materials[4].color.set('#ffffff');materials[4].needsUpdate=true;}if(back){materials[5].map=back;materials[5].color.set('#ffffff');materials[5].needsUpdate=true;}}
function cachedImage(url){if(referenceImageCache.has(url))return referenceImageCache.get(url);const image=new Image();image.src=url;referenceImageCache.set(url,image);return image;}
function knockOutConnectedWhite(ctx,baseColor){const image=ctx.getImageData(0,0,512,512),data=image.data,seen=new Uint8Array(512*512),queue=new Int32Array(512*512);let head=0,tail=0;const isWhite=i=>data[i*4]>238&&data[i*4+1]>238&&data[i*4+2]>238&&Math.max(data[i*4],data[i*4+1],data[i*4+2])-Math.min(data[i*4],data[i*4+1],data[i*4+2])<18;const add=i=>{if(!seen[i]&&isWhite(i)){seen[i]=1;queue[tail++]=i;}};for(let x=0;x<512;x++){add(x);add(511*512+x);}for(let y=0;y<512;y++){add(y*512);add(y*512+511);}while(head<tail){const i=queue[head++],x=i%512,y=(i/512)|0;data[i*4]=parseInt(baseColor.slice(1,3),16);data[i*4+1]=parseInt(baseColor.slice(3,5),16);data[i*4+2]=parseInt(baseColor.slice(5,7),16);if(x)add(i-1);if(x<511)add(i+1);if(y)add(i-512);if(y<511)add(i+512);}ctx.putImageData(image,0,0);}
function drawReferenceJerseyTexture(itemId,side){
  const key=`reference:${itemId}:${side}`;
  if(garmentTextureCache.has(key))return garmentTextureCache.get(key);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d'),year=itemId.match(/20\d\d/)?.[0]||'2023',white=year==='2024';
  const base=white?'#f4f3f0':'#17191b';ctx.fillStyle=base;ctx.fillRect(0,0,512,512);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.needsUpdate=true;garmentTextureCache.set(key,texture);
  const source=year==='2023'?'t1-jersey-2023.png':year==='2024'?'t1-jersey-2024.jpg':'t1-jersey-2025.png';
  const image=cachedImage(`/assets/clothing-references/${source}`);
  // Crop the torso panel rather than projecting the whole flat product photo
  // (including its background and sleeve silhouette) over the 3D shirt body.
  const panels={
    '2023':{front:[151,140,254,306],back:[151,510,254,359]},
    '2024':{front:[103,62,172,183],back:[103,330,172,190]},
    '2025':{front:[54,21,84,120],back:[54,183,84,120]}
  };
  const paint=()=>{if(!image.complete||!image.naturalWidth)return;const [sx,sy,sw,sh]=panels[year][side];ctx.fillStyle=base;ctx.fillRect(0,0,512,512);ctx.drawImage(image,sx,sy,sw,sh,0,0,512,512);if(!white)knockOutConnectedWhite(ctx,base);
    // Remove only the photographed collar at the very top of each jersey
    // texture. The fabric continues to the neck; the avatar's short skin neck
    // remains visible above it, like the supplied red-shirt reference.
    ctx.fillStyle=base;ctx.beginPath();ctx.moveTo(190,0);ctx.lineTo(322,0);ctx.quadraticCurveTo(318,28,256,42);ctx.quadraticCurveTo(194,28,190,0);ctx.closePath();ctx.fill();
    if(year==='2025'&&side==='back'){ctx.fillStyle=base;ctx.fillRect(126,103,260,82);}texture.needsUpdate=true;for(const refresh of garmentRefreshListeners)refresh();};
  image.addEventListener('load',paint,{once:true});if(image.complete&&image.naturalWidth)paint();
  return texture;
}
function drawMUJerseyTexture(outfitId,side,baseColor,number,playerName='',showName=true,texture){
  const home=outfitId==='mu_kit_home',base=baseColor|| (home?'#d20b2f':'#0860bd'),canvas=texture?.image||document.createElement('canvas');
  if(!canvas.width){canvas.width=512;canvas.height=512;}
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,512,512);ctx.fillStyle=base;ctx.fillRect(0,0,512,512);
  texture=texture||new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.needsUpdate=true;
  if(side==='back'){
    const outline=home?'#8e071e':'#064687';ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
    const jerseyNumber=String(number||'').trim().replace(/\D/g,'').slice(0,3);
    if(jerseyNumber){const maxWidth=300;ctx.font='bold 166px Arial';const measured=ctx.measureText(jerseyNumber).width,fontSize=Math.max(92,Math.min(166,166*maxWidth/Math.max(1,measured)));ctx.font=`bold ${fontSize}px Arial`;ctx.lineWidth=Math.max(8,fontSize*.085);ctx.strokeStyle=outline;ctx.strokeText(jerseyNumber,256,282,maxWidth);ctx.fillStyle='#ffffff';ctx.fillText(jerseyNumber,256,282,maxWidth);}
    const name=showName?String(playerName||'').trim().slice(0,24):'';
    if(name){const maxWidth=420;ctx.font='bold 48px Arial';const measured=ctx.measureText(name).width,fontSize=Math.max(20,Math.min(48,48*maxWidth/Math.max(1,measured)));ctx.font=`bold ${fontSize}px Arial`;ctx.lineWidth=Math.max(3,fontSize*.11);ctx.strokeStyle=outline;ctx.strokeText(name,256,88,maxWidth);ctx.fillStyle='#ffffff';ctx.fillText(name,256,88,maxWidth);}
    ctx.restore();texture.needsUpdate=true;return texture;
  }
  const image=cachedImage(`/assets/clothing-references/${home?'mu-home-front.png':'mu-away-front.png'}`);
  const panel=home?[150,86,382,654]:[146,88,395,662];
  const marks=home?{brand:[190,194,74,32],crest:[384,153,88,82],symbol:[282,240,84,80],sponsor:[194,343,263,52]}:{brand:[214,190,54,34],crest:[404,163,82,78],symbol:[301,245,84,84],sponsor:[220,352,254,52]};
  const paint=()=>{if(!image.complete||!image.naturalWidth)return;const [sx,sy,sw,sh]=panel,drawW=512*sw/sh,x=(512-drawW)/2;ctx.clearRect(0,0,512,512);ctx.fillStyle=base;ctx.fillRect(0,0,512,512);
    const place=([rx,ry,rw,rh])=>({x:x+(rx-sx)/sh*512,y:(ry-sy)/sh*512,w:rw/sh*512,h:rh/sh*512});
    const whiteMark=(crop,dest)=>{const temp=document.createElement('canvas');temp.width=crop[2];temp.height=crop[3];const tc=temp.getContext('2d');tc.drawImage(image,...crop,0,0,crop[2],crop[3]);const pixels=tc.getImageData(0,0,temp.width,temp.height),data=pixels.data;for(let i=0;i<data.length;i+=4){const hi=Math.max(data[i],data[i+1],data[i+2]),lo=Math.min(data[i],data[i+1],data[i+2]);if(hi>150&&hi-lo<58)data[i+3]=Math.round(data[i+3]*THREE.MathUtils.clamp((hi-135)/75,0,1));else data[i+3]=0;}tc.putImageData(pixels,0,0);const target=dest||place(crop);ctx.drawImage(temp,target.x,target.y,target.w,target.h);};
    whiteMark(marks.brand,{x:126,y:86,w:64,h:28});
    whiteMark(marks.symbol,{x:224,y:143,w:64,h:61});
    whiteMark(marks.sponsor,{x:116,y:210,w:280,h:56});
    const crop=marks.crest,crest={x:322,y:83,w:68,h:64};ctx.save();ctx.beginPath();ctx.moveTo(crest.x+crest.w*.5,crest.y);ctx.quadraticCurveTo(crest.x+crest.w*.96,crest.y+crest.h*.05,crest.x+crest.w*.94,crest.y+crest.h*.34);ctx.lineTo(crest.x+crest.w*.86,crest.y+crest.h*.72);ctx.quadraticCurveTo(crest.x+crest.w*.5,crest.y+crest.h*1.04,crest.x+crest.w*.14,crest.y+crest.h*.72);ctx.lineTo(crest.x+crest.w*.06,crest.y+crest.h*.34);ctx.quadraticCurveTo(crest.x+crest.w*.04,crest.y+crest.h*.05,crest.x+crest.w*.5,crest.y);ctx.closePath();ctx.clip();ctx.drawImage(image,...crop,crest.x,crest.y,crest.w,crest.h);ctx.restore();
    texture.needsUpdate=true;for(const refresh of garmentRefreshListeners)refresh();};
  image.addEventListener('load',paint,{once:true});if(image.complete&&image.naturalWidth)paint();
  return texture;
}
function drawShortsNumber(userData,number,enabled=false){
  const ctx=userData.shortsNumberCanvas.getContext('2d');ctx.clearRect(0,0,256,256);
  const value=String(number||'').replace(/\D/g,'').slice(0,3);
  if(value&&enabled){ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 174px Arial';const measured=ctx.measureText(value).width,fontSize=Math.min(174,174*220/Math.max(1,measured));ctx.font=`bold ${fontSize}px Arial`;ctx.lineJoin='round';ctx.lineWidth=Math.max(9,fontSize*.1);ctx.strokeStyle='#17202d';ctx.strokeText(value,128,128,220);ctx.fillStyle='#ffffff';ctx.fillText(value,128,128,220);}
  userData.shortsNumberTexture.needsUpdate=true;userData.shortsNumber.visible=!!value&&enabled;
}
function disposeAvatarTextures(avatar){const data=avatar?.userData;if(!data)return;for(const texture of [data.muJerseyFront,data.muJerseyBack,data.shortsNumberTexture])texture?.dispose();}
function jerseyGarmentGeometry(){
  if(sharedJerseyGeometry)return sharedJerseyGeometry;
  // The shirt body has a volumetric torso silhouette; sleeves are separate
  // articulated meshes attached to the character's animated upper arms.
  sharedJerseyGeometry=roundedBoxGeometry(.665,.65,.445,.095,7);return sharedJerseyGeometry;
}
function integratedNeckGeometry(){
  const geometry=new THREE.CylinderGeometry(.085,.11,.105,16,6,false),positions=geometry.attributes.position,index=geometry.index.array,skinIndices=[],fabricIndices=[];
  for(let i=0;i<index.length;i+=3){const ids=[index[i],index[i+1],index[i+2]],centerY=(positions.getY(ids[0])+positions.getY(ids[1])+positions.getY(ids[2]))/3,target=centerY<-.035?fabricIndices:skinIndices;target.push(...ids);}
  const ordered=[...skinIndices,...fabricIndices];geometry.setIndex(ordered);geometry.clearGroups();geometry.addGroup(0,skinIndices.length,0);geometry.addGroup(skinIndices.length,fabricIndices.length,1);return geometry;
}

const GATHERING_CEILING_HEIGHT = 12;
const GATHERING_MAX_CAMERA_DISTANCE = 19;

function t1LogoGeometry(displayWidth, thickness) {
  // Paths from the supplied T1_esports_logo.svg.
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 118.62">
    <path d="m96.307 69.753c8.3784 11.447 18.881 12.037 18.881 12.037h18.291l8.2604-12.037z"/>
    <path d="m73.414 51.698c8.3784 11.447 18.881 12.037 18.881 12.037h53.575l8.2604-12.037z"/>
    <path d="m50.639 33.643c8.3784 11.447 18.881 12.037 18.881 12.037h88.741l8.2604-12.037z"/>
    <path d="m8.9828 3.5518c16.875 22.893 37.762 24.073 37.762 24.073h131.22l-43.544 63.369c-8.7324 12.627 12.627 24.073 12.627 24.073l60.183-87.442s20.887-1.1801 37.762-24.073z"/>
    <path d="m291.02 3.5518h-29.266c-16.875 22.893-37.762 24.073-37.762 24.073h21.241l-43.544 63.369c-8.7324 12.627 12.627 24.073 12.627 24.073z"/>
  </svg>`;
  const shapes=new SVGLoader().parse(svg).paths.flatMap(path=>SVGLoader.createShapes(path));
  const geometry=new THREE.ExtrudeGeometry(shapes,{depth:thickness,bevelEnabled:false,curveSegments:12});
  geometry.computeBoundingBox();
  const width=geometry.boundingBox.max.x-geometry.boundingBox.min.x;
  const scale=displayWidth/width;
  return geometry.center().scale(scale,scale,1).rotateX(Math.PI).translate(0,0,thickness/2);
}

export class World3D {
  constructor(container,onSeat,onTicket,{suspended=false}={}) {
    this.displayFont = getComputedStyle(document.documentElement).getPropertyValue('--display-font').trim();
    this.container=container;this.onSeat=onSeat;this.onTicket=onTicket;
    this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));this.renderer.setSize(innerWidth,innerHeight);this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;container.appendChild(this.renderer.domElement);this.cssRenderer=new CSS3DRenderer();this.cssRenderer.domElement.className='three-css3d-renderer';this.cssRenderer.setSize(innerWidth,innerHeight);Object.assign(this.cssRenderer.domElement.style,{position:'absolute',inset:'0',overflow:'hidden',pointerEvents:'none'});container.appendChild(this.cssRenderer.domElement);this.cssScene=new THREE.Scene();this.cinemaSurface=document.getElementById('cinemaVideoSurface');this.cinemaSurfaceObject=null;this.occlusionDepthMaterial=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});this.occlusionDepthTarget=null;this.occlusionBufferSize=new THREE.Vector2();this.occlusionReadback=new Uint8Array(0);this.occlusionMaskSize={width:160,height:90};this.occlusionUpdateAt=0;
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#102943');this.scene.fog=new THREE.Fog('#102943',35,100);
    this.camera=new THREE.PerspectiveCamera(60,innerWidth/innerHeight,.1,180);this.camera.position.set(0,5,12);this.wideFov=90;
    this.clock=new THREE.Clock();this.keys={};this.keyOrder={};this.keyHeading={};this.towerApiLoader=null;this.sTurnRequested=false;this.turnAround=null;this.pointer={down:false,x:0,y:0,yaw:0,pitch:.2};this.cameraDistance=9;this.cameraDistanceLimit=9;this.cameraMode='third';this.cameraOrbitEnabled=true;this.cameraTargetBias=new THREE.Vector3();this.cameraDistanceTarget=9;this.local=null;this.remote=new Map();this.seats=[];this.mode='plaza';this.ticket=null;this.localSeat=null;this.localBench=null;this.benches=[];this.preview=null;this.cameraObstacles=[];this.cameraProxyGeometry=new THREE.BoxGeometry(.82,1.55,.98);this.cameraProxyMaterial=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:THREE.DoubleSide});this.solidColliders=[];this.cameraRay=new THREE.Raycaster();this.cameraCheckAt=0;this.seatPath=null;
    this.eventChairs=new Map();
    this.renderer.localClippingEnabled=true;
    this.makeLights();this.animate=this.animate.bind(this);this.lastMove=0;
    if(suspended)this.clearWorld();else this.makePlaza();
    this.setSuspended(suspended);
    this.renderer.domElement.tabIndex=0;this.renderer.domElement.setAttribute('aria-label','Cinema 3D');this.renderer.domElement.style.outline='none';
    addEventListener('resize',()=>this.resize());
    const movementKeys=new Set([...DIRECTION_KEYS,'ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','ControlLeft','ControlRight','Space']);
    this.sceneTouch=createSceneTouch({allowed:()=>this.touchInputAllowed?.(),move:input=>this.setTouchStick(input),
      look:(x,y)=>this.dragTouchLook(x,y),
      zoom:delta=>this.zoom(delta,{touch:true}),tap:event=>this.tapScene(event)});
    addEventListener('keydown',e=>{
      if(e.defaultPrevented||this.gameplayKeyboardBlocked?.(e)||this.renderer.domElement.closest('[inert]')||
        !movementKeys.has(e.code)||e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
      if(e.code==='Space'&&e.target?.closest?.('button,a,[role="button"]'))return;
      e.preventDefault();
      if(e.code==='Space'&&!e.repeat)this.requestJump();
      if(!e.repeat&&DIRECTION_KEYS.includes(e.code)){
        this.keyOrder[e.code]=performance.now();this.keyHeading[e.code]=this.movementHeadingForKey(e.code);
      }
      this.keys[e.code]=true;
    },true);
    addEventListener('keyup',e=>{
      this.keys[e.code]=false;delete this.keyOrder[e.code];delete this.keyHeading[e.code];
      if(e.code.startsWith('Shift')&&!this.keys.ShiftLeft&&!this.keys.ShiftRight)this.sprintSuppressed=false;
    },true);
    addEventListener('blur',()=>this.resetControls());
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.resetControls();});
    // In cinema iframe mode the canvas lets pointer events through to the
    // player. The uncovered part of the room hits the scene container instead.
    const onSceneInput = (type, handle, options) => {
      container.addEventListener(type, event => {
        if (event.target === this.renderer.domElement ||
            (event.target === container && container.classList.contains('cinema-iframe-mode'))) handle(event);
      }, options);
    };
    onSceneInput('pointerdown',e=>{
      if(e.dismissedGameplayPanel){this.ignoreTouchClickUntil=performance.now()+750;return;}
      if(e.pointerType==='touch'){
        this.ignoreTouchClickUntil=performance.now()+750;
        this.sceneTouch.start(e,this.touchButtonPressed?.());
        return;
      }
      this.ignoreTouchClickUntil=0;
      this.pointer.dragged=false;
      if(e.button!==0||!this.cameraOrbitEnabled||this.spotlightPick)return;
      this.focusControls();
      Object.assign(this.pointer,{down:true,id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY});
      e.target.setPointerCapture(e.pointerId);
    });
    onSceneInput('pointermove',e=>{
      if(e.pointerType==='touch'){
        this.sceneTouch.update(e);
      }else if(this.pointer.down&&this.pointer.id===e.pointerId){
        this.pointer.dragged||=Math.hypot(e.clientX-this.pointer.startX,e.clientY-this.pointer.startY)>6;
        this.rotateCamera(e.clientX-this.pointer.x,e.clientY-this.pointer.y);
        this.pointer.x=e.clientX;this.pointer.y=e.clientY;
      }
    });
    const finishPointer=(e,tap)=>{
      if(e.pointerType!=='touch'){
        if(this.pointer.id===e.pointerId)this.pointer.down=false;
        return;
      }
      this.ignoreTouchClickUntil=performance.now()+750;
      this.sceneTouch.finish(e,tap);
    };
    onSceneInput('pointerup',e=>finishPointer(e,true));
    onSceneInput('pointercancel',e=>finishPointer(e,false));
    onSceneInput('lostpointercapture',e=>finishPointer(e,false));
    onSceneInput('wheel',e=>{if(this.cameraMode==='first')return;e.preventDefault();this.zoom(-Math.sign(e.deltaY));},{passive:false});
    onSceneInput('click',e=>{
      if(this.pointer.dragged||e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents||performance.now()<(this.ignoreTouchClickUntil??0))return;
      this.pick(e);
    });
    document.addEventListener('focusin',e=>{
      if(!e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
      this.clearKeyboardInput();this.cancelTapNavigation();this.cancelTouchCamera();
    });
  }
  setSuspended(suspended){
    if(this.suspended===suspended)return;
    this.suspended=suspended;
    if(suspended){cancelAnimationFrame(this.frame);this.resetControls();}
    else{this.clock.start();this.frame=requestAnimationFrame(this.animate);}
  }
  rotateCamera(dx,dy){
    this.pointer.yaw-=dx*.005;
    const first=this.cameraMode==='first',gathering=this.mode==='gathering';
    if(first){
      this.seatLookPending=false;
      const center=this.seatLookYaw??0;
      this.pointer.yaw=THREE.MathUtils.clamp(this.pointer.yaw,center-1.95,center+1.95);
    }
    const min=first?(gathering?-1.18:-.48):(gathering?-1.50:.06);
    const max=first?(gathering?1.42:.76):(gathering?1.32:.72);
    this.pointer.pitch=THREE.MathUtils.clamp(this.pointer.pitch+dy*.003,min,max);
  }
  dragTouchLook(dx,dy){
    if(this.spotlightPick)return;
    if(this.cameraMode==='wide'){
      this.plazaTouchLook=this.cameraPresetTarget?.clone();
      this.cameraPresetTarget=null;this.cameraMode=this.cameraPresetName='third';this.cameraOrbitEnabled=true;
      this.onTouchCameraChanged?.();
    }
    if(this.cameraOrbitEnabled)this.rotateCamera(dx,dy);
  }
  requestJump(){
    if(!this.local||this.seatAction||this.local.userData.wheelchairId||this.local.userData.action?.kind==='jumpControl'||
      this.roomId===T1_CINEMA_ID&&inMeditation(this.local.position.x,this.local.position.z)&&
      Math.abs(this.local.position.x-MEDITATION_STEP_X)<1.05)return;
    this.seatPath=null;
    this.onJump?.();
  }
  cancelTouchCamera(){
    this.sceneTouch?.clear();
  }
  setTouchStick(input){
    if(input)this.cancelTapNavigation();
    this.touchStick=input?.moving?input:null;
    this.onTouchStick?.(input&&{...input,fast:input.fast&&this.canTouchSprint()&&!this.sprintSuppressed});
  }
  cancelTapNavigation(){
    if(this.seatPath?.tap)this.seatPath=null;
  }
  clearKeyboardInput(){
    this.keys=Object.create(null);this.keyOrder=Object.create(null);this.keyHeading=Object.create(null);
    this.sprintSuppressed=false;
  }
  setGraphicsQuality(mode){
    this.graphicsQuality=mode==='performance'?'performance':'high';
    const high=this.graphicsQuality==='high';
    this.renderer.setPixelRatio(high?Math.min(2,Math.max(1.25,devicePixelRatio)):Math.min(1,devicePixelRatio*.82));
    this.applySceneGraphicsQuality();
  }
  applySceneGraphicsQuality(){
    const high=this.graphicsQuality!=='performance', size=high?1536:512;
    const anisotropy=Math.min(high?8:2,this.renderer.capabilities.getMaxAnisotropy()), textures=new Set();
    this.scene.traverse(object=>{
      if(object.userData.performanceOptional)object.visible=high;
      if(object.isLight&&object.castShadow&&object.shadow.mapSize.x!==size){
        object.shadow.map?.dispose();
        object.shadow.map=null;
        object.shadow.mapSize.set(size,size);
        object.shadow.needsUpdate=true;
      }
      const materials=Array.isArray(object.material)?object.material:[object.material];
      for(const material of materials){
        const map=material?.map;
        if(map?.generateMipmaps&&!map.isVideoTexture)textures.add(map);
      }
    });
    for(const texture of textures)if(texture.anisotropy!==anisotropy){
      texture.anisotropy=anisotropy;
      texture.needsUpdate=true;
    }
  }
  mat(color,roughness=.8){return new THREE.MeshStandardMaterial({color,roughness});}
  applyWideCameraFov(){const base=this.wideFov||90,aspect=Math.max(.35,this.camera.aspect||innerWidth/innerHeight),vertical=2*Math.atan(Math.tan(base*Math.PI/360)*(16/9)/aspect)*180/Math.PI;this.camera.fov=THREE.MathUtils.clamp(vertical,28,120);this.camera.updateProjectionMatrix();}
  keepCameraInsideCinema(position){
    if(this.mode==='gathering'){
      const {minX,maxX,minZ,maxZ}=GATHERING_BOUNDS;
      position.clamp(new THREE.Vector3(minX+.35,gatheringFloorHeight(position.x,position.z)+.28,minZ+.35),
        new THREE.Vector3(maxX-.35,GATHERING_CEILING_HEIGHT-.4,maxZ-.35));
      return position;
    }
    if(this.mode!=='cinema')return position;
    const player=this.local?.position;
    if(this.roomId===T1_CINEMA_ID&&player){
      const active=inMeditation(player.x,player.z),entry=MEDITATION_ENTRY,room=MEDITATION_ROOM;
      const near=Math.abs(player.x-entry.x)<3.15&&Math.abs(player.z-entry.z)<1.27;
      if((active||near)&&position.x<entry.x+.43&&position.x>room.maxX-.14){
        position.z=THREE.MathUtils.clamp(position.z,entry.z-entry.half+.15,entry.z+entry.half-.15);
        position.y=THREE.MathUtils.clamp(position.y,.18,3.35);
        return position;
      }
      if(active){
        position.x=THREE.MathUtils.clamp(position.x,room.minX+.15,room.maxX-.14);
        position.z=THREE.MathUtils.clamp(position.z,room.minZ+.15,room.maxZ-.15);
        position.y=THREE.MathUtils.clamp(position.y,.18,room.height-.15);
        return position;
      }
    }
    if(this.icu&&player){
      const near=Math.abs(player.z-ICU_ENTRY_Z)<1.27&&Math.abs(player.x-ICU_ENTRY_X)<3.15;
      const inWard=inIcu(player.x,player.z);
      if(near||inWard){
        const crossing=position.x>ICU_ENTRY_X-.43&&position.x<ICU_ROOM.minX+.14;
        if(crossing){
          position.z=THREE.MathUtils.clamp(position.z,ICU_PASSAGE.minZ+.15,ICU_PASSAGE.maxZ-.15);
          position.y=THREE.MathUtils.clamp(position.y,.18,3.35);
          return position;
        }
        if(inWard&&position.x>=ICU_ROOM.minX){
          position.x=THREE.MathUtils.clamp(position.x,ICU_ROOM.minX,ICU_BOUNDS.maxX-.14);
          position.z=THREE.MathUtils.clamp(position.z,ICU_BOUNDS.minZ+.14,ICU_BOUNDS.maxZ-.14);
          position.y=THREE.MathUtils.clamp(position.y,.18,ICU_ROOM.height-.14);
          return position;
        }
        if(inWard&&!near&&position.x<ICU_ENTRY_X-.43){
          position.x=ICU_ROOM.minX+.14;
          position.z=THREE.MathUtils.clamp(position.z,ICU_BOUNDS.minZ+.14,ICU_BOUNDS.maxZ-.14);
          position.y=THREE.MathUtils.clamp(position.y,.18,ICU_ROOM.height-.14);
          return position;
        }
      }
    }
    const margin=.4,outdoor=this.roomId==='outdoor';
    const minX=outdoor?(this.cameraMode==='first'?OUTDOOR_WORLD_MIN_X:-OUTDOOR_FLOOR_HALF_WIDTH):-indoorWallHalfWidth(this.roomId);
    const maxX=outdoor?OUTDOOR_FLOOR_HALF_WIDTH:indoorWallHalfWidth(this.roomId);
    position.x=THREE.MathUtils.clamp(position.x,minX+margin,maxX-margin);
    position.z=THREE.MathUtils.clamp(position.z,outdoor?OUTDOOR_DECK_START+margin:-30.75,
      (outdoor?OUTDOOR_DECK_END:INDOOR_REAR_WALL_Z)-margin);
    const prone=this.cameraMode==='first'?(this.local?.userData.pronePose||0):0;
    const minY=prone>.1?Math.max(.12,this.groundHeight(position.x,position.z,true)+.12):.55;
    position.y=THREE.MathUtils.clamp(position.y,minY,outdoor?22:15.2);
    return position;
  }
  configurePresetView(cameraPosition,target,{fov=60,wide=false}={}){const offset=cameraPosition.clone().sub(target),horizontal=Math.hypot(offset.x,offset.z);this.cameraPresetTarget=target.clone();this.pointer.yaw=Math.atan2(-offset.x,offset.z);this.pointer.pitch=Math.atan2(offset.y,horizontal);this.cameraDistanceTarget=offset.length();this.cameraDistanceLimit=this.cameraDistanceTarget;if(wide){this.wideFov=fov;this.cameraMode='wide';this.applyWideCameraFov();}else{this.cameraMode='preset';this.camera.fov=fov;this.camera.updateProjectionMatrix();}}
  addBox(parent,x,y,z,w,h,d,color){const key=`${w}|${h}|${d}`;let geometry=this.boxGeometryCache?.get(key);if(!geometry){geometry=new THREE.BoxGeometry(w,h,d);this.boxGeometryCache?.set(key,geometry);}const material=color?.isMaterial?color:this.mat(color),m=new THREE.Mesh(geometry,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
  addTree(parent,x,z,scale=1){
    const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.12*scale,.2*scale,1.2*scale,7),this.mat('#9a8066'));trunk.position.set(x,.6*scale,z);trunk.castShadow=true;parent.add(trunk);
    const crown=new THREE.Mesh(new THREE.IcosahedronGeometry(.85*scale,1),this.mat('#75b9aa'));crown.position.set(x,1.65*scale,z);crown.castShadow=true;parent.add(crown);
    const pot=this.addBox(parent,x,.18*scale,z,.9*scale,.36*scale,.9*scale,'#d6e2e8');return crown;
  }
  addBeam(parent, start, end, thickness, material) {
    const direction = end.clone().sub(start);
    const midpoint = start.clone().lerp(end, .5);
    const beam = this.addBox(parent, midpoint.x, midpoint.y, midpoint.z,
      thickness, direction.length(), thickness, material);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    return beam;
  }

  mergeStaticAssembly(group) {
    const partsByMaterial = new Map();
    for (const part of [...group.children]) {
      part.updateMatrix();
      const shape = part.geometry.clone().applyMatrix4(part.matrix);
      if (!partsByMaterial.has(part.material)) partsByMaterial.set(part.material, []);
      partsByMaterial.get(part.material).push(shape);
      group.remove(part);
    }
    for (const [material, parts] of partsByMaterial) {
      const mesh = new THREE.Mesh(mergeGeometries(parts), material);
      for (const part of parts) part.dispose();
      mesh.receiveShadow = mesh.castShadow = true;
      group.add(mesh);
    }
  }

  addLamp(parent, x, z) {
    if (!this.plazaLampTemplate || this.plazaLampTemplate.parent !== parent) {
      const lamp = new THREE.Group();
      lamp.name = 'Plaza lantern';
      const iron = new THREE.MeshStandardMaterial({color:0x252c31, metalness:.52, roughness:.53});
      const trim = new THREE.MeshStandardMaterial({color:0x4a5357, metalness:.46, roughness:.48});
      const glass = new THREE.MeshStandardMaterial({color:0xffefd0, emissive:0xffc36b, emissiveIntensity:1.12, roughness:.32});
      const height = PLAZA_STREET_LAMP_HEIGHT;
      const scale = height / 6;
      const box = (x, y, z, w, h, d, material = iron) =>
        this.addBox(lamp, x * scale, y * scale, z * scale, w * scale, h * scale, d * scale, material);
      const turned = (knots, material, sides = 20) => {
        const mesh = new THREE.Mesh(new THREE.LatheGeometry(knots.map(([r,y]) => new THREE.Vector2(r*scale,y*scale)), sides), material);
        mesh.castShadow = mesh.receiveShadow = true;
        lamp.add(mesh);
      };
      box(0,.06,0,.72,.12,.72);
      box(0,.16,0,.65,.10,.65,trim);
      box(0,.55,0,.52,.70,.52);
      box(0,.93,0,.61,.10,.61,trim);
      for (const side of [-1,1]) {
        box(0,.54,side*.262,.32,.52,.014,trim);
        box(side*.262,.54,0,.014,.52,.32,trim);
      }
      turned([[.3,.98],[.29,1.11],[.2,1.19],[.25,1.29],[.2,1.39],[.13,1.86],[.105,1.93],[.083,4.27],[.13,4.31],[.16,4.42],[.10,4.51],[.1,4.77]], iron);
      for (let i=0;i<8;i++) {
        const angle=i*Math.PI/4;
        this.addBeam(lamp, new THREE.Vector3(.106*Math.cos(angle),1.94,.106*Math.sin(angle)).multiplyScalar(scale),
          new THREE.Vector3(.087*Math.cos(angle),4.28,.087*Math.sin(angle)).multiplyScalar(scale),.023*scale,trim);
      }
      for (const side of [-1,1]) {
        const curve = new THREE.CatmullRomCurve3([[.08,4.42],[.21,4.52],[.25,4.64],[.18,4.74]].map(([dx,y]) =>
          new THREE.Vector3(side*dx,y,0).multiplyScalar(scale)));
        lamp.add(new THREE.Mesh(new THREE.TubeGeometry(curve,12,.023*scale,6,false),iron));
      }
      const chamber = new THREE.Mesh(new THREE.CylinderGeometry(.43*scale,.26*scale,.68*scale,6),glass);
      chamber.position.y=5.09*scale;
      lamp.add(chamber);
      turned([[.18,4.72],[.29,4.75],[.29,4.8]],trim,6);
      turned([[.45,5.41],[.48,5.46],[.52,5.49],[.49,5.55],[.36,5.59],[.17,5.71],[.09,5.74]],iron,6);
      turned([[.11,5.69],[.14,5.77],[.10,5.83],[.055,5.84],[.04,5.94],[0,6]],trim);
      for(let i=0;i<6;i++){
        const angle=i*Math.PI/3;
        this.addBeam(lamp,new THREE.Vector3(.263*Math.sin(angle),4.77,.263*Math.cos(angle)).multiplyScalar(scale),
          new THREE.Vector3(.434*Math.sin(angle),5.43,.434*Math.cos(angle)).multiplyScalar(scale),.035*scale,iron);
      }
      this.mergeStaticAssembly(lamp);
      this.plazaLampTemplate = lamp;
      lamp.position.set(x,0,z);
      parent.add(lamp);
      this.cameraObstacles.push(lamp);
    } else {
      const lamp = this.plazaLampTemplate.clone();
      lamp.position.set(x,0,z);
      parent.add(lamp);
      this.cameraObstacles.push(lamp);
    }
    const light = new THREE.PointLight(0xffd395,3.4,15,2);
    light.position.set(x,PLAZA_STREET_LAMP_HEIGHT*.84,z);
    light.userData.performanceOptional=PLAZA_LAMP_Z.indexOf(z)%2!==0;
    parent.add(light);
  }
  addNeonLine(parent,x1,z1,x2,z2,color='#64dfff',y=.035){const points=[new THREE.Vector3(x1,y,z1),new THREE.Vector3(x2,y,z2)];const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color,transparent:true,opacity:.85}));parent.add(line);return line;}
  displayTexture(canvas) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(this.graphicsQuality==='performance'?2:8, this.renderer.capabilities.getMaxAnisotropy());
    return texture;
  }

  drawDisplayLine(ctx, text, x, y, size, weight, maxWidth) {
    const value = String(text).normalize('NFC');
    ctx.font = `${weight} ${size}px ${this.displayFont}`;
    const width = ctx.measureText(value).width;
    if (width > maxWidth) ctx.font = `${weight} ${size * maxWidth / width}px ${this.displayFont}`;
    ctx.fillText(value, x, y);
  }

  addSign(parent, text, x, y, z, width = 4, height = .8, fontScale = .325, fontWeight = 800) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.min(2048, Math.round(width * 256));
    canvas.height = Math.round(canvas.width * height / width);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#102b40';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#72e7ff';
    ctx.fillRect(0, 0, canvas.width, canvas.height / 16);
    ctx.fillStyle = '#eaf8ff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    this.drawDisplayLine(ctx, text, canvas.width / 2, canvas.height * .50, canvas.height * fontScale, fontWeight, canvas.width * .95);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({map: this.displayTexture(canvas), side: THREE.DoubleSide}));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  createScreenMesh(x, y, z, width, height, rotationY = 0, {projection = false, depth = 0} = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = Math.round(canvas.width * height / width);
    const texture = this.displayTexture(canvas);
    const front = new THREE.MeshBasicMaterial({map: texture, toneMapped: false});
    let mesh;
    if (depth > 0) {
      // The local origin is on the fabric facing the audience. All thickness
      // goes behind it, so camera presets and CSS3D use the same front plane.
      const geometry = new THREE.BoxGeometry(width, height, depth);
      geometry.translate(0, 0, -depth / 2);
      for (const group of geometry.groups) group.materialIndex = group.materialIndex === 4 ? 1 : 0;
      const backing = new THREE.MeshStandardMaterial({color: 0x171a1c, roughness: 0.94});
      mesh = new THREE.Mesh(geometry, [backing, front]);
    } else {
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), front);
    }
    if (projection) {
      mesh.userData.projectionMaterial = front;
      // Preserve Three's video colour decoding. Outside the film rectangle,
      // the unlit front stays black instead of repeating the edge texels.
      front.onBeforeCompile = shader => {
        // Keep the original single-plane edge samples for the idle screen.
        if (depth === 0 && !front.map.isVideoTexture) return;
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>',
          `#include <map_fragment>
           if (any(lessThan(vMapUv, vec2(0.0))) || any(greaterThan(vMapUv, vec2(1.0)))) diffuseColor.rgb = vec3(0.0);`);
      };
    }
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotationY;
    mesh.userData.displayTexture = texture;
    mesh.userData.displayCanvas = canvas;
    this.paintScreen(mesh, 'Hiện tại chưa có video nào để xem', 'Chọn nội dung để phát trên màn chiếu');
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    this.scene.add(mesh);
    return mesh;
  }

  paintScreen(mesh, title, subtitle = '', weight = 400) {
    const canvas = mesh.userData.displayCanvas;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#101b23';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#d7e4ce';
    ctx.textAlign = 'center';
    this.drawDisplayLine(ctx, title, canvas.width / 2, canvas.height * .472, 36, weight, canvas.width * .92);
    if (subtitle) {
      ctx.fillStyle = '#9eaa98';
      this.drawDisplayLine(ctx, subtitle, canvas.width / 2, canvas.height * .531, 18, 400, canvas.width * .92);
    }
    mesh.userData.displayTexture.needsUpdate = true;
  }
  setMeshVideo(mesh, video) {
    if (!mesh || !video || mesh.userData.videoSource === video) return;
    this.clearMeshVideo(mesh);
    const texture = new THREE.VideoTexture(video);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    const data = mesh.userData;
    data.videoSource = video;
    data.videoTexture = texture;
    const material = data.projectionMaterial || mesh.material;
    if (data.projectionMaterial) {
      const fit = () => {
        if (!video.videoWidth || !video.videoHeight) return;
        const {width, height} = mesh.geometry.parameters;
        const ratio = (video.videoWidth / video.videoHeight) / (width / height);
        texture.repeat.set(Math.max(1, 1 / ratio), Math.max(1, ratio));
        texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
      };
      fit();
      video.addEventListener('resize', fit);
      data.onVideoResize = fit;
    }
    material.map = texture;
    material.needsUpdate = true;
  }

  clearMeshVideo(mesh) {
    if (!mesh?.userData.videoTexture) return;
    const data = mesh.userData;
    if (data.onVideoResize) data.videoSource.removeEventListener('resize', data.onVideoResize);
    const material = data.projectionMaterial || mesh.material;
    material.map = data.displayTexture;
    material.needsUpdate = true;
    data.videoTexture.dispose();
    data.videoTexture = data.videoSource = data.onVideoResize = null;
  }
  setCinemaVideo(video) {
    const mesh = this.cinemaScreenMesh;
    if (!mesh || !video) return;
    if (mesh.userData.projectionMaterial) this.setCssActive(false);
    this.setMeshVideo(mesh, video);
    this.cinemaVideoSource = video;
    this.cinemaVideoTexture = mesh.userData.videoTexture;
    this.icu?.setVideo(this.cinemaVideoTexture);
    if (this.cinemaSurface) {
      this.cinemaSurface.dataset.renderMode = 'video-texture';
      this.cinemaSurface.dataset.videoReadyState = String(video.readyState);
    }
  }
  setCinemaMessage(message) {
    if (this.cinemaScreenMesh) this.paintScreen(this.cinemaScreenMesh, message, '', 700);
  }
  clearCinemaVideo(){this.icu?.setVideo(null);this.clearMeshVideo(this.cinemaScreenMesh);this.cinemaVideoTexture=null;this.cinemaVideoSource=null;}
  clearTowerMedia(){
    for(const feed of this.towerFeeds?.values()??[])feed.dispose();
    this.towerFeeds=new Map();
    for(const face of this.towerScreens?.values()??[])this.resetTowerFace(face);
    this.towerRenderMode=null;
    this.towerConfiguration=null;
    this.towerClockOffset=0;
    this.lastTowerSync=undefined;
    this.container.classList.remove('tower-iframe-mode');
  }

  resetTowerFace(face){
    const player=face.player;
    face.mediaKey=null;
    face.player=null;
    face.playerReady=false;
    face.feed=null;
    face.reportedDuration=null;
    try{player?.destroy?.();}catch(error){console.warn('Could not destroy the tower player.',error);}
    face.playerHost.replaceChildren();
  }

  setTowerAudio(source,volume,muted,activate=false){
    this.towerAudio={source,volume,muted};
    this.applyTowerAudio(activate);
  }

  applyTowerAudio(activate=false){
    const {source='off',volume=70,muted=true}=this.towerAudio||{};
    const selected=muted||volume<=0?null:this.towerScreens?.get(source);
    for(const feed of this.towerFeeds?.values()??[])feed.video.muted=feed!==selected?.feed||!feed.pictureReady;
    for(const face of this.towerScreens?.values()??[]){
      if(!face.playerReady)continue;
      if(face!==selected)face.player.mute();
      else {face.player.setVolume(volume);face.player.unMute();if(activate&&face.state.playing)face.player.playVideo();}
    }
    if(selected?.feed){
      selected.feed.video.volume=volume/100;
      if(activate)selected.feed.sync();
    }
  }

  setTowerVideoQuality(mode){
    this.towerVideoQuality=mode;
    for(const feed of this.towerFeeds?.values()??[])feed.setQuality(mode);
  }

  setTowerApiLoader(loader){this.towerApiLoader=loader;}
  setTowerScreenStatus(face,message,visible=true){
    face.statusOverlay.textContent=message;
    face.statusOverlay.classList.toggle('hidden',!visible);
  }

  configureTower(configuration,ensureHls){
    if(!configuration?.faces||!this.towerScreens?.size)return;
    this.towerConfiguration=configuration;this.towerClockOffset=(configuration.serverTime??Date.now())-Date.now();
    this.towerFeeds??=new Map();
    for(const feed of this.towerFeeds.values())feed.faces.clear();
    let hasIframe=false;
    for(const face of this.towerScreens.values()){
      const state=face.state=configuration.faces[face.side],media=state.media;
      const iframe=Boolean(media.videoId),key=(state.group??face.side)+':'+media.id;
      hasIframe||=iframe;
      if(face.mediaKey!==key){
        this.resetTowerFace(face);
        face.mediaKey=key;
        face.displayMaterial.map=face.mesh.userData.displayTexture;
        this.paintScreen(face.mesh,'Đang tải video');
        if(iframe)this.openTowerYoutube(face,key);
      }
      face.element.style.visibility=iframe?'visible':'hidden';
      const material=face.displayMaterial;
      material.opacity=iframe?0:1;
      material.blending=iframe?THREE.NoBlending:THREE.NormalBlending;
      material.color.setHex(iframe?0x000000:0xffffff);
      material.needsUpdate=true;
      if(!iframe){
        let feed=this.towerFeeds.get(key);
        if(!feed){
          feed=new TowerFaceVideo({...face,startSeconds:0},message=>{
            for(const screen of feed.faces){
              this.paintScreen(screen.mesh,message);
              screen.displayMaterial.map=screen.mesh.userData.displayTexture;
            }
          });
          feed.faces=new Set();feed.now=()=>Date.now()+this.towerClockOffset;
          feed.onPicture=()=>this.applyTowerAudio();
          this.towerFeeds.set(key,feed);
          feed.setQuality(this.towerVideoQuality);
          feed.load(media,ensureHls);
        }
        face.feed=feed;
        feed.faces.add(face);
        feed.state=state;
        if(feed.video.readyState>=2)feed.showPicture();
      }
    }
    for(const [key,feed] of this.towerFeeds){
      if(!feed.faces.size){feed.dispose();this.towerFeeds.delete(key);}
    }
    this.towerRenderMode=hasIframe?'youtube':'native';
    this.container.classList.toggle('tower-iframe-mode',hasIframe);
    this.setCssActive(hasIframe);
    this.syncTowerFaces();
    this.applyTowerAudio();
  }

  async openTowerYoutube(face,key){
    this.setTowerScreenStatus(face,'Đang kết nối YouTube');
    const current=()=>this.towerScreens?.get(face.side)===face&&face.mediaKey===key;
    try{
      await this.towerApiLoader();
      if(!current())return;
      const mount=document.createElement('div');
      face.playerHost.append(mount);
      face.player=new YT.Player(mount,{width:'100%',height:'100%',videoId:face.state.media.videoId,
        playerVars:{autoplay:0,controls:0,disablekb:1,fs:0,mute:1,playsinline:1,origin:location.origin,
          start:Math.floor(face.state.start)},
        events:{
          onReady:({target})=>{
            if(!current())return;
            face.playerReady=true;
            target.mute();
            const frame=target.getIframe();
            frame.tabIndex=-1;frame.inert=true;frame.style.border='0';
            this.syncTowerFaces();this.applyTowerAudio();
          },
          onStateChange:({data})=>{
            if(current()&&data===1)this.setTowerScreenStatus(face,'',false);
          },
          onError:()=>{
            if(current())this.setTowerScreenStatus(face,'YouTube không cho phép phát nội dung này');
          }
        }});
    }catch{if(current())this.setTowerScreenStatus(face,'Không kết nối được YouTube');}
  }

  syncTowerFaces(now=Date.now()+(this.towerClockOffset??0)){
    for(const feed of this.towerFeeds?.values()??[])feed.sync();
    for(const face of this.towerScreens?.values()??[]){
      const state=face.state;
      if(!state)continue;
      const player=face.playerReady?face.player:null;
      const duration=face.feed?.video.duration??player?.getDuration();
      const live=face.feed?.live;
      const observed=live===true?'live':duration;
      if(!state.media.live&&(observed==='live'||duration>0&&Number.isFinite(duration))&&face.reportedDuration!==observed){
        face.reportedDuration=observed;
        this.onTowerDuration?.(face.side,state.media.id,duration,live);
      }
      if(!player)continue;
      const desired=state.time+(state.playing?Math.max(0,now-state.updatedAt)/1000:0);
      const target=duration>0?Math.min(desired,Math.max(0,duration-.1)):desired;
      const time=player.getCurrentTime()||0,phase=player.getPlayerState();
      if(Math.abs(time-target)>1.2&&(!state.media.live||time===0||player.getVideoLoadedFraction?.()>0&&desired<duration))player.seekTo(target,true);
      if(state.playing&&[-1,2,5].includes(phase))player.playVideo();
      else if(!state.playing&&[1,3].includes(phase))player.pauseVideo();
    }
  }

  makeLights(){this.scene.add(new THREE.HemisphereLight(0xa9d8ff,0x162238,2));const sun=new THREE.DirectionalLight(0xffffff,2.4);sun.position.set(-10,22,10);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);this.scene.add(sun);}
  setCssActive(active) {
    this.cssMediaActive = Boolean(active);
    this.cssActive = this.mode === 'plaza' ? this.towerRenderMode === 'youtube' : this.cssMediaActive;
    const front = this.cinemaScreenMesh?.userData.projectionMaterial;
    const iframe = Boolean(front && this.mode === 'cinema' && this.cssActive);
    this.container.classList.toggle('cinema-iframe-mode', iframe);
    if (front && front.opacity !== (iframe ? 0 : 1)) {
      // The existing front face still writes depth in both modes. For embeds
      // only its visible fragments expose the CSS3D player behind the canvas.
      front.blending = iframe ? THREE.NoBlending : THREE.NormalBlending;
      front.opacity = iframe ? 0 : 1;
      front.color.setHex(iframe ? 0x000000 : 0xffffff);
      front.fog = !iframe;
      front.needsUpdate = true;
    }
    this.cssRenderer.domElement.style.display = this.cssActive ? '' : 'none';
    if (this.cinemaSurface) this.cinemaSurface.style.visibility = this.cssActive ? 'visible' : 'hidden';
  }
  renderCssMedia() {
    if (!this.cinemaScreenMesh?.userData.projectionMaterial) {
      this.cssRenderer.render(this.cssScene, this.camera);
      return;
    }
    // CSS hit testing can discard the camera wrapper when the world origin
    // is behind the eye. Express the same model-view transform in eye space,
    // with the CSS camera a positive distance from its wrapper's origin.
    if (!this.cinemaCssCamera) {
      this.cinemaCssCamera = new THREE.PerspectiveCamera();
      this.cinemaCssCamera.position.z = 1;
    }
    const camera = this.cinemaCssCamera;
    camera.projectionMatrix.copy(this.camera.projectionMatrix);
    const scene = this.cssScene;
    scene.matrixAutoUpdate = false;
    scene.matrix.copy(this.camera.matrixWorldInverse);
    scene.matrix.elements[14] += camera.position.z;
    scene.matrixWorldNeedsUpdate = true;
    try {
      this.cssRenderer.render(scene, camera);
    } finally {
      scene.matrixAutoUpdate = true;
      scene.updateMatrix();
    }
  }
  screenOcclusionItems(){if(this.mode==='plaza'||this.cinemaScreenMesh?.userData.projectionMaterial)return [];return this.cinemaSurfaceObject&&this.cinemaScreenMesh?[{element:this.cinemaSurface,mesh:this.cinemaScreenMesh}]:[];}
  ensureOcclusionDepthTarget(){this.renderer.getDrawingBufferSize(this.occlusionBufferSize);const width=Math.max(1,this.occlusionBufferSize.x|0),height=Math.max(1,this.occlusionBufferSize.y|0);if(this.occlusionDepthTarget?.width===width&&this.occlusionDepthTarget?.height===height)return;width&&height&&this.occlusionDepthTarget?.dispose();this.occlusionDepthTarget=new THREE.WebGLRenderTarget(width,height,{format:THREE.RGBAFormat,type:THREE.UnsignedByteType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:true,stencilBuffer:false});this.occlusionDepthTarget.texture.colorSpace=THREE.NoColorSpace;this.occlusionDepthTarget.texture.generateMipmaps=false;this.occlusionReadback=new Uint8Array(width*height*4);}
  updateScreenOcclusion(now){if(!this.cssActive||now-this.occlusionUpdateAt<180)return;const items=this.screenOcclusionItems();if(!items.length)return;this.occlusionUpdateAt=now;this.ensureOcclusionDepthTarget();this.scene.updateMatrixWorld(true);this.camera.updateMatrixWorld(true);const background=this.scene.background,override=this.scene.overrideMaterial,clearColor=this.renderer.getClearColor(new THREE.Color()),clearAlpha=this.renderer.getClearAlpha(),toneMapping=this.renderer.toneMapping,sprites=[],proxies=[];this.scene.traverseVisible(object=>{if(!object.isSprite||!object.visible)return;const position=object.getWorldPosition(new THREE.Vector3()),scale=object.getWorldScale(new THREE.Vector3()),proxy=new THREE.Mesh(new THREE.PlaneGeometry(1,1),this.occlusionDepthMaterial);proxy.position.copy(position);proxy.quaternion.copy(this.camera.quaternion);if(object.material.rotation)proxy.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),object.material.rotation));proxy.scale.copy(scale);proxy.material=this.occlusionDepthMaterial.clone();proxy.material.map=object.material.map;proxy.material.alphaTest=object.material.alphaTest||.08;proxy.material.side=THREE.DoubleSide;proxy.userData.occlusionSpriteProxy=true;object.visible=false;sprites.push(object);proxies.push(proxy);});for(const proxy of proxies)this.scene.add(proxy);try{this.scene.background=null;this.scene.overrideMaterial=this.occlusionDepthMaterial;this.renderer.toneMapping=THREE.NoToneMapping;this.renderer.setClearColor(0xffffff,1);this.renderer.setRenderTarget(this.occlusionDepthTarget);this.renderer.clear(true,true,true);this.renderer.render(this.scene,this.camera);}finally{this.renderer.setRenderTarget(null);this.renderer.setClearColor(clearColor,clearAlpha);this.renderer.toneMapping=toneMapping;this.scene.overrideMaterial=override;this.scene.background=background;for(const proxy of proxies){this.scene.remove(proxy);proxy.geometry.dispose();proxy.material.dispose();}for(const sprite of sprites)sprite.visible=true;}const width=this.occlusionDepthTarget.width,height=this.occlusionDepthTarget.height;this.renderer.readRenderTargetPixels(this.occlusionDepthTarget,0,0,width,height,this.occlusionReadback);const mw=this.occlusionMaskSize.width,mh=this.occlusionMaskSize.height;for(const {element,mesh} of items){if(!element||!mesh?.geometry)continue;const params=mesh.geometry.parameters;if(!params?.width||!params?.height)continue;const canvas=element._depthOcclusionCanvas||(element._depthOcclusionCanvas=document.createElement('canvas'));if(canvas.width!==mw||canvas.height!==mh){canvas.width=mw;canvas.height=mh;}
      // The HTML screen is reused between rooms. Its depth buffer is reset on
      // attachment even when the mask canvas keeps exactly the same dimensions.
      if (element._depthOcclusionBits?.length !== mw * mh) {
        element._depthOcclusionBits = new Uint8Array(mw * mh);
        element._depthOcclusionMask = false;
      }
      const bits=element._depthOcclusionBits,position=new THREE.Vector3();let changed=false,index=0;for(let y=0;y<mh;y++){const localY=(.5-y/(mh-1))*params.height;for(let x=0;x<mw;x++,index++){position.set((x/(mw-1)-.5)*params.width,localY,0).applyMatrix4(mesh.matrixWorld).project(this.camera);let visible=0;if(position.z>=-1&&position.z<=1&&position.x>=-1&&position.x<=1&&position.y>=-1&&position.y<=1){const px=Math.min(width-1,Math.max(0,Math.round((position.x*.5+.5)*(width-1)))),py=Math.min(height-1,Math.max(0,Math.round((position.y*.5+.5)*(height-1)))),offset=(py*width+px)*4,sceneDepth=unpackDepthRGBA(this.occlusionReadback[offset],this.occlusionReadback[offset+1],this.occlusionReadback[offset+2],this.occlusionReadback[offset+3]),screenDepth=position.z*.5+.5;visible=screenFragmentVisible(screenDepth,sceneDepth)?255:0;}if(bits[index]!==visible){bits[index]=visible;changed=true;}}}if(!changed&&element._depthOcclusionMask)continue;const ctx=canvas.getContext('2d',{alpha:true}),image=ctx.createImageData(mw,mh);for(let i=0,p=3;i<bits.length;i++,p+=4)image.data[p]=bits[i];ctx.putImageData(image,0,0);element.dataset.depthOcclusionVisibility=(bits.reduce((sum,value)=>sum+(value?1:0),0)/bits.length).toFixed(3);const mask=canvas.toDataURL('image/png'),url=`url("${mask}")`;element.style.maskImage=url;element.style.webkitMaskImage=url;element.style.maskSize='100% 100%';element.style.webkitMaskSize='100% 100%';element.style.maskMode='alpha';element.style.webkitMaskSourceType='alpha';element._depthOcclusionMask=true;}}
  clearWorld(){
    this.onMeditationFrame?.(null);
    this.onMeditationAudioFrame?.(null);
    this.meditationWarmup?.();
    this.meditationWarmup=null;
    this.resetControls();
    this.footrestTracks={};
    this.seatFootrests=new Map();
    this.movingFootrests=new Set();
    this.seatOwners={};
    this.benchOwners={};
    this.t1DoorView=null;
    this.chooseSpotlightTarget(null);
    this.cinemaEffects=null;
    this.oxygen=null;
    this.resetEventObjects();
    this.eventClock=null;

    this.clearCinemaVideo();
    this.icu?.dispose();
    this.icu=null;
    this.meditation=null;
    this.meditationCameraObstacles=null;
    this.meditationOccupancy=null;
    this.localMeditationShoes=null;
    this.clearTowerMedia();
    this.setCssActive(false);
    this.occlusionDepthTarget?.dispose();
    this.occlusionDepthTarget=null;
    this.occlusionReadback=new Uint8Array(0);
    this.occlusionUpdateAt=-Infinity;
    const surface=this.cinemaSurface;
    if(surface){
      surface.style.maskImage='';
      surface.style.webkitMaskImage='';
      surface._depthOcclusionCanvas=null;
      surface._depthOcclusionBits=null;
      surface._depthOcclusionMask=false;
      delete surface.dataset.depthOcclusionVisibility;
      delete surface.dataset.renderMode;
      delete surface.dataset.videoReadyState;
    }

    const geometries=new Set(),materials=new Set(),textures=new Set();
    this.scene.traverse(object=>{
      if(object.isLight)object.shadow?.dispose();
      if(object.isInstancedMesh)object.dispose();
      if(object.geometry)geometries.add(object.geometry);
      const parts=Array.isArray(object.material)?object.material:[object.material];
      for(const material of parts){
        if(!material)continue;
        materials.add(material);
        if(material.map)textures.add(material.map);
        if(material.envMap)textures.add(material.envMap);
      }
    });
    for(const texture of textures)texture.dispose();
    for(const material of materials)material.dispose();
    for(const geometry of geometries)geometry.dispose();
    this.scene.clear();
    this.cssScene.clear();

    this.remote.clear();
    this.seats=[];
    this.benches=[];
    this.cameraObstacles=[];
    this.solidColliders=[];
    this.local=null;
    this.localSeat=null;
    this.localBench=null;
    this.seatAction=false;
    this.ticket=null;
    this.ticketAvailability=null;
    this.towerGroup=null;
    this.towerScreens=null;
    this.cinemaScreen=null;
    this.cinemaScreenMesh=null;
    this.cinemaSurfaceObject=null;
    this.cinemaCurtains=[];
    this.cinemaWallLights=[];
    this.cinemaMoodLight=null;
    this.cameraDistance=9;
    this.cameraDistanceTarget=9;
    this.cameraDistanceLimit=9;
    this.cameraTargetBias.set(0,0,0);
    this.cameraPresetTarget=null;
    this.cameraMode='third';
    this.camera.fov=60;
    this.camera.updateProjectionMatrix();
    this.makeLights();
  }
  addSolidBounds(minX,maxX,minZ,maxZ){this.solidColliders.push({minX,maxX,minZ,maxZ});}
  groundHeight(x, z, footContact = false) {
    if(this.mode==='gathering')return gatheringFloorHeight(x,z);
    if(this.icu&&inIcu(x,z))return 0;
    if(this.roomId===T1_CINEMA_ID&&inMeditation(x,z))return meditationGround(x,z,footContact);
    return this.roomId === 'outdoor' ? outdoorGroundHeight(x,z,footContact)
      : indoorWorldFloor(x,z,this.roomId,footContact);
  }
  isBlocked(x,z,r=.31){
    if(this.icu?.blocks(x,z,r))return true;
    if(this.t1DoorView&&t1DoorsBlock(this.t1DoorView.states,this.t1DoorTime(),x,z,r))return true;
    if(this.roomId===T1_CINEMA_ID&&meditationOccupantBlocked(x,z,r,this.meditationOccupancy,
      this.local?.userData.id,this.local?.position))return true;
    if(this.oxygen){
      const y=this.groundHeight(x,z,true),owner=this.local?.userData.id;
      if(this.oxygen.blocks(x,z,y,r,owner)||t1SideRailBlocked(x,z,r)||t1StageWalkBlocked(x,z,r))return true;
      if(this.oxygen.owned(owner)?.phase==='returning'){
        for(const avatar of this.remote.values())if(Math.abs(avatar.position.y-y)<.38){
          const distance=Math.hypot(x-avatar.position.x,z-avatar.position.z);
          const previous=Math.hypot(this.local.position.x-avatar.position.x,this.local.position.z-avatar.position.z);
          if(distance<r+.29&&distance<previous)return true;
        }
      }
    }
    if(this.local){
      for(const avatar of this.remote.values()){
        if(avatar.userData.seatAction&&entersSeatActionSpace(this.local.position,{x,z},avatar.userData.target))return true;
      }
    }
    if(this.local&&!this.local.userData.wheelchairId){
      for(const {model,state} of this.eventChairs.values()){
        if(Math.abs(model.position.y-this.local.position.y)>.8)continue;
        const gap=Math.hypot(x-model.position.x,z-model.position.z);
        const current=Math.hypot(this.local.position.x-model.position.x,this.local.position.z-model.position.z);
        if(gap<CHAIR_COLLISION_RADIUS+r-.03&&gap<current)return true;
        if(state.portal?.type==='vertical'&&Math.hypot(x-state.portal.x,z-state.portal.z)<PORTAL_RADIUS+r-.03&&
          Math.hypot(x-state.portal.x,z-state.portal.z)<Math.hypot(this.local.position.x-state.portal.x,this.local.position.z-state.portal.z))return true;
      }
    }
    if(this.mode==='gathering')return gatheringBlocked(x,z,r);
    if(this.roomId===T1_CINEMA_ID&&inMeditation(x,z))return false;
    if(this.seatFootrests.size){
      const time=this.postureTime(performance.now());
      for(const [id,track] of Object.entries(this.footrestTracks)){
        if((track.extended||time<track.at+FOOTREST_DURATION)&&footrestBlocks(seatPosition(id,this.roomId),track,time,x,z,r))return true;
      }
    }
    return (this.mode==='plaza'&&plazaFurnitureBlocked(x,z,r))||
      (this.roomId==='outdoor'&&this.mode==='cinema'&&(isOutdoorRockBlocked(x,z,r)||isOutdoorRailBlocked(x,z)))||
      this.solidColliders.some(b=>x+r>b.minX&&x-r<b.maxX&&z+r>b.minZ&&z-r<b.maxZ);
  }
  moveWithCollision(dx,dz,dt=1/60){
    if(!this.local)return;
    const position=this.local.position,u=this.local.userData;
    const meditation=this.roomId===T1_CINEMA_ID&&inMeditation(position.x,position.z);
    if(meditation&&Math.abs(position.x-MEDITATION_STEP_X)<.92){
      dx=THREE.MathUtils.clamp(dx,-3.7*dt,3.7*dt);
    }
    const steps=this.roomId===T1_CINEMA_ID?Math.max(1,Math.ceil(Math.hypot(dx,dz)/.13)):1;
    const blocked=(targetX,targetZ)=>this.isBlocked(targetX,targetZ)||
      this.roomId===T1_CINEMA_ID&&t1StageRouteBlocked(position.x,position.z,targetX,targetZ);
    for(let i=0;i<steps;i++){
      const {x,z}=position,nz=z+dz/steps;
      let nx=x+dx/steps;
      if(meditation&&dx<0&&!meditationFootwearReady(u.meditationFootwear,u.avatarAppearance)){
        nx=Math.max(MEDITATION_SHOE_LINE,nx);
      }
      if(!blocked(nx,nz)){position.x=nx;position.z=nz;continue;}
      if(!blocked(nx,z))position.x=nx;
      if(!blocked(position.x,nz))position.z=nz;
    }
  }
  postureTime(now=performance.now()){
    return this.emoteClock?this.emoteClock.serverTime+now-this.emoteClock.receivedAt:Date.now();
  }
  syncPosture(avatar,state){
    if(!avatar||!Object.hasOwn(state,'posture'))return;
    const u=avatar.userData;
    if(Object.hasOwn(state,'meditationFootwear')){
      const previous=u.meditationFootwear,next=state.meditationFootwear;
      u.meditationFootwear=next;
      if(previous&&!previous.bare&&next?.bare&&Number.isFinite(state.x)){
        avatar.position.set(state.x,state.y,state.z);u.seatOffset=null;
      }
      if(u.local&&previous?.at!==next?.at){
        clearMeditationShoes(this.localMeditationShoes);this.localMeditationShoes=null;
        if(next&&!next.bare){
          this.placeLocalAtSeat(state);
          avatar.rotation.y=state.rotation;
          this.localMeditationShoes=dropMeditationShoes(this.meditation??this.scene,avatar,state);
        }
      }
    }
    const meditationChanged=Object.hasOwn(state,'meditationCushion')&&Boolean(u.meditationCushion||state.meditationCushion)&&
      u.meditationCushion!==state.meditationCushion;
    if(Object.hasOwn(state,'meditationCushion'))u.meditationCushion=state.meditationCushion;
    if(Object.hasOwn(state,'meditation')){
      u.meditation=state.meditation;
      if(!u.meditation&&meditationChanged){u.meditationLegPose=null;u.floorPose=0;}
    }
    const changed=meditationChanged||(u.posture?.at(-1)?.start??null)!==(state.posture?.at(-1)?.start??null);
    u.posture=state.posture;
    u.chest=state.chest;
    if(changed&&u.local){
      this.seatPath=null;
      this.turnAround=null;
      this.sTurnRequested=false;
      u.crawlThrottle=0;
      u.crawlPhase=0;
      if(Number.isFinite(state.x)&&!u.seated&&!u.meditation&&(meditationChanged||Math.hypot(avatar.position.x-state.x,avatar.position.z-state.z)>.035)){
        this.placeLocalAtSeat(state);
      }
    }
  }
  blocksStandingMovement(){
    if(this.icu?.patient(this.local?.userData.id)||this.doorActor(this.local))return true;
    if(this.local?.userData.meditationCushion)return true;
    const footwear=this.local?.userData.meditationFootwear;
    if(footwear&&!footwear.bare)return true;
    const steps=this.local?.userData.posture;
    return postureTarget(steps)!=='standing'||postureBusy(steps,this.postureTime());
  }
  moveProne(dt){
    const avatar=this.local,u=avatar.userData,position=avatar.position;
    const input=this.getMovementInput();
    const heading=u.rotation??avatar.rotation.y;
    // S can back out of a narrow space where there is no room for the
    // whole prone body to turn through a half-circle.
    const sNewest=this.touchStick?this.touchStick.y>0&&Math.abs(this.touchStick.x)<this.touchStick.y*.4:
      this.keys.KeyS&&DIRECTION_KEYS.every(key=>!this.keys[key]||this.keyOrder[key]<=this.keyOrder.KeyS);
    const backward=input&&sNewest&&Math.abs(shortestAngleDelta(heading,input.heading))>Math.PI*.60;
    const desired=input?input.heading+(backward?Math.PI:0):heading;
    const turn=THREE.MathUtils.clamp(shortestAngleDelta(heading,desired),-3.7*dt,3.7*dt);
    const angle=heading+turn;
    const blocked=(x,z,r)=>this.isBlocked(x,z,r)||(this.roomId==='outdoor'?
      x-r<OUTDOOR_WORLD_MIN_X||x+r>OUTDOOR_FLOOR_HALF_WIDTH||z-r<OUTDOOR_DECK_START||z+r>OUTDOOR_DECK_END:
      this.roomId!==T1_CINEMA_ID&&Math.abs(x)+r>indoorWallHalfWidth(this.roomId)||
      z-r<indoorPostureFrontLimit(this.roomId,x)||z+r>INDOOR_REAR_WALL_Z);
    const clear=(x,z,targetAngle)=>crawlRouteClear(position.x,position.z,heading,x,z,targetAngle,blocked);
    const aligned=Math.abs(shortestAngleDelta(angle,desired))<.52;
    u.crawlThrottle=THREE.MathUtils.damp(u.crawlThrottle||0,input&&aligned?(backward?-.72:1):0,input?9:13,dt);
    const towardStage=this.roomId===T1_CINEMA_ID&&Math.abs(position.x)>INDOOR_WALL_INNER_X&&
      Math.abs(position.z-CINEMA_STAGE_FRONT_Z)<1.12;
    const speed=CRAWL_SPEED*u.crawlThrottle*(towardStage?.61:1);
    const {x,z}=walkVector(angle,Math.abs(speed)<.025?0:speed*dt);
    if(clear(position.x+x,position.z+z,angle)){
      position.x+=x;position.z+=z;u.rotation=angle;
    }else if(turn&&clear(position.x,position.z,angle))u.rotation=angle;
    else u.crawlThrottle=0;
    position.y=this.groundHeight(position.x,position.z);
  }
  keepCameraPathClear(desired){if(!this.cameraObstacles.length)return;const travel=desired.clone().sub(this.camera.position),distance=travel.length();if(distance<.5)return;travel.normalize();this.cameraRay.set(this.camera.position,travel);this.cameraRay.far=distance;const hit=this.cameraRay.intersectObjects(this.cameraObstacles.filter(o=>o.userData?.seatId!==this.localSeat&&o.userData?.unitId!==rowJUnitId(this.localSeat)&&(!o.userData.wheelchairId||o.userData.wheelchairId!==this.local?.userData.wheelchairId)),true)[0];if(hit&&hit.distance>.35&&hit.distance<distance-.4)desired.copy(this.camera.position).addScaledVector(travel,Math.max(0,hit.distance-.4));}
  movementHeadingForKey(code){const forward=new THREE.Vector3();if(this.cameraMode==='first'&&this.local){const yaw=this.local.rotation.y+(this.cameraYaw??this.pointer.yaw);forward.set(Math.sin(yaw),0,Math.cos(yaw));}else{this.camera.getWorldDirection(forward);forward.y=0;if(forward.lengthSq()<1e-6){const yaw=Math.PI-(this.cameraYaw??this.pointer.yaw);forward.set(Math.sin(yaw),0,Math.cos(yaw));}else forward.normalize();}return viewRelativeHeading(forward,code);}
  getMovementInput(){
    const facing=this.local?.userData.rotation??this.local?.rotation.y??0;
    const first=this.cameraMode==='first'&&!this.local?.userData.wheelchairId&&postureTarget(this.local?.userData.posture)!=='prone';
    let movement;
    if(this.touchStick){
      const yaw=this.cameraMode==='first'?this.firstPersonHeading??(this.local?.rotation.y??0)+(this.cameraYaw??this.pointer.yaw):
        this.movementHeadingForKey('KeyW')??facing;
      movement=joystickMovement(this.touchStick,yaw,first,this.canTouchSprint());
    }else if(first){
      const yaw=this.firstPersonHeading??(this.local?.rotation.y??0)+(this.cameraYaw??this.pointer.yaw);
      movement=firstPersonMovement(this.keys,yaw);
    }else movement=movementInput(this.keys,this.keyOrder,key=>this.keyHeading[key]??this.movementHeadingForKey(key),facing);
    if(movement&&this.sprintSuppressed)movement.fast=false;
    return movement;
  }
  canTouchSprint(){
    const u=this.local?.userData;
    if(!u||this.blocksStandingMovement())return false;
    return Boolean(u.wheelchairId||!u.seated&&!u.chest?.active&&!this.localSeat&&!this.localBench&&!this.seatAction&&
      !u.action&&!this.oxygen?.owned(u.id));
  }
  focusControls(){this.renderer.domElement.focus({preventScroll:true});}
  resetControls(){
    this.firstPersonHeading=undefined;this.firstPersonOrbitYaw=undefined;
    this.clearKeyboardInput();
    this.seatPath=null;this.sTurnRequested=false;this.turnAround=null;this.pointer.down=false;
    this.cancelTouchCamera();this.onControlsReset?.();
  }
  setInitialRoomCamera(spawn,{yaw=-.45,pitch=.42,distance=28,mode='wide'}={}){this.cameraMode=mode;this.cameraPresetName=mode;this.cameraOrbitEnabled=mode==='third';this.cameraPresetTarget=null;this.camera.fov=60;this.camera.updateProjectionMatrix();this.pointer.yaw=yaw;this.pointer.pitch=pitch;this.cameraYaw=yaw;this.cameraPitch=pitch;this.cameraDistance=distance;this.cameraDistanceTarget=distance;this.cameraDistanceLimit=this.mode==='plaza'?PLAZA_MAX_CAMERA_DISTANCE:distance;this.cameraTargetBias.set(0,0,0);const focus=new THREE.Vector3(spawn.x,spawn.y+1.05,spawn.z),horizontal=distance*Math.cos(pitch),offset=new THREE.Vector3(-Math.sin(yaw)*horizontal,Math.sin(pitch)*distance,Math.cos(yaw)*horizontal);this.camera.position.copy(focus).add(offset);this.camera.lookAt(focus);}
  makePlaza(){this.roomId='plaza';this.mode='plaza';this.clearWorld();this.plazaTouchLook=null;this.boxGeometryCache=new Map();this.scene.background=new THREE.Color('#274967');this.scene.fog=new THREE.Fog('#274967',35,100);
    const ground=new THREE.Mesh(new THREE.PlaneGeometry(90,90),this.mat('#477da5'));ground.rotation.x=-Math.PI/2;ground.position.y=-.08;ground.receiveShadow=true;ground.userData.walkSurface=true;this.scene.add(ground);
    // Perspective plaza paving and illuminated walkways.
    const tileCountX=PLAZA_INTERACTIVE_HALF*2/PLAZA_GRID_UNIT,tileCountZ=(PLAZA_FRONT_BOUNDARY-PLAZA_SIDE_WALL_REAR_Z)/PLAZA_GRID_UNIT,tileGeometry=new THREE.BoxGeometry(PLAZA_GRID_UNIT-.04,.08,PLAZA_GRID_UNIT-.04),tileMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.9}),tileMesh=new THREE.InstancedMesh(tileGeometry,tileMaterial,tileCountX*tileCountZ),tileMatrix=new THREE.Matrix4(),tileColor=new THREE.Color();let tileIndex=0;for(let ix=0;ix<tileCountX;ix++)for(let iz=0;iz<tileCountZ;iz++){tileMatrix.makeTranslation(-PLAZA_INTERACTIVE_HALF+PLAZA_GRID_UNIT/2+ix*PLAZA_GRID_UNIT,-.04,PLAZA_SIDE_WALL_REAR_Z+PLAZA_GRID_UNIT/2+iz*PLAZA_GRID_UNIT);tileMesh.setMatrixAt(tileIndex,tileMatrix);tileColor.set((ix+iz)%2?'#5689ad':'#4e7fa3');tileMesh.setColorAt(tileIndex,tileColor);tileIndex++;}tileMesh.instanceMatrix.needsUpdate=true;if(tileMesh.instanceColor)tileMesh.instanceColor.needsUpdate=true;tileMesh.receiveShadow=true;this.scene.add(tileMesh);
    this.addNeonLine(this.scene,-PLAZA_INTERACTIVE_HALF,PLAZA_SIDE_WALL_REAR_Z,-PLAZA_INTERACTIVE_HALF,PLAZA_FRONT_BOUNDARY,'#53d9ef');this.addNeonLine(this.scene,PLAZA_INTERACTIVE_HALF,PLAZA_SIDE_WALL_REAR_Z,PLAZA_INTERACTIVE_HALF,PLAZA_FRONT_BOUNDARY,'#53d9ef');

    this.addPlazaWalkwayLights();
    tileMesh.userData.walkSurface=true;
    const sideStartZ = PLAZA_REAR_WALL_Z + .3;
    const wallLength = PLAZA_SIDE_WALL_FRONT_Z - sideStartZ, wallCenterZ = (PLAZA_SIDE_WALL_FRONT_Z + sideStartZ) / 2;
    const bayEdges=[sideStartZ,...PLAZA_LAMP_Z,PLAZA_SIDE_WALL_FRONT_Z];
    const wallMaterials={panel:this.mat('#315875'),surround:this.mat('#254662'),
      recess:this.mat('#17354b'),trim:this.mat('#8cb9cb',.62)};
    for(const side of [-1,1]){const x=side*PLAZA_BUILDING_CENTER_X;this.addBox(this.scene,x,5,wallCenterZ,PLAZA_BUILDING_WIDTH,10,wallLength,'#244769');this.addSolidBounds(side<0?-PLAZA_BUILDING_CENTER_X-PLAZA_BUILDING_WIDTH/2:PLAZA_BUILDING_INNER_X,side<0?-PLAZA_BUILDING_INNER_X:PLAZA_BUILDING_CENTER_X+PLAZA_BUILDING_WIDTH/2,PLAZA_SIDE_WALL_REAR_Z,PLAZA_SIDE_WALL_FRONT_Z);
      const relief=new THREE.Group();
      relief.name='Plaza side wall relief';
      this.addPaneledWallBays(relief,side,{innerX:PLAZA_BUILDING_INNER_X,bays:bayEdges.length-1,
        bayEdges,height:5,reliefCeiling:10,...wallMaterials,obstacles:false});
      this.mergeStaticAssembly(relief);
      relief.children.forEach(part=>part.castShadow=false);
      this.scene.add(relief);
      this.addPlazaUpperWall(side,bayEdges,wallMaterials);
    }
    this.scene.add(makePlazaSkyline());
    this.addPlazaFurniture();
    // Plaza entrance portal and ticket kiosk.
    const rearWallTop=PLAZA_REAR_WALL_HEIGHT;this.addBox(this.scene,0,rearWallTop/2,PLAZA_REAR_WALL_Z,(PLAZA_BUILDING_CENTER_X+PLAZA_BUILDING_WIDTH/2)*2,rearWallTop,.6,'#d4e5ec');this.addSolidBounds(-PLAZA_INTERACTIVE_HALF,PLAZA_INTERACTIVE_HALF,PLAZA_REAR_WALL_Z-.4,PLAZA_REAR_WALL_Z+.4);this.addBox(this.scene,0,rearWallTop/2,PLAZA_REAR_WALL_Z+.321,PLAZA_BUILDING_INNER_X*2,rearWallTop-.8,.1,'#12344b');

    const rear=PLAZA_REAR_WALL_Z+.343,wallX=PLAZA_BUILDING_INNER_X-.036;
    const front=PLAZA_SIDE_WALL_FRONT_Z;
    const perimeter=[
      {a:[-wallX,0,front],b:[-wallX,0,rear],normal:[1,0]},
      {a:[-wallX,0,rear],b:[wallX,0,rear],normal:[0,1]},
      {a:[wallX,0,rear],b:[wallX,0,front],normal:[-1,0]}
    ];
    this.addWallBaseLighting(perimeter,'#ff263f','Plaza wall-base lighting',{flatPerimeter:true});
    this.addPlazaNameSign(rearWallTop);
    this.makePlazaTicketCounter();
    this.makeMediaTower();
    this.setInitialRoomCamera(roomSpawnPosition('plaza'),{yaw:-.18,pitch:.62,distance:THIRD_PERSON_DISTANCE,mode:'third'});
  }
  addPlazaUpperWall(side,edges,materials){
    const upper=new THREE.Group(),plates=new THREE.Group();upper.name='Plaza upper wall relief';
    const x=inset=>side*(PLAZA_BUILDING_INNER_X-inset);
    const add=(at,y,z,w,h,d,material)=>this.addBox(upper,x(at),y,z,w,h,d,material);
    const profile=(width,height,cut)=>{
      const w=width/2,h=height/2;
      const path=new THREE.Shape();
      path.moveTo(-w+cut,-h);path.lineTo(w-cut,-h);path.lineTo(w,-h+cut);path.lineTo(w,h-cut);
      path.lineTo(w-cut,h);path.lineTo(-w+cut,h);path.lineTo(-w,h-cut);path.lineTo(-w,-h+cut);path.closePath();
      return path;
    };
    const plate=(span,height,cut,at,depth,y,z,material)=>{
      const shape=new THREE.ExtrudeGeometry(profile(span,height,cut),{depth,bevelEnabled:false});
      const mesh=new THREE.Mesh(shape,material);mesh.position.set(x(at),y,z);mesh.rotation.y=-side*Math.PI/2;
      plates.add(mesh);
    };
    for(let i=1;i<edges.length;i++){
      const start=edges[i-1],end=edges[i],z=(start+end)/2,width=end-start;
      plate(width-.34,4.55,.23,.015,.10,7.55,z,materials.surround);
      plate(width-.62,3.91,.19,.116,.034,7.58,z,materials.recess);
      plate(width-1.07,2.82,.44,.151,.052,7.72,z,materials.panel);
      for(const endSign of [-1,1]){
        add(.175,7.57,z+endSign*(width/2-.4),.13,2.35,.10,materials.panel);
        add(.249,7.57,z+endSign*(width/2-.4),.026,2.06,.028,materials.trim);
      }
      add(.162,5.57,z,.13,.12,width-.75,materials.panel);
    }
    const extrusions=[...plates.children];
    this.mergeStaticAssembly(upper);this.mergeStaticAssembly(plates);
    for(const part of extrusions)part.geometry.dispose();
    upper.add(plates);
    upper.traverse(part=>{if(part.isMesh)part.castShadow=false;});
    this.scene.add(upper);
  }
  addPlazaWalkwayLights(){
    const length=PLAZA_FRONT_BOUNDARY+18;
    const line=new THREE.BoxGeometry(.068,.035,length);
    const led=new THREE.MeshStandardMaterial({color:'#ffce39',emissive:'#ffc300',emissiveIntensity:.8});
    const canvas=document.createElement('canvas');canvas.width=64;canvas.height=256;
    const ctx=canvas.getContext('2d'),cross=ctx.createLinearGradient(0,0,canvas.width,0);
    for(const [offset,alpha] of [[0,0],[.22,.024],[.5,.115],[.78,.024],[1,0]]){
      cross.addColorStop(offset,`rgba(255,202,63,${alpha})`);
    }
    ctx.fillStyle=cross;ctx.fillRect(0,0,canvas.width,canvas.height);
    const ends=ctx.createLinearGradient(0,0,0,canvas.height);
    for(const [offset,alpha] of [[0,0],[.025,1],[.975,1],[1,0]])ends.addColorStop(offset,`rgba(0,0,0,${alpha})`);
    ctx.globalCompositeOperation='destination-in';ctx.fillStyle=ends;ctx.fillRect(0,0,canvas.width,canvas.height);
    const washGeometry=new THREE.PlaneGeometry(2.2,length);
    const washMaterial=new THREE.MeshBasicMaterial({map:this.displayTexture(canvas),transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
    for(const x of [-8,8]){
      const z=(PLAZA_FRONT_BOUNDARY-18)/2,strip=new THREE.Mesh(line,led),wash=new THREE.Mesh(washGeometry,washMaterial);
      strip.name='Yellow plaza walkway strip';strip.position.set(x,.026,z);
      wash.name='Uniform plaza walkway wash';wash.position.set(x,.016,z);wash.rotation.x=-Math.PI/2;
      this.scene.add(strip,wash);
    }
  }
  addPlazaNameSign(wallTop){
    const width=PLAZA_SIGN_WIDTH,height=1.72,depth=.62;
    const sign=new THREE.Group();sign.name='Plaza name sign';
    sign.position.set(PLAZA_SIGN_CENTER_X,wallTop+height/2,PLAZA_REAR_WALL_Z+.38);
    this.addBox(sign,0,0,0,width,height,depth,'#102b40');
    const led=new THREE.MeshStandardMaterial({color:'#7bd6ec',emissive:'#58c9ea',emissiveIntensity:.62});
    const edge=.042,z=depth/2;
    for(const side of [-1,1]){
      this.addBox(sign,0,side*(height-edge)/2,z,width,edge,.036,led).castShadow=false;
      this.addBox(sign,side*(width-edge)/2,0,z,edge,height-2*edge,.036,led).castShadow=false;
    }

    const canvas=document.createElement('canvas');canvas.width=2048;
    canvas.height=Math.round(canvas.width*height/width);
    const ctx=canvas.getContext('2d'),fontSize=canvas.width*1.09/width;
    const texture=this.displayTexture(canvas);
    const title=new THREE.Mesh(new THREE.PlaneGeometry(width,height),
      new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));
    title.name='Plaza name typography';title.position.z=z+.025;sign.add(title);this.scene.add(sign);
    const text=PLAZA_REAR_WALL_SIGN_TEXT.normalize('NFC');
    const paint=family=>{
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.font=`800 ${fontSize}px ${family}`;
      ctx.fillStyle='#eaf8ff';ctx.textAlign='center';ctx.textBaseline='alphabetic';
      const {actualBoundingBoxAscent,actualBoundingBoxDescent,actualBoundingBoxLeft,actualBoundingBoxRight}=ctx.measureText(text);
      ctx.fillText(text,(canvas.width+actualBoundingBoxLeft-actualBoundingBoxRight)/2,
        (canvas.height+actualBoundingBoxAscent-actualBoundingBoxDescent)/2);
      texture.needsUpdate=true;
    };
    document.fonts.load(`800 ${fontSize}px "Be Vietnam Pro"`,text).then(faces=>{
      if(sign.parent)paint(faces.length?'"Be Vietnam Pro"':'Arial');
    }).catch(()=>{if(sign.parent)paint('Arial');});
  }
  addPlazaFurniture(){
    // Fix the lanterns at the wall-frame midpoints before placing any furniture.
    this.plazaLampTemplate=null;
    for(const side of [-1,1])for(const z of PLAZA_LAMP_Z) this.addLamp(this.scene,side*PLAZA_LAMP_X,z);

    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#c4c8cc';
    ctx.fillRect(0,0,512,512);
    let seed=25;
    const sample=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
    const grains=['#abb0b6','#b2b7bb','#b8bec3','#d5d8dd','#dce0e4'];
    for(let i=0;i<15000;i++){
      ctx.fillStyle=grains[Math.floor(sample()*grains.length)];
      const x=sample()*512,z=sample()*512,size=.4+sample()*1.9;
      ctx.fillRect(x,z,size,size);
    }
    const texture=this.displayTexture(canvas);
    texture.wrapT=THREE.RepeatWrapping;
    texture.repeat.y=.26;
    const granito=new THREE.MeshStandardMaterial({map:texture,roughness:.86});
    const supports=this.mat('#b0b6bb'), backrest=this.mat('#303238');
    const backDepth=.18, seatDepth=(PLAZA_BENCH_DEPTH-backDepth)/2;
    const seatOffset=(seatDepth+backDepth)/2, seatThickness=.15;
    const legHeight=PLAZA_BENCH_SEAT_Y-seatThickness;
    for(const side of [-1,1])for(let i=0;i<PLAZA_BENCH_COUNT_PER_SIDE;i++){
      const {x,z}=plazaBenchLocation(side,i);
      const bench=new THREE.Group();
      bench.name='Plaza stone bench';
      bench.position.set(x,0,z);
      for(const legX of [-.91,.91])for(const legZ of [-seatOffset,seatOffset]){
        this.addBox(bench,legX,legHeight/2,legZ,.29,legHeight,.30,supports).name='Bench leg';
      }
      this.addBox(bench,0,.78,0,PLAZA_BENCH_WIDTH-.10,.66,backDepth,backrest).name='Charcoal backrest';
      for(const direction of [-1,1]){
        this.addBox(bench,0,PLAZA_BENCH_SEAT_Y-seatThickness/2,direction*seatOffset,
          PLAZA_BENCH_WIDTH,seatThickness,seatDepth,granito).name='Granito seat';
        const id='bench_'+side+'_'+i+'_'+direction;
        this.benches.push({id,...plazaBenchPosition(id)});
      }
      this.scene.add(bench);
      this.cameraObstacles.push(bench);
    }
    for(const side of [-1,1])for(let i=0;i<PLAZA_BENCH_COUNT_PER_SIDE;i++){
      const {x,z,scale}=plazaPlanterLocation(side,i);
      const planter=new THREE.Group();
      planter.name='Plaza flower planter';
      planter.position.set(x,0,z);
      this.addTree(planter,0,0,scale);
      this.scene.add(planter);
      this.cameraObstacles.push(planter);
    }
  }

  makePlazaTicketCounter(){
    const ticket=new THREE.Group();ticket.name='Plaza ticket counter';ticket.userData.kind='ticket';
    ticket.position.set(0,0,PLAZA_TICKET_Z);this.ticket=ticket;this.scene.add(ticket);
    this.addBox(ticket,0,1.3,0,5.2,2.6,2.25,'#10263a');
    this.addBox(ticket,0,1.02,1.28,5.8,.2,.72,'#d2e0e8');
    this.addBox(ticket,0,2.15,1.12,4.55,1.12,.13,'#071520');
    this.addBox(ticket,0,2.73,1.18,4.7,.13,.18,'#7aeaff');
    this.addBox(ticket,0,3.15,.05,PLAZA_TICKET_HALF_WIDTH*2,.22,2.8,'#91eaff');
    this.addBox(ticket,0,3.31,-.08,5.9,.12,2.7,'#152d43');
    this.addSign(ticket,'TICKET OFFICE',0,3.78,.05,4.8,.75);
    for(const side of [-1,1]){
      this.addBox(ticket,side*2.45,1.62,1.22,.12,1.7,.12,'#6ce8ff');
    }
    const light=new THREE.PointLight(0x54cfff,2.8,9);light.position.set(0,3.4,1.1);ticket.add(light);

    const canvas=document.createElement('canvas');canvas.width=TICKET_BOARD_WIDTH;canvas.height=TICKET_BOARD_HEIGHT;
    const texture=this.displayTexture(canvas);
    const board=new THREE.Mesh(new THREE.PlaneGeometry(TICKET_BOARD_WORLD_WIDTH,TICKET_BOARD_WORLD_HEIGHT),
      new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide}));
    board.name='Ticket counter cinema information';board.position.set(0,2.04,1.42);ticket.add(board);
    this.ticketAvailability={canvas,texture,mesh:board,rooms:[]};
    this.drawTicketAvailability();
  }
  setCinemaAvailability(rooms=[]){if(!this.ticketAvailability)return;this.ticketAvailability.rooms=rooms;this.drawTicketAvailability();}

  drawTicketAvailability(){
    const board=this.ticketAvailability;
    if(!board)return;
    drawPlazaTicketBoard(board.canvas,board.rooms,this.displayFont);
    board.texture.needsUpdate=true;
  }
  makeMediaTower(){
    const screenBottom=PLAZA_SCREEN_CLEARANCE,screenW=PLAZA_TOWER_SCREEN_WIDTH,screenH=PLAZA_TOWER_SCREEN_HEIGHT,screenY=screenBottom+screenH/2,screenTop=screenBottom+screenH,frameHalf=3.95,postHeight=screenTop;
    const g=new THREE.Group();g.position.set(0,0,0);this.towerGroup=g;this.towerScreens=new Map();
    const cabinet=makeTowerScreenCabinet(screenW,screenH,frameHalf+.18);
    const sides=[['north',[0,0,1],[0,0,frameHalf]],['east',[1,0,0],[frameHalf,0,0]],['south',[0,0,-1],[0,0,-frameHalf]],['west',[-1,0,0],[-frameHalf,0,0]]];
    for(const [side,normal,pos] of sides){
      const anchor=new THREE.Object3D();anchor.position.set(pos[0]+normal[0]*.18,screenY,pos[2]+normal[2]*.18);anchor.rotation.y=side==='south'?Math.PI:side==='east'?Math.PI/2:side==='west'?-Math.PI/2:0;anchor.userData={kind:'tower',side};anchor.name=side+' tower screen';g.add(anchor);
      const assembly=cabinet.clone();
      anchor.add(assembly);
      const mesh=assembly.getObjectByName('LED display block');
      const canvas=document.createElement('canvas');
      canvas.width=1024;canvas.height=Math.round(canvas.width*screenH/screenW);
      mesh.userData.displayCanvas=canvas;
      mesh.userData.displayTexture=this.displayTexture(canvas);
      const displayMaterial=new THREE.MeshBasicMaterial({map:mesh.userData.displayTexture,toneMapped:false,fog:false});
      mesh.material=[mesh.material,displayMaterial];
      const element=document.createElement('div');element.className='tower-screen-surface';element.style.width=`${screenW*100}px`;element.style.height=`${screenH*100}px`;element.title=`${side} screen · starting at ${TOWER_START_SECONDS[side]} seconds`;
      const playerHost=document.createElement('div');playerHost.className='tower-screen-player-host';const statusOverlay=document.createElement('div');statusOverlay.className='tower-screen-status';statusOverlay.textContent='ĐANG TẢI YOUTUBE LIVE';element.append(playerHost,statusOverlay);
      const object=new CSS3DObject(element);object.scale.set(.01,.01,.01);object.position.copy(anchor.position);object.rotation.copy(anchor.rotation);object.position.addScaledVector(new THREE.Vector3(...normal),mesh.position.z);element.inert=true;element.style.pointerEvents='none';this.cssScene.add(object);
      this.towerScreens.set(side,{side,normal:new THREE.Vector3(...normal),anchor,object,element,playerHost,statusOverlay,mesh,displayMaterial,width:screenW,height:screenH,startSeconds:TOWER_START_SECONDS[side],player:null,startStatus:'waiting'});
    }
    this.addSolidBounds(-1.5,1.5,-1.5,1.5);
    const pillar=new THREE.Mesh(new THREE.CylinderGeometry(.78,1.02,postHeight,24),this.mat('#f1f5f6'));pillar.position.y=postHeight/2;pillar.castShadow=true;pillar.receiveShadow=true;g.add(pillar);
    for(const [radius,y,height] of [[1.45,.24,.48],[.98,.58,.2],[.84,screenBottom+.1,.18]]){const collar=new THREE.Mesh(new THREE.CylinderGeometry(radius,radius,height,24),this.mat('#dce5e8'));collar.position.y=y;collar.castShadow=true;g.add(collar);}
    for(const [x,z,w,d] of [[0,-3.5,7.2,.2],[0,3.5,7.2,.2],[-3.5,0,.2,7.2],[3.5,0,.2,7.2]]){const arm=this.addBox(g,x,screenBottom+.5,z,w,.16,d,'#e8eff1');arm.castShadow=true;}
    const fasteners=new THREE.InstancedMesh(new THREE.CylinderGeometry(.073,.079,.08,6),this.mat('#627987',.3),24);
    const boltMatrix=new THREE.Matrix4();
    for(let i=0;i<24;i++){
      const angle=i*Math.PI/12;
      fasteners.setMatrixAt(i,boltMatrix.makeTranslation(Math.sin(angle)*1.29,.51,Math.cos(angle)*1.29));
    }
    fasteners.name='Tower base anchor bolts';
    fasteners.castShadow=true;g.add(fasteners);
    this.scene.add(g);
  }


  attachCinemaSurface(){if(!this.cinemaScreen||!this.cinemaSurface)return;this.cinemaSurface.style.width=`${this.cinemaScreenWidth*100}px`;this.cinemaSurface.style.height=`${this.cinemaScreenHeight*100}px`;this.cinemaSurface.style.left='0';this.cinemaSurface.style.top='0';this.cinemaSurface.style.visibility='hidden';this.cinemaSurface.style.maskImage='';this.cinemaSurface.style.webkitMaskImage='';this.cinemaSurface._depthOcclusionMask=false;this.cinemaSurface._depthOcclusionBits=null;const object=new CSS3DObject(this.cinemaSurface);object.scale.set(.01,.01,.01);object.position.copy(this.cinemaScreen.position);object.rotation.copy(this.cinemaScreen.rotation);if(!this.cinemaScreen.userData.projectionMaterial)object.position.z+=.012;this.cssScene.add(object);this.cinemaSurfaceObject=object;this.setCssActive(false);}
  makeCurtainPanel(sign,centerY,z,width,height,centerX=0,fullSpan=false){
    const group=new THREE.Group();
    group.position.set(centerX,centerY,z);group.userData.curtainSide=sign;
    const nx=72,ny=36,span=fullSpan?width:width/2;
    const folds=fullSpan?Math.max(6,Math.round(span/4.3*18)):18;
    const positions=[],uv=[],indices=[];
    for(let iy=0;iy<=ny;iy++){
      const v=iy/ny,y=(v-.5)*height;
      for(let ix=0;ix<=nx;ix++){
        const u=ix/nx,x=fullSpan?(u-.5)*span:sign<0?u*span:-u*span;
        const ripple=Math.sin(u*Math.PI*folds*2)*.19+Math.sin(u*Math.PI*folds+.4)*.07;
        const depth=ripple+.07*Math.sin(v*Math.PI*2+u*3);
        positions.push(x,y+(iy===0||iy===ny?Math.cos(u*Math.PI*folds*2)*.1:0),depth);
        uv.push(u,v);
        if(ix<nx&&iy<ny){const a=iy*(nx+1)+ix,b=a+nx+1;indices.push(a,b,a+1,b,b+1,a+1);}
      }
    }
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const fabric=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:'#7f1839',roughness:.86,side:THREE.DoubleSide}));
    fabric.castShadow=true;fabric.receiveShadow=true;group.add(fabric);
    const trimX=fullSpan?0:sign*span/2;
    this.addBox(group,trimX,-height/2+.08,0,span,.16,.18,'#4b1027').castShadow=true;
    const pleats=new THREE.Mesh(new THREE.BoxGeometry(span,.12,.26),new THREE.MeshStandardMaterial({color:'#a93659',roughness:.75}));
    pleats.position.set(trimX,height/2-.05,0);group.add(pleats);
    this.scene.add(group);
    return group;
  }
  makeOutdoorSpeaker(x,z){const cabinet=this.addBox(this.scene,x,.85,z,.9,1.7,.68,'#101820');cabinet.castShadow=true;cabinet.receiveShadow=true;const grill=this.addBox(this.scene,x,.88,z+.35,.72,1.42,.05,'#1d2931');grill.material.roughness=.95;for(const y of [.48,1.18]){const ring=new THREE.Mesh(new THREE.TorusGeometry(.22,.045,8,20),this.mat('#64717a'));ring.position.set(x,y,z+.39);this.scene.add(ring);const cone=new THREE.Mesh(new THREE.CircleGeometry(.18,20),this.mat('#25343d'));cone.position.set(x,y,z+.405);this.scene.add(cone);}this.addBox(this.scene,x,.12,z,.16,.24,.16,'#242629');}
  makeOutdoorLantern(x,y,z,scale=1){const group=new THREE.Group();group.position.set(x,y,z);const frame=new THREE.MeshStandardMaterial({color:'#b58b50',metalness:.82,roughness:.28}),glass=new THREE.MeshPhysicalMaterial({color:'#f5dca5',emissive:'#ffcf73',emissiveIntensity:.12,transparent:true,opacity:.2,roughness:.18,metalness:.08,side:THREE.DoubleSide}),radius=.58*scale,height=1.34*scale;const cage=new THREE.Mesh(new THREE.CylinderGeometry(radius*.92,radius,height*.62,8,1,true),glass);cage.position.y=0;group.add(cage);for(const ringY of [-height*.36,-height*.31,height*.31,height*.36]){const ring=new THREE.Mesh(new THREE.TorusGeometry(radius*(Math.abs(ringY)>.34*height?.94:1),.035*scale,6,8),frame);ring.rotation.x=Math.PI/2;ring.position.y=ringY;group.add(ring);}for(let i=0;i<8;i++){const angle=i*Math.PI/4,rod=new THREE.Mesh(new THREE.CylinderGeometry(.027*scale,.027*scale,height*.68,6),frame);rod.position.set(Math.cos(angle)*radius*.9,0,Math.sin(angle)*radius*.9);group.add(rod);}for(const capY of [-height*.49,height*.49]){const cap=new THREE.Mesh(new THREE.CylinderGeometry(.15*scale,radius*.72,.25*scale,8),frame);cap.position.y=capY;group.add(cap);}const bulb=new THREE.Mesh(new THREE.SphereGeometry(.2*scale,14,12),new THREE.MeshStandardMaterial({color:'#fff0c7',emissive:'#ffbd58',emissiveIntensity:3.1,roughness:.18}));bulb.position.y=-.02*scale;group.add(bulb);const chain=new THREE.Mesh(new THREE.CylinderGeometry(.025*scale,.025*scale,.55*scale,8),frame);chain.position.y=height*.68;group.add(chain);const light=new THREE.PointLight(0xffc96f,2.3*scale,10*scale,1.8);light.position.y=0;group.add(light);group.traverse(o=>{if(o.isMesh)o.castShadow=false;});this.scene.add(group);return group;}
  makeOutdoorBar(){
    // Rustic two-storey timber kiosk inspired by the supplied coffee-stall reference.
    const z=OUTDOOR_BAR_CENTER_Z,dz=OUTDOOR_BAR_LENGTH_Z,dx=OUTDOOR_BAR_DEPTH_X,
      counterX=OUTDOOR_BAR_COUNTER_CENTER_X,
      wood=this.mat('#805837'),metal=this.mat('#b98e52'),dark=this.mat('#242629');
    const base=this.addBox(this.scene,counterX,.53,z,dx,1.06,dz,'#63452d');base.castShadow=true;base.receiveShadow=true;
    // Counter front has warm vertical timber slats and a deep solid service top.
    this.addBox(this.scene,counterX+dx/2-.035,.65,z,.07,.66,dz-.25,'#3c2a1d');
    for(let i=0;i<17;i++){const zz=z-dz/2+.2+i*(dz-.4)/16;this.addBox(this.scene,counterX+dx/2+.012,.66,zz,.025,.62,.045,'#a77b4a');}
    this.addBox(this.scene,counterX+.18,1.12,z,dx+.36,.16,dz+.16,'#a77b4a');
    // Tall framed back and side supports create the upper wooden shop facade.
    const lift=.68,facadeX=counterX-dx/2+.09;
    const back=this.addBox(this.scene,facadeX,2.48+lift/2,z,.18,2.42+lift,dz-.22,'#62452d');
    this.cameraObstacles.push(back);
    for(let i=0;i<15;i++){const zz=z-(dz-.34)/2+i*(dz-.34)/14;this.addBox(this.scene,facadeX+.105,2.53+lift/2,zz,.035,2.13+lift,.055,i%2?'#805b3b':'#916b46');}
    const postTop=OUTDOOR_BAR_AWNING_Y-.075,postBottom=.68;
    for(const zz of [z-dz/2+.08,z+dz/2-.08]){
      const post=this.addBox(this.scene,counterX,(postTop+postBottom)/2,zz,.18,postTop-postBottom,.18,'#503720');
      post.castShadow=true;this.cameraObstacles.push(post);
      this.addBox(this.scene,counterX,postTop,zz,.2,.12,.2,'#b18a5b');
    }
    this.addBox(this.scene,counterX,1.23,z,.16,.14,dz-.24,'#b18a5b');
    // Sloped roof over the upper facade and a broad awning over the serving window.
    const canopyLED=new THREE.MeshStandardMaterial({color:'#d1a671',emissive:'#ffd39b',emissiveIntensity:.92,roughness:.45});
    canopyLED.userData.cinemaLightingGroup='outdoorBar';
    for(const side of [-1,1]){
      const roofX=counterX+(side<0?0:.85),roof=this.addBox(this.scene,roofX,3.8+lift,z,.95,.16,dz+.6,'#493421');
      roof.rotation.z=-side*.24;roof.castShadow=true;
      const underside=this.addBox(this.scene,roofX,3.69+lift,z,.88,.08,dz+.48,'#a77b4a');underside.rotation.z=-side*.24;
      this.cameraObstacles.push(roof,underside);
      this.addCanopyLED(underside,.88,.08,dz+.48,canopyLED);
    }
    const awning=this.addBox(this.scene,counterX+.81,OUTDOOR_BAR_AWNING_Y,z,1.86,.16,dz+.65,'#785536');
    awning.name='Open-air bar awning';awning.rotation.z=-.035;awning.castShadow=true;this.cameraObstacles.push(awning);
    this.addCanopyLED(awning,1.86,.16,dz+.65,canopyLED);
    for(const zz of [z-1.5,z+1.5]){
      const light=new THREE.PointLight('#ffd39b',1.55,4,2);
      light.name='Outdoor bar canopy wash';light.userData.cinemaLightingGroup='outdoorBar';
      light.position.set(counterX+1.38,OUTDOOR_BAR_AWNING_Y-.24,zz);this.scene.add(light);
    }
    for(const zz of [z-dz/2+.08,z+dz/2-.08]){
      const brace=this.addBox(this.scene,counterX+.32,OUTDOOR_BAR_AWNING_Y-.29,zz,.08,.69,.08,'#503720');
      brace.rotation.z=-.9;this.cameraObstacles.push(brace);
    }
    // A framed chalk menu sits above the service opening, with three smaller category boards.
    const menu=this.addBox(this.scene,counterX+.12,1.73,z,.08,.74,2.62,'#171814');
    this.addBox(this.scene,counterX+.17,1.73,z,.035,.63,2.48,'#263027');
    for(let i=0;i<9;i++)this.addBox(this.scene,counterX+.195,1.84-i*.07,z,.018,.018,1.76-(i%3)*.14,'#d9d2b5');
    for(let i=0;i<3;i++){const board=this.addBox(this.scene,counterX+.19,2.37,z-1.34+i*.98,.06,.33,.82,'#263027');board.material=wood;this.addBox(this.scene,counterX+.23,2.37,z-1.34+i*.98,.025,.22,.7,'#e4d3ae');}
    const sign=this.addSign(this.scene,'OPEN AIR BAR',counterX+.22,OUTDOOR_BAR_AWNING_Y-.50,z,3.15,.48);sign.rotation.y=Math.PI/2;
    // Bottles, warm hanging bulbs, and stools make the service side feel occupied.
    for(let i=0;i<5;i++){const zz=z-dz/2+.5+i*(dz-1)/4,bottle=new THREE.Mesh(new THREE.CylinderGeometry(.075,.09,.34,10),this.mat(['#6fbb7a','#df9952','#84b7d7','#c27b89','#77a86a'][i]));bottle.position.set(counterX+.24,1.4,zz);this.scene.add(bottle);const cap=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,.06,8),metal);cap.position.set(counterX+.24,1.6,zz);this.scene.add(cap);}
    const glassMaterial=new THREE.MeshPhysicalMaterial({color:'#d5f0e8',transparent:true,opacity:.32,roughness:.08,transmission:.62,thickness:.12}),wineMaterial=new THREE.MeshStandardMaterial({color:'#6a1b2a',roughness:.25,metalness:.05});
    for(const [index,offset] of [[0,-.86],[1,-.12],[2,.93]]){const gx=counterX+(index===1?.36:-.05),gz=z+offset,glass=new THREE.Mesh(new THREE.CylinderGeometry(.09,.065,.24,14,1,true),glassMaterial);glass.position.set(gx,1.34,gz);glass.castShadow=true;this.scene.add(glass);const drink=new THREE.Mesh(new THREE.CylinderGeometry(.062,.058,.065,12),index===2?wineMaterial:this.mat('#d7a74e'));drink.position.set(gx,1.27,gz);this.scene.add(drink);if(index===2){const stem=new THREE.Mesh(new THREE.CylinderGeometry(.014,.02,.16,10),glassMaterial);stem.position.set(gx+.22,1.3,gz+.14);this.scene.add(stem);const bowl=new THREE.Mesh(new THREE.SphereGeometry(.105,12,10),glassMaterial);bowl.scale.set(.78,1,.78);bowl.position.set(gx+.22,1.45,gz+.14);this.scene.add(bowl);const wine=new THREE.Mesh(new THREE.SphereGeometry(.074,12,10),wineMaterial);wine.scale.set(.76,.48,.76);wine.position.set(gx+.22,1.43,gz+.14);this.scene.add(wine);}}
    for(const id of OUTDOOR_BAR_STOOL_IDS){
      const {x,y,z}=seatPosition(id,'outdoor'),stool=new THREE.Group();
      stool.position.set(x,y,z);stool.userData={seatId:id,kind:'seat',row:-1,barStool:true,seatTop:OUTDOOR_BAR_STOOL_TOP};
      const stem=new THREE.Mesh(new THREE.CylinderGeometry(.065,.085,.67,12),metal);stem.position.y=.39;stool.add(stem);
      const foot=new THREE.Mesh(new THREE.CylinderGeometry(.22,.25,.07,16),dark);foot.position.y=.07;stool.add(foot);
      const footRing=new THREE.Mesh(new THREE.TorusGeometry(.19,.025,6,18),metal);footRing.rotation.x=Math.PI/2;footRing.position.y=.25;stool.add(footRing);
      const seatBase=new THREE.Mesh(new THREE.CylinderGeometry(OUTDOOR_BAR_STOOL_RADIUS,.28,.13,18),dark);seatBase.position.y=.74;stool.add(seatBase);
      const cushion=new THREE.Mesh(new THREE.CylinderGeometry(.29,.29,.08,18),this.mat('#a77b4a'));cushion.position.y=OUTDOOR_BAR_STOOL_TOP-.04;stool.add(cushion);


      stool.traverse(object=>{if(object.isMesh)object.castShadow=true;});this.scene.add(stool);this.seats.push(stool);this.cameraObstacles.push(stool);
      const r=OUTDOOR_BAR_STOOL_RADIUS;this.addSolidBounds(x-r,x+r,z-r,z+r);
    }
    // A visible bartender silhouette works behind the counter without entering the player state.
    const bartender=new THREE.Group(),skin=this.mat('#bd8d6c'),shirt=this.mat('#283b36'),apron=this.mat('#47312a'),pants=this.mat('#20272c');bartender.position.set(counterX-.08,0,z-.12);
    this.addBox(bartender,0,1.31,0,.48,.64,.34,'#283b36');this.addBox(bartender,.03,1.28,.18,.34,.54,.05,'#6b4b31');this.addBox(bartender,0,.8,-.02,.36,.42,.31,'#20272c');
    const head=new THREE.Mesh(new THREE.SphereGeometry(.19,16,12),skin);head.position.set(0,1.82,.015);bartender.add(head);const hair=new THREE.Mesh(new THREE.SphereGeometry(.195,16,8,0,Math.PI*2,0,Math.PI/2),this.mat('#27221d'));hair.position.set(0,1.9,.015);bartender.add(hair);
    for(const side of [-1,1]){const arm=this.addBox(bartender,side*.31,1.42,.12,.15,.45,.15,'#283b36');arm.rotation.z=side*.14;const hand=new THREE.Mesh(new THREE.SphereGeometry(.075,10,8),skin);hand.position.set(side*.34,1.2,.2);bartender.add(hand);}
    const cap=this.addBox(bartender,0,2.015,.015,.38,.07,.38,'#273b35');cap.rotation.x=-.08;bartender.traverse(object=>{if(object.isMesh)object.castShadow=true;});this.scene.add(bartender);
    const lampMat=new THREE.MeshStandardMaterial({color:'#ffe2a2',emissive:'#ffc85f',emissiveIntensity:1.3});
    lampMat.userData.cinemaLightingGroup='outdoorBar';
    for(const zz of [z-1.65,z+1.65]){
      const lamp=new THREE.Mesh(new THREE.SphereGeometry(.1,12,10),lampMat);
      lamp.position.set(counterX+.15,2.22,zz);this.scene.add(lamp);
      const light=new THREE.PointLight(0xffc879,.55,4,2);
      light.name='Outdoor bar pendant light';light.userData.cinemaLightingGroup='outdoorBar';
      light.position.copy(lamp.position);this.scene.add(light);
    }
    // Freestanding A-frame chalk menu mirrors the reference sign beside the kiosk.
    const boardX=OUTDOOR_BAR_MENU_CENTER_X,boardZ=OUTDOOR_BAR_MENU_CENTER_Z,board=this.addBox(this.scene,boardX,.85,boardZ,.09,1.25,.76,'#2a2a23');board.rotation.y=.15;
    this.addBox(this.scene,boardX+.055,.85,boardZ,.025,1.08,.62,'#111713').rotation.y=.15;
    for(let i=0;i<5;i++)this.addBox(this.scene,boardX+.075,.55+i*.14,boardZ,.018,.018,.42-(i%2)*.06,'#e8e1c8').rotation.y=.15;
    for(const zz of [boardZ-.38,boardZ+.38]){const leg=this.addBox(this.scene,boardX,.59,zz,.1,1.18,.1,'#493421');leg.rotation.z=zz<boardZ?.1:-.1;}
  }
  addCinemaFloor(width, treads, material, outdoor = false) {
    const half = width / 2;
    const positions = [], indices = [], uv = [];
    const quad = (vertices, vertical = false) => {
      const offset = positions.length / 3;
      for (const [x, y, z] of vertices) {
        positions.push(x, y, z);
        uv.push(x / (width / 3), vertical ? y / .34 : z / .34);
      }
      indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
    };
    let previousY = treads[0].y;
    for (const {start, end, y} of treads) {
      quad([[-half,y,start],[-half,y,end],[half,y,end],[half,y,start]]);
      if (y > previousY) {
        quad([[-half,previousY,start],[-half,y,start],[half,y,start],[half,previousY,start]], true);
      }
      if (outdoor) {
        const base = -.055;
        quad([[half,base,start],[half,y,start],[half,y,end],[half,base,end]], true);
        quad([[-half,base,end],[-half,y,end],[-half,y,start],[-half,base,start]], true);
      }
      previousY = y;
    }
    if (outdoor) {
      const {end, y} = treads.at(-1);
      quad([[half,-.055,end],[half,y,end],[-half,y,end],[-half,-.055,end]], true);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const floor = new THREE.Mesh(geometry, material);
    floor.name = 'Cinema treads and apron';
    floor.userData.walkSurface=true;
    floor.receiveShadow = true;
    this.scene.add(floor);
  }

  makeLedWashMaterial(color){
    return new THREE.ShaderMaterial({
      uniforms:{tint:{value:new THREE.Color(color)},strength:{value:.105}},
      transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,
      vertexShader:`varying vec2 surface;void main(){surface=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader:`uniform vec3 tint;uniform float strength;varying vec2 surface;
        void main(){float fade=1.0-smoothstep(0.0,1.0,surface.x);gl_FragColor=vec4(tint,strength*fade*fade);
        #include <colorspace_fragment>
        }`
    });
  }

  addWallBaseLighting(runs,color,name,{flatPerimeter=false}={}){
    const group=new THREE.Group();group.name=name;group.userData.cinemaLightingGroup='wallBase';
    const strips=new THREE.Group();group.add(strips);
    const led=new THREE.MeshStandardMaterial({color:0x000000,metalness:flatPerimeter?0:1,
      emissive:color,emissiveIntensity:1.12,roughness:.56});
    const glow=this.makeLedWashMaterial(color);
    const vertices=[],uv=[],indices=[];
    const wash=(a,b,delta,endDelta=delta)=>{
      const i=vertices.length/3;
      for(const p of [a,b,b.clone().add(endDelta),a.clone().add(delta)])vertices.push(p.x,p.y,p.z);
      uv.push(0,0,0,1,1,1,1,0);indices.push(i,i+1,i+2,i,i+2,i+3);
    };
    const normals=runs.map(({normal:[x,z]})=>new THREE.Vector3(x,0,z));
    const miter=(i,adjacent)=>normals[i].clone().add(normals[adjacent]??new THREE.Vector3());
    const inside=[],outside=[];
    for(const [i,{a,b}] of runs.entries()){
      const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b);
      const dir=end.clone().sub(start).normalize(),height=new THREE.Vector3(0,.095,0);
      if(flatPerimeter){
        if(i===0){
          const cap=start.clone().addScaledVector(dir,-.016);
          inside.push(cap.clone().addScaledVector(miter(i,i-1),.018));
          outside.push(cap.addScaledVector(miter(i,i-1),-.018));
        }
        const corner=end.clone();
        if(i===runs.length-1)corner.addScaledVector(dir,.016);
        inside.push(corner.clone().addScaledVector(miter(i,i+1),.018));
        outside.push(corner.addScaledVector(miter(i,i+1),-.018));
      }else this.addBeam(strips,start.clone().add(height).addScaledVector(dir,-.016),
        end.clone().add(height).addScaledVector(dir,.016),.036,led);
      if(start.y!==end.y)continue;
      const floorOffset=new THREE.Vector3(0,.006,0);
      const washNormal=point=>{
        const corner=runs.findIndex((run,j)=>j!==i&&normals[i].dot(normals[j])===0&&
          [run.a,run.b].some(end=>end.every((coordinate,k)=>Math.abs(point[k]-coordinate)<1e-6)));
        return miter(i,corner);
      };
      const startNormal=flatPerimeter?miter(i,i-1):washNormal(a),endNormal=flatPerimeter?miter(i,i+1):washNormal(b);
      wash(start.clone().add(floorOffset),end.clone().add(floorOffset),startNormal.multiplyScalar(.92),endNormal.multiplyScalar(.92));
      wash(start,end,new THREE.Vector3(0,.54,0));
    }
    if(flatPerimeter){
      const outline=[...inside,...outside.reverse()].map(point=>new THREE.Vector2(point.x,-point.z));
      const geometry=new THREE.ExtrudeGeometry(new THREE.Shape(outline),{depth:.036,bevelEnabled:false});
      const strip=new THREE.Mesh(geometry,led);strip.rotation.x=-Math.PI/2;strip.position.y=.077;strips.add(strip);
    }else this.mergeStaticAssembly(strips);
    strips.children[0].name='Continuous wall-base LEDs';strips.children[0].castShadow=false;
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
    const spill=new THREE.Mesh(geometry,glow);spill.name='Wall-base local wash';spill.userData.cinemaHalo=true;group.add(spill);
    this.scene.add(group);
  }

  addIndoorWallBaseLighting(treads,roomId,screenZ){
    const x=indoorWallHalfWidth(roomId)-.036,rear=INDOOR_REAR_WALL_Z-.036;
    const sections=[{start:screenZ+1,end:CINEMA_STAGE_FRONT_Z,y:CINEMA_STAGE_TOP},
      {...treads[0],start:CINEMA_STAGE_FRONT_Z},...treads.slice(1)];
    const top=sections.at(-1).y,runs=[];
    for(const side of [-1,1]){
      const normal=[-side,0],wall=side*x;
      const door=roomId===T1_CINEMA_ID?T1_DOORS.find(item=>item.side===side):null;
      for(const [i,{start,end,y}] of sections.entries()){
        const limit=Math.min(end,rear);
        const spans=door?[[start,Math.min(limit,door.minZ-.08)],[Math.max(start,door.maxZ+.08),limit]]:[[start,limit]];
        for(const [a,b] of spans)if(a<b)runs.push({a:[wall,y,a],b:[wall,y,b],normal});
        if(i&&sections[i-1].y!==y&&(!door||start<door.minZ-.08||start>door.maxZ+.08)){
          runs.push({a:[wall,sections[i-1].y,start],b:[wall,y,start],normal});
        }
      }
    }
    runs.push({a:[-x,top,rear],b:[x,top,rear],normal:[0,-1]});
    this.addWallBaseLighting(runs,roomId===T1_CINEMA_ID?'#ff263f':'#ffffff','Indoor wall-base lighting');
  }

  addCinemaStage(width, start, front, height, surface, ledColor, topSurface = surface, base = 0) {
    const canvas = document.createElement('canvas');
    canvas.width = 4096;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const color = surface.color;
    const background = color.getStyle();
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff4dc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const faceHeight = height - base;
    ctx.translate(canvas.width/2,0);
    if(this.roomId===T1_CINEMA_ID)ctx.scale(2*INDOOR_WALL_INNER_X/width,1);
    this.drawDisplayLine(ctx, 'HOMEGROUND PARTY', 0, canvas.height * height / (2 * faceHeight),
      53 * height / faceHeight, 800, canvas.width * .8);
    const face = new THREE.MeshBasicMaterial({map: this.displayTexture(canvas)});
    if(this.mode==='cinema')face.userData.cinemaStageFace=true;
    const stage = new THREE.Mesh(new THREE.BoxGeometry(width, faceHeight, front - start),
      [surface, surface, topSurface, surface, face, surface]);
    stage.name = 'Cinema stage';
    stage.position.set(0, (height + base) / 2, (start + front) / 2);
    stage.castShadow = stage.receiveShadow = true;
    this.scene.add(stage);
    const t1=this.roomId===T1_CINEMA_ID;
    const led = this.addBox(this.scene, 0, height - .024, front + .004, width, .026, .018,
      new THREE.MeshStandardMaterial({color:t1?0x000000:ledColor,metalness:t1?1:0,emissive:ledColor,emissiveIntensity:t1?1.12:1.65}));
    led.name = 'Stage edge LED';
    if(this.mode==='cinema')led.material.userData.cinemaLightingGroup='frontStage';
    led.castShadow = false;
    return stage;
  }

  addCinemaTicker(screen,backZ,support){
    const {width,height:screenHeight}=screen.geometry.parameters;
    const height=.36,depth=.15,gap=.072,bezel=.025;
    const frame=new THREE.Group();
    frame.name='Cinema LED message display';
    frame.position.set(screen.position.x,screen.position.y-screenHeight/2-gap-height/2,backZ+depth/2);
    const shell=new THREE.MeshStandardMaterial({color:'#161c20',metalness:.55,roughness:.42});
    this.addBox(frame,0,0,0,width,height,depth,shell).castShadow=false;
    const faceWidth=width-2*bezel,faceHeight=height-2*bezel;
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    const font=`700 43px ${this.displayFont}`;
    const pixelsPerUnit=64/faceHeight;
    ctx.font=font;
    const loopWidth=Math.ceil(ctx.measureText(CINEMA_TICKER_MESSAGE).width+2.4*pixelsPerUnit);
    canvas.width=Math.min(loopWidth,this.renderer.capabilities.maxTextureSize);
    canvas.height=64;
    const background=ctx.createLinearGradient(0,0,0,64);
    background.addColorStop(0,'#130e08');background.addColorStop(.5,'#1d1409');background.addColorStop(1,'#100c08');
    ctx.fillStyle=background;ctx.fillRect(0,0,canvas.width,64);
    ctx.scale(canvas.width/loopWidth,1);
    ctx.font=font;ctx.textBaseline='middle';
    const red=this.roomId===T1_CINEMA_ID;
    ctx.fillStyle=red?'#ff5166':'#e7b670';ctx.shadowColor=red?'#d12343':'#80552b';ctx.shadowBlur=3;
    ctx.fillText(CINEMA_TICKER_MESSAGE,0,34);
    ctx.shadowBlur=0;ctx.fillStyle='rgba(16,10,5,.20)';
    for(let y=1;y<64;y+=4)ctx.fillRect(0,y,loopWidth,1);
    const length=loopWidth/pixelsPerUnit,texture=this.displayTexture(canvas);
    texture.wrapS=THREE.RepeatWrapping;
    texture.repeat.x=faceWidth/length;
    const face=new THREE.Mesh(new THREE.PlaneGeometry(faceWidth,faceHeight),
      new THREE.MeshBasicMaterial({map:texture,toneMapped:false}));
    face.name='Scrolling LED text surface';face.position.z=depth/2+.002;frame.add(face);
    if(support){
      const {postX,trussZ}=support,bracketWidth=postX-width/2+.14;
      const bracketDepth=backZ+.065-trussZ;
      for(const side of [-1,1]){
        const bracket=this.addBox(frame,side*(width/2+bracketWidth/2-.08),0,
          (backZ+.065+trussZ)/2-frame.position.z,bracketWidth,.125,bracketDepth,shell);
        bracket.name='Outdoor LED mounting bracket';
      }
    }
    this.scene.add(frame);
    return {texture,length};
  }

  addSeatFootrest(seat, id, x, seatTop, frontZ, material) {
    const support=new THREE.Group();
    support.position.z=FOOTREST_TRAVEL;
    seat.add(support);
    this.seatFootrests.set(id,support);
    const top = seatFootrestY(seatTop);
    this.addBox(support,x,top-.023,frontZ,.66,.046,SEAT_FOOTREST_DEPTH,material).name = 'Seat footrest';
    for (const side of [-1,1]) this.addBox(support,x+side*.25,top-.065,frontZ-Math.sign(frontZ)*.165,.075,.10,.29,material);
  }

  addIndoorChair(id, position, rotation = 0, cushion = '#193e5a', backrest = '#214c69') {
    const seat=new THREE.Group(), w=INDOOR_SEAT_WIDTH;
    seat.position.set(position.x,position.y,position.z);
    seat.rotation.y=rotation;
    this.addBox(seat,0,.22,0,.34,.45,.34,'#101925');
    this.addBox(seat,0,.53,0,w,.3,.86,cushion);
    this.addBox(seat,0,.78,.34,w,.84,.24,backrest);
    this.addBox(seat,0,1.23,.39,w-.08,.18,.2,backrest);
    for(const x of [-w*.62,w*.62]){
      this.addBox(seat,x,.68,0,.12,.42,.94,'#101925');
      const cup=new THREE.Mesh(new THREE.CylinderGeometry(.06,.055,.07,10),this.mat('#8393a5'));
      cup.position.set(x,.91,.12);
      seat.add(cup);
    }
    this.addSeatFootrest(seat,id,0,.68,-.49,'#152438');
    seat.userData={seatId:id,kind:'seat',row:id.charCodeAt(0)-65,seatTop:.68};
    this.scene.add(seat);
    this.seats.push(seat);
    this.cameraObstacles.push(seat);
    return seat;
  }

  showGuestPlazaOverview() {
    const eye=new THREE.Vector3(28,41,46), target=new THREE.Vector3(0,0,7);
    this.configurePresetView(eye,target,{fov:91,wide:true});
    this.camera.position.copy(eye);
    this.camera.lookAt(target);
    this.cameraDistance=this.cameraDistanceTarget;
    this.cameraYaw=this.pointer.yaw;
    this.cameraPitch=this.pointer.pitch;
    this.cameraPresetName='wide';
  }

  addPaneledWallBays(parent,sign,options){
    const {innerX,minZ,maxZ,bays,bayEdges,height,reliefCeiling=12,panel,surround,recess,trim,lampHousing,warmDiffuser,
      fixtureName,t1Lamp,door,floorAt=()=>0,obstacles=true}=options;
    const wallX=inset=>sign*(innerX-inset), regularDepth=(maxZ-minZ)/bays;
    for(let bay=0;bay<bays;bay++){
      const start=bayEdges?.[bay]??minZ+bay*regularDepth;
      const bayDepth=bayEdges?bayEdges[bay+1]-start:regularDepth;
      const z=start+bayDepth/2, floor=floorAt(z), heightScale=(height-floor)/reliefCeiling;
      const y=local=>floor+local*heightScale;
      const box=(inset,at,w,h,d,material,offset=0)=>{
        const center=z+offset, halfHeight=h*heightScale/2;
        const low=y(at)-halfHeight,high=y(at)+halfHeight,front=center-d/2,back=center+d/2;
        const opening=bay===door?.bay&&low<door.top+.08&&back>door.minZ-.081&&front<door.maxZ+.081;
        const parts=opening?[
          [front,Math.min(back,door.minZ-.081),low,high],[Math.max(front,door.maxZ+.081),back,low,high],
          [Math.max(front,door.minZ-.081),Math.min(back,door.maxZ+.081),door.top+.08,high]
        ]:[[front,back,low,high]];
        return parts.filter(([a,b,c,e])=>b>a&&e>c).map(([a,b,c,e])=>{
          const mesh=this.addBox(parent,wallX(inset),(c+e)/2,(a+b)/2,w,e-c,b-a,material);
          mesh.castShadow=false;
          return mesh;
        });
      };
      const reliefBox=(...args)=>{
        const pieces=box(...args);
        if(obstacles)this.cameraObstacles.push(...pieces);
      };
      reliefBox(.045,5.53,.10,8.02,bayDepth-.22,surround);
      box(.094,5.85,.086,6.18,bayDepth-.68,recess);
      reliefBox(.146,6.03,.07,5.26,bayDepth-1.14,panel);
      for(const offset of [-1,1]){
        const edge=offset*(bayDepth-.44)/2;
        reliefBox(.115,5.53,.23,7.66,.14,panel,edge);
        box(.233,5.96,.025,5.98,.039,trim,edge);
      }
      reliefBox(.12,2.07,.24,.23,bayDepth-.54,panel);
      box(.12,9.13,.24,.21,bayDepth-.54,panel);
      box(.052,1.02,.11,1.25,bayDepth-.62,recess);

      if(!fixtureName)continue;
      const fixture=new THREE.Group();
      fixture.name=fixtureName;
      fixture.position.set(wallX(.175),y(6),z);
      fixture.rotation.y=-sign*Math.PI/2;
      parent.add(fixture);
      if(t1Lamp){
        this.addT1WallLamp(fixture,t1Lamp);
        this.cameraObstacles.push(fixture);
        continue;
      }
      this.addBox(fixture,0,0,.028,.63,.68,.066,lampHousing).castShadow=false;
      this.addBox(fixture,0,.304,.205,.66,.072,.35,lampHousing).castShadow=false;
      this.addBox(fixture,0,-.304,.115,.57,.072,.18,lampHousing).castShadow=false;
      const bulb=this.addBox(fixture,0,0,.216,.51,.539,.296,warmDiffuser);
      bulb.castShadow=false;
      this.cameraObstacles.push(fixture);
      const light=new THREE.PointLight(0xffd193,3,3.35,2);
      light.position.set(wallX(.65),y(6),z);
      light.userData.performanceOptional=bay%2!==0;
      parent.add(light);
      if(this.mode==='cinema') this.cinemaWallLights.push({fixture,bulb,light});
    }
  }

  addT1SideDoor(door,wall,roomStart,roomEnd){
    const shellX=door.side*(T1_INNER_WALL+T1_WALL_THICKNESS/2);
    const shell=(min,max,low,high)=>{
      const mesh=this.addBox(this.scene,shellX,(low+high)/2,(min+max)/2,T1_WALL_THICKNESS,high-low,max-min,wall);
      mesh.name='T1 side wall around opening';
      this.cameraObstacles.push(mesh);
    };
    shell(roomStart,door.minZ,0,16);
    shell(door.maxZ,roomEnd,0,16);
    shell(door.minZ,door.maxZ,door.top,16);

    const frame=this.mat('#482130',.48),panel=this.mat('#401420',.58),inlay=this.mat('#5f273c',.62);
    const hardware=new THREE.MeshStandardMaterial({color:'#a88271',metalness:.64,roughness:.35});
    const casingX=door.side*(T1_INNER_WALL-.04),casing=.08,clearWidth=door.maxZ-door.minZ;
    const roomFrame=(y,z,w,h,d,material)=>this.addBox(this.scene,casingX,y,z,w,h,d,material);
    for(const edge of [door.minZ,door.maxZ]){
      const direction=Math.sign(edge-door.z),z=edge+direction*casing/2;
      const jamb=roomFrame(door.floor+(door.top-door.floor)/2,z,.16,door.top-door.floor,casing,frame);
      jamb.name='T1 door jamb';this.cameraObstacles.push(jamb);
    }
    roomFrame(door.top+casing/2,door.z,.16,casing,clearWidth+2*casing,frame).name='T1 door lintel';
    this.addBox(this.scene,shellX,door.floor-.045,door.z,T1_WALL_THICKNESS,.09,clearWidth,this.mat('#212634',.79))
      .name='T1 flush doorway threshold';

    const pivot=new THREE.Group();
    pivot.name='T1 side door '+door.id;
    pivot.position.set(door.hingeX,door.floor,door.hingeZ);
    pivot.userData.doorId=door.id;
    this.scene.add(pivot);
    const leaf=this.addBox(pivot,-door.side*door.depth/2,door.height/2,door.width/2,door.depth,door.height,door.width,panel);
    leaf.name='T1 door leaf';
    if(door.id==='right'){
      const hospital=this.mat('#f1f4f5',.54);
      leaf.material=[hospital,panel,panel,panel,panel,panel];
    }else{
      const hall=new THREE.MeshStandardMaterial({color:MEDITATION_WALL_WOOD,map:woodGrain(),roughness:.85,
        emissive:MEDITATION_WALL_WOOD,emissiveIntensity:.22});
      leaf.material=[panel,hall,panel,panel,panel,panel];
    }
    this.cameraObstacles.push(leaf);
    const face=-door.side*(door.depth+.003);
    for(const y of [.67,2.04,2.89])this.addBox(pivot,face,y,door.width/2,.006,.52,door.width-.30,inlay);
    for(const offset of [.14,door.width-.14])this.addBox(pivot,face,door.height/2,offset,.006,door.height-.24,.025,hardware);
    for(const y of [.42,1.76,3.08]){
      const hinge=new THREE.Mesh(new THREE.CylinderGeometry(.024,.024,.17,12),hardware);
      hinge.position.set(0,y,0);hinge.name='T1 door hinge';pivot.add(hinge);
    }
    pivot.userData.handles=[];
    for(const [offset,side] of [[door.depth+.035,-door.side],[.035,door.side]]){
      const lever=new THREE.Group();
      lever.position.set(side*offset,1.43,door.width-.13);
      pivot.add(lever);pivot.userData.handles.push(lever);
      const handle=this.addBox(lever,side*.016,0,-.107,.061,.043,.232,hardware);
      handle.name='T1 door lever handle';
      this.addBox(lever,side*.008,0,0,.08,.064,.057,hardware);
      this.addBox(pivot,side*(offset-.025),1.43,door.width-.13,.032,.20,.071,hardware);
    }
    this.t1DoorView.pivots.set(door.id,pivot);
  }

  syncT1Doors(snapshot){
    const view=this.t1DoorView;
    if(!view||snapshot?.roomId!==this.roomId||snapshot.revision<=view.revision)return;
    view.states=snapshot.doors;
    view.revision=snapshot.revision;
    const now=performance.now(),offset=snapshot.time-now;
    view.offset=view.offset==null?offset:view.offset+THREE.MathUtils.clamp(offset-view.offset,-24,24)*.14;
    this.updateT1Doors(now);
  }

  t1DoorTime(now=performance.now()){
    return this.t1DoorView.offset==null?Date.now():now+this.t1DoorView.offset;
  }

  prepareMeditationRoom(){
    if(this.meditation||this.roomId!==T1_CINEMA_ID)return;
    const start=this.cameraObstacles.length;
    this.meditation=addMeditationRoom(this);
    this.meditationCameraObstacles=this.cameraObstacles.slice(start);
    this.meditation.visible=false;
  }

  scheduleMeditationWarmup(){
    const view=this.t1DoorView;
    const prepare=()=>{
      this.meditationWarmup=null;
      if(this.t1DoorView!==view)return;
      this.prepareMeditationRoom();
      if(!this.meditation?.visible){
        const camera=this.camera.clone();
        camera.layers.disable(CINEMA_BEAM_LAYER);
        this.meditation.visible=true;
        try{this.renderer.compileAsync(this.scene,camera).catch(()=>{});}
        finally{this.meditation.visible=false;}
      }
    };
    if(window.requestIdleCallback){
      const id=requestIdleCallback(prepare,{timeout:1600});
      this.meditationWarmup=()=>cancelIdleCallback(id);
    }else{
      const id=setTimeout(prepare,230);
      this.meditationWarmup=()=>clearTimeout(id);
    }
  }

  updateT1Doors(now){
    if(!this.t1DoorView)return;
    const time=this.t1DoorTime(now);
    for(const door of T1_DOORS){
      const pose=t1DoorPose(this.t1DoorView.states[door.id],time);
      const pivot=this.t1DoorView.pivots.get(door.id);
      pivot.rotation.y=door.side*pose.angle;
      for(const lever of pivot.userData.handles)lever.rotation.x=-(pose.handle??0)*.62;
    }
    const player=this.local?.position;
    if(player){
      const inside=inMeditation(player.x,player.z),cameraInside=inMeditation(this.camera.position.x,this.camera.position.z);
      const open=Math.abs(this.t1DoorView.pivots.get('left').rotation.y)>.012;
      if(!this.meditation&&(inside||open))this.prepareMeditationRoom();
      if(this.meditation){
        this.meditation.visible=inside||cameraInside||open;
        if(this.meditation.visible)this.meditation.userData.animateAltar?.(now,this.camera.position);
      }
    }
  }

  doorActor(avatar,now=performance.now()){
    if(!avatar||!this.t1DoorView)return null;
    const {states}=this.t1DoorView;
    const door=T1_DOORS.find(item=>states[item.id]?.actor===avatar.userData.id);
    return door?t1DoorActor(door,states[door.id],this.t1DoorTime(now)):null;
  }

  poseDoorActor(avatar,door){
    const u=avatar.userData;
    if(door.reach<.002)return;
    const weight=door.reach,handWorld=new THREE.Vector3(door.hand.x,door.hand.y,door.hand.z);
    const gap=Math.hypot(door.hand.x-avatar.position.x,door.hand.z-avatar.position.z);
    const lean=THREE.MathUtils.clamp(gap*.58,.14,.36);
    applyAvatarAction(avatar,{weight,handWeight:0,leanX:lean,twist:door.twist,upperBodyBob:-.017},1,ACTION_LEG_RIG);
    u.upperBodyRig.position.z+=Math.max(0,gap-.41)*.48*weight;
    const local=u.upperBodyRig.worldToLocal(handWorld);
    const index=door.handIndex,direction=index===0?-1:1;
    const approach=new THREE.Vector3(.038*direction,door.lever*.028,.072);
    const wrist=local.clone().sub(approach);
    const hands=[null,null];hands[index]=[...wrist,.16*direction,-.55,.82,.25*direction,.88,.43,.91*door.grip];
    applyAvatarAction(avatar,{weight:0,handWeight:weight,hands,thumbGrip:.81*door.grip,
      shoulderIn:[.047,.047],elbowPoles:[[-1,-.78,.03],[1,-.78,.03]]},1,ACTION_LEG_RIG);
    u.actionPoseApplied=true;
  }

  setInteractionRoot(avatar,point){
    avatar.position.set(point.x,point.y,point.z);
    avatar.rotation.y=avatar.userData.rotation=point.rotation;
    if(!avatar.userData.local)avatar.userData.target.copy(avatar.position);
    else {this.seatPath=null;this.sTurnRequested=false;this.turnAround=null;}
  }

  meditationActor(avatar,now){
    const u=avatar.userData;
    u.meditationFrame=u.meditation?sampleMeditation(u.meditation,this.postureTime(now)):null;
    return u.meditationFrame;
  }
  updateWoodenFish(now){
    const instrument=this.meditation?.userData.mokugyo;
    if(!instrument)return;
    const owner=this.meditationOccupancy?.[MEDITATION_FISH.id];
    const actor=owner===this.local?.userData.id?this.local:this.remote.get(owner);
    instrument.update(actor,actor?.userData.meditationFrame);
    const position=this.local?.position;
    this.woodenFishAudio??=new WoodenFishAudio();
    this.woodenFishAudio.update(actor?.userData.meditation?.action,this.postureTime(now),position,this.onWoodenFishVolume?.()??1);
  }

  nearbyT1Door(){
    if(!this.t1DoorView||!this.local)return null;
    const position=this.local.position,time=this.t1DoorTime();
    for(const door of T1_DOORS){
      const pose=t1DoorPose(this.t1DoorView.states[door.id],time);
      if(!t1DoorInRange(door,position,this.groundHeight(position.x,position.z,true),pose))continue;
      if(['closed','open','ajar'].includes(pose.phase))return {id:door.id,phase:pose.phase};
    }
    return null;
  }

  addT1WallLamp(fixture,{metal,opal,frame,shape,wash,localLight}){
    const halo=wash.clone();
    halo.userData.cinemaHalo=true;
    halo.position.z=.012;
    halo.name='Warm wash on the burgundy wall';
    fixture.add(halo);
    this.addBox(fixture,0,0,.024,.88,.37,.049,metal).name='Dark metal mounting plate';
    for(const y of [-.18,.18]){
      this.addBox(fixture,0,y,.142,1.29,.042,.267,metal).name='Wall sconce retaining bracket';
    }
    const housing=new THREE.Mesh(frame,metal);
    housing.position.z=.107;
    housing.name='T1 silhouette housing';
    const front=new THREE.Mesh(shape,opal);
    front.position.z=.217;
    front.name='T1 warm yellow opal diffuser';
    fixture.add(housing,front);
    fixture.traverse(part=>{if(part.isMesh)part.castShadow=false;});
    const light=localLight.clone();
    light.position.set(0,-.05,.65);
    light.userData.performanceOptional=true;
    fixture.add(light);
  }

  addT1RearLogo(rearWall,ceilingHeight,roomWidth){
    const rearFloor=cinemaFloorHeight(rearWall-.12,T1_CINEMA_ID,true);
    const usable=ceilingHeight-rearFloor;
    const width=Math.min(roomWidth*.47,usable*1.01);
    const group=new THREE.Group();
    group.name='Illuminated T1 rear wall emblem';
    group.position.set(0,rearFloor+usable/2,rearWall-.014);
    group.rotation.y=Math.PI;
    const glow=t1WallHalo('#db143f',width*1.35,width*.61,.55);
    glow.userData.cinemaHalo=true;
    glow.position.z=.014;
    group.add(glow);
    const logo=new THREE.Mesh(t1LogoGeometry(width,.22),[
      new THREE.MeshStandardMaterial({color:'#e2012d',emissive:'#e2012d',emissiveIntensity:.88,roughness:.54}),
      new THREE.MeshStandardMaterial({color:'#b50c2e',emissive:'#a30624',emissiveIntensity:.40,roughness:.54})
    ]);
    logo.position.z=.085;
    logo.name='Red emissive extruded T1 logo';
    group.add(logo);
    const light=new THREE.PointLight('#e2012d',20,6.2,2);
    light.position.set(0,0,.72);
    group.add(light);
    this.cameraObstacles.push(logo);
    this.scene.add(group);
  }

  addLayeredCeiling(architecture,{innerX,minZ,maxZ,height,bays,surround,coverEnds=false,
    soffitColor='#d9e0e7',ribColor='#bdc8d4'}){
    const centerZ=(minZ+maxZ)/2,depth=maxZ-minZ,bayDepth=depth/bays;
    const soffit=this.mat(soffitColor),rib=this.mat(ribColor);
    const diffuser=new THREE.MeshStandardMaterial({color:0xdaeeff,emissive:0x8ac9ff,emissiveIntensity:1});
    const width=1.45*(coverEnds?1.45:1),edge=innerX-width;
    const slab=(x,y,z,w,h,d,material,name)=>{
      const mesh=this.addBox(architecture,x,y,z,w,h,d,material);
      mesh.castShadow=false;
      mesh.name=name;
      return mesh;
    };
    for(const sign of [-1,1]){
      const perimeter=slab(sign*(innerX-width/2),height-.27,centerZ,width,.54,depth,soffit,'Ceiling perimeter soffit');
      const lip=slab(sign*edge,height-.17,centerZ,.26,.34,depth,rib,'Ceiling inner lip');
      this.cameraObstacles.push(perimeter,lip);
      for(let bay=0;bay<bays;bay++){
        const z=minZ+(bay+.5)*bayDepth;
        slab(sign*(edge+.28),height-.55,z,.063,.025,bayDepth-.49,diffuser,'Ceiling cove light');
      }
    }
    for(let bay=0;bay<bays;bay++){
      const z=minZ+(bay+.5)*bayDepth;
      const beam=slab(0,height-.135,z,2*edge,.27,.38,rib,'Ceiling transverse rib');
      this.cameraObstacles.push(beam);
      if(bay>0)slab(0,height-.032,z-bayDepth/2,2*(edge-.62),.07,bayDepth-.56,surround,'Ceiling recessed panel');
      slab(0,height-.312,z,2.9,.09,.33,surround,'Ceiling light housing');
      const fixture=slab(0,height-.372,z,2.44,.043,.19,diffuser,coverEnds?'Indoor ceiling light':'Gathering ceiling light');
      let light;
      if(bay%2===0||(coverEnds&&bay===bays-1)){
        light=new THREE.PointLight(0xd9e8ff,coverEnds?3.5:8,coverEnds?20:16,2);
        light.position.set(0,height-1.32,z);
        architecture.add(light);
      }
      if(coverEnds)this.cinemaCeilingLights.push({lamp:fixture,light});
    }
    if(coverEnds)for(const z of [minZ+bayDepth/4,maxZ-bayDepth/4]){
      slab(0,height-.032,z,2*(edge-.62),.07,bayDepth/2-.3,surround,'Ceiling recessed end panel');
    }
  }

  addGatheringArchitecture() {
    const {minX,maxX,minZ,maxZ}=GATHERING_BOUNDS;
    const roomWidth=maxX-minX, roomDepth=maxZ-minZ, centerZ=(minZ+maxZ)/2;
    const height=GATHERING_CEILING_HEIGHT, slabThickness=.24, wallThickness=.18;
    const bays=6;
    const architecture=new THREE.Group();
    architecture.name='Gathering room architecture';
    this.scene.add(architecture);
    const wall=this.mat('#dfe3e8'), surround=this.mat('#c4ccd4'), panel=this.mat('#e8edf2');
    const recess=this.mat('#d1d9e1'), trim=this.mat('#a0acba',.62);
    const ceiling=this.mat('#e3e7ec');
    const lampHousing=this.mat('#222429',.52);
    const warmDiffuser=new THREE.MeshStandardMaterial({
      color:0xffefce, emissive:0xffd795, emissiveIntensity:1.6, roughness:.47
    });
    const floor=this.addBox(architecture,0,-slabThickness/2,centerZ,roomWidth,slabThickness,roomDepth,'#1c2430');
    floor.name='Gathering room finished floor';
    floor.userData.walkSurface=true;
    floor.castShadow=false;
    const roof=this.addBox(architecture,0,height+slabThickness/2,centerZ,
      roomWidth+2*wallThickness,slabThickness,roomDepth+2*wallThickness,ceiling);
    roof.name='Gathering room main ceiling';
    roof.castShadow=false;
    this.cameraObstacles.push(roof);
    const logoGeometry=t1LogoGeometry(6.35,.26);
    logoGeometry.computeBoundingBox();
    const logo=new THREE.Mesh(logoGeometry,[
      new THREE.MeshBasicMaterial({color:'#e2012d',toneMapped:false}),
      new THREE.MeshStandardMaterial({color:'#e2012d',roughness:.52})
    ]);
    logo.name='Gathering rear T1 logo';
    logo.position.set(0,6-logoGeometry.boundingBox.min.y,maxZ-.001);
    this.cameraObstacles.push(logo);
    logo.rotation.y=Math.PI;
    architecture.add(logo);

    const stageFront=GATHERING_STAGE.frontZ;
    for(const sign of [-1,1]){
      const wallX=inset=>sign*(maxX-inset);
      const side=this.addBox(architecture,wallX(-wallThickness/2),height/2,centerZ,
        wallThickness,height,roomDepth+2*wallThickness,wall);
      side.name='Gathering room side wall';
      const endZ=sign<0?minZ-wallThickness/2:maxZ+wallThickness/2;
      const end=this.addBox(architecture,0,height/2,endZ,roomWidth,height,wallThickness,wall);
      end.name='Gathering room end wall';
      this.cameraObstacles.push(side,end);
      this.addBox(architecture,wallX(.055),.145,(stageFront+maxZ)/2,
        .11,.29,maxZ-stageFront,surround);
      this.addBox(architecture,wallX(.09),9.57,centerZ,.18,.135,roomDepth,trim);

      this.addPaneledWallBays(architecture,sign,{
        innerX:maxX,minZ,maxZ,bays,height,panel,surround,recess,trim,lampHousing,warmDiffuser,
        fixtureName:'Gathering wall light'
      });
    }
    this.addLayeredCeiling(architecture,{innerX:maxX,minZ,maxZ,height,bays,surround});

    // The fixtures light the wall and ceiling bays. Keep the directional
    // shadow pass for furniture and avatars within the room.
    architecture.traverse(object=>{if(object.isMesh)object.castShadow=false;});
    const fill=this.scene.children.find(object=>object.isHemisphereLight);
    fill.color.set('#eef2fc');
    fill.groundColor.set('#a2a9b2');
    fill.intensity=1.55;
    const roomLight=this.scene.children.find(object=>object.isDirectionalLight);
    roomLight.intensity=1.65;
    roomLight.position.set(0,9.7,3.4);
    roomLight.target.position.set(0,0,centerZ);
    this.scene.add(roomLight.target);
    Object.assign(roomLight.shadow.camera,{left:-9,right:9,top:12,bottom:-12,far:28});
    roomLight.shadow.camera.updateProjectionMatrix();
  }

  addGatheringStage() {
    const stage=GATHERING_STAGE;
    const deck=this.mat('#171d2a');
    const platform=this.addCinemaStage(GATHERING_BOUNDS.maxX-GATHERING_BOUNDS.minX,
      stage.minZ,stage.frontZ,stage.height,deck,0x32aaff);
    this.cameraObstacles.push(platform);
    const half=stage.rampHalfWidth, h=stage.height, front=stage.frontZ, end=stage.rampEnd;
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute([
      -half,h,front,-half,0,end,half,0,end,half,h,front,
      -half,0,front,half,0,front
    ],3));
    geometry.setIndex([0,1,2,0,2,3,0,4,1,3,2,5]);
    geometry.computeVertexNormals();
    for(const x of stage.rampCenters){
      const ramp=new THREE.Mesh(geometry,deck);
      ramp.name='Gathering stage access ramp';
      ramp.position.x=x;
      ramp.receiveShadow=true;
      this.scene.add(ramp);
      this.cameraObstacles.push(ramp);
    }
  }

  addGatheringTrophyDisplay() {
    const {x,z,width,depth,height}=GATHERING_PEDESTAL;
    const stageTop=GATHERING_STAGE.height, displayFloor=stageTop+height, enclosureHeight=1.42;
    const plinth=this.addBox(this.scene,x,stageTop+height/2,z,width,height,depth,
      this.mat('#202734',.49));
    plinth.name='Gathering rules and trophy pedestal';

    // An original display cup fills the case until a licensed model is supplied.
    const trophy=new THREE.Group();
    trophy.name='Gathering display trophy (temporary)';
    trophy.position.set(x,displayFloor,z);
    this.scene.add(trophy);
    const alloy=new THREE.MeshStandardMaterial({color:'#d9bd79',metalness:.46,roughness:.28});
    const inset=new THREE.MeshStandardMaterial({color:'#2d5485',metalness:.24,roughness:.32});
    const silhouette=[
      [0,0],[.235,0],[.252,.037],[.252,.092],[.205,.145],[.142,.172],
      [.097,.28],[.115,.43],[.188,.51],[.242,.67],[.27,.84],[.293,1.025],
      [.286,1.052],[.251,1.052],[.238,.91],[.211,.77],[.17,.648],
      [.111,.543],[0,.51]
    ];
    const bowl=new THREE.Mesh(new THREE.LatheGeometry(
      silhouette.map(([radius,y])=>new THREE.Vector2(radius,y)),40),alloy);
    bowl.castShadow=true;
    trophy.add(bowl);
    this.addBox(trophy,0,.068,.25,.228,.044,.011,inset);
    for(const sign of [-1,1]){
      const arc=new THREE.CatmullRomCurve3([
        [sign*.24,.84,0],[sign*.39,.99,0],[sign*.456,.89,0],
        [sign*.424,.73,0],[sign*.317,.631,0],[sign*.218,.616,0]
      ].map(point=>new THREE.Vector3(...point)));
      trophy.add(new THREE.Mesh(new THREE.TubeGeometry(arc,22,.027,8,false),alloy));
    }

    const caseGeometry=new THREE.BoxGeometry(width,enclosureHeight,depth);
    const pane=new THREE.MeshPhysicalMaterial({
      color:'#d8edf4',transparent:true,opacity:.115,depthWrite:false,
      roughness:.13,metalness:.03,clearcoat:1,side:THREE.DoubleSide
    });
    const bottom=new THREE.MeshBasicMaterial({visible:false});
    const enclosure=new THREE.Mesh(caseGeometry,[pane,pane,pane,bottom,pane,pane]);
    enclosure.name='Gathering trophy glass enclosure';
    enclosure.position.set(x,displayFloor+enclosureHeight/2,z);
    const seams=new THREE.LineSegments(new THREE.EdgesGeometry(caseGeometry),
      new THREE.LineBasicMaterial({color:'#91acbf',transparent:true,opacity:.48,depthWrite:false}));
    enclosure.add(seams);
    this.scene.add(enclosure);
    this.cameraObstacles.push(plinth,enclosure);
  }

  makeGatheringRoom(spawn) {
    this.mode='gathering';
    this.roomId='gathering';
    this.clearWorld();
    this.boxGeometryCache=new Map();
    this.scene.background=new THREE.Color('#0b1322');
    this.scene.fog=new THREE.Fog('#0b1322',24,47);
    this.addGatheringArchitecture();
    this.addGatheringStage();
    this.addGatheringTrophyDisplay();
    const tableMaterial=this.mat('#3f3032');
    const coverMaterial=this.mat('#8f3332'), paper=this.mat('#ede1c7');
    const cushion=this.mat('#94cafa'), backrest=this.mat('#84b9e9');
    const tableWidth=GATHERING_TABLE_HALF_WIDTH*2,tableDepth=GATHERING_TABLE_HALF_DEPTH*2;
    for(const id of GATHERING_SEAT_IDS){
      const position=seatPosition(id,'gathering'),side=Math.sign(position.x);
      this.addIndoorChair(id,position,side*Math.PI/2,cushion,backrest);
      const x=side*GATHERING_TABLE_X,z=position.z;
      const tableTop=this.addBox(this.scene,x,.70,z,tableWidth,.085,tableDepth,tableMaterial);
      this.cameraObstacles.push(tableTop);
      for(const dx of [-.26,.26])for(const dz of [-.31,.31]){
        this.cameraObstacles.push(this.addBox(this.scene,x+dx,.329,z+dz,.075,.658,.075,tableMaterial));
      }
      const book=new THREE.Group();
      book.name='Cinema rules book';
      book.userData.kind='rules-book';
      book.position.set(x,.743,z);
      book.rotation.y=side*Math.PI/2;
      this.addBox(book,0,.012,0,.34,.024,.46,coverMaterial);
      this.addBox(book,0,.043,0,.319,.043,.427,paper);
      this.addBox(book,-.17,.040,0,.035,.08,.46,coverMaterial);
      const lid=new THREE.Group();
      lid.position.set(-.163,.068,0);
      this.addBox(lid,.163,.006,0,.342,.023,.46,coverMaterial);
      this.addBox(lid,.163,-.008,0,.306,.009,.419,paper);
      book.add(lid);
      book.userData.lid=lid;
      this.scene.add(book);
    }
    this.setInitialRoomCamera(spawn,{yaw:-.16,pitch:.38,distance:5.8,mode:'third'});
    this.cameraDistanceLimit=GATHERING_MAX_CAMERA_DISTANCE;
  }

  makeCinema(roomId='rap1'){if(roomId==='outdoor')return this.makeOutdoorCinema();this.roomId=roomId;this.mode='cinema';this.clearWorld();this.boxGeometryCache=new Map();this.cinemaCeilingLights=[];this.cinemaMood=0;this.scene.background=new THREE.Color('#07101c');this.scene.fog=new THREE.Fog('#07101c',35,70);
    const t1=roomId===T1_CINEMA_ID;
    const innerHalf=indoorWallHalfWidth(roomId),outerHalf=innerHalf+INDOOR_ROOM_WALL_X-INDOOR_WALL_INNER_X;
    const roomStart=-35.75, roomEnd=INDOOR_REAR_WALL_Z+.7;
    const roomCenter=(roomStart+roomEnd)/2, roomDepth=roomEnd-roomStart, roomWidth=outerHalf*2+.5;
    // Position the shadow light under the roof so its shadow map contains
    // seat shadows instead of a clipped patch of roof shadow on the treads.
    const indoorLight = this.scene.children.find(object => object.isDirectionalLight);
    indoorLight.position.set(-4, 14, -3);
    indoorLight.target.position.set(0, 0, roomCenter);
    this.scene.add(indoorLight.target);
    Object.assign(indoorLight.shadow.camera, {left:-22, right:22, top:31, bottom:-31, far:65});
    indoorLight.shadow.camera.updateProjectionMatrix();
    const ceiling=this.addBox(this.scene,0,16,roomCenter,roomWidth,.5,roomDepth,t1?'#783d52':'#e3e7ec');
    ceiling.name='Indoor cinema main ceiling';
    ceiling.castShadow=false;
    const front=this.addBox(this.scene,0,8,-31.5,roomWidth,16,.7,'#101725');
    const back=this.addBox(this.scene,0,8,INDOOR_REAR_WALL_Z+.35,roomWidth,16,.7,t1?'#270f1a':'#111a2a');
    back.name='Indoor cinema rear wall';
    this.cameraObstacles.push(ceiling,front,back);
    const wall=this.mat(t1?'#471827':'#263344'),panel=this.mat(t1?'#5a2134':'#344a60'),surround=this.mat(t1?'#401624':'#243347');
    const recess=this.mat(t1?'#351321':'#29394e'),trim=this.mat(t1?'#864e5c':'#758295',.62),lampHousing=this.mat('#222429',.52);
    const warmDiffuser=new THREE.MeshStandardMaterial({
      color:0xffefce,emissive:0xffd795,emissiveIntensity:1.6,roughness:.47
    });
    const t1Lamp=t1?{
      metal:this.mat('#21191b',.43),frame:t1LogoGeometry(1.51,.167),shape:t1LogoGeometry(1.39,.125),
      opal:new THREE.MeshStandardMaterial({color:0x000000,metalness:1,emissive:'#ffc968',emissiveIntensity:1.65,roughness:.34}),
      wash:t1WallHalo('#ffc864',3.08,1.92,.46),localLight:new THREE.PointLight('#ffcd72',1.1,4.4,2)
    }:null;
    if(t1)this.t1DoorView={pivots:new Map(),states:initialT1DoorStates(),revision:-1,offset:null};
    for(const side of [-1,1]){
      const door=t1?T1_DOORS.find(item=>item.side===side):null;
      if(door)this.addT1SideDoor(door,wall,roomStart,roomEnd);
      else{
        const shell=this.addBox(this.scene,side*outerHalf,8,roomCenter,.5,16,roomDepth,wall);
        this.cameraObstacles.push(shell);
        this.addSolidBounds(side<0?-outerHalf-.25:innerHalf,
          side<0?-innerHalf:outerHalf+.25,roomStart,roomEnd);
      }
      this.addPaneledWallBays(this.scene,side,{
        innerX:innerHalf,minZ:T1_WALL_BAYS.minZ,maxZ:T1_WALL_BAYS.maxZ,bays:T1_WALL_BAYS.count,height:15.75,door,
        floorAt:z=>cinemaFloorHeight(z,roomId,true),panel,surround,recess,trim,lampHousing,warmDiffuser,
        fixtureName:t1?'T1 logo wall sconce':'Indoor cinema wall light',t1Lamp
      });
    }
    const ceilingFront=-31.15,ceilingRear=INDOOR_REAR_WALL_Z;
    this.addLayeredCeiling(this.scene,{innerX:innerHalf,minZ:ceilingFront,maxZ:ceilingRear,
      height:15.75,bays:Math.round((ceilingRear-ceilingFront)/4.75),
      surround:this.mat(t1?'#633346':'#c4ccd4'),coverEnds:true,
      ...(t1?{soffitColor:'#79465a',ribColor:'#562d3f'}:{})});
    if(t1)this.addT1RearLogo(ceilingRear,15.75,INDOOR_ROOM_WALL_X*2+.5);
    this.addSolidBounds(-outerHalf,outerHalf,-32,-31);
    this.addSolidBounds(-outerHalf,outerHalf,INDOOR_REAR_WALL_Z,roomEnd);
    const screenZ=CINEMA_SCREEN_Z,screenW=CINEMA_SCREEN_WIDTH,screenH=CINEMA_SCREEN_HEIGHT,screenBottom=CINEMA_SCREEN_BOTTOM,screenY=screenBottom+screenH/2,screenTop=screenBottom+screenH,curtainW=t1?3.65:4.3,curtainH=14.8,curtainY=curtainH/2;
    for(const x of [-10.45,10.45])this.cameraObstacles.push(this.addBox(this.scene,x,screenY,-23.16,.32,12,.25,'#080d15'));
    this.addBox(this.scene,0,screenTop+.12,-23.16,20.8,.28,.25,'#080d15');this.addBox(this.scene,0,screenBottom-.12,-23.16,20.8,.28,.25,'#080d15');
    const stageBackZ = screenZ + CINEMA_STAGE_BACK_OFFSET, stageWidth = innerHalf * 2;
    this.addCinemaStage(stageWidth, stageBackZ, CINEMA_STAGE_FRONT_Z, CINEMA_STAGE_TOP,
      this.mat('#171d2a'), t1?0xff2743:0x32aaff);
    this.addSolidBounds(-INDOOR_WALL_INNER_X,INDOOR_WALL_INNER_X,stageBackZ,CINEMA_STAGE_FRONT_Z);
    this.cinemaScreenWidth = screenW;
    this.cinemaScreenHeight = screenH;
    const projectionDepth = roomId === 'rap1'||t1 ? 0.18 : 0;
    this.cinemaScreen = this.createScreenMesh(0, screenY, screenZ + .005, screenW, screenH, 0, {projection: true, depth: projectionDepth});
    this.cinemaScreenMesh = this.cinemaScreen;
    const collision = new THREE.Mesh(new THREE.BoxGeometry(screenW, screenH, .12),
      new THREE.MeshBasicMaterial({colorWrite: false, depthWrite: false}));
    collision.position.copy(this.cinemaScreen.position);
    // Raycasting still sees this collider. The iframe depth pass must see only the physical screen.
    if (roomId === 'rap1'||t1) collision.visible = false;
    this.scene.add(collision);this.cameraObstacles.push(collision);this.addSolidBounds(-11,11,-23.9,-23.2);
    // A continuous speaker cabinet fills the screen-to-stage clearance without covering the projection surface.
    const cabinetHeight=screenBottom-CINEMA_STAGE_TOP,cabinetY=(screenBottom+CINEMA_STAGE_TOP)/2,cabinetZ=screenZ+.43;
    const cabinetMaterial=this.mat('#111821'),cabinetPanel=this.mat('#202a35'),compartmentHeight=.40,doorWidth=.86;
    const layout=effectsLayout(roomId),dockX=layout.dock.x,panelWidth=screenW/4;
    this.addBox(this.scene,panelWidth/2,cabinetY,cabinetZ,screenW-panelWidth,cabinetHeight,.68,cabinetMaterial);
    const flanks=(panelWidth-doorWidth)/2;
    for(const sign of [-1,1])this.addBox(this.scene,dockX+sign*(doorWidth+flanks)/2,cabinetY,cabinetZ,flanks,cabinetHeight,.68,cabinetMaterial);
    this.addBox(this.scene,dockX,cabinetY+compartmentHeight/2,cabinetZ,doorWidth,cabinetHeight-compartmentHeight,.68,cabinetMaterial);
    this.addBox(this.scene,dockX,CINEMA_STAGE_TOP+compartmentHeight/2,screenZ+.15,doorWidth,compartmentHeight,.065,cabinetMaterial);
    const dockDoor=new THREE.Group();
    dockDoor.position.set(dockX-doorWidth/2,CINEMA_STAGE_TOP+compartmentHeight/2,cabinetZ+.355);
    this.addBox(dockDoor,doorWidth/2,0,0,doorWidth-.02,compartmentHeight-.02,.043,cabinetPanel);
    dockDoor.name='Robot compartment door';
    this.scene.add(dockDoor);
    for(let i=0;i<4;i++){
      const x=-screenW/2+screenW/8+i*screenW/4;
      if(i===0){
        for(const sign of [-1,1])this.addBox(this.scene,x+sign*(flanks+doorWidth)/2,cabinetY,cabinetZ+.355,flanks-.022,cabinetHeight-.08,.035,cabinetPanel);
        this.addBox(this.scene,x,cabinetY+compartmentHeight/2,cabinetZ+.355,doorWidth,cabinetHeight-compartmentHeight-.08,.035,cabinetPanel);
      }else this.addBox(this.scene,x,cabinetY,cabinetZ+.355,panelWidth-.045,cabinetHeight-.08,.035,cabinetPanel);
      for(const y of [cabinetY-.39,cabinetY+.39]){
        const speaker=new THREE.Mesh(new THREE.CylinderGeometry(.19,.19,.035,24),new THREE.MeshStandardMaterial({color:'#080d13',metalness:.28,roughness:.72}));speaker.rotation.x=Math.PI/2;speaker.position.set(x,y,cabinetZ+.38);this.scene.add(speaker);
      }
    }
    const ticker=this.addCinemaTicker(this.cinemaScreen,cabinetZ+.365);
    // Small side columns close the curtain-to-wall gaps while remaining outside the screen edges.
    for(const side of [-1,1]){const column=this.addBox(this.scene,side*(innerHalf-.49),curtainY,-22.78,.98,curtainH,.42,t1?'#471827':'#27364a');column.castShadow=true;this.addBox(this.scene,side*((t1?innerHalf:INDOOR_WALL_INNER_X)-.49),curtainY,-22.54,.11,curtainH,.12,t1?'#864e5c':'#7488a2');}
    this.addStageLuminaires(layout.floorLuminaires[1].x,11.5,15.75,screenZ+1.05,CINEMA_STAGE_TOP,CINEMA_STAGE_FRONT_Z);
    // Fixed decorative panels stay beside the 16:9 screen and never cover it.
    this.cinemaCurtains=[this.makeCurtainPanel(-1,curtainY,-22.82,curtainW,curtainH,-screenW/2-curtainW/2,t1),this.makeCurtainPanel(1,curtainY,-22.82,curtainW,curtainH,screenW/2+curtainW/2,t1)];const glow=new THREE.PointLight(0x35bfff,4.8,36);glow.position.set(0,screenY,-19);this.scene.add(glow);
    if(t1)for(const side of [-1,1]){
      const inner=screenW/2+curtainW-.14,outer=innerHalf-.90;
      const curtain=this.makeCurtainPanel(side,curtainY,-22.92,outer-inner,curtainH,side*(outer+inner)/2,true);
      curtain.name='T1 outer folded curtain';this.cinemaCurtains.push(curtain);
      this.addBox(this.scene,side*(inner+.10),curtainY,-22.55,.14,curtainH,.17,'#542b40').name='T1 curtain seam pilaster';
      this.addBox(this.scene,side*(inner+outer)/2,curtainH+.06,-22.83,outer-inner,.22,.3,'#3c2230');
    }
    const aisleCenters=indoorAisleCenters();
    const firstSeatZ = seatPosition('A1', roomId).z;
    const indoorTreadStart = row => cinemaTreadStart(row, firstSeatZ, false);
    const treads = Array.from({length:10}, (_, row) => ({
      start: row ? indoorTreadStart(row) : roomCenter - roomDepth / 2,
      end: row < 9 ? indoorTreadStart(row + 1) : INDOOR_REAR_WALL_Z,
      y: row * .32
    }));
    this.addCinemaFloor(stageWidth, treads, this.mat('#1c2430', .8));
    this.addIndoorWallBaseLighting(treads,roomId,screenZ);
    const stepLed=new THREE.MeshStandardMaterial({color:'#ffffff',emissive:'#ffffff',emissiveIntensity:.65});
    const edgeMarkers=Array.from({length:28},(_,i)=>-INDOOR_WALL_INNER_X+.5+i*(2*INDOOR_WALL_INNER_X-1)/27);
    const wingMarkers=t1?[-1,1].flatMap(side=>[.43,1.38].map(offset=>side*(INDOOR_WALL_INNER_X+offset))):[];
    const stepWash=t1?[...aisleCenters.betweenSections,...[-1,1].map(side=>side*(INDOOR_WALL_INNER_X+.90))]:aisleCenters.betweenSections;
    for(let row=1;row<10;row++){
      const z=seatPosition(`${String.fromCharCode(65+row)}1`,roomId).z,y=row*.32;
      this.addStairEdgeLights([...edgeMarkers,...wingMarkers],stepWash,stepLed,z-1.12,y,row);
    }
    const firstZ=seatPosition('A1',roomId).z,lastZ=seatPosition('J1',roomId).z;
    const secondZ=seatPosition('B1',roomId).z;
    this.addStairGuides(aisleCenters.betweenSections,treads.slice(1),t1?'#ff1737':'#32aaff',.14,secondZ-.86,lastZ+.86);
    this.addStairGuides(aisleCenters.sideWalls,treads.slice(1),t1?'#ff1737':'#ffbf55',.10,secondZ-.85,lastZ+.85);
    const railMaterial=new THREE.MeshStandardMaterial({color:t1?'#dce0e4':'#91a3b8',roughness:.55,metalness:t1?.19:0});
    for(const x of [-INDOOR_WALL_INNER_X+.43,INDOOR_WALL_INNER_X-.43]){const start=new THREE.Vector3(x,1.0,firstZ-1),end=new THREE.Vector3(x,3.88,lastZ+1),delta=end.clone().sub(start),rail=new THREE.Mesh(new THREE.CylinderGeometry(.065,.065,delta.length(),10),railMaterial);rail.name='Indoor side aisle handrail';rail.position.copy(start).add(end).multiplyScalar(.5);rail.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());rail.castShadow=true;this.scene.add(rail);for(let row=0;row<10;row++){const z=seatPosition(`${String.fromCharCode(65+row)}1`,roomId).z,y=row*.32+.08;const post=this.addBox(this.scene,x,y+.5,z-.15,.075,.92,.075,'#73859b');post.material=railMaterial;}}
    const cushion=t1?this.mat('#bb203d',.94):'#193e5a';
    const backrest=t1?this.mat('#a91c38',.91):'#214c69';
    for (const id of SEAT_IDS.filter(id=>!id.startsWith('J'))) {
      const p = seatPosition(id,roomId);
      this.addIndoorChair(id,p,0,cushion,backrest);
      this.addSolidBounds(p.x-.48,p.x+.48,p.z-.43,p.z+.68);
    }
    for(let unit=1;unit<=6;unit++){const id=`J${unit}`,left=seatPosition(`${id}L`,roomId),centerX=left.x+.49,w=INDOOR_ROW_J_UNIT_WIDTH,seat=new THREE.Group();seat.position.set(centerX,left.y,left.z);this.addBox(seat,0,.22,0,.48,.45,.42,'#101925');this.addBox(seat,0,.52,0,w-.2,.28,.86,cushion);for(const x of [-.49,.49]){this.addBox(seat,x,.57,0,.92,.32,.78,cushion);this.addBox(seat,x,.84,.34,.92,.84,.24,backrest);this.addBox(seat,x,1.29,.39,.84,.18,.2,backrest);}for(const x of [-w/2+.08,w/2-.08]){this.addBox(seat,x,.68,0,.16,.43,.94,'#101925');const cup=new THREE.Mesh(new THREE.CylinderGeometry(.06,.055,.07,10),this.mat('#8393a5'));cup.position.set(x,.91,.12);seat.add(cup);}this.addSeatFootrest(seat,id+'L',-.49,.73,-.49,'#152438');this.addSeatFootrest(seat,id+'R',.49,.73,-.49,'#152438');seat.userData={unitId:id,kind:'double-seat-group',row:9,seatTop:.73};this.scene.add(seat);this.seats.push(seat);this.cameraObstacles.push(seat);this.addSolidBounds(centerX-w/2,centerX+w/2,left.z-.43,left.z+INDOOR_ROW_J_REAR_OFFSET);}
    if(t1){
      this.scene.add(makeT1Towels(this.seats));
      this.icu=new IcuView(this,(avatar,pose)=>applyAvatarAction(avatar,pose,1,ACTION_LEG_RIG),ACTION_LEG_RIG);
      this.oxygen=new OxygenView(this.scene,(avatar,pose)=>applyAvatarAction(avatar,pose,1,ACTION_LEG_RIG,{seated:avatar.userData.seated}));
    }
    this.cinemaEffects=new CinemaEffectsView(this,roomId,dockDoor,ticker);
    this.attachCinemaSurface();this.setInitialRoomCamera(roomSpawnPosition(roomId),{yaw:-.45,pitch:.42,distance:28});if(t1)this.scheduleMeditationWarmup();}
  addStageLuminaires(floorX,upperX,upperY,upperZ,stageY,stageFront){
    const shell=new THREE.MeshStandardMaterial({color:0x182231,metalness:.55,roughness:.44});
    const diffuser=new THREE.MeshStandardMaterial({color:0xaecbe0,emissive:0x608ca8,emissiveIntensity:.32});
    diffuser.userData.cinemaLightingGroup='stage';
    for(const side of [-1,1])for(const overhead of [false,true]){
      const x=side*(overhead?upperX:floorX),z=overhead?upperZ:stageFront-.42;
      const y=overhead?upperY:stageY,dir=overhead?-1:1;
      this.addBox(this.scene,x,y+dir*.055,z,1.10,.12,.68,shell).name='Stage luminaire mounting plate';
      this.addBox(this.scene,x,y+dir*.238,z,.90,.27,.60,shell);
      this.addBox(this.scene,x,y+dir*.238,z+.304,.67,.16,.035,diffuser).name='Stage luminaire diffuser';
      for(const dx of [-.39,.39])this.addBox(this.scene,x+dx,y+dir*.26,z+.29,.06,.24,.08,shell);
      if(overhead){
        const scale=(upperY-stageY)/(15.75-CINEMA_STAGE_TOP);
        this.addStageFill(diffuser.emissive,1350*scale**2,19*scale,.21,
          [x,y-.44,z+.32],[side*4.8,stageY,stageFront-1.35]);
      }
    }
  }
  addStageFill(color,intensity,distance,angle,position,target){
    const light=new THREE.SpotLight(color,intensity,distance,angle,.55,2);
    light.name='Ordinary stage luminaire wash';
    light.userData.cinemaLightingGroup='stageFill';
    light.position.set(...position);
    light.target.position.set(...target);
    this.scene.add(light,light.target);
  }
  addStairEdgeLights(markers,aisleCenters,material,z,y,row){
    material.userData.cinemaLightingGroup='stepEdges';
    for(const x of markers){
      const marker=this.addBox(this.scene,x,y+.012,z,.18,.035,.045,material);
      marker.name='Horizontal stair step light';
      marker.castShadow=false;
    }
    // Share short-range light sources across neighboring treads to limit GPU light count.
    if(row%2)for(const x of aisleCenters){
      const light=new THREE.PointLight(material.emissive,.48,4,2);
      light.name='Stair step edge wash';
      light.userData.cinemaLightingGroup='stepEdges';
      light.position.set(x,y+.25,z);
      this.scene.add(light);
    }
  }
  addStairGuides(centers,treads,color,width,start,end){
    const group=new THREE.Group();
    group.name='Cinema longitudinal stair LEDs';group.userData.cinemaLightingGroup='stairGuides';
    const led=new THREE.MeshStandardMaterial({color:0x000000,metalness:1,roughness:.56,
      emissive:color,emissiveIntensity:.82});
    const glow=this.makeLedWashMaterial(color);
    const thickness=.025,clearance=.004;
    const inside=[],outside=[],positions=[],uv=[],indices=[];
    const wash=(a,b,c,d)=>{
      const i=positions.length/3;
      positions.push(...a,...b,...c,...d);uv.push(0,0,0,1,1,1,1,0);
      indices.push(i,i+1,i+2,i,i+2,i+3);
    };
    for(const [i,tread] of treads.entries()){
      const from=i===0?start:tread.start;
      const next=treads[i+1];
      const to=next?tread.end:end;
      const base=tread.y+clearance;
      // Offset the two faces at each tread corner to keep the extrusion joined through the riser.
      inside.push(new THREE.Vector2(from-(i?clearance:0),base),new THREE.Vector2(to-(next?clearance:0),base));
      outside.push(new THREE.Vector2(from-(i?clearance+thickness:0),base+thickness),
        new THREE.Vector2(to-(next?clearance+thickness:0),base+thickness));
      for(const side of [-1,1]){
        const edge=side*width/2,outer=side*(width/2+.60),floor=tread.y+.006;
        wash([edge,floor,from],[edge,floor,to],[outer,floor,to],[outer,floor,from]);
        if(next){
          const face=to-.006;
          wash([edge,tread.y,face],[edge,next.y,face],[outer,next.y,face],[outer,tread.y,face]);
        }
      }
    }
    const shape=new THREE.Shape([...inside,...outside.reverse()]);
    const stripGeometry=new THREE.ExtrudeGeometry(shape,{depth:width,bevelEnabled:false});
    stripGeometry.translate(0,0,-width/2);stripGeometry.rotateY(-Math.PI/2);
    const washGeometry=new THREE.BufferGeometry();
    washGeometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    washGeometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));washGeometry.setIndex(indices);
    for(const x of centers){
      const strip=new THREE.Mesh(stripGeometry,led),spill=new THREE.Mesh(washGeometry,glow);
      strip.name='Longitudinal stair guidance';strip.position.x=x;
      spill.name='Longitudinal stair local wash';spill.position.x=x;spill.userData.cinemaHalo=true;
      group.add(strip,spill);
    }
    this.scene.add(group);
  }
  addOutdoorTruss(screenTop, screenWidth, screenZ, steel) {
    const truss = new THREE.Group();
    truss.name = 'Outdoor screen truss';
    this.scene.add(truss);
    const postX = screenWidth / 2 + .61;
    const trussZ = screenZ - .25;
    const height = screenTop + .505;
    const chord = .082, half = .225;
    const beam = (a,b,d=chord) => this.addBeam(truss,new THREE.Vector3(...a),new THREE.Vector3(...b),d,steel);
    for (const sign of [-1,1]) {
      const x = sign * postX;
      this.addBox(truss,x,-.20,trussZ,.66,.60,.66,steel);
      const corners = [[-half,-half],[-half,half],[half,half],[half,-half]];
      for (const [dx,dz] of corners) beam([x+dx,.06,trussZ+dz],[x+dx,height,trussZ+dz]);
      const bays = Math.round(height / .86);
      for (let i=0;i<=bays;i++) {
        const y = .08 + (height-.08)*(i/bays);
        const nextY = .08 + (height-.08)*((i+1)/bays);
        for (let k=0;k<corners.length;k++) {
          const [ax,az] = corners[k], [bx,bz] = corners[(k+1)%corners.length];
          beam([x+ax,y,trussZ+az],[x+bx,y,trussZ+bz],.048);
          if (i < bays) {
            const flip = i % 2 !== 0;
            beam([x+ax,flip ? nextY : y,trussZ+az],[x+bx,flip ? y : nextY,trussZ+bz],.043);
          }
        }
      }
    }
    const span = postX + half;
    const low = screenTop + .055, high = height;
    const bays = Math.round(2*span / .9);
    for (const z of [trussZ-half,trussZ+half]) {
      for (const y of [low,high]) beam([-span,y,z],[span,y,z]);
      for (let i=0;i<bays;i++) {
        const x = -span + 2*span*i/bays, next = -span + 2*span*(i+1)/bays;
        if (i % 2) beam([x,high,z],[next,low,z],.045);
        else beam([x,low,z],[next,high,z],.045);
      }
    }
    for (const x of [-postX,0,postX]) {
      for (const y of [low,high]) beam([x,y,trussZ-half],[x,y,trussZ+half],.06);
    }
    this.mergeStaticAssembly(truss);
    this.cameraObstacles.push(truss);
    return {postX, trussZ, low};
  }

  addOutdoorSpeakers(speakers) {
    const tower = new THREE.Group();
    tower.name = 'Outdoor speaker tower';
    const enclosure = this.mat('#161b21', .66), baffle = this.mat('#242a30', .78);
    const ringMaterial = new THREE.MeshStandardMaterial({color:0x4b545b,metalness:.55,roughness:.38});
    const coneMaterial = this.mat('#252b32', .86);
    this.addBox(tower,0,1.12,0,.97,2.24,.84,enclosure);
    this.addBox(tower,0,1.12,.419,.85,2.12,.045,baffle);
    this.addBox(tower,0,.06,0,1.04,.12,.90,enclosure);
    for (const y of [.43,1.12,1.81]) {
      const radius = .31;
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(radius,.025,7,24),ringMaterial);
      bezel.position.set(0,y,.451);
      bezel.name = 'Speaker driver';
      const cone = new THREE.Mesh(new THREE.LatheGeometry([
        new THREE.Vector2(0,0),new THREE.Vector2(.11,.012),
        new THREE.Vector2(.20,.024),new THREE.Vector2(radius,.054)
      ],24),coneMaterial);
      cone.rotation.x = Math.PI / 2;
      cone.position.set(0,y,.404);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(.104,16,10),coneMaterial);
      cap.scale.z = .38;
      cap.position.set(0,y,.437);
      tower.add(bezel,cone,cap);
    }
    for (const {x,z,w,depth} of speakers) {
      const speaker = x < 0 ? tower : tower.clone();
      speaker.position.set(x,OUTDOOR_STAGE_TOP,z);
      this.scene.add(speaker);
      this.cameraObstacles.push(speaker);
      this.addSolidBounds(x-w,x+w,z-depth,z+depth);
    }
  }

  addCanopyLED(canopy,width,height,depth,material){
    const inset=.035,strip=.028;
    const spanX=width-2*inset,spanZ=depth-2*inset,y=-height/2-.008;
    const add=(x,z,w,d)=>{
      const part=this.addBox(canopy,x,y,z,w,.022,d,material);
      part.name='Outdoor canopy perimeter LED';part.castShadow=false;
    };
    for(const side of [-1,1]){
      add(side*(spanX-strip)/2,0,strip,spanZ);
      add(0,side*(spanZ-strip)/2,spanX-2*strip,strip);
    }
  }

  addOutdoorScreenFrame(screen, headerY, headerWorldZ, postX, steel) {
    // Local +Z faces the audience. The existing header and posts share a
    // centreline. Use that line for the chassis and its mounting plates.
    const {width, height} = screen.geometry.parameters;
    const frame = new THREE.Group();
    frame.name = 'Outdoor screen support';
    screen.add(frame);
    const shell = new THREE.MeshStandardMaterial({color: 0x34414a, metalness: .42, roughness: .62});
    const headerZ = headerWorldZ - screen.position.z;
    const top = height / 2, edge = width / 2;
    const railWidth = .10, frontLip = .045, rear = headerZ - .14;
    const coverFront = -.008, coverBack = -.18;
    const lowerRailY = -top + .32;

    const part = (name, x, y, z, w, h, d, material = steel) => {
      const mesh = this.addBox(frame, x, y, z, w, h, d, material);
      mesh.name = name;
    };
    part('Rear housing', 0, 0, (coverFront + coverBack) / 2,
      width, height, coverFront - coverBack, shell);
    // Two rear channels carry the cabinet between the upper fixing beam
    // and a lower rail hidden behind the screen.
    part('Rear lower rail', 0, lowerRailY, headerZ, width, .14, .24);
    const channelBottom = lowerRailY + .07;
    const signHeaderY = headerY - screen.position.y;
    for (const sign of [-1, 1]) {
      part('Rear chassis channel', sign * width * .28, (channelBottom + top) / 2,
        (coverBack + rear) / 2, .14, top - channelBottom, coverBack - rear);
      part('Side fixing channel', sign * (edge + railWidth / 2), 0, (frontLip + rear) / 2,
        railWidth, height, frontLip - rear);
      // The retained sign header sits above the display. Connect its ends
      // to the same posts without running chassis rails through that gap.
      part('Header mounting plate', sign * (edge + postX) / 2, signHeaderY, headerZ,
        postX - edge, .09, .51);
      // Plates lap the round posts at two heights and seat against the channels.
      const plateStart = edge + railWidth;
      for (const y of [lowerRailY, top - .22]) {
        part('Post mounting plate', sign * (plateStart + postX) / 2, y, headerZ,
          postX - plateStart, .16, .51);
      }
    }
    part('Upper fixing beam', 0, top + .055, (rear + frontLip) / 2,
      width + 2 * railWidth, .11, frontLip - rear);
  }
  addOutdoorWalkRock(rock, materials) {
    const rim = outdoorRockRim(rock);
    const positions = [], indices = [];
    // Rim at ground level, a beveled shoulder and a flat, walkable crown.
    for (const [scale,y] of [[1,-.48],[1,0],[.34,rock.height]]) {
      for (const [x,z] of rim) positions.push(x*scale,y,z*scale);
    }
    const count = rim.length;
    for (let i=0;i<count;i++) {
      const j=(i+1)%count;
      for (const ring of [0,1]) {
        const a=ring*count+i, b=ring*count+j, c=a+count, d=b+count;
        indices.push(a,c,b,b,c,d);
      }
      if (i>1) indices.push(2*count,2*count+i,2*count+i-1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setIndex(indices);
    const faceted = geometry.toNonIndexed();
    geometry.dispose();
    faceted.computeVertexNormals();
    const mesh=new THREE.Mesh(faceted,materials[rock.height>.26?1:0]);
    mesh.position.set(rock.x,0,rock.z);
    mesh.name = 'Outdoor terrain rock';
    mesh.receiveShadow=true;
    this.scene.add(mesh);
  }

  addOutdoorMountain(x, z, width, depth, height, color, seed) {
    const geometry = new THREE.PlaneGeometry(width,depth,52,29);
    geometry.rotateX(-Math.PI/2);
    const positions=geometry.attributes.position;
    for(let i=0;i<positions.count;i++){
      const u=positions.getX(i)/(width/2), v=positions.getZ(i)/(depth/2);
      const edge=Math.max(0,1-u*u)*Math.max(0,1-v*v);
      const ridges=.68+.19*Math.sin(9*u+3*v+seed)+.10*Math.cos(19*u-8*v+seed)
        +.064*Math.sin(31*u+18*v)+.031*Math.cos(59*u-20*v+seed);
      positions.setY(i,-.7+height*edge**.74*Math.max(.2,ridges));
    }
    geometry.computeVertexNormals();
    const mountain = new THREE.Mesh(geometry,this.mat(color,1));
    mountain.name='Mountain range';
    mountain.position.set(x,0,z);
    this.scene.add(mountain);
  }

  makeOutdoorCinema(){
    this.roomId='outdoor';this.mode='cinema';this.clearWorld();this.boxGeometryCache=new Map();this.cinemaCurtains=[];this.cinemaWallLights=[];this.cinemaCeilingLights=[];this.cinemaMood=0;this.scene.background=new THREE.Color('#030810');this.scene.fog=new THREE.Fog('#0a1116',58,142);
    const screenZ=OUTDOOR_SCREEN_Z,deckStart=OUTDOOR_DECK_START,deckEnd=OUTDOOR_DECK_END,deckWidth=OUTDOOR_FLOOR_WIDTH;
    const layout=effectsLayout('outdoor');
    const poleX=OUTDOOR_FLOOR_HALF_WIDTH+1.25,poleZ=Array.from({length:5},(_,i)=>deckStart+1+i*(deckEnd-deckStart-2)/4);
    for(const light of this.scene.children.filter(object=>object.isLight))light.userData.cinemaLightingGroup='outdoorEnvironment';
    const soilCanvas=document.createElement('canvas');soilCanvas.width=soilCanvas.height=256;const soilCtx=soilCanvas.getContext('2d');soilCtx.fillStyle='#182019';soilCtx.fillRect(0,0,256,256);for(let i=0;i<2200;i++){const x=(i*73)%256,y=(i*151)%256,r=.5+(i%5)*.35;soilCtx.fillStyle=i%4?'rgba(5,12,8,.32)':'rgba(87,105,76,.16)';soilCtx.beginPath();soilCtx.ellipse(x,y,r*1.8,r,((i*17)%180)*Math.PI/180,0,Math.PI*2);soilCtx.fill();}const soilTexture=new THREE.CanvasTexture(soilCanvas);soilTexture.wrapS=soilTexture.wrapT=THREE.RepeatWrapping;soilTexture.repeat.set(18,16);soilTexture.colorSpace=THREE.SRGBColorSpace;const terrainGeo=new THREE.PlaneGeometry(160,150,56,52),terrainPos=terrainGeo.attributes.position;for(let i=0;i<terrainPos.count;i++){const x=terrainPos.getX(i),y=terrainPos.getY(i);terrainPos.setZ(i,Math.sin(x*.37)*.09+Math.cos(y*.29)*.08+Math.sin((x+y)*.19)*.045);}terrainGeo.computeVertexNormals();const terrainColors=[], tint=new THREE.Color(), near=new THREE.Color('#ffffff'), far=new THREE.Color('#080f0b');
    for(let i=0;i<terrainPos.count;i++){
      const x=terrainPos.getX(i),z=-terrainPos.getY(i)-1;
      // Level the reachable verge around the bar before blending it back
      // into the surrounding uneven terrain.
      const barVerge = (1-THREE.MathUtils.smoothstep(Math.abs(x-OUTDOOR_BAR_CENTER_X),6,12)) *
        (1-THREE.MathUtils.smoothstep(Math.abs(z-OUTDOOR_BAR_CENTER_Z),6,12));
      terrainPos.setZ(i,THREE.MathUtils.lerp(terrainPos.getZ(i),.42,barVerge));
      const fromDeck=Math.hypot(x/(OUTDOOR_FLOOR_HALF_WIDTH+2),
        (z-(deckStart+deckEnd)/2)/((deckEnd-deckStart)/2+1));
      const toBar=Math.hypot(x-OUTDOOR_BAR_CENTER_X,z-OUTDOOR_BAR_CENTER_Z);
      const toLantern=Math.hypot(Math.abs(x)-(poleX-1.12),Math.min(...poleZ.map(p=>Math.abs(z-p))));
      const local=Math.max(1-THREE.MathUtils.smoothstep(toBar,2.2,8),1-THREE.MathUtils.smoothstep(toLantern,1,6));
      tint.copy(near).lerp(far,THREE.MathUtils.smoothstep(fromDeck,.79,2.4)*(1-.9*local));
      terrainColors.push(tint.r,tint.g,tint.b);
    }
    terrainGeo.computeVertexNormals();
    terrainGeo.setAttribute('color',new THREE.Float32BufferAttribute(terrainColors,3));
    const terrain=new THREE.Mesh(terrainGeo,new THREE.MeshStandardMaterial({map:soilTexture,color:'#596451',vertexColors:true,roughness:1}));terrain.rotation.x=-Math.PI/2;terrain.position.set(0,-.42,-1);terrain.receiveShadow=true;this.scene.add(terrain);
    const stone = ['#4d5356','#606569','#3e4649'].map(color=>this.mat(color,.96));
    for (let i=0;i<30;i++) {
      const sign = i % 2 ? -1 : 1;
      const angle = i * 2.39996, size = .44 + (i*13%17)*.088;
      const x = sign*(22 + (i*7%23)*.76), z = -27+(i*31%112)*.51;
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(size, i%3===0?1:0),stone[i%stone.length]);
      rock.scale.set(1.35+(i%4)*.16,.58+(i%5)*.08,1.05+(i%3)*.23);
      rock.rotation.set(.16*Math.sin(angle),angle,.21*Math.cos(angle));
      rock.position.set(x,-.39+size*.22,z);
      rock.receiveShadow=true;
      this.scene.add(rock);
    }
    for (const rock of OUTDOOR_WALK_ROCKS) this.addOutdoorWalkRock(rock,stone);
    const makeForestTree=(x,z,height,index)=>{const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.18+(index%3)*.04,.32+(index%4)*.05,height*.29,8),this.mat('#352d25'));trunk.position.set(x,-.42+height*.145,z);trunk.castShadow=false;this.scene.add(trunk);for(let tier=0;tier<3; tier++){const h=height*(.42-tier*.045),foliage=new THREE.Mesh(new THREE.ConeGeometry(height*(.25-tier*.035),h,7+(index%3)));foliage.position.set(x,-.42+height*.3+tier*height*.2,z);foliage.scale.x=.78+(index%4)*.14;foliage.rotation.y=(index%7)*.29;foliage.material=this.mat(['#12251d','#1a3024','#223929','#293b2b'][(index+tier)%4]);foliage.castShadow=false;foliage.receiveShadow=true;this.scene.add(foliage);}};
    for(let i=0;i<26;i++){const side=i%2?1:-1,x=side*(15.5+(i%4)*2.2),z=-28+Math.floor(i/2)*4.35;makeForestTree(x,z,7+(i%5)*1.15,i);}
    for(let i=0;i<88;i++){const angle=i*2.3999632297,radius=17+(i%9)*3.8,x=Math.cos(angle)*radius*1.35,z=-3+Math.sin(angle)*radius*1.12;if(Math.abs(x)<OUTDOOR_FLOOR_HALF_WIDTH+4&&z>deckStart-4&&z<deckEnd+4)continue;if(Math.hypot(x-OUTDOOR_BAR_CENTER_X,z-OUTDOOR_BAR_CENTER_Z)<6)continue;makeForestTree(x,z,5.5+(i%11)*.78,i+26);}
    for (let i=0;i<42;i++) {
      const sign = i % 2 ? -1 : 1;
      const x = sign*(24 + (i*47%113)*.24), z = -41 + (i*43%137)*.57;
      makeForestTree(x,z,4.4+(i*19%21)*.27,i+114);
    }
    this.addOutdoorMountain(0,-67,133,50,22,0x131e25,1.1);
    this.addOutdoorMountain(11,-91,150,55,33,0x161f2b,2.8);
    this.addOutdoorMountain(-48,46,105,41,15,0x101a20,4.2);
    this.addOutdoorMountain(51,42,110,42,17,0x101a20,6.3);
    this.addBox(this.scene, 0, -.215, (deckStart + deckEnd) / 2, deckWidth, .32, deckEnd - deckStart, '#543c2a');
    const woodCanvas = document.createElement('canvas');
    woodCanvas.width = 512;
    woodCanvas.height = 128;
    const woodCtx = woodCanvas.getContext('2d');
    woodCtx.fillStyle = '#896641';
    woodCtx.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 95; i++) {
      const y = (i * 47) % 128;
      woodCtx.strokeStyle = i % 4 ? 'rgba(36,25,15,.18)' : 'rgba(218,177,121,.25)';
      woodCtx.lineWidth = 1 + (i % 3);
      woodCtx.beginPath();
      woodCtx.moveTo(0, y);
      woodCtx.bezierCurveTo(130, y + (i % 7) - 3, 340, y - (i % 9), 512, y);
      woodCtx.stroke();
    }
    woodCtx.fillStyle = '#654a32';
    woodCtx.fillRect(0, 0, 512, 3);
    const woodTexture = this.displayTexture(woodCanvas);
    woodTexture.wrapS = woodTexture.wrapT = THREE.RepeatWrapping;
    woodTexture.minFilter = THREE.LinearMipmapLinearFilter;
    woodTexture.generateMipmaps = true;
    const stageWood = woodTexture.clone();
    stageWood.repeat.set(3, (OUTDOOR_STAGE_FRONT_Z - OUTDOOR_STAGE_BACK_Z) / .34);
    this.addCinemaStage(deckWidth, OUTDOOR_STAGE_BACK_Z, OUTDOOR_STAGE_FRONT_Z, OUTDOOR_STAGE_TOP,
      this.mat('#6c4a2f'), 0xffd365,
      new THREE.MeshStandardMaterial({map:stageWood, color:0xd1ba9b, roughness:.82}), -.055);
    const firstSeatZ = seatPosition('A1', 'outdoor').z;
    const outdoorTreadStart = row => cinemaTreadStart(row, firstSeatZ, true);
    const treads = Array.from({length:10}, (_, row) => ({
      start: row ? outdoorTreadStart(row) : OUTDOOR_STAGE_FRONT_Z,
      end: row < 9 ? outdoorTreadStart(row + 1) : deckEnd,
      y: row * .32
    }));
    this.addCinemaFloor(deckWidth, treads, new THREE.MeshStandardMaterial({map:woodTexture, roughness:.82}), true);
    const dummy = new THREE.Object3D();
    const aisleCenters = outdoorAisleCenters();
    const edgeLight=new THREE.MeshStandardMaterial({color:'#ffdca8',emissive:'#ffbf55',emissiveIntensity:.55});
    const edgeMarkers=[...aisleCenters.betweenSections,...aisleCenters.sideWalls];
    for (let row = 1; row < 10; row++) {
      this.addStairEdgeLights(edgeMarkers,aisleCenters.betweenSections,edgeLight,treads[row].start+.04,treads[row].y,row);
    }
    this.addStairGuides(edgeMarkers,treads.slice(1),'#ffbf55',.10,seatPosition('B1','outdoor').z-.85,seatPosition('J1','outdoor').z+.85);
    // The enlarged projection matches the full seating span and stays 16:9.
    const screenW=OUTDOOR_SEATING_ROW_WIDTH, screenH=screenW*9/16;
    const screenBottom=OUTDOOR_STAGE_TOP+OUTDOOR_SCREEN_TO_STAGE_CLEARANCE;
    const screenY=screenBottom+screenH/2, screenTop=screenBottom+screenH;
    const steel = new THREE.MeshStandardMaterial({color:0x20252b,metalness:.74,roughness:.42});
    const {postX,trussZ,low}=this.addOutdoorTruss(screenTop,screenW,screenZ,steel);
    const signWidth = 8.2, signHeight = .41, signY = screenTop + .28;
    this.addBox(this.scene,0,signY,trussZ+.246,signWidth,signHeight,.07,steel);
    this.addSign(this.scene,'OPEN AIR CINEMA',0,signY,trussZ+.284,signWidth-.12,signHeight-.055,.62);
    this.addSolidBounds(-OUTDOOR_FLOOR_HALF_WIDTH,OUTDOOR_FLOOR_HALF_WIDTH,OUTDOOR_STAGE_BACK_Z,OUTDOOR_STAGE_FRONT_Z);
    this.cinemaScreenWidth=screenW;this.cinemaScreenHeight=screenH;
    this.cinemaScreen=this.createScreenMesh(0,screenY,screenZ+.005,screenW,screenH,0,{projection:true});
    this.cinemaScreenMesh=this.cinemaScreen;
    this.addOutdoorScreenFrame(this.cinemaScreen,low,trussZ,postX,steel);
    const ticker=this.addCinemaTicker(this.cinemaScreen,screenZ-.025,{postX,trussZ});
    this.cameraObstacles.push(this.cinemaScreen);
    this.addSolidBounds(-screenW/2,screenW/2,screenZ-.45,screenZ-.2);
    this.addOutdoorSpeakers(layout.speakers);
    // Hang the outdoor counterparts from the existing support posts without adding a roof.
    this.addStageLuminaires(layout.floorLuminaires[1].x,postX,low+.16,screenZ+.72,OUTDOOR_STAGE_TOP,OUTDOOR_STAGE_FRONT_Z);
    for(const side of [-1,1]){
      const thickness=.13,forward=screenZ+.72;
      const arm=this.addBox(this.scene,side*postX,low+.21,(trussZ+forward)/2,.31,thickness,forward-trussZ+.2,steel);
      arm.name='Outdoor stage luminaire support';
    }
    // Continuous rope rails trace the outside floor edge; a timber rail closes the rear aisle.
    const ropeMaterial=new THREE.MeshStandardMaterial({color:'#c39a62',roughness:.86}),railWood=this.mat('#755132'),railPostGeometry=new THREE.CylinderGeometry(.075,.09,1.25,8),addRope=(a,b)=>{const mid=new THREE.Vector3((a.x+b.x)/2,a.y-.075,(a.z+b.z)/2),curve=new THREE.CatmullRomCurve3([a,mid,b]);const rope=new THREE.Mesh(new THREE.TubeGeometry(curve,12,.035,6,false),ropeMaterial);rope.castShadow=true;this.scene.add(rope);};
    for(const side of [-1,1]){const x=side*OUTDOOR_FLOOR_HALF_WIDTH,postZ=[];for(let z=deckStart+.2;z<OUTDOOR_REAR_RAIL_Z;z+=2.25)postZ.push(z);postZ.push(OUTDOOR_REAR_RAIL_Z);const gateStart=OUTDOOR_BAR_CENTER_Z-OUTDOOR_BAR_GATE_HALF_WIDTH,gateEnd=OUTDOOR_BAR_CENTER_Z+OUTDOOR_BAR_GATE_HALF_WIDTH;if(side<0)postZ.push(gateStart,gateEnd);postZ.sort((a,b)=>a-b);const keptZ=postZ.filter(z=>!(side<0&&z>gateStart+.14&&z<gateEnd-.14));for(const z of keptZ){const floorY=cinemaFloorHeight(z,'outdoor'),post=new THREE.Mesh(railPostGeometry,railWood);post.position.set(x,floorY+.625,z);post.castShadow=true;this.scene.add(post);}for(let i=0;i<keptZ.length-1;i++){if(side<0&&keptZ[i]<gateEnd&&keptZ[i+1]>gateStart)continue;for(const height of [.42,.78,1.12])addRope(new THREE.Vector3(x,cinemaFloorHeight(keptZ[i],'outdoor')+height,keptZ[i]),new THREE.Vector3(x,cinemaFloorHeight(keptZ[i+1],'outdoor')+height,keptZ[i+1]));}if(side<0){this.addSolidBounds(x-.09,x+.09,deckStart,gateStart);this.addSolidBounds(x-.09,x+.09,gateEnd,deckEnd);}else this.addSolidBounds(x-.09,x+.09,deckStart,deckEnd);}
    for(let i=0;i<=12;i++){const x=-OUTDOOR_FLOOR_HALF_WIDTH+i*OUTDOOR_FLOOR_WIDTH/12,post=new THREE.Mesh(new THREE.BoxGeometry(.14,1.15,.14),railWood);post.position.set(x,2.88+.575,OUTDOOR_REAR_RAIL_Z);post.castShadow=true;this.scene.add(post);}this.addBox(this.scene,0,2.88+1.08,OUTDOOR_REAR_RAIL_Z,deckWidth,.14,.14,'#755132');this.addBox(this.scene,0,2.88+.67,OUTDOOR_REAR_RAIL_Z,deckWidth-.1,.1,.1,'#8a6340');this.addSolidBounds(-OUTDOOR_FLOOR_HALF_WIDTH,OUTDOOR_FLOOR_HALF_WIDTH,OUTDOOR_REAR_RAIL_Z-.07,OUTDOOR_REAR_RAIL_Z+.07);
    // A compact timber service bar sits two meters in from the left floor edge in the open front plaza.
    const bridgeX=-OUTDOOR_FLOOR_HALF_WIDTH-OUTDOOR_BAR_CLEARANCE/2,bridgeZ=OUTDOOR_BAR_CENTER_Z;this.addBox(this.scene,bridgeX,.025,bridgeZ,OUTDOOR_BAR_CLEARANCE,.05,OUTDOOR_BAR_GATE_HALF_WIDTH*2,'#60452f');for(let i=0;i<11;i++)this.addBox(this.scene,-OUTDOOR_FLOOR_HALF_WIDTH-OUTDOOR_BAR_CLEARANCE/2+.12+i*(OUTDOOR_BAR_CLEARANCE-.24)/10,.061,bridgeZ, .12,.022,OUTDOOR_BAR_GATE_HALF_WIDTH*2-.12,i%2?'#9a754f':'#b28a5d');
     this.addBox(this.scene,OUTDOOR_BAR_CENTER_X,-.032,OUTDOOR_BAR_CENTER_Z,OUTDOOR_BAR_FOOTPRINT_X,.07,OUTDOOR_BAR_LENGTH_Z+.55,'#25291f');this.makeOutdoorBar();this.addSolidBounds(OUTDOOR_BAR_COUNTER_CENTER_X-OUTDOOR_BAR_DEPTH_X/2,OUTDOOR_BAR_COUNTER_CENTER_X+OUTDOOR_BAR_DEPTH_X/2,OUTDOOR_BAR_CENTER_Z-OUTDOOR_BAR_LENGTH_Z/2,OUTDOOR_BAR_CENTER_Z+OUTDOOR_BAR_LENGTH_Z/2);this.addSolidBounds(OUTDOOR_BAR_MENU_CENTER_X-.12,OUTDOOR_BAR_MENU_CENTER_X+.12,OUTDOOR_BAR_MENU_CENTER_Z-.43,OUTDOOR_BAR_MENU_CENTER_Z+.43);
    // Tall perimeter masts carry faceted brass chandeliers and safely high colored strings.
    const bulbs=[],bulbGeo=new THREE.SphereGeometry(.13,12,10),bulbMat=new THREE.MeshStandardMaterial({color:'#ffffff',emissive:'#ffffff',emissiveIntensity:2.2,roughness:.28}),bulbColors=['#58db78','#4b8dff','#ff4c4c'];
    bulbMat.userData.cinemaLightingGroup='outdoorStrings';
    for(const side of [-1,1])for(const z of poleZ){
      const x=side*poleX,pole=new THREE.Mesh(new THREE.CylinderGeometry(.095,.15,17.8,10),new THREE.MeshStandardMaterial({color:'#293039',metalness:.72,roughness:.34}));
      pole.position.set(x,8.9,z);pole.castShadow=true;this.scene.add(pole);
      const base=new THREE.Mesh(new THREE.CylinderGeometry(.29,.32,.36,12),new THREE.MeshStandardMaterial({color:'#343a3d',metalness:.68,roughness:.4}));
      base.position.set(x,.18,z);this.scene.add(base);
      const armX=x-side*.58;
      this.addBox(this.scene,(x+armX)/2,6.75,z,.98,.13,.14,'#343a3d');
      const lantern=this.makeOutdoorLantern(x-side*1.12,5.55,z,.82);
      lantern.name='Outdoor hanging lantern';lantern.userData.cinemaLightingGroup='outdoorLanterns';
    }
    const addString=(a,b,droop=.55)=>{const mid=new THREE.Vector3((a.x+b.x)/2,Math.min(a.y,b.y)-droop,(a.z+b.z)/2),curve=new THREE.CatmullRomCurve3([a,mid,b]);this.scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve,40,.022,5,false),new THREE.MeshStandardMaterial({color:'#25292a',roughness:.9})));for(let n=0;n<=16;n++)bulbs.push(curve.getPoint(n/16));};
    for(const side of [-1,1])for(let i=0;i<poleZ.length-1;i++)addString(new THREE.Vector3(side*poleX,17.6,poleZ[i]),new THREE.Vector3(side*poleX,17.6,poleZ[i+1]));
    for(const z of [OUTDOOR_BAR_CENTER_Z+8,OUTDOOR_ROW_J_Z-10,OUTDOOR_ROW_J_Z-2])addString(new THREE.Vector3(-poleX,17.6,z),new THREE.Vector3(poleX,17.6,z),.7);
    const festoon=new THREE.InstancedMesh(bulbGeo,bulbMat,bulbs.length),lightDummy=new THREE.Object3D();bulbs.forEach((p,i)=>{lightDummy.position.copy(p);lightDummy.updateMatrix();festoon.setMatrixAt(i,lightDummy.matrix);festoon.setColorAt(i,new THREE.Color(bulbColors[i%bulbColors.length]));});festoon.instanceMatrix.needsUpdate=true;if(festoon.instanceColor)festoon.instanceColor.needsUpdate=true;
    festoon.name='Outdoor round-bulb strings';this.scene.add(festoon);
    for(let i=0;i<6;i++){
      const p=bulbs[Math.floor((i+.5)*bulbs.length/6)],light=new THREE.PointLight(bulbColors[i%3],.8,8,2);
      light.userData.cinemaLightingGroup='outdoorStrings';light.position.copy(p);this.scene.add(light);
    }
    for(const p of [new THREE.Vector3(-8,6.2,-3),new THREE.Vector3(8,6.2,-3),new THREE.Vector3(-8,5,12),new THREE.Vector3(8,5,12)]){
      const light=new THREE.PointLight(0xffc879,.85,12,2);
      light.userData.cinemaLightingGroup='outdoorEnvironment';light.position.copy(p);this.scene.add(light);
    }
    const moon=new THREE.Mesh(new THREE.SphereGeometry(1.55,18,14),new THREE.MeshBasicMaterial({color:'#b6c5df'}));moon.position.set(26,32,-48);this.scene.add(moon);
    for(const [count,size,opacity,color] of [[1150,.15,.82,'#aebfdf'],[330,.25,.9,'#e2ecff'],[95,.36,.96,'#fff0c5']]){const positions=new Float32Array(count*3);for(let i=0;i<count;i++){const u=(i*.61803398875)%1,v=(i*.75487766625)%1,w=(i*.56984029099)%1;positions[i*3]=(u*2-1)*118;positions[i*3+1]=21+w*92;positions[i*3+2]=(v*2-1)*112;}const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));const stars=new THREE.Points(geometry,new THREE.PointsMaterial({color,size,transparent:true,opacity,sizeAttenuation:true,depthWrite:false,toneMapped:false}));this.scene.add(stars);}
    const seatWood=this.mat('#705032'),seatDark=this.mat('#49351f'),cushion=this.mat('#287fb0');for(const id of SEAT_IDS.filter(seatId=>!seatId.startsWith('J'))){const p=seatPosition(id,'outdoor'),row=id.charCodeAt(0)-65,seat=new THREE.Group();seat.position.set(p.x,p.y,p.z);const w=.82,backZ=.34;
      {
        for(const x of [-w*.42,w*.42])for(const z of [-.27,.27])this.addBox(seat,x,.29,z,.085,.58,.085,seatDark);
        this.addBox(seat,0,.56,0,w,.13,.76,seatWood);this.addBox(seat,0,.67,0,w-.08,.16,.67,cushion);
        for(const y of [.9,1.12,1.34])this.addBox(seat,0,y,backZ,w,.11,.09,seatWood);for(const x of [-w*.54,w*.54]){this.addBox(seat,x,.98,backZ,.08,.8,.1,seatWood);}
        for(const x of [-w*.62,w*.62]){this.addBox(seat,x,.79,0,.09,.1,.82,seatWood);this.addBox(seat,x,.65,.1,.09,.38,.09,seatWood);}
      }

      seat.userData={seatId:id,kind:'seat',row,seatTop:.75};seat.traverse(object=>{if(object.isMesh)object.castShadow=false;});this.scene.add(seat);this.seats.push(seat);const cameraBlocker=new THREE.Mesh(this.cameraProxyGeometry,this.cameraProxyMaterial);cameraBlocker.position.set(p.x,p.y+.78,p.z+.12);cameraBlocker.userData.seatId=id;cameraBlocker.updateMatrix();cameraBlocker.matrixWorld.copy(cameraBlocker.matrix);this.cameraObstacles.push(cameraBlocker);this.addSolidBounds(p.x-OUTDOOR_SEAT_EDGE_X,p.x+OUTDOOR_SEAT_EDGE_X,p.z-.43,p.z+.52);
    }
    for(let unit=1;unit<=6;unit++){const id=`J${unit}`,left=seatPosition(`${id}L`,'outdoor'),centerX=left.x+.49,seat=new THREE.Group(),w=OUTDOOR_ROW_J_UNIT_WIDTH,backZ=.34;seat.position.set(centerX,left.y,left.z);
        for(const x of [-.72,.72])for(const z of [-.27,.27])this.addBox(seat,x,.29,z,.085,.58,.085,seatDark);
        this.addBox(seat,0,.56,0,w,.13,.76,seatWood);
        for(const x of [-.48,.48]){this.addBox(seat,x,.67,0,.92,.16,.67,cushion);for(const y of [.9,1.12,1.34])this.addBox(seat,x,y,backZ,.92,.11,.09,seatWood);this.addBox(seat,x,.98,backZ,.08,.8,.1,seatWood);}
        for(const x of [-w/2+.04,w/2-.04]){this.addBox(seat,x,.79,0,.1,.1,.82,seatWood);this.addBox(seat,x,.65,.1,.1,.38,.09,seatWood);}

        seat.userData={unitId:id,kind:'double-seat-group',row:9,seatTop:.75};seat.traverse(object=>{if(object.isMesh)object.castShadow=false;});this.scene.add(seat);this.seats.push(seat);const cameraBlocker=new THREE.Mesh(this.cameraProxyGeometry,this.cameraProxyMaterial);cameraBlocker.position.set(centerX,left.y+.78,left.z+.12);cameraBlocker.userData.unitId=id;cameraBlocker.updateMatrix();cameraBlocker.matrixWorld.copy(cameraBlocker.matrix);this.cameraObstacles.push(cameraBlocker);this.addSolidBounds(centerX-w/2,centerX+w/2,left.z-OUTDOOR_SEAT_FRONT_OFFSET,left.z+.52);
    }
    const tableTopGeo=new THREE.BoxGeometry(.42,.075,.38),tableLegGeo=new THREE.CylinderGeometry(.045,.055,.48,8),topMat=this.mat('#9b7448'),legMat=this.mat('#49341f');const tablePositions=[];
    for(let row=0;row<9;row++){const letter=String.fromCharCode(65+row),z=seatPosition(`${letter}1`,'outdoor').z-.59;for(let col=0;col<11;col++){if(col===1||col===7)continue;const a=seatPosition(`${letter}${col+1}`,'outdoor'),b=seatPosition(`${letter}${col+2}`,'outdoor');tablePositions.push({x:(a.x+b.x)/2,y:a.y+.55,z});}}
    const pairCenters=Array.from({length:6},(_,unit)=>seatPosition(`J${unit+1}L`,'outdoor').x+.49),rowJZ=seatPosition('J1L','outdoor').z-.88;for(const x of pairCenters)tablePositions.push({x,y:2.62,z:rowJZ});
    const tops=new THREE.InstancedMesh(tableTopGeo,topMat,tablePositions.length),legs=new THREE.InstancedMesh(tableLegGeo,legMat,tablePositions.length);tablePositions.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.updateMatrix();tops.setMatrixAt(i,dummy.matrix);lightDummy.position.set(p.x,p.y-.31,p.z);lightDummy.updateMatrix();legs.setMatrixAt(i,lightDummy.matrix);});tops.instanceMatrix.needsUpdate=true;legs.instanceMatrix.needsUpdate=true;tops.castShadow=false;tops.receiveShadow=true;legs.castShadow=false;this.scene.add(tops,legs);
    this.scene.traverse(object=>{if(object.isMesh)object.castShadow=false;});
    this.cinemaEffects=new CinemaEffectsView(this,'outdoor',null,ticker);
    this.attachCinemaSurface();this.setInitialRoomCamera(roomSpawnPosition('outdoor'),{yaw:-.45,pitch:.48,distance:32});
  }
  createAvatar(id,name,color='#70d6ff',local=false){
    const g=new THREE.Group(),mat=c=>this.mat(c),skin=mat('#e6b38a'),shirtColor=color||'#f2eee6',shirtMats=sixFaceMaterials(()=>mat(shirtColor));
    const torsoAnchor=new THREE.Group();torsoAnchor.position.y=STANDING_TORSO_Y;g.add(torsoAnchor);
    const torso=new THREE.Mesh(roundedBoxGeometry(.62,.62,.39,.09,5),shirtMats);torsoAnchor.add(torso);
    const jerseyMaterials=sixFaceMaterials(()=>new THREE.MeshStandardMaterial({color:'#17191b',roughness:.88}));
    const jerseyMesh=new THREE.Mesh(jerseyGarmentGeometry(),jerseyMaterials);jerseyMesh.position.y=-.015;jerseyMesh.visible=false;jerseyMesh.castShadow=true;jerseyMesh.receiveShadow=true;torsoAnchor.add(jerseyMesh);
    const jerseyCollar=new THREE.Mesh(new THREE.TorusGeometry(.105,.012,6,28),this.mat('#25282b',.78));jerseyCollar.rotation.x=Math.PI/2;jerseyCollar.position.set(0,.312,0);jerseyCollar.visible=false;torsoAnchor.add(jerseyCollar);
    const jerseyHem=new THREE.Mesh(roundedBoxGeometry(.60,.025,.435,.01,3),this.mat('#777777',.9));jerseyHem.position.set(0,-.322,0);jerseyHem.visible=false;torsoAnchor.add(jerseyHem);
    const neckSkin=mat('#e6b38a'),neck=new THREE.Mesh(integratedNeckGeometry(),[neckSkin,this.mat('#17191b')]);neck.position.y=1.39;g.add(neck);
    const head=new THREE.Mesh(faceGeometry('square'),skin);head.scale.setScalar(HEAD_SCALE);head.position.y=HEAD_CENTER_Y;g.add(head);const eyeAnchor=new THREE.Object3D();eyeAnchor.position.set(0,.025,.3);head.add(eyeAnchor);
    // Keep the crown and wrapped panels overlapping slightly so the hair reads
    // as one fitted wig. Side panels are deliberately slim to avoid the old
    // chunky, disconnected-block appearance.
    const hairMat=mat('#17263a'),hair=new THREE.Mesh(roundedBoxGeometry(.55,.19,.46,.075,7),hairMat);hair.position.set(0,1.93,0);g.add(hair);
    const maleHair=new THREE.Group();
    const maleSideL=new THREE.Mesh(roundedBoxGeometry(.12,.27,.43,.055,7),hairMat);maleSideL.position.set(-.255,1.80,0);maleHair.add(maleSideL);
    const maleSideR=maleSideL.clone();maleSideR.position.x=.235;maleHair.add(maleSideR);
    const maleBack=new THREE.Mesh(roundedBoxGeometry(.51,.27,.16,.065,7),hairMat);maleBack.position.set(0,1.80,-.17);maleHair.add(maleBack);
    maleHair.visible=true;g.add(maleHair);
    const longHair=new THREE.Group();
    const backHair=new THREE.Mesh(roundedBoxGeometry(.55,.94,.22,.09,7),hairMat);backHair.position.set(0,1.46,-.16);longHair.add(backHair);
    for(const x of [-.255,.255]){const side=new THREE.Mesh(roundedBoxGeometry(.12,.72,.43,.065,7),hairMat);side.position.set(x,1.57,0);longHair.add(side);}
    // Neck-length bob: the rear panel spans from the crown to the nape, while
    // the overlapping side panels wrap the full head depth to join the fringe.
    const neckBackHair=new THREE.Mesh(roundedBoxGeometry(.55,.62,.22,.10,7),hairMat);neckBackHair.position.set(0,1.63,-.16);g.add(neckBackHair);neckBackHair.visible=false;
    const neckSideHair=[];for(const x of [-.255,.255]){const side=new THREE.Mesh(roundedBoxGeometry(.12,.60,.43,.075,7),hairMat);side.position.set(x,1.63,0);g.add(side);side.visible=false;neckSideHair.push(side);}
    longHair.visible=false;g.add(longHair);
    const bangs=new THREE.Mesh(roundedBoxGeometry(.49,.13,.12,.045,4),hairMat);bangs.position.set(0,1.84,.19);bangs.visible=false;g.add(bangs);
    const ears=[];for(const x of [-.29,.29]){const ear=new THREE.Mesh(roundedBoxGeometry(.08,.12,.075,.025,4),skin);ear.position.set(x,1.66,0);g.add(ear);ears.push(ear);}
    const eyes=[];for(const x of [-.078,.078]){const eye=new THREE.Mesh(new THREE.SphereGeometry(.034,12,10),mat('#392719'));eye.position.set(x,1.70,.224);g.add(eye);eyes.push(eye);}
    const mouth=new THREE.Mesh(roundedBoxGeometry(.055,.012,.012,.006,3),mat('#a96558'));mouth.position.set(0,1.56,.23);g.add(mouth);
    const markingCanvas=document.createElement('canvas');markingCanvas.width=1024;markingCanvas.height=256;const markingCtx=markingCanvas.getContext('2d');
    const markingTexture=new THREE.CanvasTexture(markingCanvas);markingTexture.colorSpace=THREE.SRGBColorSpace;
    const marking=new THREE.Mesh(new THREE.PlaneGeometry(.59,.18),new THREE.MeshBasicMaterial({map:markingTexture,transparent:true,side:THREE.DoubleSide,depthWrite:false}));marking.position.set(0,1.13,-.235);marking.rotation.y=Math.PI;g.add(marking);
    const skirtRig = new THREE.Group();
    skirtRig.position.y = SKIRT_HEM_Y;
    skirtRig.visible = false;
    g.add(skirtRig);
    const skirtMat = mat('#102b50');
    const skirt = new THREE.Mesh(skirtGeometry(), skirtMat);
    skirt.position.y = SKIRT_HEIGHT / 2;
    skirtRig.add(skirt);
    const skirtStripes = [.50, .61].map(y => {
      const drop = (SKIRT_WAIST_Y - y) / SKIRT_HEIGHT;
      const strip = new THREE.Mesh(skirtStripeGeometry(drop), mat('#f2eee6'));
      strip.position.y = y - SKIRT_HEM_Y;
      skirtRig.add(strip);
      return strip;
    });
    const jacketMats=sixFaceMaterials(()=>mat('#c8102e'));
    const jacket=new THREE.Mesh(roundedBoxGeometry(.66,.64,.43,.055,4),jacketMats);jacket.visible=false;jacket.castShadow=true;jacket.receiveShadow=true;torsoAnchor.add(jacket);
    const blazerDetailMat=mat('#d94157'),blazerDarkMat=mat('#252b32'),blazerButtonMat=mat('#191c20');
    const makeLapel=(points)=>{const shape=new THREE.Shape();shape.moveTo(points[0][0],points[0][1]);for(const [x,y] of points.slice(1))shape.lineTo(x,y);shape.closePath();const mesh=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.003,bevelThickness:.003}),new THREE.MeshStandardMaterial({color:'#c8102e',roughness:.72,side:THREE.DoubleSide}));mesh.position.z=.211;mesh.castShadow=true;torsoAnchor.add(mesh);return mesh;};
    const jacketLapels=[makeLapel([[-.30,.30],[-.12,.30],[-.005,.035],[-.145,-.12],[-.245,.12]]),makeLapel([[.30,.30],[.12,.30],[.005,.035],[.145,-.12],[.245,.12]])];
    const jacketCollar=new THREE.Mesh(roundedBoxGeometry(.27,.055,.13,.022,4),new THREE.MeshStandardMaterial({color:'#c8102e',roughness:.72}));jacketCollar.position.set(0,.288,-.158);jacketCollar.visible=false;torsoAnchor.add(jacketCollar);
    const jacketButtons=[];for(const y of [-.075,-.205]){const button=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,.008,12),blazerButtonMat);button.rotation.x=Math.PI/2;button.position.set(.018,y,.232);button.visible=false;torsoAnchor.add(button);jacketButtons.push(button);}
    const jacketPocketFlaps=[];for(const x of [-.205,.205]){const pocket=new THREE.Mesh(roundedBoxGeometry(.155,.052,.014,.008,3),new THREE.MeshStandardMaterial({color:'#b71f39',roughness:.78}));pocket.position.set(x,-.17,.223);pocket.visible=false;torsoAnchor.add(pocket);jacketPocketFlaps.push(pocket);}
    const tieMaterial=new THREE.MeshStandardMaterial({color:'#142750',roughness:.72}),tie=new THREE.Group(),tieKnotShape=new THREE.Shape();tieKnotShape.moveTo(-.036,.27);tieKnotShape.lineTo(.036,.27);tieKnotShape.lineTo(.044,.225);tieKnotShape.lineTo(0,.185);tieKnotShape.lineTo(-.044,.225);tieKnotShape.closePath();const tieKnot=new THREE.Mesh(new THREE.ExtrudeGeometry(tieKnotShape,{depth:.026,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.004,bevelThickness:.004}),tieMaterial);tieKnot.position.z=.235;tie.add(tieKnot);const tieBladeShape=new THREE.Shape();tieBladeShape.moveTo(-.034,.205);tieBladeShape.lineTo(.034,.205);tieBladeShape.lineTo(.045,.035);tieBladeShape.lineTo(.074,-.17);tieBladeShape.lineTo(0,-.29);tieBladeShape.lineTo(-.074,-.17);tieBladeShape.lineTo(-.045,.035);tieBladeShape.closePath();const tieBlade=new THREE.Mesh(new THREE.ExtrudeGeometry(tieBladeShape,{depth:.024,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.004,bevelThickness:.004}),tieMaterial);tieBlade.position.z=.235;tie.add(tieBlade);tie.visible=false;tie.traverse(mesh=>{if(mesh.isMesh){mesh.castShadow=true;mesh.receiveShadow=true;}});torsoAnchor.add(tie);
    const legs=[],knees=[],legClothes=[],shoes=[],formalShoes=[],ankles=[],formalShoeMaterial=new THREE.MeshStandardMaterial({color:'#17191d',roughness:.34,metalness:.06,side:THREE.DoubleSide}),formalSoleMaterial=new THREE.MeshStandardMaterial({color:'#090a0d',roughness:.56,side:THREE.DoubleSide}),formalHardwareMaterial=new THREE.MeshStandardMaterial({color:'#aaa79f',roughness:.28,metalness:.78}),formalLaceMaterial=new THREE.MeshStandardMaterial({color:'#55585d',roughness:.42,metalness:.04}),formalStitchMaterial=new THREE.MeshStandardMaterial({color:'#282b30',roughness:.72}),shorts=[],shortsMat=mat('#102b50'),arms=[];
    // Trouser-shaped, rounded leg meshes taper slightly toward the knee. Their
    // inner edges overlap and continue into the hip panel to hide the skin seam.
    for(const x of [-.15,.15]){
      const leg=new THREE.Group();leg.position.set(x,STANDING_HIP_Y,0);
      const thigh=new THREE.Mesh(trouserUpperLegGeometry(),mat('#17202d'));thigh.position.y=-THIGH_LENGTH/2;leg.add(thigh);
      const shortsLeg=new THREE.Mesh(trouserUpperLegGeometry(),shortsMat);shortsLeg.position.y=-THIGH_LENGTH/2;shortsLeg.scale.set(1.04,1,1.04);shortsLeg.visible=false;shortsLeg.castShadow=true;shortsLeg.receiveShadow=true;leg.add(shortsLeg);shorts.push(shortsLeg);
      const knee=new THREE.Group();knee.position.y=-THIGH_LENGTH;const shin=new THREE.Mesh(roundedBoxGeometry(.22,SHIN_LENGTH+.03,.24,.04,3),mat('#17202d'));shin.position.y=-SHIN_LENGTH/2-.005;knee.add(shin);
      const shoe=new THREE.Mesh(casualFootwearGeometry(),mat('#f5f0e7'));shoe.position.z=.07;
      const formalShoe=new THREE.Group();
      const sole=new THREE.Mesh(formalShoeGeometry('sole'),formalSoleMaterial);sole.position.y=-.34;formalShoe.add(sole);
      const heel=new THREE.Mesh(roundedBoxGeometry(.17,.075,.13,.018,4),formalSoleMaterial);heel.position.set(0,-.3375,-.115);formalShoe.add(heel);
      const upper=new THREE.Mesh(formalShoeGeometry('upper'),formalShoeMaterial);upper.position.y=-.23;formalShoe.add(upper);
      const tongue=new THREE.Mesh(roundedBoxGeometry(.085,.018,.19,.008,3),formalShoeMaterial);tongue.position.set(0,-.215,.055);formalShoe.add(tongue);
      const eyeletRows=[.15,.112,.074,.036,-.002];
      for(const z of eyeletRows)for(const x of [-.037,.037]){const eyelet=new THREE.Mesh(new THREE.TorusGeometry(.008,.0022,5,12),formalHardwareMaterial);eyelet.rotation.x=Math.PI/2;eyelet.position.set(x,-.215,z);formalShoe.add(eyelet);}
      const addLace=(x1,z1,x2,z2)=>{const start=new THREE.Vector3(x1,-.204,z1),end=new THREE.Vector3(x2,-.204,z2),delta=end.clone().sub(start),lace=new THREE.Mesh(formalShoeGeometry('lace'),formalLaceMaterial);lace.position.copy(start.add(end).multiplyScalar(.5));lace.scale.y=delta.length();lace.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());formalShoe.add(lace);};
      for(let i=0;i<eyeletRows.length-1;i++){addLace(-.037,eyeletRows[i],.037,eyeletRows[i+1]);addLace(.037,eyeletRows[i],-.037,eyeletRows[i+1]);}
      for(const x of [-.023,.023]){const bow=new THREE.Mesh(new THREE.TorusGeometry(.019,.0032,6,14),formalLaceMaterial);bow.rotation.x=Math.PI/2;bow.scale.set(1,.66,1);bow.position.set(x,-.2,-.028);formalShoe.add(bow);}
      const toeSeamCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(-.082,-.222,.18),new THREE.Vector3(-.065,-.222,.218),new THREE.Vector3(0,-.222,.247),new THREE.Vector3(.065,-.222,.218),new THREE.Vector3(.082,-.222,.18)]);const toeSeam=new THREE.Mesh(new THREE.TubeGeometry(toeSeamCurve,16,.0015,5,false),formalStitchMaterial);formalShoe.add(toeSeam);
      formalShoe.visible=false;formalShoe.traverse(mesh=>{if(mesh.isMesh){mesh.castShadow=true;mesh.receiveShadow=true;}});const ankle = new THREE.Group();
      ankle.position.y = -SHIN_LENGTH;
      formalShoe.position.y = .305;
      ankle.add(shoe, formalShoe);
      knee.add(ankle);
      ankles.push(ankle);
      leg.add(knee);g.add(leg);
      legs.push(leg);knees.push(knee);legClothes.push(thigh,shin);shoes.push(shoe);formalShoes.push(formalShoe);
    }
    const shortsNumberCanvas=document.createElement('canvas');shortsNumberCanvas.width=shortsNumberCanvas.height=256;const shortsNumberTexture=new THREE.CanvasTexture(shortsNumberCanvas);shortsNumberTexture.colorSpace=THREE.SRGBColorSpace;
    const shortsNumber=new THREE.Mesh(new THREE.PlaneGeometry(.14,.12),new THREE.MeshBasicMaterial({map:shortsNumberTexture,transparent:true,side:THREE.DoubleSide,depthWrite:false}));shortsNumber.position.set(0,0,.143);shortsNumber.visible=false;shorts[0].add(shortsNumber);
    const muFrontCanvas=document.createElement('canvas'),muBackCanvas=document.createElement('canvas');muFrontCanvas.width=muFrontCanvas.height=muBackCanvas.width=muBackCanvas.height=512;
    const muJerseyFront=new THREE.CanvasTexture(muFrontCanvas),muJerseyBack=new THREE.CanvasTexture(muBackCanvas);muJerseyFront.colorSpace=muJerseyBack.colorSpace=THREE.SRGBColorSpace;
    const armJoints=[-1,1].map(side=>createArmRig(side,skin,shirtColor,blazerButtonMat));
    const jerseySleeves=armJoints.flatMap(arm=>[arm.sleeve,arm.cuff]);
    const jerseyGoldCuffs=armJoints.map(arm=>arm.gold);
    const formalSleeves=armJoints.flatMap(arm=>arm.formalParts);
    const formalSleeveButtons=armJoints.map(arm=>arm.sleeveButton);
    for(const arm of armJoints){arms.push(arm.shoulder);g.add(arm.shoulder);}
    // Keep the original pelvis and upper body heights above the equal-length legs.
    const upperBody = [torsoAnchor, neck, marking, skirtRig, ...arms];
    for (const part of upperBody) part.position.y += UPPER_BODY_LIFT;
    const headParts = [head, hair, maleHair, longHair, neckBackHair, ...neckSideHair, bangs, ...ears, ...eyes, mouth];
    // Appearance owns each part's visibility. Camera switches only affect its parent.
    const viewDetails = new THREE.Group();
    for (const part of headParts) part.position.y += UPPER_BODY_LIFT;
    const nameplate = this.makeLabel(name, local);
    nameplate.position.y += UPPER_BODY_LIFT;
    // Rotate the whole head assembly around the upper neck without moving
    // the nameplate or jersey markings.
    const headPivot=new THREE.Group();
    headPivot.position.y=1.52+UPPER_BODY_LIFT;
    for(const part of headParts)part.position.y-=headPivot.position.y;
    headPivot.add(...headParts);
    const faceRig=createFaceRig(headPivot,head,eyes,mouth);
    viewDetails.add(headPivot, nameplate, marking);
    const upperBodyRig = new THREE.Group();
    upperBodyRig.add(torsoAnchor,neck,viewDetails,...arms,...armJoints.map(arm=>arm.clavicle));
    g.add(upperBodyRig);
    const body = new THREE.Group();
    body.add(...g.children.slice());
    g.add(body);
    viewDetails.visible = !local || this.cameraMode !== 'first';
    g.userData={id,name,target:new THREE.Vector3(),rotation:0,local,viewDetails,nameplate,body,upperBodyRig,armJoints,legs,knees,ankles,legClothes,shoes,formalShoes,formalShoeMaterial,arms,torso,torsoAnchor,torsoMaterials:shirtMats,neck,neckSkin,jerseyMesh,jerseyMaterials,jerseyCollar,jerseyHem,jerseySleeves,jerseyGoldCuffs,formalSleeves,formalSleeveButtons,head,eyeAnchor,headShape:'square',hair,hairMat,maleHair,longHair,neckBackHair,neckSideHair,bangs,ears,eyes,mouth,marking,markingCanvas,markingTexture,markingCtx,skirt,skirtRig,skirtMat,skirtStripes,shorts,shortsMat,shortsNumber,shortsNumberCanvas,shortsNumberTexture,muJerseyFront,muJerseyBack,jacket,jacketMaterials:jacketMats,jacketLapels,jacketCollar,jacketButtons,jacketPocketFlaps,tie,tieMaterial,seated:false,sitProgress:0,footTargets:[{},{}],walkPhase:0,emoteSequence:0};
    g.userData.faceRig=faceRig;
    g.visible=true;this.scene.add(g);g.updateMatrixWorld(true);if(local)this.local=g;else this.remote.set(id,g);return g;
  }
  
  makeLabel(text, local) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const label = String(text).normalize('NFC').slice(0, 20);
    const font = 'bold 18px ' + this.displayFont;
    ctx.font = font;
    canvas.width = Math.max(54, Math.min(240, Math.ceil(ctx.measureText(label).width + 20)));
    const top = local ? 36 : 0;
    canvas.height = 48 + top;
    ctx.font = font;
    ctx.fillStyle = '#071426df';
    ctx.beginPath();
    ctx.roundRect(3, top + 4, canvas.width - 6, 40, 12);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#eaf6ff';
    ctx.fillText(label, canvas.width / 2, top + 24);
    if (local) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(canvas.width / 2, 14, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({map: this.displayTexture(canvas), transparent: true}));
    sprite.scale.set(canvas.width / 300, canvas.height / 300, 1);
    sprite.position.y = 2.2 + top / 600;
    return sprite;
  }
  addRemote(p){if(this.remote.has(p.id))return;const a=this.createAvatar(p.id,p.name,p.color,false);a.position.set(p.x||0,p.y||0,p.z||0);a.userData.target.set(p.x||0,p.y||0,p.z||0);}
  removeRemote(id){const a=this.remote.get(id);if(a){this.setAvatarEventGear(a);disposeAvatarTextures(a);this.scene.remove(a);this.remote.delete(id);}}
  setRemotePosition(p){const a=this.remote.get(p.id);if(!a)return;this.syncPosture(a,p);a.userData.target.set(p.x,p.y||0,p.z);a.userData.rotation=p.rotation||0;a.userData.walkHeadYaw=p.headYaw??0;a.userData.walkHeadPitch=p.headPitch??0;if(typeof p.seatAction==='boolean')a.userData.seatAction=p.seatAction;if(Object.hasOwn(p,'eventGear'))this.setAvatarEventGear(a,p.eventGear);if(Object.hasOwn(p,'wheelchairId'))this.setAvatarWheelchair(a,p.wheelchairId);const seat=this.seatModel(p.seatId),seatTop=a.userData.wheelchairId?CHAIR_SEAT_TOP:seat?.userData.seatTop ?? (p.sitSpot ? PLAZA_BENCH_SEAT_Y : undefined);if(Object.hasOwn(p,'seated')||Object.hasOwn(p,'sitSpot'))this.setAvatarSeated(a,!!p.seated||!!p.sitSpot,seatTop);if(p.emote?.emote)this.playEmote(p.id,p.emote);}
  setAvatarName(a,name){if(!a)return;const displayName=String(name||'Khách').trim().slice(0,20)||'Khách';
    const u = a.userData;
    if (displayName === u.name) return;
    const old = u.nameplate;
    const label = this.makeLabel(displayName, u.local);
    label.position.y = old.position.y;
    old.parent.add(label);
    old.removeFromParent();
    old.material.map.dispose();
    old.material.dispose();
    u.nameplate = label;
    u.name=displayName;if(u.muJerseyId){const appearance=u.avatarAppearance||{},backName=String(appearance.marking||displayName).trim();drawMUJerseyTexture(u.muJerseyId,'back',u.muJerseyBase,appearance.muJerseyNumber,backName,appearance.showMarking!==false,u.muJerseyBack);}if(this.preview?.model===a)this.preview.onResize();}
  setAvatarAppearance(a,v={}){
    if(!a)return;
    const u=a.userData,skin=v.skin||'#e6b38a',shirt=v.shirtColor||v.outfit||'#f2eee6',hairColor=v.hairColor||'#17263a',gender=v.gender==='female'?'female':'male',outfitId=v.outfitId||'default',equipped=new Set(Array.isArray(v.equippedItems)?v.equippedItems:[]),formalJacket=equipped.has('formal_jacket'),formalShirt=formalJacket,formalPants=formalJacket,formalShoes=equipped.has('formal_shoes'),formalTie=equipped.has('formal_tie'),muKit=['mu_kit_home','mu_kit_away'].includes(outfitId),jersey=outfitId.startsWith('t1_jersey_')||muKit,female=gender==='female';
    u.avatarAppearance={...v};u.muJerseyId=muKit?outfitId:'';
    const shape='square';if(u.headShape!==shape){const old=u.head.geometry;u.head.geometry=faceGeometry(shape);u.head.updateMorphTargets();old.dispose();u.headShape=shape;}u.head.material.color.set(skin);for(const ear of u.ears)ear.material.color.set(skin);
    const baseShirt=formalShirt?'#ffffff':shirt;
    const jerseyBase=muKit?(outfitId==='mu_kit_home'?'#d20b2f':'#0860bd'):jersey&&outfitId.includes('2024')?'#f4f3f0':'#17191b';
    // Keep the player's natural neck visible at its normal length, with the
    // jersey ending just below it and without an artificial chest insert.
    u.neckSkin.color.set(skin);u.neck.material[0].color.set(skin);u.neck.material[1].color.set(skin);u.neck.visible=true;u.neck.scale.y=1;u.neck.position.y=1.39+UPPER_BODY_LIFT;
    u.jerseyMesh.scale.y=1;u.jerseyMesh.position.y=-.015;
    let torsoFront=null,torsoBack=null,jacketFront=null,jacketBack=null;
    if(muKit){const backName=String(v.marking||u.name||'').trim();torsoFront=drawMUJerseyTexture(outfitId,'front',jerseyBase,'','',false,u.muJerseyFront);torsoBack=drawMUJerseyTexture(outfitId,'back',jerseyBase,v.muJerseyNumber,backName,v.showMarking!==false,u.muJerseyBack);u.muJerseyBase=jerseyBase;}
    else if(jersey){torsoFront=drawReferenceJerseyTexture(outfitId,'front');torsoBack=drawReferenceJerseyTexture(outfitId,'back');}
    const blazerColor=v.jacketColor||'#c8102e';
    if(formalJacket){jacketFront=drawFormalTexture('front',blazerColor);jacketBack=drawFormalTexture('back',blazerColor);}
    applyBoxTextures(u.torsoMaterials,baseShirt,null,null);u.torso.visible=!jersey;u.jerseyMesh.visible=jersey;
    if(jersey){applyBoxTextures(u.jerseyMaterials,jerseyBase,torsoFront,torsoBack);u.jerseyMaterials[4].alphaTest=0;u.jerseyMaterials[4].needsUpdate=true;u.jerseyCollar.material.color.set(muKit?(outfitId==='mu_kit_home'?'#c60b2d':'#ed354e'):outfitId.includes('2024')?'#202127':'#25282b');u.jerseyHem.material.color.set(muKit?jerseyBase:outfitId.includes('2024')?'#25282b':'#777777');const cuffColor=muKit?(outfitId==='mu_kit_home'?'#17191b':'#c9233d'):outfitId.includes('2023')?'#f4f3f0':'#17191b';u.jerseySleeves.forEach((mesh,index)=>mesh.material.color.set(index%2?cuffColor:jerseyBase));u.jerseyGoldCuffs.forEach(mesh=>{mesh.visible=outfitId.includes('2025')||muKit;mesh.material.color.set(muKit?'#f4f3f0':'#d5b45d');});}else{u.jerseyMaterials[4].alphaTest=0;u.jerseyMaterials[4].needsUpdate=true;u.jerseyGoldCuffs.forEach(mesh=>mesh.visible=false);}
    // T1 2025 uses a plain black crew neck. The avatar already has its neck
    // mesh; hiding the detached torus lets the jersey neckline meet that neck
    // directly instead of drawing a second raised ring over the seam.
    const jerseyCollarEnabled=muKit;
    u.jerseyCollar.visible=jerseyCollarEnabled;u.jerseyHem.visible=jersey;u.jerseySleeves.forEach(mesh=>mesh.visible=jersey);
    applyBoxTextures(u.jacketMaterials,blazerColor,jacketFront,jacketBack);
    for(const detail of u.jacketLapels)detail.material.color.set(blazerColor);u.jacketCollar.material.color.set(blazerColor);for(const pocket of u.jacketPocketFlaps)pocket.material.color.set(blazerColor);
    for(const arm of u.armJoints){
      arm.cloth.color.set(jersey?skin:formalJacket?blazerColor:baseShirt);
      arm.skin.color.set(skin);
      arm.clavicle.material=formalJacket?arm.formalParts[0].material:jersey?arm.sleeve.material:arm.cloth;
      arm.sleeveEnd.visible=jersey;
      if(jersey)arm.sleeveEnd.material.color.set(jerseyBase);
    }
    u.hair.material.color.set(hairColor);u.maleHair.traverse(o=>{if(o.isMesh)o.material.color.set(hairColor);});u.longHair.traverse(o=>{if(o.isMesh)o.material.color.set(hairColor);});u.bangs.material.color.set(hairColor);
    const neckHair=female&&v.femaleHairStyle==='neck',hairEnabled=v.hairstyle!=='none';u.hair.visible=hairEnabled;u.maleHair.visible=!female&&hairEnabled;u.longHair.visible=female&&!neckHair||!female&&v.hairstyle==='long';u.neckBackHair.visible=neckHair;for(const side of u.neckSideHair)side.visible=neckHair;u.bangs.visible=female||v.hairstyle==='long';u.neckBackHair.material.color.set(hairColor);for(const side of u.neckSideHair)side.material.color.set(hairColor);
    for(const eye of u.eyes)eye.material.color.set(v.eyeColor||'#392719');
    const lowerOutfit=v.femaleLowerOutfit==='shorts'?'shorts':'skirt',showSkirt=female&&!formalPants&&!muKit&&lowerOutfit==='skirt',showShorts=muKit||female&&!formalPants&&lowerOutfit==='shorts';u.skirtRig.visible=showSkirt;u.skirtMat.color.set(v.skirtColor||'#102b50');for(const stripe of u.skirtStripes){stripe.visible=showSkirt;stripe.material.color.set(v.stripeColor||'#f2eee6');}for(const shortsLeg of u.shorts)shortsLeg.visible=showShorts;const muShortsColor=outfitId==='mu_kit_home'?(v.muHomeShortsColor||'#d20b2f'):(v.muAwayShortsColor||'#0860bd');u.shortsMat.color.set(muKit?muShortsColor:(v.shortsColor||'#102b50'));drawShortsNumber(u,v.muShortsNumber||'',muKit);
    u.jacket.visible=formalJacket;u.jacketLapels.forEach(mesh=>mesh.visible=formalJacket);u.jacketCollar.visible=formalJacket;u.jacketButtons.forEach(mesh=>mesh.visible=formalJacket);u.jacketPocketFlaps.forEach(mesh=>mesh.visible=formalJacket);u.formalSleeves.forEach(mesh=>{mesh.visible=formalJacket;mesh.material.color.set(blazerColor);});u.formalSleeveButtons.forEach(mesh=>mesh.visible=formalJacket);u.tie.visible=formalTie;u.tieMaterial.color.set(v.tieColor||'#142750');
    const shoeGeometry=casualFootwearGeometry(v.footwearStyle);
    u.legClothes.forEach(mesh=>mesh.material.color.set(formalPants?blazerColor:muKit?'#f5f0e7':female?'#e6b38a':(v.pantsColor||'#17202d')));
    u.shoes.forEach(mesh=>{
      if(!u.icuFootwear&&!u.meditationFeetActive)mesh.visible=!formalShoes;
      mesh.geometry=shoeGeometry;mesh.material.color.set(v.shoeColor||'#f5f0e7');
    });
    if(!u.icuFootwear&&!u.meditationFeetActive)u.formalShoes.forEach(shoe=>shoe.visible=formalShoes);
    u.formalShoeMaterial.color.set(v.formalShoesColor||'#17191d');
    const text=String(v.marking||'').trim().slice(0,16);u.marking.position.z=jersey||formalJacket?-.235:-.208;u.marking.visible=!muKit&&v.showMarking!==false&&!!text;u.markingCtx.clearRect(0,0,1024,256);if(text){const ctx=u.markingCtx,maxWidth=920;ctx.fillStyle=v.markingColor||'#ffffff';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 160px Arial';const measured=ctx.measureText(text).width,fontSize=Math.max(48,Math.min(160,160*maxWidth/Math.max(1,measured)));ctx.font=`bold ${fontSize}px Arial`;ctx.fillText(text,512,128,maxWidth);}u.markingTexture.needsUpdate=true;
    u.outfitId=outfitId;
  }
  
  createAvatarPreview(container,appearance={}){this.disposeAvatarPreview();const scene=new THREE.Scene();scene.background=new THREE.Color('#0a1726');scene.add(new THREE.HemisphereLight(0xd7efff,0x283b54,2));const light=new THREE.DirectionalLight(0xffebd0,2.2);light.position.set(2,4,3);scene.add(light);const model=this.createAvatar('__preview__','Bạn',appearance.shirtColor||appearance.outfit||'#f2eee6',false);this.scene.remove(model);this.remote.delete('__preview__');model.position.set(0,0,0);scene.add(model);const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));container.replaceChildren(renderer.domElement);const camera=new THREE.PerspectiveCamera(32,1,.1,20);camera.position.set(0,1.2,5.2);camera.lookAt(0,1.1,0);const resize=()=>{const w=container.clientWidth||280,h=container.clientHeight||330;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.render(scene,camera);};let dragging=false,last=0;renderer.domElement.onpointerdown=e=>{dragging=true;last=e.clientX;};renderer.domElement.onpointermove=e=>{if(dragging){model.rotation.y+=(e.clientX-last)*.012;last=e.clientX;resize();}};renderer.domElement.onpointerup=()=>dragging=false;renderer.domElement.onpointercancel=()=>dragging=false;this.preview={container,scene,renderer,camera,model,onResize:resize};garmentRefreshListeners.add(resize);this.setAvatarAppearance(model,appearance);resize();}
  updateAvatarPreview(a){if(this.preview){this.setAvatarAppearance(this.preview.model,a);this.preview.onResize();}}
  setAvatarPreviewFacing(side){if(!this.preview)return;this.preview.model.rotation.y=side==='back'?Math.PI:0;this.preview.onResize();}
  disposeAvatarPreview(){if(!this.preview)return;garmentRefreshListeners.delete(this.preview.onResize);disposeAvatarTextures(this.preview.model);this.preview.renderer.dispose();this.preview.container.replaceChildren();this.preview=null;}
  syncEmoteClock(serverTime){
    if(Number.isFinite(serverTime))this.emoteClock={serverTime,receivedAt:performance.now()};
  }
  playEmote(id,event){
    const avatar=id===this.local?.userData.id?this.local:this.remote.get(id);
    if(!avatar||!event)return;
    const u=avatar.userData,now=performance.now();
    if(Number.isInteger(event.sequence)){
      if(event.sequence<=u.emoteSequence)return;
      u.emoteSequence=event.sequence;
    }
    if(event.emote===null){
      this.interruptAvatarAction(avatar);
      if(u.action?.kind==='jumpControl')u.action=null;
      return;
    }
    const kind=event.emote, duration=ACTION_DURATIONS[kind];
    if(!duration||(u.seated&&!isSeatedGesture(kind)))return;
    const clock=this.emoteClock;
    const serverNow=clock?clock.serverTime+now-clock.receivedAt:Date.now();
    const age=Number.isFinite(event.startedAt)?Math.max(0,serverNow-event.startedAt):0;
    if(age>=duration)return;
    u.action={kind,start:now-age,variant:event.variant};
  }
  interruptAvatarAction(avatar){
    const action=avatar?.userData.action;
    if(action&&action.kind!=='jumpControl'&&action.interruptedAt===undefined)action.interruptedAt=performance.now();
  }
  updateAvatarAction(avatar,now){
    const u=avatar.userData;
    const action=u.action;
    if(!action||action.kind==='flagWave')return;
    const sampleAt=action.interruptedAt??now;
    const elapsed=Math.max(0,(sampleAt-action.start)/1000);
    const fade=action.interruptedAt===undefined?1:Math.max(0,1-(now-action.interruptedAt)/170);
    const pose=sampleAvatarAction(action.kind,elapsed);
    if(!pose||fade<=0){u.action=null;return;}
    applyAvatarAction(avatar,pose,fade*fade*(3-2*fade),ACTION_LEG_RIG,{
      seated:action.variant?action.variant==='seated':u.seated,externalAir:u.local&&action.kind==='jumpControl'?pose.air:0
    });
    u.actionPoseApplied=true;
  }
  kneeSupportHands(avatar){
    const u=avatar.userData;
    const yaw=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),avatar.rotation.y);
    const inverse=u.upperBodyRig.getWorldQuaternion(new THREE.Quaternion()).invert();
    const fingers=new THREE.Vector3(0,-.19,.982).applyQuaternion(yaw).applyQuaternion(inverse);
    const palm=new THREE.Vector3(0,.982,.19).applyQuaternion(yaw).applyQuaternion(inverse);
    return u.knees.map(knee=>{
      const offset=new THREE.Vector3(0,.18,-.052).applyQuaternion(yaw);
      const point=knee.getWorldPosition(new THREE.Vector3()).add(offset);
      u.upperBodyRig.worldToLocal(point);
      return [...point,...fingers,...palm,.12];
    });
  }
  proneAnkleClearance(u,index,pitch){
    const toe=u.formalShoes[index].visible?.345:.265;
    return ANKLE_ABOVE_SOLE*Math.cos(pitch)+toe*Math.sin(pitch);
  }
  poseProneTransition(avatar,pointHeight,step,time){
    const u=avatar.userData,t=(time-step.start)/(step.end-step.start),entering=step.to==='prone';
    const pose=sampleProneTransition(entering,t);
    const forwardGround=pointHeight(0,.53,false),rearGround=pointHeight(0,-.36,false);
    const pitch=pose.pitch-Math.atan2(forwardGround-rearGround,.89)*smoothPose(pose.pitch/1.5);
    u.body.quaternion.setFromAxisAngle(new THREE.Vector3(1,0,0),pitch);
    const inverse=u.body.quaternion.clone().invert();
    const pelvis=new THREE.Vector3(0,STANDING_HIP_Y,0).applyQuaternion(u.body.quaternion);
    const ground=THREE.MathUtils.lerp(pointHeight(0,0),Math.max(rearGround,forwardGround-.11),smoothPose(pose.pitch/1.5));
    u.body.position.set(0,ground+STANDING_HIP_Y*pose.pelvis-pelvis.y,-pelvis.z);
    const groundHands=[],elbows=[];
    for(let i=0;i<2;i++){
      const sign=i===0?-1:1;
      const swing=entering?smoothPose((t-.52-i*.075)/.38):smoothPose((t-.23-i*.04)/.27);
      const extension=entering?swing:1-swing,z=-.65*extension,footPitch=.36*extension;
      const ankleY=pointHeight(sign*.155,z)+this.proneAnkleClearance(u,i,footPitch)+.028*Math.sin(Math.PI*swing);
      const ankle=new THREE.Vector3(sign*.155,ankleY,z).sub(u.body.position).applyQuaternion(inverse);
      const pole=new THREE.Vector3(sign*.12,0,1)
        .lerp(new THREE.Vector3(sign*.88,.30,.24),smoothPose(extension/.66)).applyQuaternion(inverse);
      const [hip,knee,shin]=solveTwoBone(u.legs[i].position,ankle,pole,THIGH_LENGTH,SHIN_LENGTH);
      const anklePitch=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),footPitch);
      u.legs[i].quaternion.copy(hip);u.knees[i].quaternion.copy(knee);
      u.ankles[i].quaternion.copy(shin.invert().multiply(inverse).multiply(anklePitch));
      const wrist=new THREE.Vector3(sign*.32,pose.wristY+pointHeight(sign*.32,pose.reach),pose.reach)
        .sub(u.body.position).applyQuaternion(inverse);
      const fingers=new THREE.Vector3(0,-.12,.993).applyQuaternion(inverse);
      const palm=new THREE.Vector3(0,.99,.12).applyQuaternion(inverse);
      groundHands.push([...wrist,...fingers,...palm,.10]);
      elbows.push([sign,-.45,-.25]);
    }
    const knees=pose.kneeHands>0?this.kneeSupportHands(avatar):null;
    const handWeight=Math.min(1,pose.floorHands+pose.kneeHands);
    const blend=handWeight>0?pose.kneeHands/(pose.floorHands+pose.kneeHands):0;
    const hands=knees?groundHands.map((hand,i)=>hand.map((value,j)=>THREE.MathUtils.lerp(value,knees[i][j],blend))):groundHands;
    applyAvatarAction(avatar,{weight:1,handWeight,hands,elbowPoles:elbows,head:[-.99*smoothPose(pose.pitch/1.5),0,0],face:{}},1,ACTION_LEG_RIG);
    u.actionPoseApplied=true;
  }
  posePosture(avatar,dx,dz,dt,now){
    const u=avatar.userData;
    if(!u.posture&&!u.chest)return;
    const time=this.postureTime(now);
    const {floor,prone}=samplePosture(u.posture,time);
    u.floorPose=floor;
    u.pronePose=prone;
    const pointHeight=(side,forward,footContact=true)=>{
      const heading=avatar.rotation.y,s=Math.sin(heading),c=Math.cos(heading);
      return this.groundHeight(avatar.position.x+c*side+s*forward,avatar.position.z-s*side+c*forward,footContact)-avatar.position.y;
    };
    const step=activePostureStep(u.posture,time);
    if(step&&(step.from==='prone'||step.to==='prone')){
      this.poseProneTransition(avatar,pointHeight,step,time);
      return;
    }
    u.floorKneeHands=null;
    if(floor>0){
      const rising=step?.from==='floor';
      const weightShift=rising?Math.sin(floor*Math.PI):0;
      const front=.64-.26*weightShift;
      const feet=[-.17,.17].map(x=>[x,pointHeight(x,front),front]);
      const chestActive=u.chest?.active||time-(u.chest?.stoppedAt??0)<CHEST_FADE;
      const oxygen=this.oxygen?.owned(u.id);
      const idle=!chestActive&&!oxygen?Math.sin(time/560)*.008:0;
      const pelvisHeight=u.skirtRig.visible?.142:.141;
      u.body.position.z+=.08*weightShift;
      const currentFloorCorrection=pointHeight(0,0)-u.body.position.y;
      applyAvatarAction(avatar,{weight:1,handWeight:0,drop:STANDING_HIP_Y-pelvisHeight-currentFloorCorrection,
        feet,leanX:.06+.46*weightShift,upperBodyBob:idle},floor,ACTION_LEG_RIG);
      u.floorKneeHands=this.kneeSupportHands(avatar);
      const handFade=u.chest?.active?1-smoothPose((time-u.chest.startedAt-85)/415):
        smoothPose((time-(u.chest?.stoppedAt??0))/CHEST_FADE);
      if(!oxygen)applyAvatarAction(avatar,{weight:0,handWeight:floor*handFade,hands:u.floorKneeHands},1,ACTION_LEG_RIG);
      if(u.skirtRig.visible)for(const part of u.skirtRig.children)part.morphTargetInfluences[0]=floor;
      u.actionPoseApplied=true;
    }
    if(prone>0){
      const distance=Math.hypot(dx,dz);
      const backward=Math.sin(avatar.rotation.y)*dx+Math.cos(avatar.rotation.y)*dz<0;
      u.crawlPhase=((u.crawlPhase||0)+1+(backward?-1:1)*distance/CRAWL_STRIDE)%1;
      const blend=THREE.MathUtils.damp(u.crawlPoseBlend||0,Math.min(1,distance/(CRAWL_SPEED*Math.max(.001,dt))),10,dt);
      u.crawlPoseBlend=blend;
      const wing=this.roomId===T1_CINEMA_ID&&Math.abs(avatar.position.x)>INDOOR_WALL_INNER_X&&Math.cos(avatar.rotation.y)<-.66;
      const lip=avatar.position.z-CINEMA_STAGE_FRONT_Z;
      const brace=wing?smoothPose((1.00-lip)/.38)*(1-smoothPose((.03-lip)/.55)):0;
      const shoulder=Math.max(pointHeight(0,.53,false),wing?CINEMA_STAGE_TOP*brace-avatar.position.y:-Infinity);
      const hip=pointHeight(0,wing?-.10:-.36,false);
      const pitch=Math.PI/2-Math.atan2(shoulder-hip,wing?.63:.86);
      const stepSupport=smoothPose(Math.abs(shoulder-hip)/.29);
      u.body.quaternion.setFromAxisAngle(new THREE.Vector3(1,0,0),pitch*prone);
      const pivot=new THREE.Vector3(0,STANDING_HIP_Y,0).applyQuaternion(u.body.quaternion);
      // Support the chest at the nosing, then transfer the support back to
      // the pelvis as it crosses. Rear-foot IK can still use the lower tread.
      const liftAtLip=wing?.05*brace*smoothPose((lip-.28)/.33):0;
      const underside=.255-(wing?.022*brace:0);
      const belly=underside+liftAtLip+Math.max(pointHeight(0,.08,false),hip,shoulder-Math.cos(pitch)*.48);
      u.body.position.y=THREE.MathUtils.lerp(u.body.position.y,STANDING_HIP_Y,prone)-pivot.y+(belly-STANDING_HIP_Y)*prone;
      u.body.position.z-=pivot.z;
      const toRig=(x,y,z)=>new THREE.Vector3(x,y,z).sub(u.body.position).applyQuaternion(u.body.quaternion.clone().invert());
      const arms=[],poles=[];
      for(let i=0;i<2;i++){
        const side=Math.sign(u.armJoints[i].shoulder.position.x);
        const phase=(u.crawlPhase+i*.5)%1;
        const reach=phase<.34?smoothPose(phase/.34):1-(phase-.34)/.66;
        const lift=phase<.34?.09*Math.sin(Math.PI*phase/.34)*blend*(1-.75*stepSupport):0;
        const z=(backward?.52:.59)+(reach-.43)*(backward?.31:.43)*blend*(1-.58*stepSupport)*(1-brace)+.12*stepSupport+.13*brace;
        const palm=toRig(side*.31,pointHeight(side*.31,z)+.100+lift,z);
        arms.push([palm.x,palm.y,palm.z,0,.96,.22,0,-.22,.96,.08]);
        poles.push([side,-.36,-.20]);
        const toe=-.63+.14*Math.sin(2*Math.PI*(phase+.26))*blend;
        const footPitch=.36;
        const ankle=toRig(side*.17,pointHeight(side*.17,toe)+this.proneAnkleClearance(u,i,footPitch)+
          .04*Math.max(0,Math.sin(2*Math.PI*phase))*blend,toe);
        const pole=new THREE.Vector3(side*.88,.17,.31).applyQuaternion(u.body.quaternion.clone().invert());
        const [thigh,knee,shin]=solveTwoBone(u.legs[i].position,ankle,pole,THIGH_LENGTH,SHIN_LENGTH);
        const foot=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),footPitch);
        u.legs[i].quaternion.slerp(thigh,prone);
        u.knees[i].quaternion.slerp(knee,prone);
        u.ankles[i].quaternion.slerp(shin.invert().multiply(u.body.quaternion.clone().invert()).multiply(foot),prone);
      }
      applyAvatarAction(avatar,{weight:prone,handWeight:prone,hands:arms,elbowPoles:poles,
        head:[-.99,0,0],face:{}},1,ACTION_LEG_RIG);
      u.actionPoseApplied=true;
    }else{
      u.crawlPoseBlend=0;
    }
    const chest=u.chest;
    if(!chest||prone>.001)return;
    const age=Math.max(0,(chest.active?time:chest.stoppedAt)-chest.startedAt);
    const fade=chest.active?1:1-smoothPose((time-chest.stoppedAt)/CHEST_FADE);
    if(fade<=0)return;
    const first=smoothPose((age-110)/240),second=smoothPose((age-285)/265);
    const upper=smoothPose(age/260);
    const inhale=(age%880)/880;
    const breath=(inhale<.38?smoothPose(inhale/.38):1-smoothPose((inhale-.38)/.62))*second;
    u.torsoAnchor.scale.z=1+.115*breath*fade;
    const height=u.armJoints[0].restY;
    applyAvatarAction(avatar,{weight:upper,handWeight:1,handWeights:[second,first],
      hands:[[-.169,height-.228,.298+.024*breath,.93,.36,.02,0,0,-1,.18],
        [.169,height-.109,.285+.024*breath,-.96,.26,.04,0,0,-1,.16]],
      shoulderIn:[.033,.033],shoulderLift:.021,leanX:.20,seatedUpperBody:1,
      shoulderBounce:[.022*breath,.022*breath],upperBodyBob:.019*breath,head:[.18,0,0],
      face:{squint:.20,furrow:.80,jaw:.06+.11*breath}},fade,ACTION_LEG_RIG,{seated:u.seated});
    u.actionPoseApplied=true;
  }
  setLocalBench(spot) {
    const position = plazaBenchPosition(spot);
    const next = position ? spot : null;
    if (!this.local || this.localBench === next) return;
    this.localBench = next;
    this.setAvatarSeated(this.local, !!position, position ? PLAZA_BENCH_SEAT_Y : undefined);
    if (position) {
      this.seatPath = null;
      this.placeLocalAtSeat(position);
    }
  }
  nearestBench(maxDistance=2.8){if(!this.local)return null;let found=null,best=maxDistance;for(const b of this.benches){const d=Math.hypot(this.local.position.x-b.x,this.local.position.z-b.z);const owner=this.benchOwners?.[b.id];if(d<best&&(!owner||owner===this.local.userData.id)){best=d;found=b.id;}}return found;}
  nearTicket(maxDistance=5){
    return !!this.local&&!!this.ticket&&
      Math.hypot(this.local.position.x-this.ticket.position.x,this.local.position.z-this.ticket.position.z)<maxDistance;
  }
  nearestSeat(maxDistance = 2.2) {
    if (!this.local) return null;
    let closest = null, best = maxDistance;
    for (const seat of this.seats) {
      const ids = seat.userData.unitId ? rowJSeatIds(seat.userData.unitId) : [seat.userData.seatId];
      for (const id of ids) {
        const owner = this.seatOwners?.[id];
        if (owner && owner !== this.local.userData.id) continue;
        const distance = seatInteractionDistance(this.local.position,id,this.roomId);
        if (distance < best) {
          best = distance;
          closest = id;
        }
      }
    }
    return closest;
  }
  getLocalPosition(){
    if(!this.local)return null;
    const {position,userData}=this.local;
    const yaw=userData.rotation||0;
    const looking=this.cameraMode==='first'&&!this.localSeat&&!this.localBench&&!userData.wheelchairId&&!this.blocksStandingMovement();
    const view=this.firstPersonHeading??this.local.rotation.y+(this.cameraYaw??0);
    return {x:position.x,y:position.y,z:position.z,rotation:yaw,
      headYaw:looking?THREE.MathUtils.clamp(shortestAngleDelta(yaw,view),-.85,.85):0,
      headPitch:looking?THREE.MathUtils.clamp(this.cameraPitch??0,-.48,.60):0};
  }
  zoom(direction,{touch=false}={}){
    if(!direction||touch&&this.spotlightPick)return;
    const gathering=this.mode==='gathering',min=gathering?1.5:MIN_ORBIT_DISTANCE;
    if(this.cameraMode==='first'){
      if(touch&&direction<0&&this.local)this.setTouchZoomView(false,min);
      return;
    }
    if(this.cameraMode==='wide'){
      const fov=THREE.MathUtils.clamp((this.touchWideFovTarget??this.wideFov)-direction*1.5,28,110);
      if(touch){this.touchWideFovTarget=fov;return;}
      this.touchWideFovTarget=null;this.wideFov=fov;
      this.applyWideCameraFov();return;
    }
    const max=this.mode==='plaza'?PLAZA_MAX_CAMERA_DISTANCE:gathering?GATHERING_MAX_CAMERA_DISTANCE:17;
    const distance=this.cameraDistanceTarget||this.cameraDistance;
    if(touch&&direction>0&&this.local&&this.cameraOrbitEnabled&&distance<=min&&this.cameraDistance<=min+.15){
      this.setTouchZoomView(true,.16);return;
    }
    this.cameraDistanceTarget=THREE.MathUtils.clamp(distance-direction*.8,min,max);
  }
  setTouchZoomView(first,distance){
    const rotation=this.local.rotation.y;
    const yaw=first?this.movementHeadingForKey('KeyW'):
      this.firstPersonHeading??rotation+(this.cameraYaw??this.pointer.yaw);
    const relative=shortestAngleDelta(rotation,yaw);
    this.cameraMode=this.cameraPresetName=first?'first':'third';
    this.cameraOrbitEnabled=true;
    this.cameraPresetTarget=null;this.cameraTargetBias.set(0,0,0);
    this.seatLookPending=false;this.seatLookYaw=first?relative:0;
    this.firstPersonHeading=first?yaw:undefined;
    this.cameraYaw=this.pointer.yaw=first?relative:Math.PI-yaw;
    this.firstPersonOrbitYaw=this.pointer.yaw;
    this.cameraPitch=this.pointer.pitch=-(this.cameraPitch??this.pointer.pitch);
    this.cameraDistanceTarget=distance;
    this.cameraDistanceLimit=first?distance:this.mode==='plaza'?PLAZA_MAX_CAMERA_DISTANCE:
      this.mode==='gathering'?GATHERING_MAX_CAMERA_DISTANCE:17;
    this.setLocalFirstPersonHidden(first);
    this.onTouchCameraChanged?.();
  }
  setLocalFirstPersonHidden(hidden) {
    if (this.local) this.local.userData.viewDetails.visible = !hidden;
  }
  ensureLocalAvatarVisible(){const avatar=this.local;if(!avatar)return false;if(avatar.parent!==this.scene)this.scene.add(avatar);avatar.visible=true;if(this.cameraMode==='first')this.setLocalFirstPersonHidden(true);else this.setLocalFirstPersonHidden(false);avatar.updateMatrixWorld(true);this.scene.updateMatrixWorld(true);return true;}
  resetCamera(){this.cameraPreset('third');}
  toggleCameraMode(){this.cameraPreset(this.cameraMode==='first'?'third':'first');return this.cameraMode==='first';}
  frameCinemaSeats(){
    const outdoor=this.roomId==='outdoor';
    const screenZ=outdoor?OUTDOOR_SCREEN_Z:CINEMA_SCREEN_Z;
    const aspect=this.camera.aspect;
    const cameraPosition=new THREE.Vector3(0,
      Math.min(outdoor?16:14.8,7.7+Math.max(0,1.35-aspect)*9),screenZ+.52);
    const bounds=new THREE.Box3(), samples=[];
    for(const seat of this.seats){
      if(seat.userData.row<0)continue;
      bounds.setFromObject(seat);
      if(bounds.isEmpty())continue;
      for(const x of [bounds.min.x,bounds.max.x])
        for(const y of [bounds.min.y,bounds.max.y])
          for(const z of [bounds.min.z,bounds.max.z])samples.push(new THREE.Vector3(x,y,z).sub(cameraPosition));
    }
    if(!samples.length)return;
    const elevations=samples.map(point=>Math.atan2(point.y,point.z));
    const pitch=(Math.min(...elevations)+Math.max(...elevations))/2;
    const sin=Math.sin(pitch),cos=Math.cos(pitch);
    let plane=0;
    for(const point of samples){
      const depth=point.y*sin+point.z*cos, vertical=point.y*cos-point.z*sin;
      plane=Math.max(plane,Math.abs(point.x)/(aspect*depth),Math.abs(vertical)/depth);
    }
    const target=new THREE.Vector3(0,cameraPosition.y+Math.tan(pitch)*20,cameraPosition.z+20);
    this.configurePresetView(cameraPosition,target,{fov:THREE.MathUtils.radToDeg(2*Math.atan(plane*1.075))});
    this.cameraDistance=this.cameraDistanceTarget;
    this.cameraYaw=this.pointer.yaw;
    this.cameraPitch=this.pointer.pitch;
    this.camera.position.copy(cameraPosition);
    this.camera.lookAt(target);
  }
  restoreIcuFocus(){
    const focus=this.icu?.focus;
    if(!focus)return;
    const look=this.camera.position.clone().addScaledVector(this.camera.getWorldDirection(new THREE.Vector3()),3);
    this.icu.focus=null;
    this.icu.returnLook={look,end:performance.now()+430};
    this.cameraPreset(focus.previous.name);
    const {yaw,pitch,distance}=focus.previous;
    this.pointer.yaw=yaw;this.pointer.pitch=pitch;
    this.cameraDistanceTarget=distance;this.cameraDistanceLimit=distance;
  }

  blendIcuLook(target,now,dt){
    const restoring=this.icu?.returnLook;
    if(!restoring)return target;
    if(now>=restoring.end){this.icu.returnLook=null;return target;}
    return restoring.look.lerp(target,Math.min(1,dt*12));
  }

  focusIcuTv(){
    if(this.icu.focus){this.restoreIcuFocus();return;}
    const tv=this.icu.findFocusTv();
    if(!tv)return;
    const target=tv.position.clone();
    const view=target.clone().add(new THREE.Vector3(0,-.43,2.82*Math.cos(tv.rotation.y)));
    const previous={name:this.cameraPresetName,yaw:this.pointer.yaw,pitch:this.pointer.pitch,
      distance:this.cameraDistanceTarget};
    const look=this.camera.position.clone().addScaledVector(this.camera.getWorldDirection(new THREE.Vector3()),3);
    this.icu.returnLook=null;this.icu.focus={tv,look,previous};
    this.setLocalFirstPersonHidden(false);
    this.cameraOrbitEnabled=false;this.cameraPresetName='screen';this.pointer.down=false;
    this.configurePresetView(view,target,{fov:60});
  }

  cameraPreset(name){
    if(this.roomId===T1_CINEMA_ID&&isMeditationCinemaPreset(name)&&meditationAudioInside(this.local?.position,true))return;
    this.cancelTouchCamera();this.plazaTouchLook=null;this.touchWideFovTarget=null;
    const position=this.local?.position,inside=this.icu&&position&&inIcu(position.x,position.z);
    if(inside&&name==='screen'){this.focusIcuTv();return;}
    if(this.icu?.focus)this.icu.focus=null;
    if(inside&&!['first','third','front'].includes(name))name='third';
    const outdoor=this.roomId==='outdoor',screenZ=outdoor?OUTDOOR_SCREEN_Z:CINEMA_SCREEN_Z,screenY=this.cinemaScreen?.position.y??(outdoor?6.3375:7.2875),rotation=this.local?.rotation.y||0;
    this.occlusionUpdateAt = -Infinity;
    this.pointer.down=false;this.cameraPresetTarget=null;this.cameraTargetBias.set(0,0,0);this.camera.fov=60;this.cameraOrbitEnabled=['third','front','first'].includes(name);this.cameraMode=name;this.cameraPresetName=name;
    if(name==='first'){
      if(this.mode==='gathering'&&this.cameraDistanceTarget>.2)this.gatheringOrbitDistance=this.cameraDistanceTarget;
      this.snapGatheringEye=this.mode==='gathering';
      this.setLocalFirstPersonHidden(true);this.seatLookYaw=0;this.seatLookPending=!!this.localSeat&&!this.seatModel(this.localSeat)?.userData.barStool;this.pointer.yaw=0;this.pointer.pitch=inside&&this.icu.patient(this.local.userData.id) ? .48 : this.mode==='cinema' ? .08 : 0;this.cameraDistanceTarget=.16;this.camera.fov=76;
    }else{
      this.setLocalFirstPersonHidden(false);
      this.seatLookPending=false;this.seatLookYaw=0;
      if(name==='third'){
        this.pointer.yaw=Math.PI-rotation;this.pointer.pitch=.2;
        this.cameraDistanceTarget=this.mode==='gathering'?(this.gatheringOrbitDistance??5.8):THIRD_PERSON_DISTANCE;
      }
      else if(name==='front'){this.pointer.yaw=-rotation;this.pointer.pitch=.13;this.cameraDistanceTarget=5.5;}
      else if(name==='screen'){
        const width=this.cinemaScreen?.geometry?.parameters?.width??20,height=this.cinemaScreen?.geometry?.parameters?.height??11.25,verticalFov=this.camera.fov*Math.PI/180,horizontalFov=2*Math.atan(Math.tan(verticalFov/2)*this.camera.aspect);
        this.cameraPresetTarget=new THREE.Vector3(0,screenY,screenZ+.8);this.pointer.yaw=0;this.pointer.pitch=.08;this.cameraDistanceTarget=Math.max(8,width/(2*Math.tan(horizontalFov/2)),height/(2*Math.tan(verticalFov/2)))*1.32;this.cameraMode='preset';
      }else if(name==='seats'){
        this.frameCinemaSeats();
      }else if(name==='rear'){
        const rearBoundary=outdoor?OUTDOOR_DECK_END:INDOOR_REAR_WALL_Z,cameraZ=rearBoundary-.55,cameraPosition=new THREE.Vector3(0,4.5,cameraZ),screenTarget=new THREE.Vector3(0,screenY,screenZ);this.configurePresetView(cameraPosition,screenTarget,{fov:115});
      }else if(name==='wide'){
        const rearBoundary=outdoor?OUTDOOR_DECK_END:INDOOR_REAR_WALL_Z,cameraPosition=new THREE.Vector3(outdoor?10:12,14.9,rearBoundary-.55),overviewTarget=new THREE.Vector3(0,0,outdoor?10:0);this.configurePresetView(cameraPosition,overviewTarget,{fov:90,wide:true});
      }else{this.cameraMode='third';this.pointer.yaw=Math.PI-rotation;this.pointer.pitch=.2;this.cameraDistanceTarget=THIRD_PERSON_DISTANCE;}
      this.camera.updateProjectionMatrix();
    }
    this.cameraDistanceLimit=this.mode==='plaza'&&this.cameraMode==='third'?PLAZA_MAX_CAMERA_DISTANCE:this.cameraDistanceTarget;if(this.cameraMode!=='wide')this.camera.updateProjectionMatrix();
  }
  seatModel(id) {
    if (!id) return null;
    const unit = rowJUnitId(id);
    return this.seats.find(seat => seat.userData.seatId === id ||
      (unit && seat.userData.unitId === unit));
  }

  setAvatarEventGear(avatar,gear={}){
    if(!avatar)return;
    const u=avatar.userData;
    if(gear.t1_glasses&&!u.eventGlasses){
      u.eventGlasses=makeEventGlasses();
      u.eventGlasses.position.set(0,.18,.251);
      u.head.parent.add(u.eventGlasses);
    }else if(!gear.t1_glasses&&u.eventGlasses){
      disposeEventModel(u.eventGlasses);u.eventGlasses=null;
    }
    if(gear.t1_flag&&!u.eventFlag){
      u.eventFlag=makeEventFlag();
      u.eventFlag.position.set(0,-.081,.056);
      u.armJoints[1].wrist.add(u.eventFlag);
    }else if(!gear.t1_flag&&u.eventFlag){
      disposeEventModel(u.eventFlag);u.eventFlag=null;
      if(u.action?.kind==='flagWave')u.action=null;
    }
    u.eventGear=gear;
  }

  removeEventChair(id){
    const entry=this.eventChairs.get(id);
    if(!entry)return;
    this.eventChairs.delete(id);
    this.cameraObstacles=this.cameraObstacles.filter(object=>object!==entry.model);
    disposeEventModel(entry.model);
    if(entry.portal)disposeEventModel(entry.portal);
  }

  resetEventObjects(){
    for(const id of this.eventChairs.keys())this.removeEventChair(id);
    this.setAvatarEventGear(this.local);
    for(const avatar of this.remote.values())this.setAvatarEventGear(avatar);
  }

  syncEventChairs(state){
    if(state?.roomId!==this.roomId)return;
    this.eventClock={serverTime:state.serverTime,received:performance.now()};
    const active=new Set();
    for(const chair of state.chairs){
      active.add(chair.id);
      let entry=this.eventChairs.get(chair.id);
      if(!entry){
        const model=makeEventWheelchair();
        model.userData.kind='event-chair';
        model.userData.wheelchairId=chair.id;
        model.position.set(chair.x,chair.y,chair.z);
        model.rotation.y=chair.rotation;
        model.visible=!chair.portal;
        this.scene.add(model);
        entry={model,portal:null,left:chair.left,right:chair.right,speed:0,turn:0};
        this.eventChairs.set(chair.id,entry);
      }
      if(entry.portal&&(!chair.portal||chair.portal.startedAt!==entry.state.portal.startedAt)){
        disposeEventModel(entry.portal);entry.portal=null;
        clipWheelchair(entry.model,null);
        entry.model.position.set(chair.x,chair.y,chair.z);
        entry.left=chair.left;entry.right=chair.right;
      }
      entry.state=chair;
      if(chair.portal&&!entry.portal){
        this.cameraObstacles=this.cameraObstacles.filter(object=>object!==entry.model);
        entry.portal=makeEventPortal(chair.portal);
        entry.portal.visible=false;
        this.scene.add(entry.portal);
        clipWheelchair(entry.model,chair.portal,chair.portal.rotation);
      }
      if(!chair.portal){
        if(!this.cameraObstacles.includes(entry.model))this.cameraObstacles.push(entry.model);
      }
    }
    for(const id of this.eventChairs.keys())if(!active.has(id))this.removeEventChair(id);
  }

  setAvatarWheelchair(avatar,id){
    if(!avatar)return;
    const u=avatar.userData,next=id||null;
    if((u.wheelchairId||null)===next)return;
    u.wheelchairId=next;
    if(avatar===this.local){
      this.resetControls();
      this.seatLookPending=false;
    }
    this.setAvatarSeated(avatar,!!next,next?CHAIR_SEAT_TOP:undefined);
  }

  updateEventChairs(time,dt){
    const clock=this.eventClock;
    if(!clock)return;
    const serverTime=clock.serverTime+time-clock.received;
    for(const {model,portal,state} of this.eventChairs.values()){
      if(!portal||!state.portal)continue;
      const phase=state.portal;
      const age=Math.max(0,serverTime-phase.startedAt),frame=updateEventPortal(portal,age,phase);
      model.visible=phase.phase!=='return'||frame.closing===0;
      if(phase.type==='horizontal'){
        model.position.set(state.x,state.y+frame.offset,state.z);
        model.rotation.y=state.rotation;
      }else{
        model.position.set(phase.x+Math.sin(phase.rotation)*frame.offset,state.y,
          phase.z+Math.cos(phase.rotation)*frame.offset);
        model.rotation.y=state.rotation+shortestAngleDelta(state.rotation,phase.rotation)*smooth(age/PORTAL_OPEN_MS);
      }
      rollWheelchair(model,state.left+frame.roll,state.right+frame.roll,Math.abs(frame.speed),0,time,dt);
    }
    for(const entry of this.eventChairs.values()){
      if(entry.portal)continue;
      const {model,state}=entry,damp=(value,target)=>THREE.MathUtils.damp(value,target,17,dt);
      model.visible=true;
      model.position.set(damp(model.position.x,state.x),state.y,damp(model.position.z,state.z));
      model.rotation.y+=shortestAngleDelta(model.rotation.y,state.rotation)*Math.min(1,17*dt);
      for(const key of ['left','right','speed','turn'])entry[key]=damp(entry[key],state[key]);
      // The server owns the frame; both the rider and its cameras follow this same root.
      const rider=state.occupant===this.local?.userData.id?this.local:this.remote.get(state.occupant);
      if(rider?.userData.wheelchairId===state.id){
        rider.position.copy(model.position);
        rider.userData.target.copy(model.position);
        rider.rotation.y=rider.userData.rotation=model.rotation.y;
      }
      rollWheelchair(model,entry.left,entry.right,entry.speed,entry.turn,time,dt);
    }
  }

  nearestEventChair(){
    if(!this.local||this.local.userData.seated||this.seatPath||this.seatAction)return null;
    for(const {model,state} of this.eventChairs.values()){
      if(state.ownerId!==this.local.userData.id||state.occupant||state.portal)continue;
      if(model.position.distanceTo(this.local.position)<2.05)return state.id;
    }
    return null;
  }

  poseEventEquipment(avatar,dt,time){
    const u=avatar.userData,chair=this.eventChairs.get(u.wheelchairId);
    if(u.eventFlag)u.eventFlag.visible=!chair;
    const action=u.action;
    if(chair){
      if(action||u.sitProgress<.75)return;
      const motion=(distance,speed,side)=>{
        const cycle=distance/.37,weight=THREE.MathUtils.smoothstep(Math.abs(speed),.05,.75);
        return [side*.49, .915+.032*weight*Math.cos(cycle),-.11+.09*weight*Math.sin(cycle),
          0,-1,.16, 0,0,1, .35+.40*weight];
      };
      applyAvatarAction(avatar,{weight:1,hands:[
        motion(chair.left,chair.speed-chair.turn*.46,-1),motion(chair.right,chair.speed+chair.turn*.46,1)],
        shoulderBounce:[-.047,-.047],leanX:.17,seatedUpperBody:.8},1,ACTION_LEG_RIG,{seated:true});
      u.actionPoseApplied=true;
      return;
    }
    if(!u.eventFlag)return;
    const waving=action?.kind==='flagWave';
    const elapsed=waving?Math.max(0,(action.interruptedAt??time)-action.start):0;
    const fade=waving&&action.interruptedAt!==undefined?Math.max(0,1-(time-action.interruptedAt)/170):1;
    const {lift,sweep,prepare}=flagWaveFrame(elapsed);
    if(waving&&(elapsed>=ACTION_DURATIONS.flagWave||fade===0))u.action=null;
    const raise=lift*fade,arc=sweep*fade;
    const rest=u.armJoints[1].restY;
    const grip=[.463+raise*.13+arc*.075,rest-.27+raise*.36,.14+prepare*.055+raise*.085,
      0,-1,.03,0,0,1,.91];
    const blend=waving||!action?1:.88;
    applyAvatarAction(avatar,{weight:waving?fade:0,handWeight:blend,hands:[null,grip],
      shoulderLift:[0,.025*raise],sway:arc*.038,drop:raise*(.016+Math.abs(arc)*.023),
      leanZ:-arc*.105,twist:arc*.12,leanX:.045*raise},1,ACTION_LEG_RIG,{seated:u.seated});
    u.actionPoseApplied=true;
    orientFlagInHand(u.eventFlag,avatar,raise,arc);
    const last=u.eventFlag.userData.lastSweep??arc;
    u.eventFlag.userData.lastSweep=arc;
    moveFlag(u.eventFlag,time,dt,u.gaitSpeed,(arc-last)/Math.max(.016,dt));
  }

  setAvatarSeated(avatar, seated, seatTop) {
    if (!avatar) return;
    const state = avatar.userData;
    const enteringSeat=seated&&!state.seated;
    state.seated = seated;
    state.sitTarget = seated ? 1 : 0;
    if(enteringSeat){
      this.interruptAvatarAction(avatar);
      if(state.action?.kind==='jumpControl')state.action=null;
    }
    if (Number.isFinite(seatTop)) state.sitHipShift = seatTop + SEATED_HIP_ABOVE_CUSHION - STANDING_HIP_Y;
  }
  setSeatOccupancy(seats, benches, footrests={}){
    this.seatOwners=seats||{};this.benchOwners=benches||{};
    for(const [id,track] of Object.entries(footrests)){
      const previous=this.footrestTracks[id];
      if(this.seatFootrests.has(id)&&(!previous||previous.at!==track.at||previous.extended!==track.extended))this.movingFootrests.add(id);
    }
    this.footrestTracks=footrests;
  }
  updateSeatFootrests(now){
    if(!this.movingFootrests.size)return;
    const time=this.postureTime(now);
    for(const id of this.movingFootrests){
      const track=this.footrestTracks[id];
      this.seatFootrests.get(id).position.z=FOOTREST_TRAVEL*(1-footrestAmount(track,time));
      if(time>=track.at+FOOTREST_DURATION)this.movingFootrests.delete(id);
    }
  }
  syncCinemaEffects(state){this.cinemaEffects?.sync(state);}
  chooseSpotlightTarget(callback){
    this.spotlightPick=callback;
    this.renderer.domElement.classList.toggle('spotlight-targeting',!!callback);
  }
  setMode(mode,roomId,spawn){this.localBench=null;this.resetControls();this.plazaTouchLook=null;this.cameraPresetName='third';if(mode==='plaza')this.makePlaza();else if(mode==='gathering')this.makeGatheringRoom(spawn);else this.makeCinema(roomId);this.applySceneGraphicsQuality();}
  scenePointerRay(e){
    const rect=this.renderer.domElement.getBoundingClientRect();
    const cursor=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
    const ray=new THREE.Raycaster();ray.setFromCamera(cursor,this.camera);return ray;
  }
  tapScene(e){
    const ray=this.scenePointerRay(e);
    if(this.spotlightPick){this.pick(e,ray);return;}
    const hit=ray.intersectObjects(this.scene.children,true).find(({object,face})=>{
      const material=Array.isArray(object.material)?object.material[face?.materialIndex]:object.material;
      if(!face||!material||!material.visible||!material.colorWrite||material.blending===THREE.AdditiveBlending||material.opacity<.18)return false;
      for(let ancestor=object;ancestor;ancestor=ancestor.parent)if(!ancestor.visible)return false;
      return true;
    });
    if(!hit)return;
    if(this.pick(e,ray,[hit])){this.cancelTapNavigation();return;}
    if(!hit.object.userData.walkSurface||hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y<.40)return;
    this.walkToPosition(hit.point,null,{tap:true});
  }
  pick(e,ray=this.scenePointerRay(e),hits){if(this.spotlightPick){this.spotlightPick(this.cinemaEffects?.pick(ray.ray));return true;}for(const hit of hits??ray.intersectObjects(this.scene.children,true)){let o=hit.object;while(o&&!o.userData.kind&&!o.userData.icuBoard&&!o.userData.icuSupply)o=o.parent;
    if(o?.userData.icuSupply&&this.local&&inIcu(this.local.position.x,this.local.position.z)){
      this.onIcuSupply?.(o.userData.icuSupply);return true;
    }
    if(o?.userData.kind==='rules-book'){
      o.userData.open=true;this.onRules?.();return true;
    }if(o?.userData.icuBoard){this.onIcuBoard?.(o.userData.icuBoard);return true;}if(o?.userData.kind==='oxygen-cylinder'){this.onOxygen?.(o.userData.oxygenId);return true;}if(o?.userData.kind==='event-chair'){this.onEventChair?.(o.userData.wheelchairId);return true;}if(o?.userData.kind==='seat'){this.onSeat?.(o.userData.seatId);return true;}if(o?.userData.kind==='double-seat-group'){const localPoint=o.worldToLocal(hit.point.clone()),side=localPoint.x<0?'L':'R';this.onSeat?.(`${o.userData.unitId}${side}`);return true;}if(this.ticket&&this.mode==='plaza'&&o===this.ticket){this.onTicket?.();return true;}}return false;}
  resize(){this.camera.aspect=innerWidth/innerHeight;if(this.cameraMode==='wide')this.applyWideCameraFov();else if(this.cameraPresetName==='seats'&&this.mode==='cinema')this.frameCinemaSeats();else this.camera.updateProjectionMatrix();this.renderer.setSize(innerWidth,innerHeight);this.cssRenderer.setSize(innerWidth,innerHeight);this.preview?.onResize();}
  walkToSeat(id,onArrive){
    const goal=seatApproachPosition(id,this.roomId);
    return this.walkToPosition(goal,onArrive,{seatId:id});
  }
  walkToPosition(goal,onArrive,details={}){
    if(!goal||!this.local||this.localSeat||this.localBench)return false;
    const t1=this.roomId===T1_CINEMA_ID,half=t1?ICU_BOUNDS.maxX-.31:14.8;
    const bounds=this.mode==='plaza'?{step:.52,minX:-PLAZA_INTERACTIVE_HALF+.31,maxX:PLAZA_INTERACTIVE_HALF-.31,
      minZ:PLAZA_REAR_WALK_LIMIT,maxZ:PLAZA_FRONT_BOUNDARY-.31}:
      this.mode==='gathering'?GATHERING_BOUNDS:this.roomId==='outdoor'
      ?{maxX:OUTDOOR_FLOOR_HALF_WIDTH,minX:OUTDOOR_WORLD_MIN_X,minZ:OUTDOOR_DECK_START,maxZ:OUTDOOR_DECK_END}
      :{maxX:half,minX:t1?MEDITATION_ROOM.minX+.31:-half,minZ:t1?MEDITATION_ROOM.minZ+.31:-20,maxZ:INDOOR_REAR_WALL_Z-.31};
    const u=this.local.userData,tap=details.tap;
    if(tap&&(this.blocksStandingMovement()||this.seatAction||u.wheelchairId||u.seated||!oxygenCanMove(this.oxygen?.owned(u.id))||
      u.action?.kind==='jumpControl'||isT1Action(u.action?.kind)))return false;
    const blocked=(x,z)=>this.isBlocked(x,z,.31)||Boolean(tap&&t1&&!inMeditation(x,z)&&!inIcu(x,z)&&
      (x < -indoorWallHalfWidth(this.roomId)-.5||x > indoorWallHalfWidth(this.roomId)+.5||z < -22));
    const start=this.local.position;
    const points=tap?planTapRoute(start,goal,blocked,bounds,t1?(a,b)=>t1StageRouteBlocked(a.x,a.z,b.x,b.z):null):
      findWalkPath(start,goal,blocked,bounds);
    if(!points)return false;
    let length=0,previous=start;
    if(tap)for(const point of points){length+=Math.hypot(point.x-previous.x,point.z-previous.z);previous=point;}
    this.interruptAvatarAction(this.local);
    this.turnAround=null;this.sTurnRequested=false;this.seatPath={...details,points,onArrive,
      run:length>=TAP_RUN_DISTANCE,stalled:0,
      confirmed:tap?{x:start.x,y:start.y,z:start.z,rotation:u.rotation??this.local.rotation.y}:null};
    return true;
  }
  stepWalkPath(dt){
    const path=this.seatPath,position=this.local.position;
    while(path.points.length){
      const point=path.points[0],dx=point.x-position.x,dz=point.z-position.z,distance=Math.hypot(dx,dz);
      const final=path.points.length===1;
      if(distance<(final?path.arrivalRadius??.13:.13)){path.points.shift();continue;}
      const speed=path.tap?(path.run&&this.canTouchSprint()?RUN_SPEED:WALK_SPEED):4.3;
      const step=Math.min(distance,(final?Math.min(speed,Math.sqrt(20*distance)):speed)*dt);
      this.moveWithCollision(dx/distance*step,dz/distance*step,dt);
      this.local.userData.rotation=Math.atan2(dx,dz);
      if(path.tap){
        const progress=distance-Math.hypot(point.x-position.x,point.z-position.z);
        path.stalled=progress>Math.min(.015,step*.25)?0:path.stalled+dt;
        if(path.stalled>.50)this.cancelTapNavigation();
      }
      return;
    }
    this.seatPath=null;path.onArrive?.();
  }
  placeLocalAtSeat(position) {
    // Keep the network root authoritative. Ease the visible rig (and eyes)
    // from its previous world position while the player settles or gets up.
    const avatar = this.local;
    const u = avatar.userData;
    const previousBody = u.body.getWorldPosition(new THREE.Vector3());
    const previousRoot = avatar.position.clone();
    if(u.oxygenPoseShift)previousRoot.add(u.oxygenPoseShift);
    if(u.seatOffset)previousRoot.add(u.seatOffset);
    avatar.position.set(position.x, position.y, position.z);
    u.rotation = position.rotation;
    u.seatOffset = previousRoot.sub(avatar.position);
    u.body.position.copy(avatar.worldToLocal(previousBody));
  }

  setLocalSeat(id) {
    id = id || null;
    if (!this.local || id === this.localSeat) return;
    this.localSeat = id;
    this.seatPath = null;
    const seat = this.seatModel(id);
    this.setAvatarSeated(this.local, !!seat, seat?.userData.seatTop);
    this.seatLookPending = this.cameraMode === 'first' && Boolean(seat) && !seat.userData.barStool;
    if (!seat && this.cameraMode === 'first') {
      this.seatLookYaw = 0;
      this.pointer.yaw = 0;
      this.pointer.pitch = .08;
    }
    if (seat) this.placeLocalAtSeat(seatSittingPosition(id, this.roomId));
  }

  aimAtScreenAfterSitting(eye, dt) {
    if (this.seatLookPending && this.localSeat && this.cinemaScreen &&
        this.local.userData.sitProgress >= .94) {
      const direction = this.cinemaScreen.position.clone().sub(eye);
      const heading = Math.atan2(direction.x, direction.z);
      this.seatLookYaw = this.pointer.yaw + shortestAngleDelta(
        this.local.rotation.y + this.pointer.yaw, heading);
      this.pointer.yaw = this.seatLookYaw;
      this.pointer.pitch = Math.atan2(direction.y, Math.hypot(direction.x,direction.z));
      this.seatLookPending = false;
    }
    if(this.cameraMode==='first'&&this.firstPersonHeading!==undefined){
      this.firstPersonHeading+=shortestAngleDelta(this.firstPersonOrbitYaw??this.cameraYaw,this.pointer.yaw);
    }else if(this.cameraMode!=='first')this.firstPersonHeading=undefined;
    this.firstPersonOrbitYaw=this.pointer.yaw;
    this.cameraYaw = THREE.MathUtils.damp(this.cameraYaw, this.pointer.yaw, 9, dt);
    this.cameraPitch = THREE.MathUtils.damp(this.cameraPitch, this.pointer.pitch, 9, dt);
  }

  poseAvatar(avatar, dx, dz, dt, now=performance.now()) {
    const u = avatar.userData;
    const meditation=u.meditationFrame;
    const settled=meditation?.phase==='active'||meditation?.phase==='idle';
    if(settled&&!u.local&&u.meditationLastPhase===meditation.phase&&
      avatar.position.distanceToSquared(this.camera.position)>196&&now-(u.meditationLastPose??0)<125)return;
    if(meditation){u.meditationLastPose=now;u.meditationLastPhase=meditation.phase;}
    u.body.quaternion.identity();
    u.oxygenPoseShift=null;
    if(u.oxygenHeadTilt){u.head.parent.rotation.x=0;u.oxygenHeadTilt=false;}
    if(u.actionPoseApplied){
      resetArmJoints(u);
      u.torsoAnchor.scale.z=1;
      if(u.meditationScaled){u.torsoAnchor.scale.x=1;u.meditationScaled=false;}
      u.actionPoseApplied=false;
    }
    const distance = u.seated ? 0 : Math.hypot(dx, dz);
    const speed = distance / Math.max(.001, dt);
    u.gaitSpeed = THREE.MathUtils.damp(u.gaitSpeed || 0, speed, 12, dt);
    const blend = THREE.MathUtils.smoothstep(u.gaitSpeed, .02, 1.5);
    const stride = .80 + Math.min(7, u.gaitSpeed) * .088;
    u.walkPhase = (u.walkPhase + distance / stride) % 1;
    u.sitProgress = THREE.MathUtils.damp(u.sitProgress, u.sitTarget || 0, 10, dt);
    const sit = u.sitProgress;
    const stance = Math.min(.5, .53 / stride);
    const reach = stride * stance * .5 * blend;
    const onSteps = this.mode !== 'plaza' && !u.seated;
    const centerFloor = onSteps ? this.groundHeight(avatar.position.x, avatar.position.z) : 0;
    const facingZ = Math.cos(avatar.rotation.y);
    const sidewaysZ = -Math.sin(avatar.rotation.y);
    if(distance>.001){
      const direction=((dx*-sidewaysZ+dz*facingZ)/distance);
      const lateral=(dx*facingZ+dz*sidewaysZ)/distance;
      u.gaitForward=THREE.MathUtils.damp(u.gaitForward??1,direction,15,dt);
      u.gaitSide=THREE.MathUtils.damp(u.gaitSide??0,lateral,15,dt);
    }
    const stepForward=u.gaitForward??1,stepSide=(u.gaitSide??0)*.65;
    const treadAt = (offset, side = 0) => onSteps
      ? this.groundHeight(avatar.position.x - sidewaysZ * offset + facingZ * side,
        avatar.position.z + facingZ * offset + sidewaysZ * side, true) : 0;
    const neutralDrop = LEG_LENGTH;
    const idleFloor = (treadAt(0) - centerFloor) * (1 - blend);
    let bob = idleFloor + (-.002 + .002 * Math.cos(u.walkPhase * 4 * Math.PI)) * blend;
    for (let i = 0; i < u.footTargets.length; i++) {
      const foot = u.footTargets[i];
      const phase = (u.walkPhase + i * .5) % 1;
      const swing = Math.max(0, (phase - stance) / (1 - stance));
      foot.travel = phase < stance ? 1 - 2 * phase / stance : -Math.cos(Math.PI * swing);
      foot.z = reach * foot.travel * stepForward;
      const side = u.legs[i].position.x;
      const lateral=reach*foot.travel*stepSide;
      foot.x=Math.sign(side)*Math.max(.072,Math.sign(side)*(side+lateral))-side;
      const floor = treadAt(foot.z, side+foot.x);
      let height = floor;
      if (swing > 0) {
        // Predict the two treads using distance left in this swing. Lift early
        // on ascent and keep the foot up until late in a descending step.
        const from=-reach-stride*(phase-stance),to=reach+stride*(1-phase);
        const start = treadAt(from*stepForward,side+from*stepSide);
        const end = treadAt(to*stepForward,side+to*stepSide);
        const t = end > start ? 1 - (1 - swing) ** 3 : swing ** 3;
        height = floor + blend * Math.max(0, THREE.MathUtils.lerp(start, end, t) - floor)
          + (.055 + .25 * Math.abs(end - start)) * Math.sin(Math.PI * swing) * blend;
      }
      foot.height = height - centerFloor;
      const maxDrop = Math.sqrt(LEG_LENGTH ** 2 - foot.z ** 2 - foot.x ** 2);
      bob = Math.min(bob, maxDrop - neutralDrop + foot.height);
    }
    const chestFade=u.chest?.active?smoothPose((this.postureTime(now)-u.chest.startedAt)/260):
      1-smoothPose((this.postureTime(now)-(u.chest?.stoppedAt??0))/CHEST_FADE);
    bob = (bob-.072*blend*chestFade)*(1-sit);
    u.body.position.set(0, bob + (u.sitHipShift ?? 0) * sit, 0);
    if (u.seatOffset) {
      u.seatOffset.multiplyScalar(Math.exp(-12 * dt));
      const c = Math.cos(avatar.rotation.y), s = Math.sin(avatar.rotation.y);
      u.body.position.x += c * u.seatOffset.x - s * u.seatOffset.z;
      u.body.position.y += u.seatOffset.y;
      u.body.position.z += s * u.seatOffset.x + c * u.seatOffset.z;
      if (u.seatOffset.lengthSq() < .000001) u.seatOffset = null;
    }
    for (let i = 0; i < u.footTargets.length; i++) {
      const {x: footX,z: footZ, height, travel} = u.footTargets[i];
      // Solve the foot target using the same lengths as the mesh pivots.
      const drop = neutralDrop + bob - height;
      const length = THREE.MathUtils.clamp(Math.hypot(drop, footZ,footX), Math.abs(THIGH_LENGTH - SHIN_LENGTH) + .001, LEG_LENGTH);
      const hipCos = (THIGH_LENGTH ** 2 + length ** 2 - SHIN_LENGTH ** 2) / (2 * THIGH_LENGTH * length);
      const kneeCos = (length ** 2 - THIGH_LENGTH ** 2 - SHIN_LENGTH ** 2) / (2 * THIGH_LENGTH * SHIN_LENGTH);
      const thigh = -Math.atan2(footZ, drop) - Math.acos(THREE.MathUtils.clamp(hipCos, -1, 1));
      const knee = Math.acos(THREE.MathUtils.clamp(kneeCos, -1, 1));
      const outdoorSeat=this.roomId==='outdoor'&&sit>0;
      const legAngle = THREE.MathUtils.lerp(thigh, outdoorSeat?-1.18:-Math.PI/2, sit);
      const kneeAngle = THREE.MathUtils.lerp(knee, outdoorSeat?1.06:Math.PI/2, sit);
      const legRoll=Math.atan2(footX,Math.max(.25,drop))*(1-sit);
      u.legs[i].rotation.set(legAngle,0,legRoll);
      u.knees[i].rotation.set(kneeAngle,0,0);
      u.ankles[i].rotation.set(-(legAngle + kneeAngle),0,-legRoll);
      u.arms[i].position.x = Math.sign(u.arms[i].position.x) * (.37 - .075 * sit);
      u.arms[i].rotation.x = THREE.MathUtils.lerp(travel * blend * .34, -.22, sit);
    }
    // The whole rig follows the pelvis. Head, neck and shirt retain their
    // original positions relative to one another through the transition.
    if (u.skirtRig.visible) {
      for (const part of u.skirtRig.children) part.morphTargetInfluences[0] = sit;
    }
    if(u.walkHeadApplied){u.head.parent.rotation.x=0;u.head.parent.rotation.y=0;u.walkHeadApplied=false;}
    if(!u.seated&&!u.action&&!u.wheelchairId&&(Math.abs(u.walkHeadYaw??0)>.001||Math.abs(u.walkHeadPitch??0)>.001)){
      u.renderedWalkHeadYaw=THREE.MathUtils.damp(u.renderedWalkHeadYaw??0,u.walkHeadYaw??0,12,dt);
      u.renderedWalkHeadPitch=THREE.MathUtils.damp(u.renderedWalkHeadPitch??0,u.walkHeadPitch??0,12,dt);
      u.head.parent.rotation.y=u.renderedWalkHeadYaw;
      u.head.parent.rotation.x=-u.renderedWalkHeadPitch;
      u.walkHeadApplied=true;
    }else u.renderedWalkHeadYaw=u.renderedWalkHeadPitch=0;
    this.updateAvatarAction(avatar,now);
    if(meditation){poseMeditation(avatar,meditation,ACTION_LEG_RIG,applyAvatarAction);u.meditationScaled=true;}
    else this.posePosture(avatar,dx,dz,dt,now);
    if(u.icuPose)u.head.parent.rotation.z=0;
    u.icuPose=0;this.icu?.posePatient(avatar,now);this.icu?.poseCurtain(avatar,now);
    const door=this.doorActor(avatar,now);
    if(door)this.poseDoorActor(avatar,door);
    if(u.meditationFootwear||u.meditationFeetActive){
      const pair=u.local?this.localMeditationShoes:null;
      const showPair=pair&&this.camera.position.distanceToSquared(pair.objects[0].position)<1296;
      updateMeditationFootwear(avatar,u.meditationFootwear,this.postureTime(now),pair,showPair,ACTION_LEG_RIG,applyAvatarAction);
    }
    this.poseEventEquipment(avatar,dt,now);
  }

  animate(){this.frame=requestAnimationFrame(this.animate);const dt=Math.min(this.clock.getDelta(),.05),now=performance.now();
    if(this.touchWideFovTarget!=null){
      const target=this.touchWideFovTarget;
      if(this.cameraMode==='wide'){
        this.wideFov=THREE.MathUtils.damp(this.wideFov,target,10,dt);
        if(Math.abs(this.wideFov-target)<.04)this.wideFov=target;
        this.applyWideCameraFov();
      }
      if(this.cameraMode!=='wide'||this.wideFov===target)this.touchWideFovTarget=null;
    }
    this.updateT1Doors(now);
    this.updateEventChairs(now,dt);
    const startX = this.local?.position.x, startZ = this.local?.position.z;
    if(this.local&&postureTarget(this.local.userData.posture)==="prone"&&!postureBusy(this.local.userData.posture,this.postureTime(now))&&oxygenCanMove(this.oxygen?.owned(this.local.userData.id)))this.moveProne(dt);
    if(this.local&&!this.blocksStandingMovement()&&!this.localSeat&&!this.localBench&&!this.seatAction&&oxygenCanMove(this.oxygen?.owned(this.local.userData.id))&&!this.local.userData.wheelchairId&&!isT1Action(this.local.userData.action?.kind)){const movement=this.getMovementInput();let forward=0;const wasd=movement?.cameraRelative;if(wasd){if(movement.facing!==undefined)this.firstPersonHeading=movement.facing;this.sTurnRequested=false;this.turnAround=null;this.seatPath=null;this.local.userData.rotation=movement.facing??movement.heading;forward=1;}else if(this.sTurnRequested){this.interruptAvatarAction(this.local);const from=this.local.userData.rotation??this.local.rotation.y;this.turnAround={from,to:from+Math.PI,elapsed:0,duration:.42};this.sTurnRequested=false;this.seatPath=null;}if(!wasd&&this.turnAround){const turn=this.turnAround;turn.elapsed+=dt;const t=Math.min(1,turn.elapsed/turn.duration),eased=t*t*(3-2*t),angle=turn.from+shortestAngleDelta(turn.from,turn.to)*eased;this.local.userData.rotation=angle;this.local.rotation.y=angle;if(t>=1){this.local.userData.rotation=turn.to;this.local.rotation.y=turn.to;this.turnAround=null;}}else if(movement){this.local.userData.rotation=movement.facing??movement.heading;forward=1;}if(forward){this.seatPath=null;this.interruptAvatarAction(this.local);}if(this.seatPath){this.stepWalkPath(dt);}else if(!this.turnAround&&forward){const heading=this.local.userData.rotation??this.local.rotation.y,{x:dx,z:dz}=walkVector(movement.heading,forward);const speed=(movement?.fast?RUN_SPEED:WALK_SPEED)*(movement.strength??1);this.moveWithCollision(dx*speed*dt,dz*speed*dt,dt);const outdoor=this.roomId==='outdoor',xb=this.mode==='plaza'?PLAZA_INTERACTIVE_HALF:this.mode==='gathering'?GATHERING_BOUNDS.maxX:outdoor?OUTDOOR_FLOOR_HALF_WIDTH:this.roomId===T1_CINEMA_ID?ICU_BOUNDS.maxX-.31:15,xMin=this.mode==='plaza'?-PLAZA_INTERACTIVE_HALF:outdoor?OUTDOOR_WORLD_MIN_X:this.roomId===T1_CINEMA_ID?MEDITATION_ROOM.minX+.31:-xb,zb=this.mode==='plaza'?PLAZA_FRONT_BOUNDARY:this.mode==='gathering'?GATHERING_BOUNDS.maxZ:outdoor?OUTDOOR_DECK_END:36;this.local.position.x=THREE.MathUtils.clamp(this.local.position.x,xMin,xb);this.local.position.z=THREE.MathUtils.clamp(this.local.position.z,this.mode==='plaza'?PLAZA_REAR_WALK_LIMIT:this.mode==='gathering'?GATHERING_BOUNDS.minZ:outdoor?-14:this.roomId===T1_CINEMA_ID?MEDITATION_ROOM.minZ+.31:-22,zb);if(this.mode!=='plaza')this.local.position.y=this.groundHeight(this.local.position.x,this.local.position.z);this.local.userData.rotation=heading;}if(this.mode!=='plaza'&&!this.localSeat)this.local.position.y=this.groundHeight(this.local.position.x,this.local.position.z);const jump=this.local.userData.action;
      if(jump?.kind==='jumpControl'){
        const pose=sampleAvatarAction(jump.kind,Math.max(0,(now-jump.start)/1000));
        this.local.position.y=(this.mode==='plaza'?0:this.groundHeight(this.local.position.x,this.local.position.z))+(pose?.air??0);
      }else if(this.mode==='plaza')this.local.position.y=0;
    }
    for(const a of this.remote.values()){const u=a.userData, previousX=a.position.x, previousZ=a.position.z;const action=this.doorActor(a,now)||this.icu?.playerRoot(a,now)||this.meditationActor(a,now);if(action)this.setInteractionRoot(a,action);else a.position.lerp(u.target,Math.min(1,dt*12));const d=Math.atan2(Math.sin(u.rotation-a.rotation.y),Math.cos(u.rotation-a.rotation.y));a.rotation.y+=d*Math.min(1,dt*10);this.poseAvatar(a, a.position.x - previousX, a.position.z - previousZ, dt, now);}
    if(this.local&&this.icu){
      const inside=inIcu(this.local.position.x,this.local.position.z);
      if(!inside&&this.icu.focus)this.restoreIcuFocus();
      this.icu.wasInside=inside;
    }
    if(this.local){const action=this.doorActor(this.local,now)||this.icu?.playerRoot(this.local,now)||this.meditationActor(this.local,now);this.onMeditationFrame?.(this.local.userData.meditationFrame);if(action)this.setInteractionRoot(this.local,action);const u=this.local.userData;const angle=Math.atan2(Math.sin((u.rotation??this.local.rotation.y)-this.local.rotation.y),Math.cos((u.rotation??this.local.rotation.y)-this.local.rotation.y));this.local.rotation.y+=angle*Math.min(1,dt*12);this.poseAvatar(this.local, this.local.position.x - startX, this.local.position.z - startZ, dt, now);this.cameraDistance=THREE.MathUtils.damp(this.cameraDistance,Math.min(this.cameraDistanceTarget||this.cameraDistance,this.cameraDistanceLimit??this.cameraDistanceTarget),10,dt);this.cameraYaw=THREE.MathUtils.damp(this.cameraYaw??this.pointer.yaw,this.pointer.yaw,9,dt);this.cameraPitch=THREE.MathUtils.damp(this.cameraPitch??this.pointer.pitch,this.pointer.pitch,9,dt);const focus=this.cameraPresetTarget?this.cameraPresetTarget.clone():this.local.position.clone().add(new THREE.Vector3(0,this.cameraMode==='first'?1.62:1.05-.55*(u.floorPose||0)-.74*(u.pronePose||0),0)).add(this.cameraTargetBias),horizontal=this.cameraDistance*Math.cos(this.cameraPitch),offset=new THREE.Vector3(-Math.sin(this.cameraYaw)*horizontal,Math.sin(this.cameraPitch)*this.cameraDistance,Math.cos(this.cameraYaw)*horizontal),desired=focus.clone().add(offset),direction=offset.clone().normalize();if(now-this.cameraCheckAt>30&&this.cameraObstacles.length&&['third','front'].includes(this.cameraMode)){this.cameraCheckAt=now;let closest=this.cameraDistanceTarget||this.cameraDistance;const up=new THREE.Vector3(0,1,0),right=new THREE.Vector3().crossVectors(direction,up).normalize(),vertical=new THREE.Vector3().crossVectors(right,direction).normalize(),radius=.34;const hallOcclusion=this.meditationCameraObstacles&&Math.max(focus.x,desired.x)<MEDITATION_ROOM.maxX-.6;
      const obstacles=(hallOcclusion?this.meditationCameraObstacles:this.cameraObstacles).filter(o=>
        o.userData?.seatId!==this.localSeat&&o.userData?.unitId!==rowJUnitId(this.localSeat)&&
        (!o.userData.wheelchairId||o.userData.wheelchairId!==this.local?.userData.wheelchairId));
      const offsets=[new THREE.Vector3(),right.clone().multiplyScalar(radius),right.clone().multiplyScalar(-radius),vertical.clone().multiplyScalar(radius),vertical.clone().multiplyScalar(-radius),right.clone().add(vertical).normalize().multiplyScalar(radius),right.clone().sub(vertical).normalize().multiplyScalar(radius),right.clone().negate().add(vertical).normalize().multiplyScalar(radius),right.clone().negate().sub(vertical).normalize().multiplyScalar(radius)];for(const offsetEnd of offsets){const end=focus.clone().addScaledVector(direction,this.cameraDistanceTarget||this.cameraDistance).add(offsetEnd),rayDirection=end.clone().sub(focus),rayLength=rayDirection.length();this.cameraRay.set(focus,rayDirection.normalize());this.cameraRay.far=rayLength;const h=this.cameraRay.intersectObjects(obstacles,true)[0];if(h)closest=Math.min(closest,h.distance-.42);}const minDistance=this.mode==='gathering'?.22:.65;this.cameraDistanceLimit=Math.max(minDistance,closest);if(closest<this.cameraDistance)desired.copy(focus).addScaledVector(direction,Math.max(minDistance,closest));this.keepCameraPathClear(desired);}if(this.icu?.focus)this.keepCameraPathClear(desired);this.keepCameraInsideCinema(desired);if(this.cameraMode==='first'){const eye=this.local.userData.eyeAnchor?.getWorldPosition(new THREE.Vector3())??this.local.position.clone().add(new THREE.Vector3(0,this.localSeat||this.localBench?1.54:1.705,0)).add(new THREE.Vector3(0,0,.27).applyAxisAngle(new THREE.Vector3(0,1,0),this.local.rotation.y));if(this.mode==='gathering'){
      const center=eye.clone();
      center.x=this.local.position.x;
      center.z=this.local.position.z;
      const ray=eye.clone().sub(center), distance=ray.length();
      if(distance>.01){
        this.cameraRay.set(center,ray.normalize());this.cameraRay.far=distance+.13;
        const hit=this.cameraRay.intersectObjects(this.cameraObstacles.filter(object=>
          object.userData.seatId!==this.localSeat),true)[0];
        if(hit)eye.copy(center).addScaledVector(ray,Math.max(0,hit.distance-.13));
      }
    }
    this.keepCameraInsideCinema(eye);this.aimAtScreenAfterSitting(eye,dt);if(this.snapGatheringEye){this.camera.position.copy(eye);this.snapGatheringEye=false;}else this.camera.position.lerp(eye,Math.min(1,dt*14));this.keepCameraInsideCinema(this.camera.position);const heading=this.firstPersonHeading??this.local.rotation.y+this.cameraYaw;const gaze=this.camera.position.clone().add(new THREE.Vector3(Math.sin(heading)*Math.cos(this.cameraPitch),Math.sin(this.cameraPitch),Math.cos(heading)*Math.cos(this.cameraPitch)).multiplyScalar(10));this.camera.lookAt(this.blendIcuLook(gaze,now,dt));}else{this.camera.position.lerp(desired,Math.min(1,dt*8));this.keepCameraInsideCinema(this.camera.position);const tvFocus=this.icu?.focus;
    if(tvFocus)tvFocus.look.lerp(focus,Math.min(1,dt*8));
    if(this.plazaTouchLook){
      this.plazaTouchLook.lerp(focus,1-Math.exp(-8*dt));
      if(this.plazaTouchLook.distanceToSquared(focus)<.0025)this.plazaTouchLook=null;
    }
    const look=tvFocus?.look??this.plazaTouchLook??(this.mode==='gathering'&&this.cameraMode==='third'?this.camera.position.clone().sub(direction):focus);
    this.camera.lookAt(this.blendIcuLook(look,now,dt));}}
    if(this.mode==='gathering'){
      for(const book of this.scene.children){
        if(book.userData.kind!=='rules-book')continue;
        const lid=book.userData.lid;
        lid.rotation.z=THREE.MathUtils.damp(lid.rotation.z,book.userData.open?Math.PI*.94:0,12,dt);
      }
    }
    this.onMeditationAudioFrame?.(this.local?.position);
    this.updateWoodenFish(now);
    this.updateSeatFootrests(now);this.oxygen?.update(this.local,this.remote,now);this.icu?.update(now,dt);this.cinemaEffects?.update(now,dt);this.camera.layers.disable(CINEMA_BEAM_LAYER);try{this.updateScreenOcclusion(now);}finally{this.camera.layers.enable(CINEMA_BEAM_LAYER);}this.renderer.render(this.scene,this.camera);if(this.cssActive)this.renderCssMedia();if(this.mode==='plaza'&&now-(this.lastTowerSync??-Infinity)>900){this.lastTowerSync=now;this.syncTowerFaces();}
  }
}




