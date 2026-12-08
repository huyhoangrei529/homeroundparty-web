import test from 'node:test';
import assert from 'node:assert/strict';
import {createIcuSystem} from '../icu-system.js';
import {findWalkPath} from '../public/js/shared.js';
import {ICU_BEDS,ICU_BOUNDS,ICU_ENTRY_Z,ICU_STAFF,ICU_CART_IDS,ICU_SUPPLIES,icuBagHome,icuDrawerAmount,icuSupplyOffset,icuSupplyStored,
  sampleIcuTransport,icuPathBlocked,icuEquipmentBlocked,icuCartPosition,icuBedMotion,icuBedExit,icuBedFootwear,ICU_BED_TIMING,ICU_DECK_TRAVEL,planIcuBedApproach} from '../public/js/t1-icu-layout.js';
import {T1_DOOR_OPEN_ANGLE,initialT1DoorStates,t1DoorsBlock} from '../public/js/t1-doors.js';
import {ICU_CONFIG,ICU_PREP,ICU_EXAM,ICU_EXAM_MS,ICU_CUFF_READ_MS,icuExamFrame,icuPrepProgress,icuCpr,icuCprActive,icuCprTime,icuVitals} from '../public/js/t1-icu-simulation.js';

function session(config=ICU_CONFIG){
  let time=1000;
  const room={id:'t1',players:new Map()},packets=[];
  const system=createIcuSystem({room,clock:()=>time,config,available:()=>true,
    publish:state=>packets.push(structuredClone(state)),position:Object.assign});
  return {system,room,packets,advance(ms=100){
    time+=ms;system.tick();
  },until(pred,timeout=180000){
    const end=time+timeout;
    while(!pred()&&time<end){time+=100;system.tick();}
    assert.ok(pred(),'Timed out waiting for an ICU state');
  },add(id,bed){
    const player={id,...bed.approach,y:0,rotation:0};room.players.set(id,player);return player;
  },now:()=>time};
}

test('only the right door connects the cinema to the ICU and all ten treatment bays are navigable',()=>{
  const doors=initialT1DoorStates(),z=ICU_ENTRY_Z;
  assert.equal(t1DoorsBlock(doors,1000,15.3,z,.31),true);
  doors.right={phase:'open',angle:T1_DOOR_OPEN_ANGLE};
  for(const x of [15.3,15.63,16.2,18.61,19.2])assert.equal(t1DoorsBlock(doors,1000,x,z,.31),false);
  assert.equal(t1DoorsBlock(doors,1000,16.3,z+1.2,.31),true);
  assert.equal(t1DoorsBlock(doors,1000,55,z,.31),true);
  assert.equal(t1DoorsBlock(doors,1000,45,z,.31),false);
  assert.equal(t1DoorsBlock(doors,1000,45,z+3,.31),true);
  assert.ok(findWalkPath({x:19.7,z},{x:46.3,z},
    (x,z)=>t1DoorsBlock(doors,1000,x,z,.31)||icuEquipmentBlocked({},1000,x,z,.31),ICU_BOUNDS));
  assert.equal(t1DoorsBlock(doors,1000,-15.3,z,.31),true);
  assert.equal(ICU_BEDS.length,10);
  assert.equal(new Set(ICU_BEDS.map(b=>b.id)).size,10);
  for(const bed of ICU_BEDS){
    assert.equal(icuPathBlocked(bed.x,bed.z,.31),true);
    for(const goal of Object.values({...bed.tasks,approach:bed.approach})){
      assert.ok(!icuPathBlocked(goal.x,goal.z));
      assert.ok(findWalkPath(ICU_STAFF[0],goal,icuPathBlocked,{...ICU_BOUNDS,maxNodes:22000,step:.23}));
    }
    assert.ok(!icuPathBlocked(bed.approach.x,bed.approach.z,.31));
  }
});

