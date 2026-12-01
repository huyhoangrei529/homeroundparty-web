import fs from 'node:fs';
import path from 'node:path';
import {createCipheriv, createDecipheriv, randomBytes, randomUUID} from 'node:crypto';
import ipaddr from 'ipaddr.js';
import proxyaddr from 'proxy-addr';
import {cleanText} from './public/js/shared.js';
import {EVENT_PERMISSIONS} from './public/js/event-items.js';

export const OWNER_EMAIL='phamhuyhoang48692003@gmail.com';
const DAY=86_400_000, NETWORK_RETENTION=30*DAY, EVIDENCE_RETENTION=90*DAY;
const statuses=['pending','review','resolved','dismissed'];
const types=['chat','account','ip'];
const member=id=>'user:'+id;
const invalid=(code='INVALID_ACTION',status=400)=>Object.assign(new Error(code),{status,code});

export function canonicalIp(value){
  if(typeof value!=='string'||!ipaddr.isValid(value))return '';
  const address=ipaddr.process(value);
  return address.kind()==='ipv6'?address.toRFC5952String():address.toString();
}

export function trustedClientIp(req,trust){
  return canonicalIp(proxyaddr(req,trust));
}

export function restrictionExpiry(duration,now){
  if(duration?.unit==='permanent')return null;
  if(duration?.unit==='custom'){
    const end=typeof duration.until==='string'?Date.parse(duration.until):NaN;
    if(Number.isFinite(end)&&end>now)return end;
    throw invalid('INVALID_DURATION');
  }
  const amount=Number(duration?.value);
  if(!Number.isSafeInteger(amount)||amount<1)throw invalid('INVALID_DURATION');
  if(duration.unit==='months'){
    const date=new Date(now), day=date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth()+amount);
    const lastDay=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
    date.setUTCDate(Math.min(day,lastDay));
    if(Number.isFinite(date.getTime()))return date.getTime();
    throw invalid('INVALID_DURATION');
  }
  const units={minutes:60_000,hours:3_600_000,days:DAY,weeks:7*DAY};
  const millis=Object.hasOwn(units,duration.unit)?units[duration.unit]*amount:NaN;
  if(!Number.isFinite(new Date(now+millis).getTime()))throw invalid('INVALID_DURATION');
  return now+millis;
}

function statusOf(row,now){
  return row.revokedAt?'revoked':row.expiresAt!==null&&row.expiresAt<=now?'expired':'active';
}

function noticeOf(row,now){
  if(!row)return null;
  return {
    type:row.type,reason:row.reason,startsAt:row.startsAt,expiresAt:row.expiresAt,
    remainingMs:row.expiresAt===null?null:Math.max(0,row.expiresAt-now)
  };
}

