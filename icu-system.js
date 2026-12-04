import {findWalkPath,shortestAngleDelta} from './public/js/shared.js';
import {ICU_BEDS,ICU_STAFF,ICU_BOUNDS,ICU_ENTRY_Z,ICU_CART_IDS,ICU_SUPPLIES,ICU_BAG_IDS,ICU_DRAWER_MS,ICU_PUSH_BACK,ICU_SUPPLY_PICKUP_MS,icuSupplyStored,
  icuBagHome,icuBed,nearIcuBed,icuPathBlocked,icuSupplyOffset,icuSupplyBlocked,icuDrawerAmount,
  sampleIcuTrack,sampleIcuTransport,icuCartPosition,icuEquipmentBlocked,icuBedMotion,icuBedExit,icuTransferPathClear,
  planIcuBedApproach,ICU_BED_TIMING,icuCurtainAmount,icuCurtainBlocked} from './public/js/t1-icu-layout.js';
import {ICU_CONFIG,ICU_PREP,ICU_EXAM,ICU_EXAM_MS,ICU_MEDICATION_PROPS,icuPrepProgress,icuShockEligible,icuVitals,icuCpr,icuCprActive,icuCprTime} from './public/js/t1-icu-simulation.js';

const fail=error=>({ok:false,error});
const roundTime=time=>Math.ceil(time);
const lengthOf=path=>path.slice(1).reduce((total,p,i)=>total+Math.hypot(p.x-path[i].x,p.z-path[i].z),0);
const at=(x,z,rotation=0)=>({x,z,rotation});
const face=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const supplyState=id=>({id,drawers:Array.from({length:ICU_SUPPLIES[id].drawers},()=>[]),busyUntil:0});
export function createIcuSystem({room,publish,position,trackPosition=()=>{},approachBlocked=()=>{},available,clock=Date.now,config=ICU_CONFIG}){
  const patients=new Map(),owners=new Map();
  const staff=new Map(ICU_STAFF.map(n=>[n.id,{...n,bed:null,track:[]}]));
  const resources=new Map(),transfers=new Map(),curtains=Object.fromEntries(ICU_BEDS.map(b=>[b.id,{from:0,closed:false,at:0}]));
  const carts=Object.fromEntries(ICU_CART_IDS.map(id=>[id,{...supplyState(id),point:ICU_SUPPLIES[id],phase:'parked',bed:null,nurse:null}]));
  const backup=supplyState('backup'),equipment={carts,backup};
  const priority={...ICU_CONFIG.taskPriority,...config.taskPriority};
  let revision=0,rhythmCounter=0,sequence=0;
  const task=(actor,p,type,time)=>({id:++sequence,owner:p.owner,bed:p.id,episode:p.episode??null,
    npc:actor.id,type,startedAt:time,status:'active'});
  function assign(actor,p,type,time){
    actor.bed=p.id;actor.returning=false;actor.returnAt=undefined;actor.transferAt=undefined;
    actor.task=task(actor,p,type,time);
  }
  const lock=(id,p)=>!resources.has(id)||resources.get(id)===p.id?(resources.set(id,p.id),true):false;
  function releaseResource(id){resources.delete(id);transfers.delete(id);}
  const bagFor=p=>ICU_BAG_IDS.find(id=>icuBagHome(id)===(p.cartId??'backup')&&!resources.has(id)&&lock(id,p));
  const rest=n=>({action:n.reception?'reception':'rest',rotation:n.seat.rotation,ms:0});
  function availableStaff(p,doctor,time,{reception=false}={}){
    const bed=icuBed(p.id);
    return [...staff.values()].filter(n=>n.doctor===doctor&&(n.bed===null||n.returning&&n.transferAt<=time&&
      !Object.values(carts).some(cart=>cart.nurse===n.id&&cart.transport))&&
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
  const supply=id=>Object.hasOwn(carts,id)?carts[id]:id==='backup'?backup:null;
  const supplyPoint=(id,time)=>id==='backup'?ICU_SUPPLIES[id]:icuCartPosition(equipment,time,id);
  const supplyFront=(id,time)=>icuSupplyOffset(supplyPoint(id,time),0,id==='backup'?.88:.86);
  const closeSupply=(unit,time)=>{
    unit.drawers=unit.drawers.map(events=>[{from:icuDrawerAmount(events,time),open:false,at:time}]);
  };
  function toggleSupply(player,id,drawer,time=clock()){
    const unit=supply(id),spec=ICU_SUPPLIES[id];
    if(!unit||!Number.isInteger(drawer)||drawer<0||drawer>=spec.drawers)return fail('ICU_DISTANCE');
    const point=supplyPoint(id,time),front=supplyFront(id,time);
    if(!available(player)||player.icuBed||Math.hypot(player.x-front.x,player.z-front.z)>1.15||!nearIcuSupply(player,point))
      return fail('ICU_DISTANCE');
    if(unit.bed||unit.transport||unit.busyUntil>time)return fail('ICU_EQUIPMENT_BUSY');
    const events=unit.drawers[drawer],open=!events.at(-1)?.open;
    if(open&&[...room.players.values()].some(p=>icuSupplyBlocked(spec,point,p.x,p.z,.27,.36)))
      return fail('ICU_EQUIPMENT_BLOCKED');
    closeSupply(unit,time);
    unit.drawers[drawer][0].open=open;
    sent();return {ok:true};
  }
  function nearIcuSupply(player,point){
    const dx=player.x-point.x,dz=player.z-point.z;
    return dx*Math.sin(point.rotation)+dz*Math.cos(point.rotation)>.26;
  }
  function drawerTask(id,index,track){
    const unit=supply(id);
    const openAt=track.start+180,closeAt=track.end-ICU_DRAWER_MS;
    unit.drawers.forEach((entries,i)=>{
      if(i===index||!entries.at(-1)?.open)return;
      entries.push({at:track.start,open:false,from:icuDrawerAmount(entries,track.start)});
    });
    const events=unit.drawers[index].filter(event=>event.at<track.start);
    const from=icuDrawerAmount(events,openAt);
    unit.drawers[index]=[...events.slice(-2),{at:openAt,open:true,from},{at:closeAt,open:false,from:1}];
    unit.busyUntil=track.end;
  }
  function cancelSupplyPickup(actor,id,time){
    const fetch=actor.track.find(step=>step.action==='fetchSupply'&&step.gear===id);
    const unit=fetch&&supply(fetch.detail.source);
    if(!unit||unit.busyUntil!==fetch.end)return;
    closeSupply(unit,time);
    unit.busyUntil=time+ICU_DRAWER_MS;
  }
  const get=p=>patients.get(owners.get(p?.id));
  function publicSupply(unit,time){
    const inventory=ICU_BAG_IDS.filter(id=>icuBagHome(id)===unit.id).map(id=>({id,kind:'bag',
      drawer:unit.id==='backup'?1:3}));
    for(let drawer=0;drawer<(unit.id==='backup'?1:3);drawer++){
      for(const size of [5,10])inventory.push({id:`syringe:${unit.id}:${drawer}:${size}`,kind:'syringe',size,drawer});
    }
    return {...unit,inventory:inventory.map(slot=>{
      const transfer=transfers.get(slot.id);
      return {...slot,...transfer,bed:resources.get(slot.id)??null,nurse:transfer?.nurse??null,
        stored:icuSupplyStored(transfer,time)};
    })};
  }
  const snapshot=(time=clock())=>({roomId:room.id,time,revision,
    patients:[...patients.values()].map(({plan,prepEvents,...visible})=>visible),curtains,
    carts:Object.fromEntries(Object.values(carts).map(unit=>[unit.id,publicSupply(unit,time)])),backup:publicSupply(backup,time),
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
  function cartPath(unit,target,time,{start=supplyPoint(unit.id,time),avoidStaff=false}={}){
    const radius=.37;
    const others=ICU_CART_IDS.filter(id=>id!==unit.id).map(id=>[ICU_SUPPLIES[id],supplyPoint(id,time)]);
    const people=[...room.players.values()].filter(p=>!p.icuBed);
    if(avoidStaff)for(const actor of staff.values())if(actor.id!==unit.nurse&&actor.bed!==null)
      people.push(sampleIcuTrack(actor.track,time,actor));
    const blocked=(x,z)=>icuPathBlocked(x,z,radius)||
      icuCurtainBlocked(curtains,time,x,z,radius)||
      others.some(([spec,point])=>icuSupplyBlocked(spec,point,x,z,radius))||
      people.some(p=>Math.hypot(x-p.x,z-p.z)<radius+.30);
    const clear=(a,b)=>icuTransferPathClear(a,b,blocked);
    const segment=(a,b)=>{
      if(blocked(b.x,b.z))return null;
      if(clear(a,b))return [a,b];
      const path=findWalkPath(a,b,blocked,{...ICU_BOUNDS,step:.22,maxNodes:12000});
      if(!path?.length)return null;
      const points=[a];
      for(let i=0;i<path.length;){
        let far=path.length-1;
        while(far>=i&&!clear(points.at(-1),path[far]))far--;
        if(far<i)return null;
        points.push(path[far]);i=far+1;
      }
      return points;
    };
    if(Math.abs(start.x-target.x)>3){
      const lane=ICU_ENTRY_Z+(Math.sign(target.z-ICU_ENTRY_Z)||1)*1.55;
      const entry={x:start.x,z:lane},exit={x:target.x,z:lane};
      const a=segment(start,entry),b=a&&segment(entry,exit),c=b&&segment(exit,target);
      if(c)return [...a,...b.slice(1),...c.slice(1)];
    }
    return segment(start,target);
  }
  function reserveTransport(unit,points,start){
    const speed=2.65,length=lengthOf(points),duration=roundTime(length/speed*1000)+800;
    let transport={points,start,end:start+duration,length,speed};
    for(const other of Object.values(carts)){
      if(other===unit||!other.transport)continue;
      const active=other.transport;
      for(let time=Math.max(transport.start,active.start);time<=Math.min(transport.end,active.end);time+=150){
        const a=sampleIcuTransport(transport,time),b=sampleIcuTransport(active,time);
        if(Math.hypot(a.x-b.x,a.z-b.z)>.97)continue;
        transport={...transport,start:active.end+120,end:active.end+120+duration};
        break;
      }
    }
    return transport;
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
      if(item.cart){
        const unit=carts[item.cart],transport=reserveTransport(unit,item.points,cursor);
        if(transport.start>cursor)track.push({position:point,start:cursor,end:transport.start,action:'cartGrip',gear:item.cart});
        track.push({start:transport.start,end:transport.end,action:'pushCart',gear:item.cart,transport});
        cursor=transport.end;
        point=icuSupplyOffset(item.points.at(-1),0,-ICU_PUSH_BACK);
      }
      if(item.to){
        const path=route(point,item.to);
        if(!path)return null;
        const length=lengthOf(path),end=roundTime(cursor+length/(item.speed??2.9)*1000)+1;
        track.push({path,length,start:cursor,end,action:'walk',gear:item.gear,position:item.to,
        });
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
    const cart=carts[p.cartId]?.episode===p.episode?carts[p.cartId]:null;
    if(cart&&!cart.releaseRequested){
      cart.releaseRequested=true;
      cart.device=null;
    }
    if(p.emergencyCurtain){curtain(p.id,p.curtainBefore,time);p.emergencyCurtain=false;}
    for(const n of staff.values()){
      if(n.bed!==p.id||n.returning||keep.has(n.id)||keepExaminer&&n.id===p.staff?.d2||
        cart?.releaseRequested&&cart.nurse===n.id)continue;
      const currentAction=sampleIcuTrack(n.track,time,n);
      const returns=currentAction.action==='exam'&&currentAction.age<ICU_EXAM_MS?
        [{action:'scopeStow',look:bed,ms:ICU_EXAM.abort,detail:{from:currentAction.age}}]:[];
      let returnAt=time,storage=null;
      const bag=p.gear?.bag,transfer=transfers.get(bag);
      if(n.id===p.staff?.nurse&&resources.get(bag)===p.id){
        if(icuSupplyStored(transfer,time)){
          cancelSupplyPickup(n,bag,time);
          releaseResource(bag);
          p.gear.bag=null;
        }else{
          storage=icuBagHome(bag);
          returnAt=Math.max(returnAt,supply(storage).busyUntil);
          const point=supplyPoint(storage,returnAt);
          const index=storage==='backup'?1:3;
          returns.push({to:supplyFront(storage,returnAt),gear:bag},
            {action:'storeSupply',look:point,gear:bag,ms:1800,detail:{source:storage,index}});
        }
        if(p.maskOffAt!=null&&time>=p.maskOffAt&&p.phase!=='releaseQueue'&&p.condition==='recovering'&&!p.leavingRequested){
          returns.push({to:bed.tasks.prepMask},{action:'maskBack',look:bed,ms:1900});
          p.maskBackAt=null;
        }
      }
      returnActor(n,p,returnAt,returns);
      const store=n.track.find(track=>track.action==='storeSupply');
      if(store){
        transfer.storeAt=store.end;
        drawerTask(storage,store.detail.index,store);
      }
      const restore=n.track.find(track=>track.action==='maskBack');
      if(restore)p.maskBackAt=restore.start;
    }
  }
  function reserve(player,id,time=clock()){
    const b=icuBed(id);
    if(!b||!nearIcuBed(player,b)||!available(player))return fail('ICU_DISTANCE');
    if(patients.has(id)||owners.has(player.id))return fail('ICU_OCCUPIED');
    const from={x:player.x,z:player.z,y:player.y,rotation:player.rotation??0};
    const approach=planIcuBedApproach(b,from,(x,z,r)=>blocks(x,z,r,time));
    if(!approach)return fail('ICU_ROUTE');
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
      p.counters=null;p.maskOffAt=null;p.maskBackAt=null;p.bagAt=null;p.bagHoldAt=null;p.bagRetryAt=null;
      p.gear={};p.cartId=null;p.shockAt=null;p.episode=++sequence;p.events=[];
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
    const releaseNurse=current&&!p.gear?.bag?current.id:null;
    p.leavingRequested=true;
    releaseStaff(p,time,{keep:new Set(releaseNurse?[releaseNurse]:[])});
    p.releaseNurse=releaseNurse;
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
    const cart=Object.values(carts).find(unit=>unit.phase==='handoff')??Object.values(carts).find(unit=>unit.phase==='parked');
    if(!cart)return false;
    const [d1,d2]=doctors,[assistant,incomingNurse]=floorNurses;
    const nurse=retainVentilator?staff.get(p.staff.nurse):incomingNurse;
    const approach=retainVentilator?{x:b.tasks.examine.x,z:b.z-.83*b.side}:b.tasks.examine;
    const plan=[[d1,approach],[d2,b.tasks.doctor2]];
    if(!retainVentilator)plan.push([nurse,support?b.tasks.prepMask:b.tasks.head]);
    const cartStart=supplyPoint(cart.id,time),primary=b.tasks.cart;
    const targets=[primary,{...primary,x:primary.x+.22,z:primary.z-b.side*.34},
      {...primary,x:primary.x-.34,z:primary.z-b.side*.71}];
    let path=null,cartTarget;
    for(const target of targets){
      path=cartPath(cart,target,time);
      if(path){cartTarget=target;break;}
    }
    if(!path)return false;
    const assistantTrack=assistant.track,arrival=setTrack(assistant.id,time,[
      {to:icuSupplyOffset(cartStart,0,-ICU_PUSH_BACK),speed:3.65},
      {action:'cartGrip',look:cartStart,gear:cart.id,ms:530},{cart:cart.id,points:path},
      {action:'cartRelease',look:cartTarget,gear:cart.id,ms:330},
      {to:b.tasks.nurse},{action:'observe',look:b,ms:0}
    ]);
    if(arrival===null)return false;
    const finish=plan.map(([actor,target])=>setTrack(actor.id,time,[{to:target,speed:4.1},{action:'observe',look:b,ms:0}]));
    if(finish.includes(null)){assistant.track=assistantTrack;return false;}
    finish.push(arrival);
    for(const [actor] of plan)assign(actor,p,'emergency-response',time);
    assign(assistant,p,'crash-cart',time);
    const leg=assistant.track.find(step=>step.transport).transport;
    closeSupply(cart,time);
    Object.assign(cart,{phase:'toBed',transport:leg,bed:p.id,nurse:assistant.id,episode:p.episode,releaseRequested:false,device:null,lastClearAt:undefined});
    p.cartId=cart.id;
    resources.set(cart.id,p.id);
    if(support)p.relief=Object.values(p.staff).filter(id=>id!==nurse.id);
    p.staff={d1:d1.id,d2:d2.id,assistant:assistant.id,nurse:nurse.id};
    p.plan=config[p.condition];p.phase=support?'handover':'dispatch';p.nextAt=Math.max(...finish);
    if(support&&p.cprSince){
      const cycle=icuCpr(icuCprTime(p,p.nextAt),p.cprSince,config);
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
    p.bagHoldAt??=p.cprSince+30*config.compressionMs;
    if(!id){p.bagRetryAt=time+660;return p.bagRetryAt;}
    const source=icuBagHome(id),unit=supply(source),index=source==='backup'?1:3;
    const start=Math.max(time,unit.busyUntil),point=supplyPoint(source,start);
    const end=setTrack(nurse,start,[{to:bed.tasks.head},{action:'maskOff',look:bed,ms:1550},
      {to:supplyFront(source,start)},{action:'fetchSupply',look:point,gear:id,ms:1830,detail:{source,index}},
      {to:bed.tasks.head,gear:id},
      {action:'bagOn',gear:id,look:bed,ms:850},{action:'ventilate',look:bed,gear:id,ms:0}]);
    if(end===null){releaseResource(id);p.bagRetryAt=time+660;return p.bagRetryAt;}
    p.gear.bag=id;p.bagRetryAt=null;
    const steps=staff.get(nurse).track;
    const fetch=steps.find(track=>track.action==='fetchSupply');
    transfers.set(id,{nurse,pickupAt:fetch.start+ICU_SUPPLY_PICKUP_MS});
    drawerTask(source,index,fetch);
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
    const source=p.cartId??'backup',unit=supply(source),index=source==='backup'?0:step.id.endsWith('2')?1:0;
    const size=[5,10].find(size=>!resources.has(`syringe:${source}:${index}:${size}`));
    if(!size)return time;
    const resource=`syringe:${source}:${index}:${size}`;
    lock(resource,p);
    const start=Math.max(time,unit.busyUntil),point=supplyPoint(source,start);
    const bed=icuBed(p.id),end=setNpc(actor,start,[
      {to:supplyFront(source,start),speed:3.6},{action:'fetchSupply',gear:'medication',look:point,ms:1800,detail:{source,index,size}},
      {to:bed.tasks.nurse,speed:3.6},{action:'administer',look:bed,ms:1450,gear:'medication'}
    ]);
    if(end>start){
      const fetch=staff.get(actor).track.find(track=>track.action==='fetchSupply');
      transfers.set(resource,{nurse:actor,pickupAt:fetch.start+ICU_SUPPLY_PICKUP_MS});
      drawerTask(source,index,fetch);
      p.events.push({id:++sequence,step:step.id,prop:ICU_MEDICATION_PROPS[step.id],status:'scheduled',at:start,end,actor,resource});
    }
    else releaseResource(resource);
    return end;
  }
  function settleMedication(p,time,interrupt=false){
    let changed=false;
    for(const event of p.events??[]){
      if(event.status!=='scheduled'||!interrupt&&time<event.end)continue;
      event.status=time>=event.end&&staff.get(event.actor)?.bed===p.id?'complete':'canceled';
      if(resources.get(event.resource)===p.id)releaseResource(event.resource);
      changed=true;
    }
    return changed;
  }
  function prepareMountedDevice(p,energy,time){
    const cart=carts[p.cartId],actor=p.staff.assistant;
    if(cart?.phase!=='bedside'||cart.releaseRequested)return null;
    const alreadyOn=cart.device&&time>=cart.device.powerAt,point=supplyPoint(cart.id,time);
    const duration=alreadyOn?1560:2710;
    const end=setTrack(actor,time,[{to:supplyFront(cart.id,time)},
      {action:'defibControls',look:point,gear:cart.id,ms:duration,detail:{alreadyOn,energy}},
      {action:'observe',look:icuBed(p.id),ms:0}]);
    if(end===null)return null;
    const clip=staff.get(actor).track.find(track=>track.action==='defibControls');
    cart.device={energy,powerAt:alreadyOn?cart.device.powerAt:clip.start+520,
      energyAt:clip.start+(alreadyOn?840:1710),readyAt:clip.end};
    p.deviceNotice={from:clip.end,until:clip.end+2300,staff:actor,text:'Máy khử rung mô phỏng đã sẵn sàng.'};
    return end;
  }
  function updateCarts(time){
    let changed=false;
    for(const cart of Object.values(carts)){
      if(cart.transport&&time>=cart.transport.start){
        const transport=cart.transport,held=transport.holdAt;
        const desired=sampleIcuTransport({...transport,holdAt:undefined},Math.min(transport.end,held===undefined?time+130:held+285));
        const playerBlocked=[...room.players.values()].some(p=>!p.icuBed&&Math.hypot(desired.x-p.x,desired.z-p.z)<.66);
        const blocked=playerBlocked||
          ICU_CART_IDS.some(id=>{
            if(id===cart.id)return false;
            const other=supplyPoint(id,time);
            return Math.hypot(desired.x-other.x,desired.z-other.z)<.66;
          })||[...staff.values()].some(actor=>{
            if(actor.id===cart.nurse||actor.bed===null)return false;
            const pos=sampleIcuTrack(actor.track,time,actor);
            return !['pushCart','cartGrip','cartRelease'].includes(pos.action)&&Math.hypot(desired.x-pos.x,desired.z-pos.z)<.53;
          });
        const nurse=staff.get(cart.nurse);
        if(blocked){
          if(held===undefined){
            transport.holdAt=Math.max(transport.start,cart.lastClearAt??transport.start);
            cart.retryRouteAt=time+850;
            changed=true;
          }else if(!playerBlocked&&time>=cart.retryRouteAt){
            cart.retryRouteAt=time+1100;
            const start=sampleIcuTransport(transport,held),target=transport.points.at(-1);
            const points=cartPath(cart,target,time,{start,avoidStaff:true});
            if(points){
              const reroute=reserveTransport(cart,points,time),delay=reroute.end-transport.end;
              cart.transport=reroute;
              for(const step of nurse?.track??[]){
                if(step.transport===transport){step.transport=reroute;step.start=reroute.start;step.end=reroute.end;}
                else if(step.start>=transport.end){step.start+=delay;step.end+=delay;}
              }
              if(nurse?.returning){nurse.returnAt+=delay;nurse.transferAt+=delay;}
              changed=true;
            }
          }
          continue;
        }
        if(held!==undefined){
          const delay=time-held,oldEnd=transport.end;
          transport.start+=delay;transport.end+=delay;delete transport.holdAt;
          for(const step of nurse?.track??[]){
            if(step.transport===transport||step.start>=oldEnd){
              step.start+=delay;step.end+=delay;
            }
          }
          if(nurse?.returning){nurse.returnAt+=delay;nurse.transferAt+=delay;}
          changed=true;
        }
        cart.lastClearAt=time;
      }
      if(cart.transport&&time>=cart.transport.end){
        cart.point=cart.transport.points.at(-1);cart.transport=null;
        if(cart.phase==='parking'){
          Object.assign(cart,{phase:'parked',bed:null,nurse:null,episode:null,releaseRequested:false,device:null});
          resources.delete(cart.id);
        }else cart.phase='bedside';
        changed=true;
      }
      if(cart.phase==='bedside'&&cart.releaseRequested&&cart.busyUntil<=time&&
        !ICU_BAG_IDS.some(id=>icuBagHome(id)===cart.id&&resources.has(id))){
        const nurse=staff.get(cart.nurse);
        if(nurse?.bed===cart.bed&&!nurse.returning)returnActor(nurse,{id:cart.bed},time);
        cart.phase='handoff';cart.nurse=null;
        cart.parkAfter=time+([...patients.values()].some(p=>['emergencyQueue','nurseSupport','supportArrival'].includes(p.phase))?4200:300);
        changed=true;
      }
      if(cart.phase!=='handoff'||time<cart.parkAfter)continue;
      const target=ICU_SUPPLIES[cart.id],points=cartPath(cart,target,time);
      const nurse=availableStaff({id:cart.bed},false,time,{reception:true})[0];
      if(!points||!nurse){cart.parkAfter=time+1200;continue;}
      const tasks=[{to:icuSupplyOffset(cart.point,0,-ICU_PUSH_BACK)},{action:'cartGrip',look:cart.point,gear:cart.id,ms:530},
        {cart:cart.id,points},{action:'cartRelease',look:target,gear:cart.id,ms:330}];
      const home=at(nurse.x,nurse.z,nurse.seat.rotation);
      const end=setTrack(nurse.id,time,[...tasks,{to:home},{action:'sitStaff',rotation:nurse.seat.rotation,ms:900},rest(nurse)]);
      if(end===null){cart.parkAfter=time+1200;continue;}
      const leg=nurse.track.find(track=>track.transport).transport;
      assign(nurse,{id:cart.bed,episode:cart.episode},'crash-cart-return',time);
      nurse.returning=true;nurse.returnAt=end;nurse.transferAt=leg.end+330;
      closeSupply(cart,time);
      cart.phase='parking';cart.nurse=nurse.id;cart.transport=leg;
      cart.lastClearAt=undefined;
      changed=true;
    }
    return changed;
  }
  function nextScenarioStep(p,time){
    const b=icuBed(p.id),{d1,d2,nurse,assistant}=p.staff;
    const step=p.plan[p.phaseIndex];
    const cart=carts[p.cartId];
    if(step?.defib&&(!p.gear.bag||time<(p.bagAt??Infinity)+850)){
      p.phase='equipmentQueue';p.nextAt=time+270;return;
    }
    if(step?.defib&&cart?.device?.energy!==step.energy){
      const end=prepareMountedDevice(p,step.energy,time);
      p.phase='defibSetting';p.nextAt=end??time+350;
      return;
    }
    if(step?.defib&&cart.device.readyAt>time){p.nextAt=cart.device.readyAt;return;}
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
      const end=prepareMountedDevice(p,step.energy,time);
      p.nextAt=Math.max(p.nextAt,end??time+350);
    }
    if(step.defib){
      const eligible=icuShockEligible(p.rhythm)&&step.shockRhythms?.includes(p.rhythm);
      hold(d1,'cpr');
      setNpc(nurse,time,[{action:'ventilate',look:b,gear:p.gear.bag,ms:step.ms}]);
      hold(d2,'defib');
      p.defib={at:time,until:p.nextAt,clearAt:time+3800,resumeAt:time+10000,checkAt:time+8500,
        authorized:eligible&&cart?.phase==='bedside'&&cart?.bed===p.id&&cart.device?.readyAt<=time,
        shockAt:null,cartId:cart.id,energy:step.energy,
        line:step.id==='defib1'?'200J lần thứ nhất':step.id==='defib2'?'300J lần hai':'Chuẩn bị khử rung'};
    }else if(p.condition==='arrest'&&p.gear.bag&&!step.bag&&time>=(p.bagAt??0)+850){
      setNpc(nurse,time,[{action:'ventilate',look:b,gear:p.gear.bag,ms:step.ms}]);
    }
  }
  function tick(time=clock()){
    let dirty=updateCarts(time);
    for(const n of staff.values())if(n.returning){
      if(Object.values(carts).some(cart=>cart.nurse===n.id&&cart.transport?.holdAt!==undefined))continue;
      if(n.transferAt<=time&&n.releaseGear?.length){
        for(const resource of n.releaseGear){
          if(resources.get(resource)===n.bed)releaseResource(resource);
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
      if(p.condition==='arrest'&&p.bagRetryAt!=null&&p.bagRetryAt<=time){
        bagTrack(p,time,p.staff.nurse,icuBed(p.id));
        if(p.gear.bag)dirty=true;
      }
      if(p.defib&&!p.defib.checked&&time>=p.defib.checkAt){
        const d=p.defib;d.checked=true;
        const otherHands=[p.staff.assistant,p.staff.nurse,p.staff.d1].map(id=>staff.get(id))
          .filter(Boolean).map(actor=>sampleIcuTrack(actor.track,time,actor));
        const unblocked=otherHands.every(step=>!['administer','bagOn','exam','maskOff'].includes(step.action))&&
          time>=d.clearAt&&time<d.resumeAt&&!icuCprActive(p,time);
        const operator=staff.get(p.staff.d2);
        const cart=carts[d.cartId];
        if(d.authorized&&unblocked&&cart?.bed===p.id&&cart?.episode===p.episode&&cart.device?.readyAt<=time&&cart.device.energy===d.energy&&
          operator&&sampleIcuTrack(operator.track,time,operator).action==='defib')d.shockAt=time;
        dirty=true;
      }
      if(['entering','leaving'].includes(p.phase)){
        const bed=icuBed(p.id),motion=icuBedMotion(bed,p,time);
        if(p.phase==='entering'&&!p.approachDone){
          const transferAt=p.enteredAt+p.approach.ms;
          const end=time>=transferAt?icuBedMotion(bed,p,transferAt):motion;
          if(!icuTransferPathClear(player,end,(x,z)=>blocks(x,z,.31,time))){
            const {x,y,z,rotation}=player;
            position(player,{x,y,z,rotation});remove(player,false);approachBlocked(player);dirty=true;
            continue;
          }
          p.approachDone=time>=transferAt;
        }
        trackPosition(player,motion);
      }
      if(time<p.nextAt)continue;
      if(p.phase==='releaseQueue'){
        if(beginRelease(p,time))dirty=true;
        else p.nextAt=time+280;
      }else if(p.phase==='releaseCare'){
        releaseStaff(p,time);
        const bed=icuBed(p.id),exit=icuBedExit(bed,p.approach.side);
        if(!icuTransferPathClear({...exit,z:bed.z-.54*bed.side},exit,(x,z)=>blocks(x,z,.31,time))){
          p.nextAt=time+280;continue;
        }
        p.phase='leaving';p.exitAt=time;p.attachments=0;p.electrodes=0;
        p.interruptedPrep=null;p.nextAt=time+config.leaveMs;dirty=true;
      }else if(p.phase==='leaving'){
        position(player,icuBedExit(icuBed(p.id),p.approach.side));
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
        if(carts[p.cartId]?.phase!=='bedside'){p.nextAt=time+200;continue;}
        const b=icuBed(p.id);
        releaseRelief(p,time);
        p.handoverAt=time;
        p.nextAt=setNpc(p.staff.d1,time,[{action:'observe',look:b,ms:360},{to:b.tasks.examine,speed:3.8},{action:'observe',look:b,ms:0}]);
        p.phase='handoverStep';dirty=true;
      }else if(['handover','handoverStep','dispatch'].includes(p.phase)){
        if(carts[p.cartId]?.phase!=='bedside'){p.nextAt=time+200;continue;}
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
    return icuCurtainBlocked(curtains,time,x,z,r)||icuEquipmentBlocked(equipment,time,x,z,r);
  }
  return {get,reserve,condition,leave,remove,tick,snapshot,blocks,toggleCurtain,toggleSupply,board};
}
