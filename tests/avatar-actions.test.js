import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {ACTION_DURATIONS,UPPER_ARM,FOREARM,sampleAvatarAction,solveTwoBone,entersSeatActionSpace,isSeatedGesture} from '../public/js/avatar-actions.js';
import {T1_ACTIONS} from '../public/js/t1-cinema.js';

test('T1 celebrations hold distinct articulated gestures and recover without lower-body motion',()=>{
  const hands=Object.fromEntries(Object.keys(T1_ACTIONS).map(kind=>{
    const pose=sampleAvatarAction(kind,1.65);
    assert.equal(isSeatedGesture(kind),true);
    assert.equal(sampleAvatarAction(kind,0).weight,0);
    assert.ok(sampleAvatarAction(kind,ACTION_DURATIONS[kind]/1000-.09).weight<.06);
    assert.equal(sampleAvatarAction(kind,ACTION_DURATIONS[kind]/1000),null);
    assert.equal(pose.weight,1);
    assert.equal(pose.feet,undefined);
    assert.ok(pose.seatedUpperBody>0);
    return [kind,pose];
  }));
  const {t1Shh:shh,t1Keria:keria,t1Oner:oner,t1Zeus:zeus}=hands;
  assert.equal(shh.hands.length,1);
  assert.ok(shh.hands[0][4]>.98&&shh.fingerPoses[0].curl[1]>.9);
  assert.ok(shh.hands[0][8]<-.9&&shh.fingerPoses[0].curl[0]===0);
  assert.ok(shh.fingerPoses[0].curl.slice(1,4).every(curl=>curl>1));
  assert.ok(keria.fingerPoses[0].curl.slice(0,2).every(value=>value<.05));
  assert.ok(keria.hands[0][1]>keria.hands[1][1]&&keria.fingerPoses[1].curl.every(value=>value>.5));
  assert.ok(keria.hands[0][3]>.9&&keria.hands[0][4]>0&&keria.hands[0][8]>0);
  assert.ok(keria.fingerPoses[0].spread[0]>0&&keria.fingerPoses[0].spread[1]<0);
  assert.ok(oner.hands[0][0]>0&&oner.hands[1][0]<0&&oner.hands[0][2]>oner.hands[1][2]+.1);
  assert.ok(oner.hands[0][3]>0&&oner.hands[1][3]<0&&oner.hands.every(pose=>pose[4]>.7&&pose[8]<-.9));
  assert.ok(oner.fingerPoses.every(pose=>pose.curl.every(value=>value<.2)));
  assert.ok(zeus.hands[0][1]<zeus.hands[1][1]);
  assert.ok(zeus.hands[0][3]>0&&zeus.hands[0][4]<0&&zeus.hands[1][3]<0&&zeus.hands[1][4]>0);
  assert.ok(zeus.fingerPoses[0].spread[4]>0&&zeus.fingerPoses[1].spread[4]<0);
  assert.ok(zeus.fingerPoses.every(pose=>pose.curl[0]<.05&&pose.curl[4]<.05&&pose.curl[1]>.9));
});

test('the action tracks finish and distinguish a salute, a four-cycle wave, and five claps',()=>{
  for(const name of ['greet','wave','clap','dance','jump']){
    assert.ok(sampleAvatarAction(name,0));
    assert.equal(sampleAvatarAction(name,ACTION_DURATIONS[name]/1000),null);
  }
  const salute=sampleAvatarAction('greet',1.4).hands;
  const flick=sampleAvatarAction('greet',2).hands;
  assert.equal(salute.length,1);
  assert.equal(flick.length,1);
  assert.ok(flick[0][0]<salute[0][0]&&flick[0][2]>salute[0][2]);
  for(let cycle=0;cycle<4;cycle++){
    const start=.63+cycle*.52;
    assert.ok(sampleAvatarAction('wave',start+.13).hands[0][3]>sampleAvatarAction('wave',start+.39).hands[0][3]);
  }
  for(let clap=0;clap<5;clap++){
    const contact=sampleAvatarAction('clap',.88+clap*.55).hands;
    assert.ok(Math.abs(contact[0][0]-contact[1][0]+.2)<1e-8);
    assert.equal(contact[0][6],1);
    assert.equal(contact[1][6],-1);
  }
});

test('expressive takeoff and landing have independent planted crouches',()=>{
  const prep=sampleAvatarAction('jump',.22),air=sampleAvatarAction('jump',.66),land=sampleAvatarAction('jump',1.1);
  assert.ok(prep.drop>.1&&land.drop>.08);
  assert.equal(prep.air,0);
  assert.equal(land.air,0);
  assert.ok(air.air>.3&&air.feet.every(foot=>foot[1]>air.air));
  assert.equal(air.hands.length,2);
  assert.equal(ACTION_DURATIONS.jumpControl,ACTION_DURATIONS.jump);
  for(let frame=0;frame<150;frame++){
    assert.deepEqual(sampleAvatarAction('jumpControl',frame/100),sampleAvatarAction('jump',frame/100));
  }
});

test('arm IK reaches the palm contact point through fixed upper-arm and forearm lengths',()=>{
  const start=new Vector3(-.37,1.3852,0);
  const target=new Vector3(...sampleAvatarAction('clap',.88).hands[0].slice(0,3));
  const [shoulder,elbow]=solveTwoBone(start,target,new Vector3(-1,-.55,-.13),UPPER_ARM,FOREARM);
  const elbowOffset=new Vector3(0,-UPPER_ARM,0).applyQuaternion(shoulder);
  const wristOffset=new Vector3(0,-FOREARM,0).applyQuaternion(elbow).applyQuaternion(shoulder);
  assert.ok(Math.abs(elbowOffset.length()-UPPER_ARM)<1e-10);
  assert.ok(Math.abs(wristOffset.length()-FOREARM)<1e-10);
  assert.ok(start.clone().add(elbowOffset).add(wristOffset).distanceTo(target)<1e-9);
});

test('seat action clearance blocks incoming players while leaving an exit and other levels open',()=>{
  const performer={x:0,y:0,z:0};
  assert.equal(entersSeatActionSpace({x:1.3,y:0,z:0},{x:.76,z:0},performer),true);
  assert.equal(entersSeatActionSpace({x:.76,y:0,z:0},{x:.90,z:0},performer),false);
  assert.equal(entersSeatActionSpace({x:1.3,y:1.2,z:0},{x:.76,z:0},performer),false);
});

test('the seated action mask only includes wave, clap and salute',()=>{
  for(const kind of ['wave','clap','greet'])assert.equal(isSeatedGesture(kind),true);
  for(const kind of ['jump','jumpControl','dance','laugh'])assert.equal(isSeatedGesture(kind),false);
  assert.equal(ACTION_DURATIONS.laugh,6500);
  assert.ok(sampleAvatarAction('laugh',3.9).indexPoint>.9);
});
