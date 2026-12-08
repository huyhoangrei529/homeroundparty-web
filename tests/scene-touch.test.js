import test from 'node:test';
import assert from 'node:assert/strict';
import {createSceneTouch,joystickInput,planTapRoute} from '../public/js/scene-touch.js';

test('joystick keeps sprint active through a narrow hysteresis band and clamps the visible handle',()=>{
  assert.equal(joystickInput(4,1,40,false).moving,false);
  assert.equal(joystickInput(39,0,40,false).fast,false);
  assert.equal(joystickInput(39,0,40,true).fast,true);
  assert.equal(joystickInput(35,0,40,true).fast,false);
  assert.equal(joystickInput(70,0,40,false).x,40);
});

test('tap navigation rejects blocked and exterior goals and finds a route around static obstacles',()=>{
  const start={x:0,z:0},goal={x:3,z:0},bounds={minX:-4,maxX:4,minZ:-3,maxZ:3};
  const blocked=(x,z)=>x>.9&&x<2.1&&Math.abs(z)<.7;
  assert.deepEqual(planTapRoute(start,{x:.5,z:0},blocked,bounds),[{x:.5,z:0}]);
  assert.equal(planTapRoute(start,{x:1.5,z:0},blocked,bounds),null);
  assert.equal(planTapRoute(start,{x:4.5,z:0},blocked,bounds),null);
  const detour=planTapRoute(start,goal,blocked,bounds);
  assert.deepEqual(detour.at(-1),goal);
  assert.ok(detour.some(point=>Math.abs(point.z)>=.7));
  assert.equal(planTapRoute(start,goal,(x)=>x>.9&&x<2.1,bounds),null);
});

test('touch gestures distinguish tapping, pinch and simultaneous joystick and camera drags',()=>{
  const previousWidth=globalThis.innerWidth;
  globalThis.innerWidth=400;
  try{
    const taps=[],looks=[],zooms=[],moves=[],captured=new Set();
    const target={setPointerCapture:id=>captured.add(id),hasPointerCapture:id=>captured.has(id),
      releasePointerCapture:id=>captured.delete(id)};
    const touch=createSceneTouch({allowed:()=>true,move:value=>moves.push(value),look:(...args)=>looks.push(args),
      zoom:value=>zooms.push(value),tap:({pointerId})=>taps.push(pointerId)});
    const event=(pointerId,clientX,clientY)=>({pointerId,clientX,clientY,target});
    touch.start(event(1,120,210));touch.finish(event(1,120,210),true);
    assert.deepEqual(taps,[1]);
    touch.start(event(2,120,210));touch.update(event(2,120,183));
    touch.start(event(3,275,210));touch.update(event(3,293,224));
    assert.equal(moves.at(-1).moving,true);
    assert.deepEqual(looks.at(-1),[18,14]);
    touch.finish(event(3,293,224),true);touch.finish(event(2,120,183),true);
    touch.start(event(4,250,210));touch.start(event(5,305,210));
    touch.update(event(5,340,210));
    touch.finish(event(5,340,210),true);touch.finish(event(4,250,210),true);
    assert.ok(zooms.at(-1)>0);
    assert.deepEqual(taps,[1]);
    assert.equal(moves.at(-1),null);
  }finally{
    if(previousWidth===undefined)delete globalThis.innerWidth;
    else globalThis.innerWidth=previousWidth;
  }
});