export function createModeration({dir,profileName=()=>'',legacyReports=[]}){
  const filename=path.join(dir,'moderation.db'),keyFilename=path.join(dir,'moderation.key');
  let key;
  try{key=fs.readFileSync(keyFilename);}
  catch(error){
    if(error.code!=='ENOENT'||fs.existsSync(filename))throw error;
    try{fs.writeFileSync(keyFilename,randomBytes(32),{flag:'wx',mode:0o600});}
    catch(writeError){if(writeError.code!=='EEXIST')throw writeError;}
    key=fs.readFileSync(keyFilename);
  }
  if(key.length!==32)throw new Error('Invalid moderation encryption key');
  let db={owner:null,users:{},restrictions:[],reports:[],audit:[]};
  if(fs.existsSync(filename)){
    const buffer=fs.readFileSync(filename);
    const decipher=createDecipheriv('aes-256-gcm',key,buffer.subarray(0,12));
    decipher.setAuthTag(buffer.subarray(12,28));
    db=JSON.parse(Buffer.concat([decipher.update(buffer.subarray(28)),decipher.final()]));
  }else if(legacyReports.length){
    db.reports=legacyReports.map(report=>({
      id:report.id,category:'bug',status:'pending',reporterName:report.playerName||'Khách',
      reporterId:null,description:report.description,images:report.images||[],roomId:report.roomId,
      createdAt:Date.parse(report.createdAt)||Date.now()
    }));
    save(db);
  }

  function save(next){
    const nonce=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,nonce);
    const data=Buffer.concat([cipher.update(JSON.stringify(next),'utf8'),cipher.final()]);
    const temporary=filename+'.'+randomUUID()+'.tmp';
    try{
      fs.writeFileSync(temporary,Buffer.concat([nonce,cipher.getAuthTag(),data]),{flag:'wx',mode:0o600});
      const fd=fs.openSync(temporary,'r+');
      try{fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
      fs.renameSync(temporary,filename);
    }finally{try{fs.unlinkSync(temporary);}catch(error){if(error.code!=='ENOENT')throw error;}}
    db=next;
  }

  function role(account){
    if(!account)return 'guest';
    if(db.owner===account.accountId)return 'owner';
    return db.users[member(account.accountId)]?.admin?'admin':'player';
  }
  function isPrivileged(account){return ['owner','admin'].includes(role(account));}
  function eventPermissions(account){
    if(!account)return [];
    return isPrivileged(account)?Object.keys(EVENT_PERMISSIONS):db.eventDelegates?.[member(account.accountId)]??[];
  }
  function eventDelegates(actor){
    if(!isPrivileged(actor))return [];
    return Object.entries(db.eventDelegates??{}).map(([id,permissions])=>({
      ...registered(id.slice(5)),permissions
    }));
  }

  function registered(id){
    const user=db.users[member(id)];
    if(!user)return null;
    return {id:user.id,email:user.email,name:profileName(user.id)||user.name,admin:!!user.admin};
  }
  function profile(account){
    return account?registered(account.accountId):null;
  }

  function recordPolicyAcceptance(account,version,acceptedAt){
    const id=member(account.accountId), user=db.users[id];
    if(!account.emailVerified||!user)throw invalid('FORBIDDEN',403);
    // Keep the latest acceptance per published version in the encrypted store.
    const policyAcceptances={...user.policyAcceptances,[version]:acceptedAt};
    save({...db,users:{...db.users,[id]:{...user,policyAcceptances}}});
  }

  function register(account,ip){
    const now=Date.now(), old=db.users[member(account.accountId)];
    const isOwner=account.emailVerified&&account.email===OWNER_EMAIL&&!db.owner;
    if(isOwner||!old||old.email!==account.email||old.name!==account.name||old.ip!==ip||now-old.seenAt>DAY){
      const next=structuredClone(db);
      if(isOwner)next.owner=account.accountId;
      next.users[member(account.accountId)]={
        ...old,id:account.accountId,email:account.email,name:account.name,
        ...(ip?{ip,seenAt:now}:{})
      };
      save(next);
    }
  }

  let active=new Map(), indexedUntil=0;
  function matching(type,key,now){
    if(now>=indexedUntil){
      indexedUntil=Infinity;
      active=new Map();
      for(const row of db.restrictions){
        if(statusOf(row,now)!=='active')continue;
        if(row.expiresAt!==null)indexedUntil=Math.min(indexedUntil,row.expiresAt);
        const index=row.type+':'+(row.type==='ip'?row.ip:row.targetId);
        const previous=active.get(index);
        if(!previous||(row.expiresAt??Infinity)>=(previous.expiresAt??Infinity))active.set(index,row);
      }
    }
    return active.get(type+':'+key);
  }
  function access(account,ip,now=Date.now()){
    if(role(account)==='owner')return null;
    return noticeOf((account&&matching('account',account.accountId,now))||matching('ip',ip,now),now);
  }
  function chatRestriction(account,now=Date.now()){
    return account&&role(account)!=='owner'?noticeOf(matching('chat',account.accountId,now),now):null;
  }

  function recordReport(info){
    if(info.messageId){
      const duplicate=db.reports.find(row=>row.reporterId===info.reporterId&&row.messageId===info.messageId);
      if(duplicate)throw invalid('DUPLICATE_REPORT',409);
    }
    const report={...info,id:randomUUID(),status:'pending',createdAt:Date.now()};
    const next={...db,reports:[...db.reports,report]};
    save(next);
    return report.id;
  }

  function pendingAiReport(){
    return db.reports.find(report=>report.category==='chat'&&report.ai?.status==='pending'&&!report.purgedAt);
  }

  function saveAiReview(id,result){
    const report=db.reports.find(row=>row.id===id);
    if(!report||report.purgedAt||report.ai?.status!=='pending')return;
    save({...db,reports:db.reports.map(row=>row===report?
      {...row,ai:{...result,updatedAt:Date.now()}}:row)});
  }

  function recordPlayback(actor,action,roomId,before,after){
    if(!isPrivileged(actor))throw invalid('FORBIDDEN',403);
    const next={...db,audit:[...db.audit]};
    audit(next,actor,'playback_'+action,Date.now(),{reason:roomId,before,after});
    save(next);
  }

  function recordCinemaEffects(actor,roomId,action,rank,before,after,config){
    const next={...db,audit:[...db.audit]};
    if(config)next.cinemaEffects={...db.cinemaEffects,[roomId]:config};
    audit(next,actor,'cinema_fx_'+action,Date.now(),{reason:roomId,before,after});
    next.audit.at(-1).rank=rank;
    save(next);
  }

  function saveEventChange(actor,action,target,before,after,settings){
    if(!isPrivileged(actor)&&(!['schedule','end'].includes(action)||!eventPermissions(actor).length)){
      throw invalid('FORBIDDEN',403);
    }
    const next={...db,audit:[...db.audit],eventSettings:settings??db.eventSettings};
    audit(next,actor,'event_'+action,Date.now(),{reason:target,before,after});
    save(next);
  }
  function recordEventTransitions(transitions){
    const recorded={...db.eventTransitions};
    const next={...db,eventTransitions:recorded,audit:[...db.audit]};
    for(const {itemId,scheduleId,phase,at} of transitions){
      const previous=recorded[itemId]?.scheduleId===scheduleId?recorded[itemId]:{};
      if(previous[phase]===at)continue;
      recorded[itemId]={...previous,scheduleId,[phase]:at};
      audit(next,{accountId:'system'},'event_'+phase,at,{reason:itemId,after:{scheduleId}});
    }
    if(next.audit.length!==db.audit.length)save(next);
  }
  function saveT1Cinema(actor,before,after){
    if(!isPrivileged(actor))throw invalid('FORBIDDEN',403);
    const next={...db,audit:[...db.audit],t1Cinema:after};
    audit(next,actor,'t1_cinema_settings',Date.now(),{reason:'Rạp T1',before,after});
    save(next);
  }
  function eventTrial(accountId,item){
    return db.eventTrials?.[member(accountId)]?.[item]??null;
  }
  function saveEventTrial(accountId,item,value){
    const id=member(accountId),now=Date.now();
    const entries=Object.entries(db.eventTrials??{}).flatMap(([key,trials])=>{
      const live=Object.fromEntries(Object.entries(trials).filter(([,trial])=>trial.until>now));
      return Object.keys(live).length?[[key,live]]:[];
    });
    const eventTrials=Object.fromEntries(entries);
    eventTrials[id]={...eventTrials[id],[item]:value};
    save({...db,eventTrials});
  }
  function eventSettings(){
    const settings=db.eventSettings;
    if(!settings)return;
    const items=Object.fromEntries(Object.entries(settings.items??{}).map(([id,item])=>{
      if(!item?.enabled||item.id)return [id,item?.id?item:null];
      const record=db.audit.findLast(row=>row.action==='event_trial'&&row.reason===id&&row.after?.enabled);
      return [id,record?{id:record.id,startsAt:record.at,expiresAt:record.at+item.minutes*60_000,
        createdAt:record.at,updatedAt:record.at,createdBy:record.actorId,updatedBy:record.actorId}:null];
    }));
    return {...settings,items};
  }

  function removeExpiredEvidence(){
    const now=Date.now();
    let changed=false;
    const next=structuredClone(db);
    for(const user of Object.values(next.users)){
      if(user.ip&&now-user.seenAt>NETWORK_RETENTION){delete user.ip;delete user.seenAt;changed=true;}
    }
    for(const report of next.reports){
      if(!report.purgedAt&&['resolved','dismissed'].includes(report.status)&&report.closedAt<now-EVIDENCE_RETENTION){
        for(const key of ['images','evidence','description','targetIp','message','ai'])delete report[key];
        report.purgedAt=now;
        changed=true;
      }
    }
    if(changed)save(next);
  }
  removeExpiredEvidence();
  const retention=setInterval(()=>{try{removeExpiredEvidence();}catch(error){console.error('Moderation retention failed',error.code||error.name);}},DAY);
  retention.unref();

  function audit(next,actor,action,at,{targetId=null,reason='',before=null,after=null,ids=[]}={}){
    next.audit.push({id:randomUUID(),actorId:actor.accountId,actorName:profile(actor)?.name,
      targetId,action,at,reason,before,after,restrictionIds:ids});
  }

  function mutate(actor,input){
    const actorRole=role(actor), now=Date.now();
    if(!isPrivileged(actor))throw invalid('FORBIDDEN',403);
    const next=structuredClone(db), action=input?.action;
    const owns=()=>{if(actorRole!=='owner')throw invalid('OWNER_ONLY',403);};
    function checkOwner(id){if(next.owner&&id===next.owner)throw invalid('OWNER_PROTECTED',403);}
    const reason=cleanText(input?.reason,1000);
    const report=input?.reportId?next.reports.find(item=>item.id===input.reportId):null;
    let result={};
    if(action==='administrator'){
      owns();
      const user=next.users[member(input.targetId)];
      if(!user||typeof input.grant!=='boolean')throw invalid('UNKNOWN_ACCOUNT');
      checkOwner(user.id);
      if(!!user.admin===input.grant)return {ok:true};
      audit(next,actor,input.grant?'admin_granted':'admin_revoked',now,{targetId:user.id,
        before:{admin:!!user.admin},after:{admin:input.grant}});
      user.admin=input.grant;
    }else if(action==='event_delegate'){
      const user=next.users[member(input.targetId)];
      if(!user)throw invalid('UNKNOWN_ACCOUNT');
      checkOwner(user.id);
      if(user.admin||!Array.isArray(input.permissions)||
          input.permissions.some(key=>typeof key!=='string'||!Object.hasOwn(EVENT_PERMISSIONS,key)))throw invalid();
      const delegates=next.eventDelegates??={};
      const id=member(user.id),before=delegates[id]??[],after=[...new Set(input.permissions)];
      if(after.length)delegates[id]=after;
      else delete delegates[id];
      audit(next,actor,'event_delegate',now,{targetId:user.id,before,after});
    }else if(action==='report_status'){
      if(!report||!statuses.includes(input.status))throw invalid('INVALID_REPORT');
      const before=report.status;
      report.status=input.status;
      report.closedAt=['resolved','dismissed'].includes(input.status)?now:null;
      audit(next,actor,'report_status',now,{targetId:report.targetId,reason,
        before:{id:report.id,status:before},after:{id:report.id,status:input.status}});
    }else if(action==='ai_decision'){
      if(!report||report.ai?.status!=='completed'||!['accepted','rejected'].includes(input.decision))throw invalid('INVALID_REPORT');
      const before=report.aiDecision||null;
      report.aiDecision={decision:input.decision,reason,actor:actor.accountId,at:now};
      audit(next,actor,'ai_decision',now,{targetId:report.targetId,reason,
        before,after:{...report.aiDecision,id:report.id}});
    }else if(action==='create'){
      const requested=input.type==='combined'?['account','ip']:[input.type];
      if(requested.some(type=>!types.includes(type))||reason.trim().length<3)throw invalid('INVALID_RESTRICTION');
      if(input.reportId&&!report)throw invalid('INVALID_REPORT');
      const targetId=report?.targetId??input.targetId;
      const target=registered(targetId);
      if(!target||report&&report.targetId!==targetId)throw invalid('UNKNOWN_ACCOUNT');
      checkOwner(targetId);
      const observed=next.users[member(targetId)];
      const ip=report?report.targetIp:observed.seenAt>now-NETWORK_RETENTION?observed.ip:null;
      if(requested.includes('ip')&&!ip)throw invalid('NO_OBSERVED_IP');
      if(requested.includes('ip')&&input.confirmed!==true)throw invalid('CONFIRM_REQUIRED');
      if(requested.includes('ip')&&input.expectedIp!==ip)throw invalid('IP_CHANGED',409);
      const group=requested.length>1?randomUUID():null;
      const rows=requested.map(type=>{
        const duration=restrictionExpiry(type==='ip'&&group&&!input.sameDuration?input.ipDuration:input.duration,now);
        if(duration===null&&input.confirmed!==true)throw invalid('CONFIRM_REQUIRED');
        return {id:randomUUID(),type,targetId,playerName:target.name,email:target.email,
          ...(type==='ip'?{ip}:{}),group,reason,actorId:actor.accountId,actorName:profile(actor)?.name,
          reportId:report?.id||null,startsAt:now,expiresAt:duration,revokedAt:null};
      });
      next.restrictions.push(...rows);
      result={ids:rows.map(row=>row.id)};
      audit(next,actor,group?'combined_created':requested[0]+'_created',now,
        {targetId,reason,after:rows.map(row=>({...row})),ids:result.ids});
    }else if(action==='update'||action==='revoke'||action==='revoke_group'){
      const row=next.restrictions.find(record=>record.id===input.id);
      if(!row)throw invalid('UNKNOWN_RESTRICTION',404);
      checkOwner(row.targetId);
      const rows=action==='revoke_group'&&row.group
        ?next.restrictions.filter(record=>record.group===row.group&&statusOf(record,now)==='active')
        :[row];
      if(!rows.length||rows.some(item=>statusOf(item,now)!=='active'))throw invalid('RESTRICTION_INACTIVE',409);
      if(action==='revoke_group'&&(!row.group||input.confirmed!==true))throw invalid('CONFIRM_REQUIRED');
      const before=rows.map(item=>({...item}));
      if(action==='update'){
        if(reason.trim().length<3)throw invalid('INVALID_RESTRICTION');
        const expiresAt=input.duration?restrictionExpiry(input.duration,now):row.expiresAt;
        if(input.duration&&(expiresAt===null||row.type==='ip')&&input.confirmed!==true)throw invalid('CONFIRM_REQUIRED');
        row.expiresAt=expiresAt;
        row.reason=reason;
        row.editedAt=now;
      }else for(const item of rows)item.revokedAt=now;
      audit(next,actor,action,now,{targetId:row.targetId,reason,before,
        after:rows.map(item=>({...item})),ids:rows.map(item=>item.id)});
    }else throw invalid();
    save(next);
    indexedUntil=0;
    return {ok:true,...result};
  }

  function page(rows,query){
    const offset=Number(query.offset)||0;
    if(!Number.isSafeInteger(offset)||offset<0)throw invalid();
    return {items:rows.slice(offset,offset+40),total:rows.length};
  }
  function list(actor,section,query={}){
    if(!isPrivileged(actor))throw invalid('FORBIDDEN',403);
    const now=Date.now(), search=String(query.q||'').slice(0,150).toLowerCase();
    const matches=(...values)=>!search||values.some(value=>String(value||'').toLowerCase().includes(search));
    if(section==='reports'){
      const category=['chat','contact','bug'].includes(query.category)?query.category:null;
      return page([...db.reports].reverse().filter(row=>
        (category?row.category===category:row.category!=='chat')&&
        matches(row.id,row.reporterName,row.targetName,row.description,row.message)).map(row=>({
          id:row.id,category:row.category,status:row.status,reporterName:row.reporterName,
          targetName:row.targetName,createdAt:row.createdAt
        })),query);
    }
    if(section==='report'){
      const report=db.reports.find(row=>row.id===query.id);
      if(!report)throw invalid('INVALID_REPORT',404);
      const canAct=!!report.targetId&&report.targetId!==db.owner;
      return {...report,targetIp:canAct?report.targetIp:undefined,canAct};
    }
    if(section==='accounts'){
      const owner=role(actor)==='owner';
      if(query.admin==='1'&&!owner)throw invalid('OWNER_ONLY',403);
      return page(Object.values(db.users).filter(row=>row.id!==db.owner&&(query.admin!=='1'||row.admin))
        .map(row=>({...registered(row.id),admin:owner?!!row.admin:undefined,
          ip:row.seenAt>now-NETWORK_RETENTION?row.ip:undefined}))
        .filter(row=>matches(row.id,row.email,row.name)),query);
    }
    if(section==='restrictions'){
      const category=query.category||'all';
      const rows=db.restrictions.map(row=>({...row,status:statusOf(row,now),remainingMs:noticeOf(row,now).remainingMs}));
      const groupCounts=new Map();
      for(const row of rows)if(row.group&&row.status==='active')groupCounts.set(row.group,(groupCounts.get(row.group)||0)+1);
      return page(rows.reverse().filter(row=>
        (!types.includes(query.type)||row.type===query.type)&&
        (category==='all'||
          (category==='active'?row.status==='active':
            category==='permanent'?row.status==='active'&&row.expiresAt===null:
            category==='combined'?row.status==='active'&&groupCounts.get(row.group)===2:
              ['expired','revoked'].includes(category)?row.status===category:
                row.status==='active'&&row.type===category))&&
        matches(row.playerName,row.targetId,row.email,row.id,row.group,profileName(row.targetId))),query);
    }
    if(section==='audit'){
      if(role(actor)!=='owner')throw invalid('OWNER_ONLY',403);
      const rows=new Map(db.restrictions.map(row=>[row.id,row]));
      return page([...db.audit].reverse().map(entry=>({...entry,
        enforcement:entry.restrictionIds.map(id=>({id,status:statusOf(rows.get(id),now)}))})),query);
    }
    throw invalid();
  }

  return {access,chatRestriction,register,role,isPrivileged,profile,recordReport,mutate,list,registered,
    pendingAiReport,saveAiReview,recordPlayback,recordCinemaEffects,cinemaEffects:()=>db.cinemaEffects,
    recordPolicyAcceptance,saveEventChange,eventTrial,saveEventTrial,
    eventSettings,eventPermissions,eventDelegates,recordEventTransitions,saveT1Cinema,t1Cinema:()=>db.t1Cinema};
}