test('reservations, staged attachments, cancellation and leaving enforce exclusive occupancy',()=>{
  const s=session(),{system}=s,b=ICU_BEDS[0];
  const a=s.add('a',b),other=s.add('b',b),third=s.add('c',ICU_BEDS[9]);
  assert.equal(system.reserve(a,'10').error,'ICU_DISTANCE');
  assert.equal(system.reserve(a,'1').ok,true);
  assert.equal(system.reserve(other,'1').error,'ICU_OCCUPIED');
  assert.equal(system.leave(a).error,'ICU_BUSY');
  assert.equal(system.condition(a,'arrest').error,'ICU_NOT_READY');
  assert.equal(system.reserve(third,'10').ok,true);
  s.until(()=>system.get(a)?.ready&&system.get(third)?.ready);
  const attachments=s.packets.map(p=>p.patients.find(p=>p.owner===a.id)?.attachments).filter(Number.isInteger);
  assert.deepEqual([...new Set(attachments)],[0,2,3,7,15,31,63]);
  assert.equal(system.condition(a,'shock').ok,true);
  s.until(()=>system.get(a)?.phase==='shockMed1');
  assert.equal(system.get(third).condition,'normal');
  assert.equal(system.condition(a,'normal').ok,true);
  assert.equal(system.get(a).dialogue,null);
  assert.equal(system.get(a).events[0].status,'canceled');
  assert.ok(!Object.keys(system.snapshot().resources).some(id=>id.startsWith('syringe:')));
  s.until(()=>system.get(a).condition==='normal');
  assert.equal(system.leave(a).ok,true);
  assert.equal(system.reserve(other,'1').error,'ICU_OCCUPIED');
  s.until(()=>!system.get(a));
  assert.equal(a.icuBed,null);
  assert.equal(a.x,b.approach.x);
  assert.equal(a.z,b.approach.z);
  assert.equal(system.reserve(other,'1').ok,true);
  system.remove(other);
  assert.equal(system.get(other),undefined);
});

test('ICU patients use the nearest accessible transfer side and exit on that side',()=>{
  for(const bed of ICU_BEDS){
    for(const side of [-1,1]){
      const from=icuBedExit(bed,side);
      const approach=planIcuBedApproach(bed,from);
      assert.equal(approach.side,side);
      const patient={from,approach,enteredAt:1000};
      const seated=icuBedMotion(bed,patient,1000+approach.ms+ICU_BED_TIMING.seated-ICU_BED_TIMING.approach);
      assert.equal(Math.sign(seated.x-bed.x),side);
      assert.equal(seated.rotation,side*Math.PI/2);
      const end=icuBedMotion(bed,{...patient,exitAt:14000},14000+ICU_BED_TIMING.exit);
      assert.equal(end.x,from.x);
      assert.equal(end.z,from.z);
    }
  }
  const bed=ICU_BEDS[0],from=icuBedExit(bed,-1);
  const leftTransfer=(x,z)=>Math.abs(x-from.x)<.3&&Math.abs(z-(bed.z-.54*bed.side))<.25;
  assert.equal(planIcuBedApproach(bed,from,leftTransfer)?.side,1);
  assert.equal(planIcuBedApproach(bed,from,(x,z)=>leftTransfer(x,z)||Math.abs(z-(bed.z-.54*bed.side))<.25),null);
});

test('a curtain that closes during a walk cancels the reservation at the last safe position',()=>{
  const s=session(),bed=ICU_BEDS[0],player=s.add('visitor',bed);
  const start={x:bed.x+2.21,z:bed.z-.54*bed.side};
  Object.assign(player,start);
  const guest={id:'guest',...bed.tasks.curtain,y:0};
  assert.equal(s.system.toggleCurtain(guest,bed.id).ok,true);
  s.advance(650);
  assert.equal(s.system.reserve(player,bed.id).ok,true);
  assert.equal(s.system.get(player).approach.side,1);
  s.advance(670);
  assert.equal(s.system.get(player),undefined);
  assert.deepEqual({x:player.x,z:player.z},start);
});

