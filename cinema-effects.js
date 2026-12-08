import {CINEMA_SCREEN_Z,CINEMA_SCREEN_WIDTH,CINEMA_STAGE_FRONT_Z,INDOOR_WALL_INNER_X,indoorWallHalfWidth,
  INDOOR_REAR_WALL_Z,OUTDOOR_SCREEN_Z,OUTDOOR_SEATING_ROW_WIDTH,OUTDOOR_STAGE_FRONT_Z,
  OUTDOOR_FLOOR_HALF_WIDTH,OUTDOOR_STAGE_TOP,OUTDOOR_REAR_RAIL_Z,cinemaFloorHeight,indoorWorldFloor,shortestAngleDelta} from './shared.js';

export const CINEMA_EFFECTS={rap1:'Rạp 1',rap2:'Rạp 2',outdoor:'Rạp ngoài trời',t1:'Rạp T1'};
export const EFFECT_PERMISSIONS={lighting:'Đèn trong rạp',spotlight:'Đèn hiệu',confetti:'Pháo giấy'};
export const ROBOT_RADIUS=.28;
export const ROBOT_BRUSH={x:.154,z:.145,radius:.084};
export const ROBOT_RENDER_DELAY=185;

export function interpolateRobotPose(a,b,t){
  return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t,
    rotation:a.rotation+shortestAngleDelta(a.rotation,b.rotation)*t,
    speed:a.speed+(b.speed-a.speed)*t,door:a.door+(b.door-a.door)*t};
}

export function robotBrushCenter({x,z,rotation}){
  const sin=Math.sin(rotation),cos=Math.cos(rotation);
  return {x:x+ROBOT_BRUSH.x*cos+ROBOT_BRUSH.z*sin,z:z-ROBOT_BRUSH.x*sin+ROBOT_BRUSH.z*cos};
}
export const BURSTS=6, PAPER_PER_BURST=64, FIRST_BURST=900, BURST_INTERVAL=740;
export const LIGHT_FADE=620;
export const CINEMA_TICKER_MESSAGE='Hãy follow, like và donate cho các Caster nhé. Giao lưu văn minh - vui vẻ - hòa đồng. Không toxic, blame tuyển thủ hay bất kì người nào, ai vi phạm sẽ bị ban. Cảm ơn các bạn, chúc các bạn có một buổi tối vui vẻ';
export const CINEMA_TICKER_SPEED=1.4;

export function cinemaTickerOffset(time,length){
  const seconds=(time/1000)%(length/CINEMA_TICKER_SPEED);
  return seconds*CINEMA_TICKER_SPEED/length;
}

export function cinemaLightingLevels(lightsOn,spotlightsOn,blackout){
  const lit=lightsOn&&!blackout;
  return {
    general:lit?1:0,
    stairGuides:lit?1:.55,
    stepEdges:lit?0:1,
    stage:1,
    stageFill:lit?0:1,
    frontStage:1,
    wallBase:1,
    outdoorStrings:lit?1:0,
    outdoorEnvironment:lit?1:.32,
    outdoorLanterns:1,
    outdoorBar:1,
    spotlight:spotlightsOn&&!blackout?1:0
  };
}
export const ROBOT_LABELS={charging:'Đang sạc',preparing:'Chuẩn bị',opening:'Mở cửa',
  leaving:'Rời đế sạc',navigating:'Đến vùng dọn',cleaning:'Đang dọn',
  avoiding:'Tránh vật cản',recalculating:'Tính lại đường',returning:'Về đế sạc',
  docking:'Vào đế sạc',closing:'Đóng cửa',recovery:'Đường bị chặn'};
export const AUTHORITY_LABELS=['','Chủ phòng','Tài khoản được cấp quyền','Quản trị viên'];

export function effectsLayout(id){
  const outdoor=id==='outdoor';
  const halfWidth=outdoor?OUTDOOR_FLOOR_HALF_WIDTH:indoorWallHalfWidth(id);
  const screenZ=outdoor?OUTDOOR_SCREEN_Z:CINEMA_SCREEN_Z;
  const screenWidth=outdoor?OUTDOOR_SEATING_ROW_WIDTH:CINEMA_SCREEN_WIDTH;
  const stageFront=outdoor?OUTDOOR_STAGE_FRONT_Z:CINEMA_STAGE_FRONT_Z;
  const rear=outdoor?OUTDOOR_REAR_RAIL_Z:INDOOR_REAR_WALL_Z;
  const ramp={x:-(outdoor?halfWidth:INDOOR_WALL_INNER_X)+1.04,half:.73,z:stageFront,end:stageFront+1.95};
  const speakerHalfWidth=.52,stationHalfWidth=.30,dockClearance=.08,railClearance=.17;
  const speakerX=Math.min(screenWidth/2+.88,
    halfWidth-speakerHalfWidth-dockClearance-2*stationHalfWidth-railClearance);
  const speakers=outdoor?[-1,1].map(side=>({x:side*speakerX,z:screenZ+1.17,w:speakerHalfWidth,depth:.49})):[];
  const dock=outdoor?{x:speakers[0].x-speakerHalfWidth-dockClearance-stationHalfWidth,
    z:speakers[0].z,y:OUTDOOR_STAGE_TOP,rotation:0}:{x:-screenWidth*3/8,z:screenZ+.44,y:.32,rotation:0};
  const exit={...dock,z:dock.z+(outdoor?1.48:.89)};
  const cannonX=outdoor?screenWidth/2-.45:screenWidth/2+1.34;
  const cannonZ=screenZ+(outdoor?2.35:2.5);
  const floorLuminaires=[-1,1].map(side=>({x:side*(outdoor?7.45:9.65),z:stageFront-.42}));
  return {id,outdoor,halfWidth,screenZ,screenWidth,stageFront,rear,ramp,dock,exit,speakers,floorLuminaires,
    cannons:[-1,1].map(side=>({x:side*cannonX,y:.32,z:cannonZ,
      direction:{x:-side*.58,y:.79,z:.23}}))};
}

