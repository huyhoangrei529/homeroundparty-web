import test from 'node:test';
import assert from 'node:assert/strict';
import {createShop} from '../shop.js';
import {createMissions,configureMilestones,missionPeriod,DAILY_MISSIONS} from '../missions.js';

const principal={profileId:'google_mission_test',accountId:'mission_test'};
const date=Date.parse('2026-12-08T16:40:00Z');
function fixture(initialState={wallets:{}}){
  let now=date,saved,fail=false;
  const state=initialState,notifications=[];
  const persist=()=>{if(fail)throw Error('Write failed');saved=structuredClone(state);};
  const shop=createShop({state,persist,isPrivileged:()=>false});
  shop.start(principal);
  const milestones=configureMilestones([
    {milestoneId:'tie',requiredLevel:2,rewardType:'item',rewardItemId:'formal_tie'},
    {milestoneId:'coins',requiredLevel:3,rewardType:'coins',rewardAmount:4}
  ],shop.catalog);
  const missions=createMissions({state,shop,persist,milestones,clock:()=>now,notify:(_,view,grants)=>notifications.push({view,grants})});
  return {missions,shop,state,notifications,fail:value=>{fail=value;},saved:()=>saved,
    advance:milliseconds=>{now+=milliseconds;return now;},read:()=>missions.snapshot(principal)};
}
function finishEvents(missions){
  for(const id of ['login','cinema','seat','action','media','icu','meditation']){
    assert.equal(missions.record(principal,id),true);
    assert.equal(missions.record(principal,id),false);
  }
  for(let i=0;i<5;i++){
    assert.equal(missions.record(principal,'chat',`request-${i}`),true);
    assert.equal(missions.record(principal,'chat',`request-${i}`),false);
  }
}

test('nine exact rewards total 30 XP and grant the bonus once after 600 seconds',()=>{
  const {missions,read,advance,shop,notifications}=fixture();
  assert.deepEqual(DAILY_MISSIONS.map(({xp})=>xp),[5,3,2,2,3,3,2,5,5]);
  finishEvents(missions);
  assert.equal(read().totalXp,25);
  missions.setPresence(principal,'one',true);
  advance(100_000);missions.setPresence(principal,'two',true);
  advance(300_000);missions.setPresence(null,'one',false);
  advance(199_000);missions.checkpoint();
  assert.equal(read().totalXp,25);
  advance(999);missions.checkpoint();
  assert.equal(read().missions.at(-1).completed,false);
  advance(1);missions.checkpoint();
  assert.equal(read().totalXp,30);
  assert.equal(read().dailyClaimed,true);
  assert.equal(shop.view(principal).coins,60);
  advance(15_000);missions.checkpoint();missions.setPresence(null,'two',false);
  assert.equal(shop.view(principal).walletRevision,1);
  assert.equal(notifications.flatMap(notice=>notice.grants).filter(g=>g.reason==='daily').length,1);
});

test('one atomic completion can grant both rewards and preserve excess experience on restart',()=>{
  const f=fixture();
  f.state.missions[principal.profileId]={totalXp:22,highestRewardedLevel:1,unlocked:[],claimed:[],day:{key:'2026-12-07',progress:{},xp:0,bonus:false,chatIds:[]}};
  finishEvents(f.missions);
  assert.equal(f.read().totalXp,47);
  f.missions.setPresence(principal,'one',true);
  f.advance(600_000);
  f.fail(true);
  assert.throws(()=>f.missions.checkpoint(),/Write failed/);
  assert.equal(f.shop.view(principal).coins,50);
  assert.equal(f.read().totalXp,47);
  f.fail(false);f.missions.checkpoint();
  assert.equal(f.read().totalXp,52);
  assert.equal(f.read().levelXp,2);
  assert.equal(f.shop.view(principal).coins,65);
  assert.equal(f.read().milestones[0].state,'available');
  assert.equal(f.missions.claim(principal,'coins').error,'MILESTONE_LOCKED');
  assert.equal(f.missions.claim(principal,'tie').ok,true);
  const resumed=fixture(f.saved());
  assert.equal(resumed.read().totalXp,52);
  assert.equal(resumed.shop.view(principal).coins,65);
  assert.ok(resumed.shop.view(principal).ownedItems.includes('formal_tie'));
  assert.equal(resumed.missions.claim(principal,'tie').error,'MILESTONE_CLAIMED');
});

test('Vietnam midnight splits attendance, resets daily state and preserves permanent rewards',()=>{
  assert.equal(missionPeriod(Date.parse('2026-12-08T16:59:59.999Z')).key,'2026-12-08');
  assert.equal(missionPeriod(Date.parse('2026-12-08T17:00:00Z')).key,'2026-12-09');
  const {missions,read,advance}=fixture();
  missions.record(principal,'login');
  advance(1_190_000);missions.setPresence(principal,'socket',true);
  advance(15_000);missions.checkpoint();
  assert.equal(read().day,'2026-12-09');
  assert.equal(read().missions.at(-1).progress,5000);
  assert.equal(read().dailyXp,0);assert.equal(read().totalXp,5);
  assert.equal(missions.record(principal,'login'),true);
  assert.equal(read().totalXp,10);
  missions.setPresence(null,'socket',false);
  advance(42_000);missions.checkpoint();
  assert.equal(read().missions.at(-1).progress,5000);
});

test('an unsuccessful final attendance write retries without counting the offline gap',()=>{
  const {missions,read,advance,fail}=fixture();
  missions.setPresence(principal,'first',true);
  advance(12_000);fail(true);
  assert.throws(()=>missions.setPresence(null,'first',false),/Write failed/);
  assert.equal(read().attending,false);
  advance(90_000);fail(false);
  missions.setPresence(principal,'second',true);
  advance(18_000);missions.checkpoint();
  assert.equal(read().missions.at(-1).progress,30_000);
});