test('emergencies queue per patient, deliver simulation shocks only on eligible rhythms and recover',()=>{
  const config={...ICU_CONFIG,arrestRhythms:['vf','asystole']},s=session(config),{system}=s;
  const a=s.add('a',ICU_BEDS[0]),b=s.add('b',ICU_BEDS[7]);
  system.reserve(a,'1');system.reserve(b,'8');
  s.until(()=>system.get(a).ready&&system.get(b).ready);
  system.condition(a,'arrest');system.condition(b,'arrest');
  s.until(()=>system.get(a).phase==='defib1'||system.get(b).phase==='defib1');
  assert.equal(new Set(Object.values(system.get(a).staff)).size,4);
  assert.equal(new Set(Object.values(system.get(b).staff)).size,4);
  s.until(()=>system.get(a).condition==='normal'&&system.get(b).condition==='normal',380000);
  const states=s.packets.flatMap(packet=>packet.patients);
  assert.ok(states.some(p=>p.owner===a.id&&p.phase==='defib1'&&p.defib?.shockAt));
  assert.ok(states.some(p=>p.owner===b.id&&p.phase==='defib1'&&p.defib?.checked&&!p.defib?.shockAt));
  assert.ok(states.some(p=>p.owner===a.id&&p.phase==='amio1'&&p.dialogue));
  assert.ok(states.some(p=>p.owner===b.id&&p.phase==='amio1'&&!p.dialogue));
  for(const packet of s.packets){
    const assigned=packet.patients.filter(p=>p.defib).map(p=>p.defib.cartId);
    assert.equal(new Set(assigned).size,assigned.length);
  }
  s.until(()=>system.snapshot().staff.every(actor=>actor.bed===null));
});

test('the CPR clock emits 30 compressions and two separate ventilation beats per cycle',()=>{
  const {compressionMs:c,ventilationMs:v}=ICU_CONFIG,start=1000;
  assert.equal(icuCpr(start+c*29+50,start).compressions,29);
  assert.deepEqual(icuCpr(start+c*30,start),{cycles:0,compressions:30,ventilations:0,ventilation:true,phase:0});
  assert.equal(icuCpr(start+c*30+v,start).phase,0);
  assert.deepEqual(icuCpr(start+c*30+v*2,start),{cycles:1,compressions:30,ventilations:2,ventilation:false,phase:0});
  const waiting={cprSince:start,bagRetryAt:start+c*30,gear:{}};
  const after=start+c*30+v*4;
  assert.equal(icuCpr(icuCprTime(waiting,after),start).ventilations,0);
  const handover={...waiting,handoverAt:after};
  assert.equal(icuCprActive(handover,after+100),false);
});

test('defibrillator is returned continuously after a patient leaves during rhythm analysis',()=>{
  const s=session(),{system}=s,bed=ICU_BEDS[0],player=s.add('a',bed);
  system.reserve(player,bed.id);
  s.until(()=>system.get(player).ready);
  system.condition(player,'arrest');
  s.until(()=>system.get(player).phase==='defib1');
  const patient=system.get(player),{clearAt,checkAt,resumeAt}=patient.defib;
  assert.ok(clearAt<checkAt&&checkAt<resumeAt);
  assert.equal(patient.defib.shockAt,null);
  assert.equal(icuCprActive(patient,clearAt-1),true);
  assert.equal(icuCprActive(patient,checkAt),false);
  assert.equal(icuCprTime(patient,checkAt),icuCprTime(patient,clearAt));
  assert.equal(icuCprActive(patient,resumeAt),true);
  assert.ok(system.blocks(bed.tasks.cart.x,bed.tasks.cart.z,.31));
  const id=patient.cartId,home=ICU_SUPPLIES[id];
  const before=icuCartPosition(system.snapshot(),s.now(),id);
  assert.equal(system.leave(player).ok,true);
  let last=before;
  s.until(()=>{
    const cart=icuCartPosition(system.snapshot(),s.now(),id);
    assert.ok(Math.hypot(cart.x-last.x,cart.z-last.z)<1.5,'cart jumped between positions');
    last=cart;
    return Math.hypot(cart.x-home.x,cart.z-home.z)<.015;
  });
  s.until(()=>!system.get(player));
  assert.ok(system.blocks(home.x,home.z,.31));
});

test('the monitor reports signal loss and updates cuff values on a measurement interval',()=>{
  const patient={seed:16,conditionAt:1000,enteredAt:1000,condition:'shock'};
  const first=icuVitals(patient,1500),second=icuVitals(patient,4050),third=icuVitals(patient,4350);
  assert.equal(first.sys,second.sys);
  assert.ok(second.hr>first.hr);
  assert.ok(third.sys<second.sys);
  assert.equal(icuVitals({...patient,condition:'arrest',rhythm:'pea'},6000).signal,false);
  const flat=icuVitals({...patient,condition:'arrest',rhythm:'asystole'},6000);
  assert.equal(flat.hr,0);
  assert.equal(flat.flatEcg,true);
  assert.equal(icuVitals({...patient,condition:'arrest',rhythm:'vf'},6000).flatEcg,false);
});

