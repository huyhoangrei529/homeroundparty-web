import {findWalkPath,shortestAngleDelta} from './public/js/shared.js';
import {ICU_BEDS,ICU_STAFF,ICU_BOUNDS,ICU_GEAR,ICU_BAG_IDS,icuBed,nearIcuBed,icuPathBlocked,
  sampleIcuTrack,sampleIcuCart,icuEquipmentBlocked,icuBedMotion,planIcuBedApproach,ICU_BED_TIMING,icuCurtainAmount,icuCurtainBlocked} from './public/js/t1-icu-layout.js';
import {ICU_CONFIG,ICU_PREP,ICU_EXAM,ICU_EXAM_MS,icuPrepProgress,icuShockEligible,icuVitals,icuCpr,icuCprActive,icuCprTime} from './public/js/t1-icu-simulation.js';

const fail=error=>({ok:false,error});
const roundTime=time=>Math.ceil(time);
const lengthOf=path=>path.slice(1).reduce((total,p,i)=>total+Math.hypot(p.x-path[i].x,p.z-path[i].z),0);
const at=(x,z,rotation=0)=>({x,z,rotation});
const gearPickup=name=>at(ICU_GEAR[name].x-.72,ICU_GEAR[name].z,Math.PI/2);
const face=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
export function createIcuSystem({room,publish,position,trackPosition=()=>{},available,clock=Date.now,config=ICU_CONFIG}){
  const patients=new Map(),owners=new Map();
  const staff=new Map(ICU_STAFF.map(n=>[n.id,{...n,bed:null,track:[]}]));
  const resources=new Map(),curtains=Object.fromEntries(ICU_BEDS.map(b=>[b.id,{from:0,closed:false,at:0}]));
  const priority={...ICU_CONFIG.taskPriority,...config.taskPriority};
  let revision=0,rhythmCounter=0,sequence=0;
  const task=(actor,p,type,time)=>({id:++sequence,owner:p.owner,bed:p.id,episode:p.episode??null,
    npc:actor.id,type,startedAt:time,status:'active'});
  function assign(actor,p,type,time){
    actor.bed=p.id;actor.returning=false;actor.returnAt=undefined;actor.transferAt=undefined;
    actor.task=task(actor,p,type,time);
  }
  const lock=(id,p)=>!resources.has(id)||resources.get(id)===p.id?(resources.set(id,p.id),true):false;
  const bagFor=p=>ICU_BAG_IDS.find(id=>lock(id,p));
  const rest=n=>({action:n.reception?'reception':'rest',rotation:n.seat.rotation,ms:0});
  function availableStaff(p,doctor,time,{reception=false}={}){
    const bed=icuBed(p.id);
    return [...staff.values()].filter(n=>n.doctor===doctor&&(n.bed===null||n.returning&&n.transferAt<=time)&&
      (!n.reception||reception)).sort((a,b)=>Number(a.reception)-Number(b.reception)||
        distance(a)-distance(b));
    function distance(actor){const pos=sampleIcuTrack(actor.track,time,actor);return Math.hypot(pos.x-bed.x,pos.z-bed.z);}
  }
  function curtain(id,closed,time){
    const current=curtains[id];
    if(current.closed===closed)return;
    curtains[id]={from:icuCurtainAmount(current,time),closed,at:time};
  }
  function board(player,id){
    const bed=icuBed(id);
    if(!bed||!nearIcuBed(player,bed)&&player.icuBed!==id||Math.abs((player.y??0))>1.2)return fail('ICU_DISTANCE');
    const entry=patients.get(id)?.board;
    return {ok:true,board:entry?.lines?{name:entry.name,gender:entry.gender}:null};
  }
  function toggleCurtain(player,id,time=clock()){
    const bed=icuBed(id),point=bed?.tasks.curtain;
    if(!point||Math.hypot(player.x-point.x,player.z-point.z)>1.36||!available(player))return fail('ICU_DISTANCE');
    if(patients.get(id)?.emergencyCurtain)return fail('ICU_BUSY');
    curtain(id,!curtains[id].closed,time);
    curtains[id].actor=player.id;sent();return {ok:true};
  }
  const get=p=>patients.get(owners.get(p?.id));
  const snapshot=()=>({roomId:room.id,time:clock(),revision,
    patients:[...patients.values()].map(({plan,prepEvents,...visible})=>visible),curtains,
    resources:Object.fromEntries(resources),pending:[...patients.values()].filter(p=>['emergencyQueue','nurseSupport','handover'].includes(p.phase)).map(p=>p.id),
    staff:[...staff.values()].map(({returning,...visible})=>visible)});
  const sent=()=>{revision++;publish(snapshot());};
  const configBounds={...ICU_BOUNDS,step:.23,maxNodes:23000};
  function route(from,to){
    if(Math.hypot(from.x-to.x,from.z-to.z)<.04)return [from,to];
    if(icuPathBlocked(to.x,to.z))return null;
    const planned=findWalkPath(from,to,icuPathBlocked,configBounds);
    return planned?[from,...planned,to].filter((p,i,a)=>i===0||Math.hypot(p.x-a[i-1].x,p.z-a[i-1].z)>.025):null;
  }
  function setTrack(npc,time,items){
    const state=staff.get(npc);
    let point=sampleIcuTrack(state.track,time,state),cursor=time;
    const track=[];
    if(['rest','reception'].includes(point.action)&&items.some(item=>item.to)){
      track.push({position:point,start:cursor,end:cursor+740,action:'standStaff'});
      cursor+=740;
    }
    for(const item of items){
      if(item.to){
        const path=route(point,item.to);
        if(!path)return null;
        const length=lengthOf(path),end=roundTime(cursor+length/(item.speed??2.9)*1000)+1;
        track.push({path,length,start:cursor,end,action:'walk',gear:item.gear,position:item.to,
          ...(item.cartFrom?{cartFrom:item.cartFrom,cartTo:item.cartTo}:{})});
        cursor=end;
        point={...item.to,rotation:item.rotation??point.rotation};
      }
      if(item.action){
        const end=cursor+(item.ms??1500);
        track.push({position:{x:point.x,z:point.z,rotation:item.look?face(point,item.look):(item.rotation??point.rotation??0)},
          start:cursor,end,action:item.action,gear:item.gear,detail:item.detail});
        cursor=end;
      }
    }
    state.track=track;
    return cursor;
  }
  function setNpc(npc,time,items){
    if(!npc)return time;
    return setTrack(npc,time,items)??time;
  }
  function returnActor(n,p,time,items=[]){
    const home=at(n.x,n.z,n.seat.rotation);
    const trackEnd=setTrack(n.id,time,[...items,{to:home},{action:'sitStaff',rotation:n.seat.rotation,ms:900},rest(n)]);
    n.returning=true;n.returnAt=trackEnd??time;
    const cleanup=n.track.filter(step=>step.gear&&resources.get(step.gear)===p.id).at(-1);
    const reset=n.track.filter(step=>['scopeStow','maskBack'].includes(step.action)).at(-1);
    n.transferAt=Math.max(cleanup?.end??time,reset?.end??time);
    n.releaseGear=[...new Set(items.map(item=>item.gear).filter(gear=>resources.get(gear)===p.id))];
    if(n.task)n.task.status='returning';
  }
  function releaseStaff(p,time,{keepExaminer=false,keep=new Set()}={}){
    settleMedication(p,time,true);
    const bed=icuBed(p.id);
    if(p.emergencyCurtain){curtain(p.id,p.curtainBefore,time);p.emergencyCurtain=false;}
    for(const n of staff.values()){
      if(n.bed!==p.id||n.returning||keep.has(n.id)||keepExaminer&&n.id===p.staff?.d2)continue;
      const currentAction=sampleIcuTrack(n.track,time,n);
      const returns=currentAction.action==='exam'&&currentAction.age<ICU_EXAM_MS?
        [{action:'scopeStow',look:bed,ms:ICU_EXAM.abort,detail:{from:currentAction.age}}]:[];
      if(n.id===p.staff?.assistant&&resources.get('defib')===p.id){
        const current=sampleIcuCart(n.track,time);
        const cart=current?.carrying?current:time>=p.gear?.defibAt?p.gear.defib:null;
        if(cart){
          if(!current?.carrying)returns.push({to:bed.tasks.cartHandle});
          returns.push({to:gearPickup('defib'),gear:'defib',cartFrom:cart,cartTo:ICU_GEAR.defib});
        }else resources.delete('defib');
      }
      if(n.id===p.staff?.nurse&&typeof p.gear?.bag==='string'&&resources.get(p.gear.bag)===p.id){
        returns.push({to:gearPickup(p.gear.bag),gear:p.gear.bag});
        if(p.phase!=='releaseQueue'&&p.condition==='recovering'&&!p.leavingRequested){
          returns.push({to:bed.tasks.prepMask},{action:'maskBack',look:bed,ms:1900});
          p.maskBackAt=null;
        }
      }
      returnActor(n,p,time,returns);
      const restore=n.track.find(track=>track.action==='maskBack');
      if(restore)p.maskBackAt=restore.start;
    }
  }
  function reserve(player,id,time=clock()){
    const b=icuBed(id);
    if(!b||!nearIcuBed(player,b)||!available(player))return fail('ICU_DISTANCE');
    if(patients.has(id)||owners.has(player.id))return fail('ICU_OCCUPIED');
    const from={x:player.x,z:player.z,y:player.y,rotation:player.rotation??0};
    const approach=planIcuBedApproach(b,from);
    if(!approach)return fail('ICU_DISTANCE');
    const p={id,owner:player.id,seed:Math.floor(Math.random()*100000),phase:'entering',condition:'normal',
      approach,from,conditionAt:time,enteredAt:time,nextAt:time+config.enterMs+approach.ms-ICU_BED_TIMING.approach,attachments:0,board:{name:player.name??'Khách',gender:player.avatar?.gender==='female'?'Nữ':'Nam',lines:0},
      footwear:{id:player.avatar?.equippedItems?.includes('formal_shoes')?'formal_shoes':'default',
        color:player.avatar?.shoeColor??'#f5f0e7',formalColor:player.avatar?.formalShoesColor??'#17191d'}};
    patients.set(id,p);owners.set(player.id,id);
    player.icuBed=id;
    sent();
    return {ok:true};
  }
  function normal(p,time,examine=false){
    p.recoveredFrom=p.condition;
    p.recoveryFrom=icuVitals(p,time);
    // Only numerical channels are interpolated. Waveform mode comes from the new state.
    p.recoveryFrom=Object.fromEntries(['hr','pr','sys','dia','sp'].map(k=>[k,p.recoveryFrom[k]]));
    if(p.cprSince)p.counters=icuCpr(icuCprTime(p,time),p.cprSince,config);
    p.condition='recovering';p.conditionAt=time;p.phase=examine?'examination':'recovering';
    p.nextAt=time+(examine?7400:6000);p.dialogue=null;p.defib=null;p.cprSince=null;
    if(examine){
      const b=icuBed(p.id);
      releaseStaff(p,time,{keepExaminer:true});
      const done=setNpc(p.staff?.d2,time,[{to:b.tasks.doctor2},{action:'exam',look:b,ms:ICU_EXAM_MS},{action:'observe',look:b,ms:0}]);
      p.nextAt=Math.max(p.nextAt,done);
      p.dialogue={staff:p.staff?.d2,text:'Kiểm tra lại bệnh nhân mô phỏng.',until:time+3600};
    }else releaseStaff(p,time);
    if(p.maskBackAt)p.nextAt=Math.max(p.nextAt,p.maskBackAt+1900);
  }
  function condition(player,value,time=clock()){
    const p=get(player);
    if(!p||['releaseQueue','releaseCare','leaving','entering'].includes(p.phase)||!p.ready)return fail('ICU_NOT_READY');
    if(value==='normal'){
      if(p.condition==='normal'||p.condition==='recovering')return {ok:true};
      normal(p,time);
    }else{
      if(!['shock','arrest'].includes(value)||p.condition!=='normal')return fail('ICU_BUSY');
      p.condition=value;p.conditionAt=time;p.phase='emergencyQueue';p.nextAt=time;
      p.rhythm=value==='arrest'?config.arrestRhythms[rhythmCounter++%config.arrestRhythms.length]:null;
      p.counters=null;p.maskOffAt=null;p.maskBackAt=null;p.bagAt=null;p.bagHoldAt=null;p.gear={};p.shockAt=null;p.episode=++sequence;p.events=[];
      p.phaseIndex=0;p.requestAt=time;p.staff=null;
    }
    sent();return {ok:true};
  }
  function remove(player,notify=true){
    const p=get(player);
    if(!p)return false;
    releaseStaff(p,clock());
    patients.delete(p.id);owners.delete(p.owner);
    player.icuBed=null;
    if(notify)sent();
    return true;
  }
  function leave(player,time=clock()){
    const p=get(player);
    if(!p||['releaseQueue','releaseCare','leaving','entering'].includes(p.phase))return fail('ICU_BUSY');
    const current=p.staff?.nurse&&staff.get(p.staff.nurse);
    if(p.phase==='preparing'&&current){
      const action=sampleIcuTrack(current.track,time,current);
      if(action.action.startsWith('prep:'))p.interruptedPrep={action:action.action,age:action.age};
    }
    p.leavingRequested=true;
    releaseStaff(p,time,{keep:new Set(current&&!p.gear?.bag?[current.id]:[])});
    p.releaseNurse=current&&!p.gear?.bag?current.id:null;
    p.phase='releaseQueue';p.releaseAt=time;p.nextAt=time;p.dialogue=null;p.condition='normal';
    p.defib=null;p.cprSince=null;
    sent();return {ok:true};
  }
  function beginRelease(p,time){
    const b=icuBed(p.id);
    const nurse=staff.get(p.releaseNurse)??availableStaff(p,false,time,{reception:true})[0];
    if(!nurse)return false;
    const items=[];
    let station;
    for(const clip of ICU_PREP.slice().reverse()){
      if(!clip.attach||clip.id==='monitor'||clip.id==='tube')continue;
      const attached=clip.electrode!==null?(p.electrodes??0)>clip.electrode:!!(p.attachments&clip.flag);
      if(!attached)continue;
      if(station!==clip.station)items.push({to:b.tasks[clip.station]});
      station=clip.station;
      items.push({action:'remove:'+clip.id,look:b,ms:Math.max(1050,clip.ms*.7)});
    }
    const end=setTrack(nurse.id,time,items.length?items:[{to:b.tasks.nurse},{action:'observe',look:b,ms:700}]);
    if(end===null)return false;
    assign(nurse,p,'patient-release',time);p.releaseNurse=nurse.id;
    p.phase='releaseCare';p.nextAt=end;
    p.dialogue={staff:nurse.id,narrative:true,text:'Đang tháo thiết bị mô phỏng',until:end};
    p.releaseEvents=nurse.track.filter(track=>track.action.startsWith('remove:')).map(track=>{
      const clip=ICU_PREP.find(item=>track.action==='remove:'+item.id);
      return {at:track.end,flag:clip.flag,electrode:clip.electrode};
    });
    return true;
  }
  function prep(p,time){
    const nurse=availableStaff(p,false,time)[0],b=icuBed(p.id);
    if(!nurse)return false;
    const items=[];
    let station;
    for(const clip of ICU_PREP){
      if(clip.station!==station)items.push({to:b.tasks[clip.station]});
      station=clip.station;
      items.push({action:clip.id==='observe'?'observe':'prep:'+clip.id,
        look:clip.id==='monitor'||clip.id==='observe'?b.monitor:b,ms:clip.ms});
    }
    const end=setTrack(nurse.id,time,items);
    if(end===null)return false;
    assign(nurse,p,'patient-preparation',time);p.staff={nurse:nurse.id};p.phase='preparing';p.nextAt=end;
    p.prepEvents=nurse.track.filter(step=>step.action.startsWith('prep:')).map(step=>{
      const clip=ICU_PREP.find(item=>'prep:'+item.id===step.action);
      return {at:step.start+clip.attach,flag:clip.flag,electrode:clip.electrode};
    });
    return true;
  }
  function dispatch(p,time){
    const b=icuBed(p.id),doctors=availableStaff(p,true,time),support=p.phase==='nurseSupport';
    const floorNurses=availableStaff(p,false,time),allNurses=availableStaff(p,false,time,{reception:true});
    if(doctors.length<2&&!support){
      const active=[...patients.values()];
      const complete=active.filter(p=>p.condition!=='normal'&&p.staff?.d1&&p.staff?.d2&&p.episode);
      const reserves=active.filter(p=>['nurseSupport','supportArrival'].includes(p.phase));
      if(complete.length<4||allNurses.length<2)return false;
      const candidates=floorNurses.length>=2?floorNurses:reserves.length?allNurses.filter(n=>n.reception):[];
      if(candidates.length<2)return false;
      const [assistant,nurse]=candidates;
      const a=setTrack(assistant.id,time,[{to:b.tasks.examine,speed:4},{action:'observe',look:b,ms:0}]);
      const n=setTrack(nurse.id,time,[{to:b.tasks.head,speed:4},{action:'observe',look:b,ms:0}]);
      if(a===null||n===null)return false;
      assign(assistant,p,'reserve-monitoring',time);assign(nurse,p,'reserve-equipment',time);
      p.staff={assistant:assistant.id,nurse:nurse.id};p.phase='supportArrival';p.nextAt=Math.max(a,n);
      p.dialogue={staff:assistant.id,narrative:true,text:'Điều dưỡng dự phòng đang đến',until:p.nextAt};
      return true;
    }
    const retainVentilator=support&&Boolean(p.cprSince);
    if(doctors.length<2||floorNurses.length<(retainVentilator?1:2))return false;
    const [d1,d2]=doctors,[assistant,incomingNurse]=floorNurses;
    const nurse=retainVentilator?staff.get(p.staff.nurse):incomingNurse;
    const approach=retainVentilator?{x:b.tasks.examine.x,z:b.z-.83*b.side}:b.tasks.examine;
    const plan=[[d1,approach],[d2,b.tasks.doctor2],[assistant,b.tasks.nurse]];
    if(!retainVentilator)plan.push([nurse,support?b.tasks.prepMask:b.tasks.head]);
    const finish=plan.map(([actor,target])=>setTrack(actor.id,time,[{to:target,speed:4.1},{action:'observe',look:b,ms:0}]));
    if(finish.includes(null))return false;
    for(const [actor] of plan)assign(actor,p,'emergency-response',time);
    if(support)p.relief=Object.values(p.staff).filter(id=>id!==nurse.id);
    p.staff={d1:d1.id,d2:d2.id,assistant:assistant.id,nurse:nurse.id};
    p.plan=config[p.condition];p.phase=support?'handover':'dispatch';p.nextAt=Math.max(...finish);
    if(support&&p.cprSince){
      const cycle=icuCpr(p.nextAt,p.cprSince,config);
      p.nextAt+=cycle.ventilation?0:(1-cycle.phase)*config.compressionMs;
    }
    p.dialogue={staff:d1.id,narrative:true,text:support?'Đội ICU đang tiếp nhận':'Đội ICU đang đến',until:p.nextAt};
    return true;
  }
  function releaseRelief(p,time){
    for(const id of p.relief??[]){
      const actor=staff.get(id);
      if(actor?.bed===p.id&&!actor.returning)returnActor(actor,p,time);
    }
    p.relief=null;
  }
  function bagTrack(p,time,nurse,bed){
    const id=p.gear.bag??bagFor(p);
    if(!id)return time+660;
    p.gear.bag=id;
    p.bagHoldAt=p.cprSince+30*config.compressionMs;
    const end=setNpc(nurse,time,[{to:bed.tasks.head},{action:'maskOff',look:bed,ms:1550},
      {to:gearPickup(id)},{action:'retrieve',gear:id,ms:650},{to:bed.tasks.head,gear:id},
      {action:'bagOn',gear:id,look:bed,ms:850},{action:'ventilate',look:bed,gear:id,ms:0}]);
    const steps=staff.get(nurse).track;
    p.maskOffAt=steps.find(track=>track.action==='maskOff')?.start;
    p.bagAt=steps.find(track=>track.action==='bagOn')?.start;
    return end;
  }
  function startSupport(p,time){
    const bed=icuBed(p.id),{assistant,nurse}=p.staff;
    p.phase='nurseSupport';p.nextAt=time;
    p.curtainBefore=curtains[p.id].closed;p.emergencyCurtain=true;curtain(p.id,true,time);
    if(p.condition==='arrest'){
      p.cprSince=time;
      setNpc(assistant,time,[{action:'cpr',look:bed,ms:0}]);
      bagTrack(p,time,nurse,bed);
    }else{
      setNpc(assistant,time,[{action:'observe',look:bed.monitor,ms:0}]);
      const notifying=[...staff.values()].find(n=>n.doctor&&n.bed!==null);
      const step=config.shock.find(step=>step.med);
      if(notifying&&step){
        notifying.advisory={staff:notifying.id,text:step.line,from:time+2350,until:time+6200};
        p.nextAt=medication(p,step,assistant,time+2700);
      }
    }
    p.dialogue={staff:assistant,text:p.condition==='arrest'?'Bệnh nhân bị ngừng tim.':'Bệnh nhân bị sốc-co giật.',until:time+3600};
  }
  function medication(p,step,actor,time){
    if(p.events.some(event=>event.step===step.id&&event.status!=='canceled'))return time;
    const resource='syringe:'+actor;
    if(!lock(resource,p))return time;
    const bed=icuBed(p.id),end=setNpc(actor,time,[
      {to:gearPickup('medication'),speed:3.6},{action:'medPrepare',gear:'medication',ms:1300},
      {to:bed.tasks.nurse,speed:3.6},{action:'administer',look:bed,ms:1450,gear:'medication'}
    ]);
    if(end>time)p.events.push({id:++sequence,step:step.id,status:'scheduled',at:time,end,actor,resource});
    else resources.delete(resource);
    return end;
  }
  function settleMedication(p,time,interrupt=false){
    let changed=false;
    for(const event of p.events??[]){
      if(event.status!=='scheduled'||!interrupt&&time<event.end)continue;
      event.status=time>=event.end&&staff.get(event.actor)?.bed===p.id?'complete':'canceled';
      if(resources.get(event.resource)===p.id)resources.delete(event.resource);
      changed=true;
    }
    return changed;
  }
  function nextScenarioStep(p,time){
    const b=icuBed(p.id),{d1,d2,nurse,assistant}=p.staff;
    const step=p.plan[p.phaseIndex];
    if(step?.cart&&!lock('defib',p)){p.phase='equipmentQueue';p.nextAt=time+270;return;}
    p.phaseIndex++;
    if(!step){normal(p,time,true);return;}
    if(step.id==='recovery'){normal(p,time,true);return;}
    if(p.defib&&p.cprSince)p.cprSince+=p.defib.resumeAt-p.defib.clearAt;
    p.phase=step.id;p.nextAt=time+step.ms;p.defib=null;p.dialogue=null;
    if(step.line&&!p.events.some(e=>e.step===step.id&&e.status==='complete')&&(!step.eligible||icuShockEligible(p.rhythm))){
      p.dialogue={staff:p.staff[step.speaker],text:step.line,until:time+Math.max(2200,step.ms)};
    }
    const hold=(id,action,ms=step.ms)=>setNpc(id,time,[{action,look:b,ms}]);
    if(p.condition==='shock'){
      if(step.id==='shockMed1'){
        const done=setNpc(d1,time,[{action:'exam',look:b,ms:ICU_EXAM_MS},{action:'observe',look:b,ms:0}]);
        p.nextAt=Math.max(p.nextAt,done);
      }else hold(d1,'observe');
      hold(d2,'observe');
    }else if(!step.defib){
      if(!p.cprSince)p.cprSince=time;
      hold(d1,'cpr');hold(d2,'observe');
    }
    if(step.med&&(!step.eligible||icuShockEligible(p.rhythm)))
      p.nextAt=Math.max(p.nextAt,medication(p,step,assistant,time));
    if(step.bag&&!p.gear.bag)p.nextAt=Math.max(p.nextAt,bagTrack(p,time,nurse,b));
    if(step.cart){
      const end=setNpc(assistant,time,[{to:gearPickup('defib')},{action:'retrieve',ms:650},
        {to:b.tasks.cartHandle,gear:'defib',speed:2.45,cartFrom:ICU_GEAR.defib,cartTo:b.tasks.cart},{action:'cartReady',look:b,ms:550}]);
      p.nextAt=Math.max(p.nextAt,end);p.gear.defib=b.tasks.cart;p.gear.defibAt=end-550;
    }
    if(step.defib){
      const eligible=icuShockEligible(p.rhythm)&&step.shockRhythms?.includes(p.rhythm);
      hold(d1,'cpr');
      setNpc(nurse,time,[{action:'ventilate',look:b,gear:p.gear.bag,ms:step.ms}]);
      hold(d2,'defib');
      p.defib={at:time,until:p.nextAt,clearAt:time+3800,resumeAt:time+10000,checkAt:time+8500,
        authorized:eligible&&resources.get('defib')===p.id,shockAt:null,
        line:step.id==='defib1'?'200J lần thứ nhất':step.id==='defib2'?'300J lần hai':'Chuẩn bị khử rung'};
    }else if(p.condition==='arrest'&&p.gear.bag&&!step.bag&&time>=(p.bagAt??0)+850){
      setNpc(nurse,time,[{action:'ventilate',look:b,gear:p.gear.bag,ms:step.ms}]);
    }
  }
  function tick(time=clock()){
    let dirty=false;
    for(const n of staff.values())if(n.returning){
      if(n.transferAt<=time&&n.releaseGear?.length){
        for(const resource of n.releaseGear){
          if(resources.get(resource)===n.bed)resources.delete(resource);
          const p=patients.get(n.bed);
          if(resource==='defib'&&p?.gear)p.gear.defib=false;
        }
        n.releaseGear=[];dirty=true;
      }
      if(n.returnAt<=time){n.bed=null;n.returning=false;n.returnAt=undefined;n.track=[];n.task=null;dirty=true;}
    }
    const rank=p=>p.phase.startsWith('release')?priority.release:
      ['shock','arrest'].includes(p.condition)?priority.emergency:priority.preparation;
    const queue=[...patients.values()].sort((a,b)=>rank(b)-rank(a)||(a.requestAt??0)-(b.requestAt??0));
    for(const p of queue){
      const player=room.players.get(p.owner);
      if(!player){patients.delete(p.id);owners.delete(p.owner);releaseStaff(p,time);dirty=true;continue;}
      if(p.phase==='preparing'){
        const progress=icuPrepProgress(p.prepEvents,time);
        if(progress.attachments!==p.attachments||progress.electrodes!==(p.electrodes??0)){
          Object.assign(p,progress);dirty=true;
        }
      }
      if(p.board.writeAt!==undefined){
        const count=Math.min(3,Math.max(0,Math.floor((time-p.board.writeAt)/580)));
        if(count!==p.board.lines){p.board.lines=count;dirty=true;}
      }
      if(p.phase==='releaseCare'){
        for(const ev of p.releaseEvents){
          if(ev.done||time<ev.at)continue;
          ev.done=true;p.attachments&=~ev.flag;
          if(ev.electrode!==null)p.electrodes=Math.min(p.electrodes,ev.electrode);
          dirty=true;
        }
      }
      if(settleMedication(p,time))dirty=true;
      if(p.defib&&!p.defib.checked&&time>=p.defib.checkAt){
        const d=p.defib;d.checked=true;
        const otherHands=[p.staff.assistant,p.staff.nurse,p.staff.d1].map(id=>staff.get(id))
          .filter(Boolean).map(actor=>sampleIcuTrack(actor.track,time,actor));
        const unblocked=otherHands.every(step=>!['administer','bagOn','exam','maskOff'].includes(step.action))&&
          time>=d.clearAt&&time<d.resumeAt&&!icuCprActive(p,time);
        const operator=staff.get(p.staff.d2);
        if(d.authorized&&unblocked&&resources.get('defib')===p.id&&p.gear?.defib&&time>=p.gear.defibAt&&
          operator&&sampleIcuTrack(operator.track,time,operator).action==='defib')d.shockAt=time;
        dirty=true;
      }
      if(['entering','leaving'].includes(p.phase))trackPosition(player,icuBedMotion(icuBed(p.id),p,time));
      if(time<p.nextAt)continue;
      if(p.phase==='releaseQueue'){
        if(beginRelease(p,time))dirty=true;
        else p.nextAt=time+280;
      }else if(p.phase==='releaseCare'){
        releaseStaff(p,time);p.phase='leaving';p.exitAt=time;p.attachments=0;p.electrodes=0;
        p.interruptedPrep=null;p.nextAt=time+config.leaveMs;dirty=true;
      }else if(p.phase==='leaving'){
        const b=icuBed(p.id);position(player,{...b.approach,y:0,rotation:b.rotation});
        remove(player,false);dirty=true;
      }else if(p.phase==='entering'||p.phase==='prepareQueue'){
        if(p.phase==='entering')position(player,icuBed(p.id).patient);
        if(prep(p,time)){tryBoard(p,time);dirty=true;}
        else if(p.phase!=='prepareQueue'){p.phase='prepareQueue';dirty=true;}
      }else if(p.phase==='preparing'){
        p.ready=true;p.phase='normal';p.nextAt=Infinity;
        releaseStaff(p,time,{keep:new Set([p.board.writer])});dirty=true;
      }else if(p.phase==='emergencyQueue'||p.phase==='nurseSupport'){
        if(dispatch(p,time))dirty=true;else p.nextAt=time+230;
      }else if(p.phase==='supportArrival'){
        startSupport(p,time);dirty=true;
      }else if(p.phase==='handover'&&p.cprSince){
        const b=icuBed(p.id);
        releaseRelief(p,time);
        p.handoverAt=time;
        p.nextAt=setNpc(p.staff.d1,time,[{action:'observe',look:b,ms:360},{to:b.tasks.examine,speed:3.8},{action:'observe',look:b,ms:0}]);
        p.phase='handoverStep';dirty=true;
      }else if(['handover','handoverStep','dispatch'].includes(p.phase)){
        const b=icuBed(p.id);
        if(!p.emergencyCurtain){p.curtainBefore=curtains[p.id].closed;p.emergencyCurtain=true;curtain(p.id,true,time);}
        if(p.phase==='handoverStep'){p.cprSince+=time-p.handoverAt;p.handoverAt=null;}
        if(p.phase==='handover')releaseRelief(p,time);
        nextScenarioStep(p,time);dirty=true;
      }else if(p.condition==='recovering'){
        p.condition='normal';p.conditionAt=time;p.phase='normal';p.dialogue=null;p.nextAt=Infinity;
        releaseStaff(p,time);p.gear=null;dirty=true;
      }else if(p.plan&&p.condition!=='normal'){
        const waiting=p.phase==='equipmentQueue';
        nextScenarioStep(p,time);
        if(!waiting||p.phase!=='equipmentQueue')dirty=true;
      }
    }
    for(const p of queue){
      const writer=staff.get(p.board.writer);
      if(p.board.lines===3&&writer?.bed===p.id&&writer.task?.type==='board'&&!writer.returning){
        returnActor(writer,p,time);dirty=true;
      }else if(p.ready&&p.condition==='normal'&&p.phase==='normal'&&!p.board.writer&&tryBoard(p,time))dirty=true;
    }
    if(dirty)sent();
  }
  function tryBoard(p,time){
    const b=icuBed(p.id),nurse=availableStaff(p,false,time)[0];
    if(!nurse)return false;
    const done=setTrack(nurse.id,time,[{to:b.tasks.board},{action:'writeBoard',ms:1850,look:b}]);
    if(done===null)return false;
    assign(nurse,p,'board',time);p.board.writer=nurse.id;p.board.writeAt=done-1850;
    return true;
  }
  function blocks(x,z,r,time=clock()){
    if(x<ICU_BOUNDS.minX)return false;
    return icuCurtainBlocked(curtains,time,x,z,r)||icuEquipmentBlocked({staff:[...staff.values()],patients:[...patients.values()]},time,x,z,r);
  }
  return {get,reserve,condition,leave,remove,tick,snapshot,blocks,toggleCurtain,board};
}
