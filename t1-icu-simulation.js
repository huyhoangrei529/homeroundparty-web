import {ICU_BED_TIMING} from './t1-icu-layout.js';

// Fictional event and animation configuration. Times do not represent treatment intervals.
export const ICU_MEDICATION_PROPS={shockMed1:'Diazepam',shockMed2:'Levetiracetam',
  arrestMed1:'Adrenaline',arrestMed2:'Adrenaline',amio1:'Amiodarone',amio2:'Amiodarone'};
export const ICU_CONFIG={
  enterMs:ICU_BED_TIMING.enter,leaveMs:ICU_BED_TIMING.exit,releaseMs:ICU_BED_TIMING.release,monitorHz:12,vitalInterval:12000,compressionMs:570,ventilationMs:930,
  arrestRhythms:['vf','pvt','asystole','pea'],
  taskPriority:{emergency:30,release:20,preparation:10},
  shock:[
    {id:'shockAssess',ms:1800,line:'Kiểm tra tín hiệu.',speaker:'d1'},
    {id:'shockMed1',ms:2700,line:'Diazepam 0,2 mg/kg TM chậm',speaker:'d1',med:true},
    {id:'shockMed2',ms:2600,line:'Levetiracetam 3000 mg TM',speaker:'d2',med:true},
    {id:'recovery',ms:6600,line:'Chỉ số đang ổn định.',speaker:'d2'}
  ],
  arrest:[
    {id:'resuscitation',ms:6000,line:'Bắt đầu cấp cứu hồi sức.',speaker:'d1',bag:true},
    {id:'arrestMed1',ms:5400,line:'1 mg Adrenaline TM/IO',speaker:'d2',med:true},
    {id:'arrestMed2',ms:6100,line:'1 mg Adrenaline lần hai',speaker:'d2',med:true},
    {id:'defibPrep',ms:2800,line:'Chuẩn bị máy khử rung tim',speaker:'d2',cart:true,energy:200},
    {id:'defib1',ms:12000,defib:true,energy:200,shockRhythms:['vf','pvt']},
    {id:'amio1',ms:5400,line:'Amiodarone 300 mg TM/IO',speaker:'d1',med:true,eligible:true},
    {id:'defib2',ms:12000,defib:true,energy:300,shockRhythms:['vf','pvt']},
    {id:'amio2',ms:5400,line:'Amiodarone 150 mg TM/IO',speaker:'d1',med:true,eligible:true},
    {id:'defib3',ms:12000,defib:true,energy:300,shockRhythms:['vf','pvt']},
    {id:'recovery',ms:7400,line:'Đã khôi phục tuần hoàn. Kiểm tra lại.',speaker:'d2'}
  ]
};
// Choreography markers are relative to the assigned NPC action track.
const prepClip=(id,station,ms,flag,attach,markers={},electrode=null)=>({id,station,ms,flag,
  grab:440,lift:720,contact:1480,attach,release:attach+350,...markers,electrode});