test('bed motion lowers the deck at both seated phases and transfers each shoe independently',()=>{
  const m=ICU_BED_TIMING,b=ICU_BEDS[0],time=10000;
  const from={...b.approach,y:0,rotation:0},approach=planIcuBedApproach(b,from);
  const patient={from,approach,enteredAt:time};
  assert.deepEqual([icuBedMotion(b,patient,time).x,icuBedMotion(b,patient,time).z],[from.x,from.z]);
  const seated=icuBedMotion(b,patient,time+m.seated);
  assert.equal(seated.seat,1);assert.equal(seated.lay,0);assert.equal(seated.deck,ICU_DECK_TRAVEL);
  const early=icuBedMotion(b,patient,time+m.removeFirst);
  assert.deepEqual([0,1].map(i=>icuBedFootwear(early,i).where),['floor','foot']);
  const rest=icuBedMotion(b,patient,time+m.enter);
  assert.equal(rest.lay,1);assert.equal(rest.stable,true);assert.equal(rest.deck,0);
  assert.deepEqual([rest.x,rest.z],[b.patient.x,b.patient.z]);
  patient.exitAt=time+19000;
  const exitStart=icuBedMotion(b,patient,patient.exitAt);
  assert.deepEqual([exitStart.x,exitStart.z,exitStart.lay],[rest.x,rest.z,rest.lay]);
  const restoredFirst=icuBedMotion(b,patient,patient.exitAt+m.restoreFirst);
  assert.deepEqual([0,1].map(i=>icuBedFootwear(restoredFirst,i).where),['foot','floor']);
  const done=icuBedMotion(b,patient,patient.exitAt+m.exit);
  assert.deepEqual([done.x,done.z,done.deck],[b.approach.x,b.approach.z,0]);
});

test('a release snapshot cannot start bed exit until sensor removal and retains reserved footwear identity',()=>{
  const s=session(),{system}=s,bed=ICU_BEDS[0],player=s.add('a',bed),other=s.add('b',bed);
  player.avatar={equippedItems:['formal_shoes'],formalShoesColor:'#223344'};
  system.reserve(player,bed.id);
  const start=system.get(player);
  assert.equal(start.footwear.id,'formal_shoes');assert.equal(start.footwear.formalColor,'#223344');
  s.advance(1000);
  assert.equal(system.get(player).attachments,0);
  assert.equal(system.get(player).phase,'entering');
  s.until(()=>system.get(player).ready);
  system.leave(player);
  assert.equal(system.get(player).phase,'releaseQueue');
  assert.equal(system.get(player).attachments,63);
  s.until(()=>system.get(player).phase==='releaseCare');
  assert.equal(system.get(player).exitAt,undefined);
  assert.equal(system.reserve(other,bed.id).error,'ICU_OCCUPIED');
  s.until(()=>system.get(player).phase==='leaving');
  assert.equal(system.get(player).attachments,0);
  s.until(()=>!system.get(player));
  assert.deepEqual(player.avatar.equippedItems,['formal_shoes']);
  assert.equal(system.reserve(other,bed.id).ok,true);
});

test('preparation publishes three individual ECG transfers before monitor activation and initial cuff measurement',()=>{
  const s=session(),{system}=s,bed=ICU_BEDS[0],player=s.add('prep',bed);
  system.reserve(player,bed.id);
  s.until(()=>system.get(player)?.phase==='preparing');
  assert.equal(system.get(player).attachments,0);
  const actor=system.snapshot().staff.find(n=>n.id===system.get(player).staff.nurse);
  const events=actor.track.filter(t=>t.action.startsWith('prep:')).map(t=>{
    const clip=ICU_PREP.find(c=>'prep:'+c.id===t.action);
    assert.ok(clip.grab<clip.lift&&clip.lift<clip.contact&&clip.contact<clip.attach&&clip.attach<clip.release);
    return {at:t.start+clip.attach,flag:clip.flag,electrode:clip.electrode};
  });
  for(const event of events.filter(e=>e.electrode!==null)){
    assert.equal(icuPrepProgress(events,event.at-1).electrodes,event.electrode);
    assert.equal(icuPrepProgress(events,event.at).electrodes,event.electrode+1);
  }
  const last=events.at(-1);
  assert.equal(icuPrepProgress(events,last.at-1).attachments,31);
  assert.equal(icuPrepProgress(events,last.at).pressureAt,last.at+ICU_CUFF_READ_MS);
  s.until(()=>system.get(player).ready);
  assert.equal(system.get(player).pressureAt,last.at+ICU_CUFF_READ_MS);
  assert.equal(system.get(player).electrodes,3);
});

