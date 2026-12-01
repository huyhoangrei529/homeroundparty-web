import test from 'node:test';
import assert from 'node:assert/strict';
import {PRONE_RISE_MS,postureTimeline,postureBusy,postureTarget,samplePosture,sampleProneTransition,crawlRouteClear} from '../public/js/character-postures.js';

test('posture snapshots preserve the wait for a chair exit and the rise between floor poses',()=>{
  const floor=postureTimeline(null,'floor',1000,430);
  assert.deepEqual(samplePosture(floor,1429),{prone:0,floor:0});
  assert.equal(postureBusy(floor,1650),true);
  assert.equal(postureTarget(floor),'floor');
  assert.deepEqual(samplePosture(floor,floor.at(-1).end),{prone:0,floor:1});
  const prone=postureTimeline(floor,'prone',2400);
  assert.deepEqual(samplePosture(prone,2400),{prone:0,floor:1});
  assert.deepEqual(samplePosture(prone,prone[0].end),{prone:0,floor:0});
  const proneAt=prone.at(-1).end;
  assert.deepEqual(samplePosture(prone,proneAt),{prone:1,floor:0});
  assert.equal(postureBusy(prone,proneAt),false);
  const recovery=postureTimeline(prone,'standing',proneAt);
  assert.equal(recovery[0].end-recovery[0].start,PRONE_RISE_MS);
});

test('prone entry plants both palms and recovery transfers support to the knees before standing',()=>{
  assert.equal(sampleProneTransition(true,0).floorHands,0);
  assert.equal(sampleProneTransition(true,.53).floorHands,1);
  const fromFloor=sampleProneTransition(false,.31),onKnees=sampleProneTransition(false,.70);
  assert.equal(fromFloor.floorHands,1);
  assert.equal(onKnees.kneeHands,1);
  assert.ok(onKnees.pitch>0&&onKnees.pelvis>fromFloor.pelvis);
  assert.equal(sampleProneTransition(false,1).kneeHands,0);
  assert.equal(sampleProneTransition(false,1).pitch,0);
});

test('crawl sweeps the head and feet during movement and turning',()=>{
  const clearWall=(x,z,r)=>Math.abs(x)+r>1.35;
  assert.equal(crawlRouteClear(0,0,0,0,1.4,0,clearWall),true);
  assert.equal(crawlRouteClear(.3,0,0,.3,0,Math.PI/2,clearWall),false);
  assert.equal(crawlRouteClear(0,0,0,0,3,0,(_x,z,r)=>Math.abs(z-1.4)<r+.06),false);
});