export const ICU_PREP=[
  prepClip('gas','gas',1850,2,1460,{grab:310,lift:515,contact:1240,release:1780}),
  prepClip('mask','prepMask',2720,1,2220,{contact:1780}),
  prepClip('tube','prepMask',940,0,700,{grab:160,lift:260,contact:550,release:860}),
  prepClip('cuff','prepMonitor',2740,4,2260),
  prepClip('sensor','prepMonitor',2490,8,2030),
  prepClip('ecg0','prepChest',2070,0,1690,{contact:1350},0),
  prepClip('ecg1','prepChest',2070,0,1690,{contact:1350},1),
  prepClip('ecg2','prepChest',2070,16,1690,{contact:1350},2),
  prepClip('monitor','prepMonitor',1130,32,780,{grab:230,lift:360,contact:705,release:1030}),
  {id:'observe',station:'prepMonitor',ms:2410,flag:0}
];
export const ICU_CUFF_READ_MS=2100;
export const ICU_MONITOR_BOOT_MS=1140;
export const ICU_EXAM={wear:3400,count:3,point:2450,stow:2800,abort:1500};
export const ICU_EXAM_MS=ICU_EXAM.wear+ICU_EXAM.count*ICU_EXAM.point+ICU_EXAM.stow;
export function icuExamFrame(age){
  if(age<ICU_EXAM.wear)return {phase:'wear',t:clampIcu(age/ICU_EXAM.wear)};
  const at=age-ICU_EXAM.wear;
  if(at>=ICU_EXAM.count*ICU_EXAM.point){
    return {phase:'stow',t:clampIcu((at-ICU_EXAM.count*ICU_EXAM.point)/ICU_EXAM.stow)};
  }
  return {phase:'listen',index:Math.floor(at/ICU_EXAM.point),t:(at%ICU_EXAM.point)/ICU_EXAM.point};
}
export function icuPrepProgress(events,time){
  let attachments=0,electrodes=0,pressureAt=null,powerAt=null;
  for(const step of events??[]){
    if(step.at>time)break;
    attachments|=step.flag;
    if(step.electrode!==null)electrodes=Math.max(electrodes,step.electrode+1);
    if(step.flag===32){powerAt=step.at;pressureAt=step.at+ICU_CUFF_READ_MS;}
  }
  return {attachments,electrodes,pressureAt,powerAt};
}
export const icuShockEligible=rhythm=>rhythm==='vf'||rhythm==='pvt';
export const clampIcu=value=>Math.max(0,Math.min(1,value));
const lerp=(a,b,w)=>a+(b-a)*w;
const mix=(from,to,t)=>Object.fromEntries(Object.keys(from).map(k=>[k,lerp(from[k],to[k],t)]));
export function baselineVitals(seed){
  return {hr:68+seed%23,pr:68+seed%23,sys:122+seed%6,dia:81+seed%7,sp:97+seed%3};
}
export function icuVitals(patient,now,config=ICU_CONFIG){
  const base=baselineVitals(patient.seed),age=Math.max(0,now-patient.conditionAt);
  let signal=true,measurable=true,values=base,rhythm='sinus',perfusion=1;
  if(patient.condition==='shock'){
    const t=clampIcu(age/8700);
    values=mix(base,{hr:145,pr:137,sys:67,dia:39,sp:81},t);
    const measured=clampIcu((Math.floor(age/3200)*3200)/8700);
    values.sys=lerp(base.sys,67,measured);values.dia=lerp(base.dia,39,measured);
    signal=t<.94;
    perfusion=1-.73*t;
  }else if(patient.condition==='arrest'){
    const t=clampIcu(age/3000);
    rhythm=patient.rhythm;
    perfusion=1-t;
    values=mix(base,{hr:rhythm==='pvt'?178:rhythm==='pea'?57:0,pr:0,sys:0,dia:0,sp:0},t);
    signal=t<.68;measurable=t<.82;
  }else if(patient.condition==='recovering'){
    const t=clampIcu(age/6000);
    const previous=patient.recoveryFrom??base;
    values=mix(previous,base,t);
    const measured=clampIcu(Math.floor(age/1800)*1800/6000);
    values.sys=lerp(previous.sys,base.sys,measured);values.dia=lerp(previous.dia,base.dia,measured);
    perfusion=.35+.65*t;
    signal=t>.28;measurable=t>.45;
  }else{
    const t=(now-patient.enteredAt)/1000;
    const cuff=Math.sin(Math.floor((now-patient.enteredAt)/config.vitalInterval)*1.8+patient.seed);
    const hr=Math.round(base.hr+2*Math.sin(t*.81+patient.seed));
    values={hr,pr:hr,sys:Math.round(base.sys+cuff*2),dia:Math.round(base.dia+cuff),sp:Math.round(Math.min(100,base.sp+Math.sin(t*.57)))};
  }
  const rounded=Object.fromEntries(Object.entries(values).map(([k,v])=>[k,Math.round(v)]));
  return {...rounded,signal,measurable,rhythm,perfusion,flatEcg:rhythm==='asystole'&&rounded.hr===0,
    alarm:patient.condition==='shock'||patient.condition==='arrest'};
}
export function icuCpr(now,since,config=ICU_CONFIG){
  const compression=30*config.compressionMs,cycle=compression+2*config.ventilationMs,elapsed=Math.max(0,now-since);
  const cycles=Math.floor(elapsed/cycle),position=elapsed%cycle;
  const ventilation=position>=compression;
  return {cycles,compressions:cycles*30+Math.floor(Math.min(position,compression)/config.compressionMs),
    ventilations:cycles*2+(ventilation?Math.floor((position-compression)/config.ventilationMs):0),
    ventilation,phase:ventilation?(position-compression)%config.ventilationMs/config.ventilationMs:position%config.compressionMs/config.compressionMs};
}
export const icuVentilationAmount=cycle=>cycle?.ventilation?Math.sin(Math.PI*cycle.phase)**2:0;

export function icuCprTime(patient,time){
  if(!patient.cprSince)return null;
  const defib=patient.defib;
  const paused=defib?Math.max(0,Math.min(time,defib.resumeAt)-defib.clearAt):0;
  const firstBreath=patient.bagHoldAt??(patient.cprSince+30*ICU_CONFIG.compressionMs);
  const waiting=patient.gear?.bag||patient.bagRetryAt!=null?
    Math.max(0,Math.min(time,(patient.bagAt??Infinity)+850)-firstBreath):0;
  return (patient.handoverAt??time)-paused-waiting;
}
export function icuCprActive(patient,time){
  return Boolean(patient.cprSince)&&patient.handoverAt==null&&
    (!patient.defib||time<patient.defib.clearAt||time>=patient.defib.resumeAt);
}