test('the shock scenario waits for the full auscultation clip before advancing medication phases',()=>{
  const s=session(),{system}=s,bed=ICU_BEDS[0],player=s.add('exam',bed);
  system.reserve(player,bed.id);
  s.until(()=>system.get(player).ready);
  system.condition(player,'shock');
  s.until(()=>system.get(player).phase==='shockMed1');
  const patient=system.get(player);
  const doctor=system.snapshot().staff.find(n=>n.id===patient.staff.d1);
  const exam=doctor.track.find(task=>task.action==='exam');
  assert.equal(exam.end-exam.start,ICU_EXAM_MS);
  assert.equal(icuExamFrame(900).phase,'wear');
  assert.equal(icuExamFrame(ICU_EXAM.wear+ICU_EXAM.point*2+80).index,2);
  assert.equal(icuExamFrame(ICU_EXAM_MS-500).phase,'stow');
  s.advance(exam.end-s.now()-1);
  assert.equal(patient.phase,'shockMed1');
  s.until(()=>patient.phase==='shockMed2');
  assert.equal(patient.attachments,63);
});

test('ten occupied beds share four complete teams and two reserve pairs without duplicating personnel',()=>{
  const s=session(),{system}=s;
  const players=ICU_BEDS.map((bed,i)=>s.add('player'+i,bed));
  for(const [i,player] of players.entries())assert.equal(system.reserve(player,ICU_BEDS[i].id).ok,true);
  s.until(()=>players.every(player=>system.get(player).ready),220000);
  for(const [i,p] of players.entries()){
    assert.equal(system.condition(p,i===4?'arrest':'shock').ok,true);
  }
  s.until(()=>players.slice(0,6).every(player=>system.get(player).staff)&&
    ['supportArrival','nurseSupport'].includes(system.get(players[5]).phase),220000);
  const all=system.snapshot(),byId=new Map(all.staff.map(n=>[n.id,n]));
  assert.equal(all.staff.length,20);
  assert.equal(all.staff.filter(n=>n.doctor).length,8);
  assert.equal(all.staff.filter(n=>n.reception).length,2);
  const roles=players.slice(0,6).flatMap(player=>Object.values(system.get(player).staff));
  assert.equal(new Set(roles).size,20);
  assert.ok(Object.values(system.get(players[4]).staff).every(id=>!byId.get(id).reception));
  assert.ok(Object.values(system.get(players[5]).staff).every(id=>byId.get(id).reception));
  assert.ok(players.slice(6).every(p=>system.get(p).phase==='emergencyQueue'));
  assert.deepEqual(Object.keys(all.carts),ICU_CART_IDS);
  assert.equal(new Set(players.slice(0,4).map(p=>system.get(p).cartId)).size,4);
  assert.ok(players.slice(4,6).every(p=>!system.get(p).cartId));
  const prior={...system.get(players[4]).staff};
  s.until(()=>system.get(players[4]).phase==='nurseSupport');
  assert.ok(system.get(players[4]).cprSince>0);
  assert.equal(icuBagHome(system.get(players[4]).gear.bag),'backup');
  s.until(()=>system.get(players[5]).events.some(event=>event.resource.startsWith('syringe:backup:')));
  s.until(()=>!!system.get(players[4]).staff.d1,240000);
  assert.notEqual(system.get(players[4]).staff.assistant,prior.assistant);
  assert.equal(system.get(players[4]).staff.nurse,prior.nurse);
  assert.ok(system.get(players[4]).cprSince>0);
  const transfer=system.snapshot().carts[system.get(players[4]).cartId];
  assert.ok(transfer.transport.points[0].x<ICU_SUPPLIES[transfer.id].x-1,'Direct transfer begins beside the previous bed');
  assert.ok(s.packets.some(packet=>Object.values(packet.carts).every(cart=>cart.phase==='bedside')));
});