export function effectsGround(layout,x,z,includeRamp=true){
  const {ramp}=layout;
  if(includeRamp&&Math.abs(x-ramp.x)<=ramp.half&&z>=ramp.z&&z<=ramp.end)return .32*(ramp.end-z)/(ramp.end-ramp.z);
  return layout.outdoor?cinemaFloorHeight(z,layout.id,true):indoorWorldFloor(x,z,layout.id,true);
}

export function robotRampDeployed(layout,robot){
  if(!robot||robot.state==='charging'||robot.state==='preparing')return false;
  return robot.state==='leaving'||Math.hypot(robot.x-layout.dock.x,robot.z-layout.dock.z)>.07;
}

export function spotlightTarget(layout,point,rampDeployed=false){
  if(!Number.isFinite(point?.x)||!Number.isFinite(point?.z))return null;
  const x=Math.round(point.x*100)/100,z=Math.round(point.z*100)/100;
  const nearScreen=layout.outdoor?2.85:1.04;
  if(Math.abs(x)>layout.halfWidth-.65||z<layout.screenZ+nearScreen||z>layout.rear-.55)return null;
  return {x,y:effectsGround(layout,x,z,rampDeployed),z};
}

export function effectRank({administrator=false,grants={},host=false,hostConfetti=false},action){
  if(administrator)return 3;
  if(grants[action]===true)return 2;
  return host&&(action==='lighting'||action==='confetti'&&hostConfetti)?1:0;
}

function seededRandom(seed){
  let state=seed>>>0;
  return ()=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  };
}

export function burstTime(index){
  return FIRST_BURST+index*BURST_INTERVAL;
}
export function completedBursts(run,time){
  return run?Math.max(0,Math.min(run.bursts,Math.floor((time-run.startedAt-FIRST_BURST)/BURST_INTERVAL)+1)):0;
}

export function cannonMouth(cannon){
  const {x,y,z,direction:d}=cannon;
  return {x:x+d.x*.9,y:y+.48+d.y*.9,z:z+d.z*.9};
}

export function airbornePaper(paper,seconds){
  const {start,velocity:v,phase}=paper;
  const drag=(1-Math.exp(-.66*seconds))/.66;
  const flutter=Math.sin(phase+seconds*8)-Math.sin(phase);
  return {x:start.x+v.x*drag+.09*flutter*drag,
    y:start.y+(v.y+4.4/1.04)*(1-Math.exp(-1.04*seconds))/1.04-4.4/1.04*seconds,
    z:start.z+v.z*drag+.06*flutter*drag};
}

export function generateConfetti(layout,seed){
  const random=seededRandom(seed),papers=[];
  for(let burst=0;burst<BURSTS;burst++)for(let i=0;i<PAPER_PER_BURST;i++){
    const side=i%2,cannon=layout.cannons[side],start=cannonMouth(cannon);
    const paper={id:burst*PAPER_PER_BURST+i,burst,offset:burstTime(burst),start,phase:random()*Math.PI*2,
      color:Math.floor(random()*8),width:.045+random()*.045,streamer:i%8===0,
      velocity:{x:(side? -1:1)*(1.35+random()*7.3),
        y:(layout.outdoor?14.8:11.6)+random()*(layout.outdoor?7:6.8),z:.07+random()*5.2}};
    let {time,landing}=paperLanding(layout,paper);
    // Fan the launch inwards if this trajectory would settle inside a floor fixture's base.
    for(let attempt=0;attempt<3&&layout.floorLuminaires.some(lamp=>
      Math.abs(lamp.x-landing.x)<.82&&Math.abs(lamp.z-landing.z)<.62);attempt++){
      paper.velocity.x+=(side?-1:1)*.85;
      ({time,landing}=paperLanding(layout,paper));
    }
    // A small forward drift keeps thin paper from balancing on the stage lip.
    for(let attempt=0;attempt<4&&Math.abs(landing.z-layout.stageFront)<.048;attempt++){
      paper.velocity.z+=.068;
      ({time,landing}=paperLanding(layout,paper));
    }
    const count=paper.streamer?5:1;
    let yaw=paper.phase;
    const settleParts=()=>Array.from({length:count},(_,index)=>{
      const offset=(index-(count-1)/2)*.076;
      const x=landing.x+Math.sin(yaw)*offset,z=landing.z+Math.cos(yaw)*offset;
      return {x,y:effectsGround(layout,x,z)+.009+index*.001,z};
    });
    let parts=settleParts();
    if(parts.some(part=>Math.abs(part.y-landing.y)>.07)){
      yaw=Math.PI/2;
      parts=settleParts();
    }
    papers.push({...paper,landing,parts,yaw,roomId:layout.id,settlesAt:paper.offset+Math.round(time*1000)});
  }
  return papers;
}

function paperLanding(layout,paper){
  let time=.11,landing;
  for(;time<9;time+=.04){
    landing=airbornePaper(paper,time);
    const floor=effectsGround(layout,landing.x,landing.z);
    if(landing.y<=floor){
      landing.y=floor+.009;
      break;
    }
  }
  return {time,landing};
}
