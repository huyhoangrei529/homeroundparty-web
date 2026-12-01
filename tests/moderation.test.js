import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import proxyaddr from 'proxy-addr';
import {createModeration,OWNER_EMAIL,canonicalIp,trustedClientIp,restrictionExpiry} from '../moderation.js';
import {t1ActionEnabled,t1CinemaSettings} from '../public/js/t1-cinema.js';

const user=(accountId,email)=>({accountId,email,emailVerified:true,name:accountId});
const status=code=>error=>error.code===code;
const hour={unit:'hours',value:1};
const permanent={unit:'permanent'};

test('T1 access and independent action settings default to locked and persist with an audit trail',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eparty-t1-cinema-'));
  try{
    let mod=createModeration({dir});
    const owner=user('t1-owner',OWNER_EMAIL),player=user('t1-player','t1@example.org');
    for(const account of [owner,player])mod.register(account,'192.0.2.34');
    const locked=t1CinemaSettings(mod.t1Cinema());
    assert.equal(locked.open,false);
    assert.ok(Object.values(locked.actions).every(value=>!value));
    const enabled={open:true,actionsEnabled:true,actions:{...locked.actions,t1Shh:true}};
    assert.throws(()=>mod.saveT1Cinema(player,locked,enabled),status('FORBIDDEN'));
    mod.saveT1Cinema(owner,locked,enabled);
    mod=createModeration({dir});
    assert.equal(t1ActionEnabled(mod.t1Cinema(),'t1Shh'),true);
    assert.equal(t1ActionEnabled(mod.t1Cinema(),'t1Zeus'),false);
    assert.equal(t1ActionEnabled({...mod.t1Cinema(),actionsEnabled:false},'t1Shh'),false);
    assert.equal(t1ActionEnabled({...mod.t1Cinema(),open:false},'t1Shh'),false);
    assert.equal(mod.list(owner,'audit').items[0].action,'t1_cinema_settings');
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('server-derived IPs normalize IPv4-mapped IPv6 and ignore untrusted forwarding',()=>{
  assert.equal(canonicalIp('::ffff:192.0.2.15'),'192.0.2.15');
  assert.equal(canonicalIp('2001:0DB8:0:0:0:0:0:15'),'2001:db8::15');
  const headers={'x-forwarded-for':'192.0.2.17, 2001:db8::15'};
  assert.equal(trustedClientIp({headers,socket:{remoteAddress:'192.0.2.20'}},proxyaddr.compile([])),'192.0.2.20');
  assert.equal(trustedClientIp({headers,socket:{remoteAddress:'::1'}},proxyaddr.compile(['::1/128'])),'2001:db8::15');
});
test('durations use server timestamps and normalize end-of-month values',()=>{
  const now=Date.UTC(2026,0,31,15);
  assert.equal(restrictionExpiry({unit:'months',value:1},now),Date.UTC(2026,1,28,15));
  assert.equal(restrictionExpiry({unit:'weeks',value:2},now),Date.UTC(2026,1,14,15));
  assert.equal(restrictionExpiry({unit:'custom',until:'2045-12-31T00:00:00Z'},now),Date.UTC(2045,11,31));
  assert.equal(restrictionExpiry(permanent,now),null);
  assert.throws(()=>restrictionExpiry({unit:'custom',until:'2023-12-31T00:00:00Z'},now),status('INVALID_DURATION'));
});
test('scheduled and ended events, equipment choices and delegation survive a database reload',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eparty-event-persist-'));
  try{
    const owner=user('event-owner',OWNER_EMAIL),player=user('event-player','event@example.org');
    let mod=createModeration({dir});
    mod.register(owner,'192.0.2.12');
    mod.register(player,'192.0.2.13');
    const at=Date.now(),enabled={id:'schedule-test',startsAt:at+30_000,expiresAt:at+330_000,
      createdBy:owner.accountId,updatedBy:owner.accountId,createdAt:at,updatedAt:at};
    const settings={items:{t1_glasses:enabled},cinemas:{rap1:false}};
    mod.saveEventChange(owner,'schedule','t1_glasses',null,enabled,settings);
    mod.mutate(owner,{action:'event_delegate',targetId:player.accountId,permissions:['end']});
    const trial={until:enabled.expiresAt,active:true,scheduleId:enabled.id};
    mod.saveEventTrial(player.accountId,'t1_glasses',trial);
    mod=createModeration({dir});
    assert.deepEqual(mod.eventSettings(),settings);
    assert.deepEqual(mod.eventTrial(player.accountId,'t1_glasses'),trial);
    assert.throws(()=>mod.saveEventChange(player,'trial','t1_glasses',enabled,enabled,settings),status('FORBIDDEN'));
    assert.deepEqual(mod.eventPermissions(player),['end']);
    assert.equal(mod.role(player),'player');
    assert.throws(()=>mod.mutate(player,{action:'event_delegate',targetId:player.accountId,permissions:['open']}),status('FORBIDDEN'));
    const disabled={...enabled,endedAt:at+60_000,updatedBy:player.accountId};
    mod.saveEventChange(player,'end','t1_glasses',enabled,disabled,{...settings,items:{t1_glasses:disabled}});
    mod=createModeration({dir});
    assert.deepEqual(mod.eventSettings().items.t1_glasses,disabled);
    assert.deepEqual(mod.eventTrial(player.accountId,'t1_glasses'),trial);
    assert.equal(mod.list(owner,'audit').items[0].action,'event_end');
    const transitions=[
      {itemId:'t1_glasses',scheduleId:enabled.id,phase:'activated',at:enabled.startsAt},
      {itemId:'t1_glasses',scheduleId:enabled.id,phase:'expired',at:enabled.expiresAt}
    ];
    mod.recordEventTransitions(transitions);
    mod=createModeration({dir});
    mod.recordEventTransitions(transitions);
    assert.deepEqual(mod.list(owner,'audit').items.slice(0,3).map(row=>row.action),
      ['event_expired','event_activated','event_end']);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('persistent role bindings, evidence, expiry, audit and independent combined bans',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'eparty-moderation-test-'));
  try{
    let mod=createModeration({dir});
    const owner=user('owner123',OWNER_EMAIL), admin=user('staff123','staff@example.org');
    const player=user('player123','player@example.org'), other=user('other123','other@example.org');
    const ip='2001:db8::15', newIp='192.0.2.11';
    for(const account of [owner,admin,player,other])mod.register(account,ip);
    mod.register(user('duplicate',OWNER_EMAIL),newIp);
    assert.equal(mod.role(owner),'owner');assert.equal(mod.role(user('duplicate',OWNER_EMAIL)),'player');
    assert.throws(()=>mod.mutate(other,{action:'administrator',targetId:admin.accountId,grant:true}),status('FORBIDDEN'));
    mod.mutate(owner,{action:'administrator',targetId:admin.accountId,grant:true});
    assert.equal(mod.role(admin),'admin');
    assert.throws(()=>mod.list(admin,'audit'),status('OWNER_ONLY'));
    assert.throws(()=>mod.list(admin,'accounts',{admin:'1'}),status('OWNER_ONLY'));
    assert.throws(()=>mod.mutate(admin,{action:'administrator',targetId:other.accountId,grant:true}),status('OWNER_ONLY'));
    assert.throws(()=>mod.mutate(admin,{action:'create',targetId:owner.accountId,type:'account',reason:'Invalid target',duration:hour}),status('OWNER_PROTECTED'));
    const known=mod.recordReport({category:'chat',targetId:player.accountId,targetIp:ip,reporterId:other.accountId,
      targetName:'Reported player',messageId:'message-1',evidence:[{message:'Original content',at:Date.now(),reported:true}]});
    const bugReport=mod.recordReport({category:'bug',description:'A blank screen',reporterId:other.accountId});
    const contact=mod.recordReport({category:'contact',message:'Screen feedback',reporterId:other.accountId});
    for(const [category,ids] of [['bug',[bugReport]],['contact',[contact]],['chat',[known]],['inbox',[contact,bugReport]]]){
      assert.deepEqual(mod.list(admin,'reports',{category}).items.map(report=>report.id),ids);
    }
    assert.throws(()=>mod.list(other,'reports',{category:'bug'}),status('FORBIDDEN'));
    mod.mutate(admin,{action:'report_status',reportId:known,status:'review'});
    const combined={action:'create',type:'combined',reportId:known,reason:'Repeated abuse',
      duration:hour,ipDuration:{unit:'minutes',value:1},expectedIp:ip};
    assert.throws(()=>mod.mutate(admin,combined),status('CONFIRM_REQUIRED'));
    assert.throws(()=>mod.mutate(admin,{...combined,confirmed:true,expectedIp:newIp}),status('IP_CHANGED'));
    const ids=mod.mutate(admin,{...combined,confirmed:true}).ids;
    assert.deepEqual(mod.list(admin,'restrictions',{category:'combined'}).items.length,2);
    assert.equal(mod.access(player,newIp)?.type,'account');
    assert.equal(mod.access(other,ip)?.type,'ip');
    assert.equal(mod.access(other,newIp),null);
    assert.equal(mod.access(owner,ip),null);
    assert.equal(mod.access(null,ip)?.type,'ip');
    mod.mutate(admin,{action:'revoke',id:ids[1]});
    assert.equal(mod.access(other,ip),null);
    assert.equal(mod.access(player,ip)?.type,'account');
    assert.throws(()=>mod.mutate(admin,{action:'update',id:ids[0],reason:'Updated',duration:permanent}),status('CONFIRM_REQUIRED'));
    mod.mutate(admin,{action:'update',id:ids[0],reason:'Updated',duration:permanent,confirmed:true});
    assert.equal(mod.access(player,newIp).expiresAt,null);
    const mute=mod.mutate(admin,{action:'create',type:'chat',targetId:other.accountId,reason:'Spam',duration:{unit:'minutes',value:1}}).ids[0];
    assert.equal(mod.chatRestriction(other)?.type,'chat');
    assert.equal(mod.access(other,newIp),null);
    mod.mutate(owner,{action:'administrator',targetId:admin.accountId,grant:false});
    mod=createModeration({dir});
    assert.equal(mod.role(owner),'owner');assert.equal(mod.role(admin),'player');
    assert.equal(mod.list(owner,'report',{id:known}).evidence[0].message,'Original content');
    assert.equal(mod.list(owner,'restrictions',{q:'player@example.org',category:'permanent'}).items.length,1);
    assert.ok(mod.list(owner,'audit').items.some(row=>row.before?.[0]?.type==='account'&&row.after[0].expiresAt===null));
    assert.equal(mod.chatRestriction(other,Date.now()+61_000),null);
    assert.equal(mod.list(owner,'restrictions',{q:mute}).items.length,1);
    const encrypted=fs.readFileSync(path.join(dir,'moderation.db'));
    assert.equal(encrypted.includes('player@example.org'),false);
    assert.equal(encrypted.includes('Original content'),false);
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
