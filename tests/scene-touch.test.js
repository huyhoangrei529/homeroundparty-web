import test from 'node:test';
import assert from 'node:assert/strict';
import {createSceneTouch,joystickInput,joystickMovement,planTapRoute} from '../public/js/scene-touch.js';
import {firstPersonMovement,shortestAngleDelta,viewRelativeHeading} from '../public/js/shared.js';

test('joystick keeps sprint active through a narrow hysteresis band and clamps the visible handle',()=>{
  assert.equal(joystickInput(4,1,40,false).moving,false);
  assert.equal(joystickInput(39,0,40,false).fast,false);
  assert.equal(joystickInput(39,0,40,true).fast,true);
  assert.equal(joystickInput(35,0,40,true).fast,false);
  assert.equal(joystickInput(70,0,40,false).x,40);
  assert.equal(joystickInput(0,0,40,true).strength,0);
  assert.ok(joystickInput(20,0,40,false).strength<.5);
  assert.equal(joystickInput(3,0,40,false,0).moving,true);
});

test('the joystick matches desktop camera-relative headings and caps diagonal strength',()=>{
  const directions=[['KeyW',0,-40],['KeyA',-40,0],['KeyS',0,40],['KeyD',40,0]];
  for(const yaw of [0,Math.PI/2,-.73]){
    const forward={x:Math.sin(yaw),z:Math.cos(yaw)};
    for(const [key,x,y] of directions){
      const movement=joystickMovement(joystickInput(x,y,40,false),yaw,false,true);
      assert.ok(Math.abs(shortestAngleDelta(movement.heading,viewRelativeHeading(forward,key)))<1e-9);
    }
    const diagonal=joystickInput(35,-35,40,false);
    assert.ok(Math.abs(Math.hypot(diagonal.x,diagonal.y)-40)<1e-9);
    assert.equal(joystickMovement(diagonal,yaw,true,true).strength,1);
    assert.equal(joystickMovement(diagonal,yaw,true,false).fast,false);
    assert.equal(joystickMovement(diagonal,yaw,true,true).heading,firstPersonMovement({KeyW:true,KeyD:true},yaw).heading);
  }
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
    const event=(pointerId,clientX,clientY)=>({pointerId,clientX,clientY,target,currentTarget:target});
    const pressStick=(id)=>touch.startStick(event(id,80,210),{left:40,top:170,width:80,height:80});
    touch.start(event(1,120,210));touch.finish(event(1,120,210),true);
    assert.deepEqual(taps,[1]);
    touch.start(event(11,120,210));touch.update(event(11,120,170));touch.finish(event(11,120,170),true);
    assert.deepEqual(moves,[]);
    assert.equal(pressStick(2),true);
    assert.equal(pressStick(12),false);
    touch.updateStick(event(2,80,183));
    touch.start(event(3,275,210));touch.update(event(3,293,224));
    assert.equal(moves.at(-1).moving,true);
    assert.deepEqual(looks.at(-1),[18,14]);
    touch.finish(event(3,293,224),false);
    assert.equal(moves.at(-1).moving,true);
    touch.finishStick(event(2,80,183));
    assert.equal(moves.at(-1),null);
    touch.start(event(4,160,210));touch.start(event(5,305,210));
    touch.update(event(5,340,210));
    touch.finish(event(5,340,210),true);touch.finish(event(4,250,210),true);
    assert.ok(zooms.at(-1)>0);
    assert.equal(looks.length,1);
    assert.deepEqual(taps,[1]);
    pressStick(6);touch.updateStick(event(6,10,210));
    assert.equal(moves.at(-1).fast,true);
    touch.clear();
    assert.equal(moves.at(-1),null);
  }finally{
    if(previousWidth===undefined)delete globalThis.innerWidth;
    else globalThis.innerWidth=previousWidth;
  }
});