test('inspectable drawers keep their contents parked and cannot be opened on assigned carts',()=>{
  const s=session(),{system}=s,id=ICU_CART_IDS[0],front=icuSupplyOffset(ICU_SUPPLIES[id],0,.92);
  const player={id:'visitor',...front,y:0};
  assert.equal(system.toggleSupply(player,id,3).ok,true);
  assert.equal(icuDrawerAmount(system.snapshot().carts[id].drawers[3],s.now()+500),1);
  s.advance(500);
  assert.equal(system.toggleSupply(player,id,3).ok,true);
  assert.equal(icuDrawerAmount(system.snapshot().carts[id].drawers[3],s.now()+500),0);
  assert.equal(icuBagHome('bag5'),'backup');
  const patient=s.add('a',ICU_BEDS[0]);
  assert.equal(system.reserve(patient,'1').ok,true);
  s.until(()=>system.get(patient).ready);
  assert.equal(system.condition(patient,'shock').ok,true);
  s.until(()=>system.get(patient).cartId===id);
  assert.equal(system.toggleSupply(player,id,3).error,'ICU_EQUIPMENT_BUSY');
});

test('a crash cart and its nurse wait together when a player enters the planned route',()=>{
  const s=session(),patient=s.add('patient',ICU_BEDS[0]);
  assert.equal(s.system.reserve(patient,'1').ok,true);
  s.until(()=>s.system.get(patient).ready);
  assert.equal(s.system.condition(patient,'shock').ok,true);
  s.until(()=>!!s.system.get(patient).cartId);
  const id=s.system.get(patient).cartId,cart=()=>s.system.snapshot().carts[id];
  const transport=cart().transport;
  const scheduledEnd=transport.end;
  s.until(()=>s.now()>=transport.start+520);
  const obstruction=sampleIcuTransport(transport,s.now()+180);
  s.room.players.set('visitor',{id:'visitor',x:obstruction.x,z:obstruction.z});
  s.advance(150);
  assert.ok(cart().transport.holdAt!==undefined);
  const held=icuCartPosition(s.system.snapshot(),s.now(),id);
  s.advance(1400);
  assert.deepEqual(icuCartPosition(s.system.snapshot(),s.now(),id),held);
  s.room.players.delete('visitor');
  s.advance(100);
  assert.equal(cart().transport.holdAt,undefined);
  assert.ok(cart().transport.end>scheduledEnd);
  s.until(()=>cart().phase==='bedside');
});

test('reserving a bag keeps it in its drawer until pickup, and canceling before contact releases it in place',()=>{
  const s=session(),{system}=s,player=s.add('patient',ICU_BEDS[0]);
  assert.equal(system.reserve(player,'1').ok,true);
  s.until(()=>system.get(player).ready);
  assert.equal(system.condition(player,'arrest').ok,true);
  s.until(()=>!!system.get(player).gear.bag);
  const {cartId,gear}=system.get(player);
  const slot=()=>system.snapshot().carts[cartId].inventory.find(item=>item.id===gear.bag);
  const id=gear.bag,allocation=slot();
  assert.equal(allocation.bed,'1');
  assert.equal(allocation.nurse,system.get(player).staff.nurse);
  assert.equal(allocation.stored,true);
  assert.equal(icuSupplyStored(allocation,allocation.pickupAt-1),true);
  assert.equal(icuSupplyStored(allocation,allocation.pickupAt),false);
  assert.equal(system.condition(player,'normal').ok,true);
  const final=system.snapshot();
  assert.equal(final.resources[id],undefined);
  assert.equal(final.carts[cartId].inventory.find(item=>item.id===id).stored,true);
  assert.ok(!final.staff.find(actor=>actor.id===allocation.nurse).track.some(step=>step.gear===id));
});

test('the board provides only an in-game identity to a nearby player and curtains expose a timed state',()=>{
  const s=session(),{system}=s,b=ICU_BEDS[0],player=s.add('patient',b);
  player.name='Nhân vật';player.accountId='private';
  system.reserve(player,b.id);
  s.until(()=>system.get(player).board.lines===3);
  assert.deepEqual(system.board(player,b.id),{ok:true,board:{name:'Nhân vật',gender:'Nam'}});
  const guest={id:'guest',...b.tasks.curtain,y:0};
  assert.equal(system.toggleCurtain(guest,b.id).ok,true);
  assert.equal(system.snapshot().curtains[b.id].closed,true);
});
