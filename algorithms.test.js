import test from 'node:test';
import assert from 'node:assert/strict';
import {clampPosition,cinemaFloorHeight,isIndoorStageBlocked,isOutdoorStageBlocked,isOutdoorBarBlocked,isOutdoorRailBlocked,isValidVideoId,cleanText,SEAT_IDS,seatPosition,seatApproachPosition,seatSittingPosition,seatStandingPosition,roomSpawnPosition,indoorAisleCenters,outdoorAisleCenters,isWithinSeatRange,shouldTransmitMovement,FIRST_ROW_SCREEN_GAP,INDOOR_FIRST_ROW_SCREEN_GAP,INDOOR_SECTION_AISLE_WIDTH,INDOOR_SIDE_AISLE_WIDTH,INDOOR_WALL_INNER_X,INDOOR_OUTER_SEAT_X,OUTDOOR_SCREEN_Z,OUTDOOR_FLOOR_WIDTH,OUTDOOR_FLOOR_HALF_WIDTH,OUTDOOR_OUTER_SEAT_X,OUTDOOR_REAR_AISLE_WIDTH,OUTDOOR_REAR_AISLE_START_Z,OUTDOOR_REAR_RAIL_Z,OUTDOOR_DECK_START,OUTDOOR_DECK_END,OUTDOOR_STAGE_BACK_Z,OUTDOOR_STAGE_FRONT_Z,OUTDOOR_BAR_CENTER_X,OUTDOOR_BAR_COUNTER_CENTER_X,OUTDOOR_BAR_MENU_CENTER_X,OUTDOOR_BAR_MENU_CENTER_Z,OUTDOOR_BAR_FOOTPRINT_X,OUTDOOR_BAR_CENTER_Z,OUTDOOR_BAR_DEPTH_X,OUTDOOR_BAR_LENGTH_Z,OUTDOOR_SEAT_EDGE_X,OUTDOOR_ROW_J_EDGE_X,OUTDOOR_ROW_J_OUTER_SEAT_X,OUTDOOR_ROW_J_Z,CINEMA_SCREEN_WIDTH,CINEMA_SCREEN_HEIGHT,CINEMA_SCREEN_BOTTOM,CINEMA_SCREEN_TO_STAGE_CLEARANCE,CINEMA_STAGE_TOP,CINEMA_STAGE_BACK_OFFSET,CINEMA_STAGE_FRONT_OFFSET,CINEMA_STAGE_FRONT_Z,liveChatForMedia,walkVector,viewRelativeHeading,shortestAngleDelta,findWalkPath,unpackDepthRGBA,screenFragmentVisible,PLAZA_GRID_UNIT,PLAZA_TOWER_SPAWN_DISTANCE,PLAZA_REAR_WALL_ORIGINAL_HEIGHT,PLAZA_REAR_WALL_HEIGHT,PLAZA_CHARACTER_HEIGHT,PLAZA_SCREEN_CLEARANCE,PLAZA_STREET_LAMP_HEIGHT,PLAZA_TOWER_SCREEN_WIDTH,PLAZA_TOWER_SCREEN_HEIGHT,PLAZA_SIGN_CENTER_X,PLAZA_SIGN_WIDTH,PLAZA_REAR_WALL_Z,PLAZA_SKYLINE_FRONT_Z,PLAZA_TICKET_Z,PLAZA_TICKET_HALF_WIDTH,PLAZA_REAR_WALL_SIGN_TEXT} from '../public/js/shared.js';
import {PLAZA_FRAME_Z,PLAZA_LAMP_Z,PLAZA_LAMP_X,PLAZA_BENCH_COUNT_PER_SIDE,plazaBenchLocation,plazaPlanterLocation,plazaFurnitureBlocked,INDOOR_ROW_J_REAR_OFFSET,INDOOR_REAR_WALL_Z} from '../public/js/shared.js';
import {detectMediaSource} from '../public/js/media-sources.js';
import {applyHlsVideoQuality} from '../public/js/video-quality.js';
import {Box3,Ray,Vector3} from 'three';
import {makePlazaSkyline,plazaSkylineLayout} from '../public/js/plaza-skyline.js';
import {ticketBoardCards,TICKET_BOARD_WIDTH,TICKET_BOARD_HEIGHT,TICKET_BOARD_WORLD_WIDTH,TICKET_BOARD_WORLD_HEIGHT} from '../public/js/plaza-ticket.js';
import {GATHERING_SEAT_IDS,GATHERING_BOUNDS,GATHERING_STAGE,GATHERING_PEDESTAL,GATHERING_ROW_GAP,GATHERING_TABLE_X,INDOOR_CHAIR_HALF_WIDTH,gatheringBlocked,gatheringFloorHeight} from '../public/js/shared.js';
import {OUTDOOR_BAR_STOOL_IDS,OUTDOOR_BAR_STOOL_PITCH,OUTDOOR_BAR_CLEARANCE,OUTDOOR_BAR_GATE_HALF_WIDTH,OUTDOOR_WORLD_MIN_X,OUTDOOR_SEATING_ROW_WIDTH,OUTDOOR_SIDE_AISLE_WIDTH,OUTDOOR_STAGE_TOP,OUTDOOR_SCREEN_TO_STAGE_CLEARANCE} from '../public/js/shared.js';
import {PHYSICAL_SEAT_CAPACITY,normalizeSeatId,OUTDOOR_ROW_J_UNIT_WIDTH,INDOOR_ROW_J_UNIT_WIDTH,SEAT_MAP_COLUMNS,rowJSeatIds,rowJUnitId} from '../public/js/shared.js';
import {PLAZA_INTERACTIVE_HALF,PLAZA_FRONT_BOUNDARY,PLAZA_SIDE_WALL_REAR_Z,PLAZA_SIDE_WALL_FRONT_Z,CINEMA_APRON_DEPTH,OUTDOOR_SEAT_FRONT_OFFSET,INDOOR_SEAT_FRONT_OFFSET,OUTDOOR_WALK_ROCKS,outdoorWalkRockHeight,outdoorGroundHeight,isOutdoorRockBlocked,plazaBenchPosition} from '../public/js/shared.js';
test('movement coordinates are bounded to the plaza world',()=>{assert.deepEqual(clampPosition({x:99,z:-99}),{x:24,z:-24});});
test('gathering room spawns and approaches keep clear of chairs, tables and walls',()=>{
  const room='gathering';
  assert.equal(GATHERING_SEAT_IDS.length,12);
  for(let i=0;i<50;i++){
    const spawn=roomSpawnPosition(room);
    assert.equal(gatheringBlocked(spawn.x,spawn.z),false);
    assert.equal(gatheringFloorHeight(spawn.x,spawn.z),0);
  }
  for(const id of GATHERING_SEAT_IDS){
    const chair=seatPosition(id,room);
    const approach=seatApproachPosition(id,room);
    const standing=seatStandingPosition(id,room);
    assert.equal(gatheringBlocked(chair.x,chair.z),true);
    assert.equal(gatheringBlocked(Math.sign(chair.x)*GATHERING_TABLE_X,chair.z),true);
    assert.equal(gatheringBlocked(approach.x,approach.z),false);
    assert.equal(gatheringBlocked(standing.x,standing.z),false);
    assert.ok(findWalkPath({x:0,z:0},approach,gatheringBlocked,GATHERING_BOUNDS),id);
  }
  assert.equal(gatheringBlocked(GATHERING_BOUNDS.minX,0),true);
  const pedestal=GATHERING_PEDESTAL;
  assert.equal(gatheringBlocked(pedestal.x,pedestal.z),true);
  assert.equal(gatheringBlocked(pedestal.x+pedestal.width/2,pedestal.z),true);
  assert.equal(gatheringBlocked(pedestal.x,pedestal.z+pedestal.depth/2+.32),false);
  const stage=GATHERING_STAGE;
  assert.equal(gatheringBlocked(0,stage.frontZ),true);
  assert.equal(gatheringFloorHeight(0,(stage.rampEnd+stage.frontZ)/2),0);
  assert.equal(gatheringFloorHeight(0,stage.frontZ),stage.height);
  for(const x of stage.rampCenters){
    assert.equal(gatheringBlocked(x,stage.frontZ),false);
    assert.equal(gatheringFloorHeight(x,stage.rampEnd),0);
    assert.equal(gatheringFloorHeight(x,(stage.rampEnd+stage.frontZ)/2),stage.height/2);
  }
  for(const [first,last] of [['G1','G6'],['G7','G12']]){
    assert.equal(seatPosition(first,room).z-INDOOR_CHAIR_HALF_WIDTH-stage.frontZ,GATHERING_ROW_GAP);
    assert.ok(seatPosition(last,room).z+INDOOR_CHAIR_HALF_WIDTH<GATHERING_BOUNDS.maxZ);
  }
});
test('video source detection selects YouTube, direct, HLS and WHEP playback paths',()=>{
  assert.equal(detectMediaSource('https://youtu.be/dQw4w9WgXcQ').kind,'youtube');
  assert.equal(detectMediaSource('https://cdn.example.com/movie.mp4?token=abc').kind,'direct');
  assert.equal(detectMediaSource('https://cdn.example.com/live/index.m3u8?token=abc').kind,'hls');
  assert.equal(detectMediaSource('https://stream.example.com/live/whep').kind,'webrtc');
  assert.equal(detectMediaSource('not a url').kind,'unsupported');
});
test('YouTube IDs are validated',()=>{assert.equal(isValidVideoId('dQw4w9WgXcQ'),true);assert.equal(isValidVideoId('not a video'),false);});
test('screen occlusion decodes depth and hides only fragments behind scene geometry',()=>{
  assert.ok(Math.abs(unpackDepthRGBA(255,255,255,255)-1)<1e-9);
  const near=unpackDepthRGBA(192,64,96,128),far=unpackDepthRGBA(255,255,255,255);
  assert.equal(screenFragmentVisible(.8,near),false);
  assert.equal(screenFragmentVisible(near,near),true);
  assert.equal(screenFragmentVisible(.999,far),true);
});
test('plaza furniture derives from the wall frame midpoints, with six evenly paired benches per side',()=>{
  assert.equal(PLAZA_BENCH_COUNT_PER_SIDE,6);
  assert.equal(PLAZA_LAMP_Z.length,PLAZA_FRAME_Z.length-1);
  for(let i=0;i<PLAZA_LAMP_Z.length;i++){
    assert.equal(PLAZA_LAMP_Z[i],(PLAZA_FRAME_Z[i]+PLAZA_FRAME_Z[i+1])/2);
    if(i)assert.equal(PLAZA_LAMP_Z[i]-PLAZA_LAMP_Z[i-1],5);
  }
  for(const side of [-1,1])for(let i=0;i<PLAZA_BENCH_COUNT_PER_SIDE;i++){
    const bench=plazaBenchLocation(side,i),plant=plazaPlanterLocation(side,i);
    assert.ok(PLAZA_LAMP_Z.includes(bench.z));
    assert.equal(plant.z,bench.z);
    assert.equal(plant.x,(bench.x+side*PLAZA_LAMP_X)/2);
    if(i)assert.equal(bench.z-plazaBenchLocation(side,i-1).z,10);
    for(const point of [bench,plant,{x:side*PLAZA_LAMP_X,z:bench.z}]){
      assert.equal(plazaFurnitureBlocked(point.x,point.z),true);
    }
    for(const direction of [-1,1]){
      const standing=plazaBenchPosition('bench_'+side+'_'+i+'_'+direction,true);
      assert.equal(plazaFurnitureBlocked(standing.x,standing.z),false);
    }
  }
});
test('indoor rear aisle spans two world units beyond the actual J sofa back',()=>{
  for(const room of ['rap1','rap2']){
    const rear=seatPosition('J1L',room).z+INDOOR_ROW_J_REAR_OFFSET;
    assert.ok(Math.abs(INDOOR_REAR_WALL_Z-rear-2)<1e-9);
  }
});

test('plaza rear wall height is reduced by exactly one half',()=>{
  assert.equal(PLAZA_REAR_WALL_HEIGHT,PLAZA_REAR_WALL_ORIGINAL_HEIGHT/2);
  assert.equal(PLAZA_REAR_WALL_HEIGHT,12);
});
test('plaza screen bottom clearance is 3.3 world units',()=>{
  assert.equal(PLAZA_SCREEN_CLEARANCE,3.3);
});
test('plaza tile grid and side walls reach the expanded front boundary',()=>{
  assert.equal(PLAZA_FRONT_BOUNDARY,44);
  assert.equal(PLAZA_SIDE_WALL_FRONT_Z,PLAZA_FRONT_BOUNDARY);
  assert.equal(PLAZA_SIDE_WALL_FRONT_Z-PLAZA_SIDE_WALL_REAR_Z,70);
  assert.equal((PLAZA_FRONT_BOUNDARY - PLAZA_SIDE_WALL_REAR_Z) / PLAZA_GRID_UNIT, 35);
  assert.ok(Math.abs(PLAZA_REAR_WALL_Z - .3 - PLAZA_SIDE_WALL_REAR_Z) < 1e-9);
});
test('plaza lamps retain their height and the sign is centered and enlarged',()=>{
  assert.equal(PLAZA_CHARACTER_HEIGHT,2);
  assert.equal(PLAZA_STREET_LAMP_HEIGHT,8.4);
  assert.equal(PLAZA_SIGN_CENTER_X,0);
  assert.ok(PLAZA_SIGN_WIDTH>12);
  assert.equal(PLAZA_TOWER_SCREEN_WIDTH/PLAZA_TOWER_SCREEN_HEIGHT,4/3);
});
test('plaza rear sign text is exact and the skyline sits behind its wall',()=>{
  assert.equal(PLAZA_REAR_WALL_SIGN_TEXT,'QUẢNG TRƯỜNG THỜI ĐẠI RỰC RỠ');
  assert.ok(PLAZA_SKYLINE_FRONT_Z<PLAZA_REAR_WALL_Z-3);
});
test('the skyline keeps all classic and recent buildings in tightly spaced rows behind the wall',()=>{
  const models=makePlazaSkyline().children.filter(object=>object.isLOD);
  const layout=plazaSkylineLayout();
  assert.equal(models.length,27);
  assert.equal(layout.filter(building=>building.classic).length,18);
  assert.equal(layout.filter(building=>building.type==='balconies').length,3);
  assert.equal(new Set(layout.map(building=>building.row)).size,3);
  const boxes=models.map(model=>new Box3().setFromObject(model));
  for(const [i,bounds] of boxes.entries()){
    assert.ok(bounds.max.y>PLAZA_REAR_WALL_HEIGHT);
    assert.ok(bounds.max.z<PLAZA_REAR_WALL_Z-3);
    assert.equal(models[i].levels.length,2);
    assert.ok(boxes.slice(0,i).every(previous=>!bounds.intersectsBox(previous)));
    if(i>0&&layout[i].row===layout[i-1].row){
      const gap=bounds.min.x-boxes[i-1].max.x;
      assert.ok(gap>0&&gap<.55);
    }
  }
  const wall=new Box3(new Vector3(-31.85,0,PLAZA_REAR_WALL_Z-.3),new Vector3(31.85,PLAZA_REAR_WALL_HEIGHT,PLAZA_REAR_WALL_Z+.3));
  const sign=new Box3(new Vector3(-16,12,PLAZA_REAR_WALL_Z+.07),new Vector3(16,13.72,PLAZA_REAR_WALL_Z+.71));
  const viewpoints=[-27,-20,-12,0,12,20,27].flatMap(x=>[-21,-10,8,24,41].map(z=>new Vector3(x,3.5,z)));
  for(const [i,box] of boxes.entries()){
    const obstacles=[wall,sign,...boxes.filter(other=>other!==box)];
    const upper=box.max.y-(layout[i].type==='spire'?2.65:.70);
    const visible=viewpoints.some(eye=>[.2,.5,.8].some(fraction=>{
      const target=new Vector3(box.min.x+(box.max.x-box.min.x)*fraction,upper,box.max.z-.02);
      const distance=eye.distanceTo(target);
      const ray=new Ray(eye,target.sub(eye).normalize()),hit=new Vector3();
      return !obstacles.some(obstacle=>ray.intersectBox(obstacle,hit)&&eye.distanceTo(hit)<distance);
    }));
    assert.ok(visible,models[i].name+' has visible upper floors from within the plaza');
  }
});
test('the original ticket board fits public and administrator listings within its compact dimensions',()=>{
  assert.deepEqual(ticketBoardCards([]),[]);
  const rooms=['rap1','rap2','outdoor','t1','future'];
  for(const count of [3,4,5]){
    const listing=rooms.slice(0,count),cards=ticketBoardCards(listing);
    assert.deepEqual(cards.map(card=>card.room),listing);
    assert.ok(cards.every(card=>card.x===28&&card.width===844&&card.height===cards[0].height));
    const gap=count>3?8:20;
    assert.ok(cards.slice(1).every((card,i)=>card.y-(cards[i].y+cards[i].height)===gap));
    assert.ok(cards.at(-1).x+cards.at(-1).width<TICKET_BOARD_WIDTH);
    assert.ok(cards.at(-1).y+cards.at(-1).height<TICKET_BOARD_HEIGHT);
  }
  assert.equal(PLAZA_TICKET_HALF_WIDTH*2,6);
  assert.equal(TICKET_BOARD_WORLD_WIDTH,4.35);
  assert.equal(TICKET_BOARD_WORLD_HEIGHT,2.08);
  assert.ok(plazaFurnitureBlocked(PLAZA_TICKET_HALF_WIDTH-.05,PLAZA_TICKET_Z));
  for(const x of [-8,8])assert.equal(plazaFurnitureBlocked(x,PLAZA_TICKET_Z),false);
});
test('chat text is sanitized and length limited',()=>{assert.equal(cleanText('<b> hello </b>'), 'b hello /b');assert.equal(cleanText('x'.repeat(400),300).length,300);});
test('cinema seat map contains 108 single seats and 12 individually bookable Row J positions',()=>{assert.equal(SEAT_IDS.length,120);assert.equal(new Set(SEAT_IDS).size,120);assert.equal(SEAT_IDS.filter(id=>id[0]!=='J').length,108);assert.equal(SEAT_IDS.filter(id=>id[0]==='J').length,12);assert.equal(PHYSICAL_SEAT_CAPACITY,120);for(const row of 'ABCDEFGHI')for(let number=1;number<=12;number++)assert.ok(SEAT_IDS.includes(`${row}${number}`));for(let unit=1;unit<=6;unit++){const ids=rowJSeatIds(unit);assert.deepEqual(ids,[`J${unit}L`,`J${unit}R`]);assert.ok(ids.every(id=>SEAT_IDS.includes(id)));assert.equal(rowJUnitId(ids[0]),`J${unit}`);assert.equal(rowJUnitId(ids[1]),`J${unit}`);}assert.ok(!SEAT_IDS.includes('J7L'));});
test('seat map aisle is between seats 8 and 9 while seats 7 and 8 stay adjacent',()=>{assert.equal(SEAT_MAP_COLUMNS.length,12);assert.deepEqual(SEAT_MAP_COLUMNS,[2,3,5,6,7,8,9,10,12,13,14,15]);assert.equal(SEAT_MAP_COLUMNS[7]-SEAT_MAP_COLUMNS[6],1);assert.equal(SEAT_MAP_COLUMNS[8]-SEAT_MAP_COLUMNS[7],2);for(const row of 'ABCDEFGHI'){assert.equal(SEAT_MAP_COLUMNS[7]-SEAT_MAP_COLUMNS[6],1,`${row} seats 7 and 8 should be adjacent`);assert.equal(SEAT_MAP_COLUMNS[8]-SEAT_MAP_COLUMNS[7],2,`${row} aisle should separate seats 8 and 9`);}});

test('seat coordinates are deterministic and reject malformed IDs',()=>{
  assert.deepEqual(seatPosition('A01'),{x:-9.62,y:0,z:CINEMA_STAGE_FRONT_Z+8+INDOOR_SEAT_FRONT_OFFSET});
  assert.ok(Math.abs(seatPosition('A01','outdoor').z-(OUTDOOR_STAGE_FRONT_Z+8+OUTDOOR_SEAT_FRONT_OFFSET))<1e-9);
  assert.ok(Math.abs(seatPosition('A01','outdoor').z-.43-OUTDOOR_SCREEN_Z-FIRST_ROW_SCREEN_GAP)<1e-9);
  assert.ok(Math.abs(seatPosition('A01').z-.43-(-23.02)-INDOOR_FIRST_ROW_SCREEN_GAP)<1e-9);
  const backRight=seatPosition('J6R');assert.equal(backRight.x,9.58);assert.ok(Math.abs(backRight.y-2.88)<1e-9);assert.ok(Math.abs(backRight.z-seatPosition('A01').z-9*2.35)<1e-9);
  assert.equal(seatPosition('F06').x,-.6);
  assert.equal(seatPosition('K01'),null);
  assert.deepEqual(seatPosition('A1'),seatPosition('A01'));
  assert.deepEqual(seatPosition('J12'),seatPosition('J6R'));
  assert.deepEqual(seatPosition('J1'),seatPosition('J1L'));
  assert.notDeepEqual(seatPosition('J01'),seatPosition('J02'));
  assert.equal(normalizeSeatId('J01'),'J1L');assert.equal(normalizeSeatId('J02'),'J1R');assert.equal(normalizeSeatId('J11'),'J6L');assert.equal(normalizeSeatId('J12'),'J6R');assert.equal(normalizeSeatId('J7'),null);
});
test('outdoor rows A-I preserve aisle gaps and Row J maps one double-seat unit per ID',()=>{
  for(let col=1;col<12;col++){
    const a=seatPosition(`A${String(col).padStart(2,'0')}`,'outdoor'),b=seatPosition(`A${String(col+1).padStart(2,'0')}`,'outdoor');
    const gap=b.x-a.x;
    assert.ok(Math.abs(gap-1.2)<1e-9||Math.abs(gap-(2*OUTDOOR_SEAT_EDGE_X+2))<1e-9);
  }
  const rowA=Array.from({length:12},(_,i)=>seatPosition(`A${String(i+1).padStart(2,'0')}`,'outdoor'));
  assert.equal(rowA.slice(0,2).length,2);assert.equal(rowA.slice(2,8).length,6);assert.equal(rowA.slice(8).length,4);
  assert.ok(Math.abs((rowA[2].x-rowA[1].x)-2*OUTDOOR_SEAT_EDGE_X-2)<1e-9);assert.ok(Math.abs((rowA[8].x-rowA[7].x)-2*OUTDOOR_SEAT_EDGE_X-2)<1e-9);
  const indoorA=Array.from({length:12},(_,i)=>seatPosition(`A${String(i+1).padStart(2,'0')}`));
  assert.ok(Math.abs((indoorA[2].x-indoorA[1].x)-1.02-INDOOR_SECTION_AISLE_WIDTH)<1e-9);
  assert.ok(Math.abs((indoorA[8].x-indoorA[7].x)-1.02-INDOOR_SECTION_AISLE_WIDTH)<1e-9);
  const indoorSeatEdge=Math.abs(indoorA[0].x)+.51;
  assert.ok(Math.abs((INDOOR_WALL_INNER_X-indoorSeatEdge)-INDOOR_SIDE_AISLE_WIDTH)<1e-9);
  const aisles=indoorAisleCenters();assert.ok(Math.abs(aisles.betweenSections[0]+6.31)<1e-9);assert.ok(Math.abs(aisles.betweenSections[1]-3.91)<1e-9);assert.deepEqual(aisles.sideWalls,[-11.73,11.73]);
  assert.equal(INDOOR_SECTION_AISLE_WIDTH,3.2);assert.equal(INDOOR_SIDE_AISLE_WIDTH,3.2);
  assert.ok(Math.abs(indoorA[11].x+indoorA[0].x)<1e-9);
  const outdoorAisles=outdoorAisleCenters();assert.equal(outdoorAisles.betweenSections.length,2);assert.equal(outdoorAisles.sideWalls.length,2);
  for(const [left,right] of [[rowA[1],rowA[2]],[rowA[7],rowA[8]]])assert.ok(Math.abs((right.x-left.x)-2*OUTDOOR_SEAT_EDGE_X-2)<1e-9);
  assert.ok(Math.abs((Math.abs(rowA[0].x)+OUTDOOR_SEAT_EDGE_X)-(OUTDOOR_FLOOR_HALF_WIDTH-2))<1e-9);
  assert.ok(Math.abs((Math.abs(rowA[11].x)+OUTDOOR_SEAT_EDGE_X)-(OUTDOOR_FLOOR_HALF_WIDTH-2))<1e-9);
  for(const room of ['rap1','outdoor']){const left=seatPosition('J1L',room),right=seatPosition('J6R',room),width=room==='outdoor'?OUTDOOR_ROW_J_UNIT_WIDTH:INDOOR_ROW_J_UNIT_WIDTH,firstRowLeft=seatPosition('A1',room).x-(room==='outdoor'?OUTDOOR_SEAT_EDGE_X:.51),lastRowRight=seatPosition('A12',room).x+(room==='outdoor'?OUTDOOR_SEAT_EDGE_X:.51);const firstPairCenter=(left.x+seatPosition('J1R',room).x)/2,lastPairCenter=(seatPosition('J6L',room).x+right.x)/2;assert.ok(Math.abs(firstPairCenter-width/2-firstRowLeft)<1e-9);assert.ok(Math.abs(lastPairCenter+width/2-lastRowRight)<1e-9);}
  assert.ok(Math.abs(OUTDOOR_FLOOR_WIDTH-(2*2+2*2+(2*OUTDOOR_SEAT_EDGE_X+1.2)+(2*OUTDOOR_SEAT_EDGE_X+5*1.2)+(2*OUTDOOR_SEAT_EDGE_X+3*1.2)))<1e-9);
  assert.ok(Math.abs(OUTDOOR_REAR_RAIL_Z-.07-OUTDOOR_REAR_AISLE_START_Z-OUTDOOR_REAR_AISLE_WIDTH)<1e-9);
  assert.ok(Math.abs((OUTDOOR_BAR_CENTER_X+OUTDOOR_BAR_FOOTPRINT_X/2)-(-OUTDOOR_FLOOR_HALF_WIDTH-OUTDOOR_BAR_CLEARANCE))<1e-9);
  assert.equal(isOutdoorStageBlocked(0,-12),true);assert.equal(isOutdoorStageBlocked(OUTDOOR_FLOOR_HALF_WIDTH+1,-12),false);
  assert.equal(isOutdoorBarBlocked(OUTDOOR_BAR_COUNTER_CENTER_X,OUTDOOR_BAR_CENTER_Z),true);assert.equal(isOutdoorBarBlocked(OUTDOOR_BAR_MENU_CENTER_X,OUTDOOR_BAR_MENU_CENTER_Z),true);assert.equal(isOutdoorBarBlocked(0,0),false);
  assert.equal(isOutdoorRailBlocked(OUTDOOR_FLOOR_HALF_WIDTH,0),true);
  const indoorDoubleSeats=Array.from({length:6},(_,i)=>[seatPosition(`J${i+1}L`),seatPosition(`J${i+1}R`)]),outdoorDoubleSeats=Array.from({length:6},(_,i)=>[seatPosition(`J${i+1}L`,'outdoor'),seatPosition(`J${i+1}R`,'outdoor')]);
  assert.equal(new Set(indoorDoubleSeats.flat().map(position=>position.x)).size,12);assert.equal(new Set(outdoorDoubleSeats.flat().map(position=>position.x)).size,12);
  for(const pairs of [indoorDoubleSeats,outdoorDoubleSeats]){assert.ok(pairs.every(([left,right])=>Math.abs(right.x-left.x-.98)<1e-9));assert.ok(pairs.every((pair,index)=>index===0||pair[0].x>pairs[index-1][1].x));}
  assert.equal(normalizeSeatId('J01'),'J1L');assert.notEqual(normalizeSeatId('J01'),normalizeSeatId('J02'));assert.notEqual(normalizeSeatId('J11'),normalizeSeatId('J12'));
});
test('sitting, standing and navigation targets share the canonical updated seat coordinates',()=>{
  for(const room of ['rap1','rap2','outdoor']){
    for(const id of ['J6L','J6R']){const seat=seatPosition(id,room),sit=seatSittingPosition(id,room),stand=seatStandingPosition(id,room),approach=seatApproachPosition(id,room);assert.equal(approach.x,seat.x);assert.equal(approach.z,seat.z-1.25);assert.deepEqual(sit,{x:seat.x,y:seat.y,z:seat.z+(room==='outdoor'?0:-.075),rotation:Math.PI});assert.equal(stand.x,seat.x);assert.equal(stand.z,seat.z-(room==='outdoor'?OUTDOOR_SEAT_FRONT_OFFSET:INDOOR_SEAT_FRONT_OFFSET)-.37);assert.equal(stand.y,cinemaFloorHeight(stand.z,room));}
  }
  assert.equal(seatSittingPosition('invalid'),null);assert.equal(seatStandingPosition('invalid'),null);
});
test('outdoor bar stools use the reserved seat, walk-up, sit and stand flow',()=>{
  assert.equal(OUTDOOR_BAR_STOOL_IDS.length,3);
  for(const id of OUTDOOR_BAR_STOOL_IDS){
    const seat=seatPosition(id,'outdoor'),approach=seatApproachPosition(id,'outdoor');
    assert.equal(approach.x,seat.x+.95);
    assert.equal(approach.z,seat.z);
    assert.ok(isWithinSeatRange(approach,id,3.25,'outdoor'));
    assert.ok(!isWithinSeatRange({x:seat.x-.5,z:seat.z},id,3.25,'outdoor'));
    assert.ok(!isWithinSeatRange({x:approach.x+1.6,z:approach.z},id,3.25,'outdoor'));
    const sit=seatSittingPosition(id,'outdoor'),stand=seatStandingPosition(id,'outdoor');
    assert.deepEqual(sit,{x:seat.x+.075,y:seat.y,z:seat.z,rotation:-Math.PI/2});
    assert.deepEqual(stand,{...approach,rotation:sit.rotation});
    assert.ok(!isOutdoorBarBlocked(stand.x,stand.z));
    const path=findWalkPath({x:-OUTDOOR_FLOOR_HALF_WIDTH+.6,z:OUTDOOR_BAR_CENTER_Z},approach,
      (x,z)=>isOutdoorBarBlocked(x,z)||isOutdoorRailBlocked(x,z)||isOutdoorRockBlocked(x,z),
      {minX:OUTDOOR_WORLD_MIN_X,maxX:OUTDOOR_FLOOR_HALF_WIDTH,minZ:OUTDOOR_DECK_START,maxZ:OUTDOOR_DECK_END});
    assert.deepEqual(path?.at(-1),approach);
  }
  assert.ok(OUTDOOR_WORLD_MIN_X<OUTDOOR_BAR_CENTER_X-OUTDOOR_BAR_FOOTPRINT_X/2);
  assert.ok(Math.abs(OUTDOOR_BAR_CENTER_X+OUTDOOR_BAR_FOOTPRINT_X/2+OUTDOOR_FLOOR_HALF_WIDTH+OUTDOOR_BAR_CLEARANCE)<1e-9);
});
test('HLS high resolution and capped autoplay choose future fragments independently of the timeline',()=>{
  const hls={levels:[{height:360,bitrate:700000},{height:720,bitrate:2000000},{height:1080,bitrate:4500000}],media:{currentTime:12,paused:false}};
  assert.equal(applyHlsVideoQuality(hls,'high',true),true);
  assert.deepEqual([hls.startLevel,hls.loadLevel,hls.autoLevelCapping],[2,2,-1]);
  assert.equal(applyHlsVideoQuality(hls,'performance'),true);
  assert.deepEqual([hls.startLevel,hls.loadLevel,hls.autoLevelCapping],[2,-1,1]);
  assert.deepEqual(hls.media,{currentTime:12,paused:false});
  const single={levels:[{height:720,bitrate:2000000}]};
  assert.equal(applyHlsVideoQuality(single,'high'),false);
  assert.equal(single.loadLevel,undefined);
});
test('outdoor stage clearance and enlarged screen preserve exact geometry proportions',()=>{
  assert.equal(OUTDOOR_STAGE_TOP,CINEMA_STAGE_TOP);
  assert.equal(OUTDOOR_SCREEN_TO_STAGE_CLEARANCE, 2.1);
  assert.equal(cinemaFloorHeight(OUTDOOR_STAGE_FRONT_Z, 'outdoor'), OUTDOOR_STAGE_TOP);
  assert.equal(cinemaFloorHeight(OUTDOOR_STAGE_FRONT_Z + .001, 'outdoor'), 0);
  assert.equal(isOutdoorStageBlocked(0, OUTDOOR_STAGE_FRONT_Z), true);
  assert.equal(isOutdoorStageBlocked(0, OUTDOOR_STAGE_FRONT_Z + .001), false);
  assert.equal(isOutdoorStageBlocked(OUTDOOR_FLOOR_HALF_WIDTH+.2,OUTDOOR_STAGE_FRONT_Z),false);
  assert.equal(OUTDOOR_SEATING_ROW_WIDTH,OUTDOOR_FLOOR_WIDTH-2*OUTDOOR_SIDE_AISLE_WIDTH);
  assert.equal((OUTDOOR_SEATING_ROW_WIDTH*9/16)/(OUTDOOR_SEATING_ROW_WIDTH),9/16);
});
test('outdoor left railing has a 3-meter bar gate with collision on each side',()=>{
  const railX=-OUTDOOR_FLOOR_HALF_WIDTH;
  assert.equal(isOutdoorRailBlocked(railX,OUTDOOR_BAR_CENTER_Z),false);
  assert.equal(isOutdoorRailBlocked(railX,OUTDOOR_BAR_CENTER_Z+OUTDOOR_BAR_GATE_HALF_WIDTH+.1),true);
  assert.equal(isOutdoorRailBlocked(OUTDOOR_FLOOR_HALF_WIDTH,OUTDOOR_BAR_CENTER_Z),true);
  assert.equal(OUTDOOR_BAR_GATE_HALF_WIDTH*2,3.6);
});
test('room spawn positions put cinema arrivals in the front floor and plaza arrivals five tiles from the tower',()=>{
  const plaza=roomSpawnPosition('plaza');assert.equal(Math.hypot(plaza.x,plaza.z),5*PLAZA_GRID_UNIT);assert.equal(plaza.z,PLAZA_TOWER_SPAWN_DISTANCE);
  const indoor=roomSpawnPosition('rap1'),indoor2=roomSpawnPosition('rap2'),outdoor=roomSpawnPosition('outdoor');
  assert.deepEqual(indoor,indoor2);assert.equal(indoor.z,CINEMA_STAGE_FRONT_Z+4);assert.equal(indoor.y,0);assert.equal(outdoor.z,OUTDOOR_STAGE_FRONT_Z+4);assert.equal(outdoor.y,0);assert.equal(isOutdoorStageBlocked(outdoor.x,outdoor.z),false);
  for(const room of ['rap1','rap2','outdoor']){const spawn=roomSpawnPosition(room),first=seatPosition('A01',room);assert.ok(spawn.z<first.z-1.5);assert.ok(spawn.z>(room==='outdoor'?-14.32:-23.02));}
});
test('cinema floor follows the stepped seat rows and stops at the vertical stage face',()=>{
  assert.ok(Math.abs(cinemaFloorHeight(seatPosition('J01').z)-2.88)<1e-9);
  assert.ok(Math.abs(cinemaFloorHeight(-10.59))<1e-9);
  assert.ok(Math.abs(cinemaFloorHeight(seatPosition('A1','outdoor').z,'outdoor'))<1e-9);
  assert.equal(cinemaFloorHeight(80),2.88);
  assert.equal(CINEMA_SCREEN_WIDTH,20.4);assert.equal(CINEMA_SCREEN_HEIGHT,20.4*9/16);
  assert.equal(CINEMA_SCREEN_BOTTOM-CINEMA_STAGE_TOP,CINEMA_SCREEN_TO_STAGE_CLEARANCE);
  assert.ok(Math.abs(cinemaFloorHeight(-23.02+CINEMA_STAGE_BACK_OFFSET)-CINEMA_STAGE_TOP)<1e-9);
  assert.equal(cinemaFloorHeight(CINEMA_STAGE_FRONT_Z), CINEMA_STAGE_TOP);
  assert.equal(cinemaFloorHeight(CINEMA_STAGE_FRONT_Z + .001), 0);
  assert.equal(isIndoorStageBlocked(0, -21), true);
  assert.equal(isIndoorStageBlocked(0, CINEMA_STAGE_FRONT_Z), true);
  assert.equal(isIndoorStageBlocked(0, CINEMA_STAGE_FRONT_Z + .001), false);
  assert.equal(isIndoorStageBlocked(14, -21), false);
});
test('feet land on each tread while the body changes height continuously across the riser', () => {
  for (const room of ['rap1', 'rap2', 'outdoor']) {
    for (let row = 1; row < 10; row++) {
      const seat = seatPosition(String.fromCharCode(65 + row) + '1', room);
      const front = room === 'outdoor' ? (row === 9 ? 1.025 : 1.205) : 1.30;
      const edge = seat.z - front;
      assert.ok(Math.abs(cinemaFloorHeight(edge - .01, room, true) - (seat.y - .32)) < 1e-7);
      assert.ok(Math.abs(cinemaFloorHeight(edge + .01, room, true) - seat.y) < 1e-7);
      assert.ok(Math.abs(cinemaFloorHeight(edge, room) - (seat.y - .16)) < 1e-7);
      assert.ok(Math.abs(cinemaFloorHeight(edge + .01, room) - cinemaFloorHeight(edge - .01, room)) < .02);
    }
  }
});
test('all cinema aprons measure eight units from the leading chair edge', () => {
  for (const room of ['rap1','rap2','outdoor']) {
    const outdoor = room === 'outdoor';
    const stage = outdoor ? OUTDOOR_STAGE_FRONT_Z : CINEMA_STAGE_FRONT_Z;
    const edge = seatPosition('A1',room).z - (outdoor ? OUTDOOR_SEAT_FRONT_OFFSET : INDOOR_SEAT_FRONT_OFFSET);
    assert.ok(Math.abs(edge - stage - CINEMA_APRON_DEPTH) < 1e-9);
    assert.equal(CINEMA_APRON_DEPTH, 8);
  }
});
test('double-sided plaza bench seats face opposite ways and have separate exits', () => {
  const back = plazaBenchPosition('bench_-1_2_-1');
  const front = plazaBenchPosition('bench_-1_2_1');
  assert.equal(back.x, front.x);
  assert.equal(back.rotation, Math.PI);
  assert.equal(front.rotation, 0);
  assert.ok(back.z < front.z);
  assert.ok(plazaBenchPosition('bench_-1_2_-1', true).z < back.z);
  assert.ok(plazaBenchPosition('bench_-1_2_1', true).z > front.z);
  assert.equal(plazaBenchPosition('bench_1_6_-1'), null);
});
test('outdoor rock crown follows the mesh and tall boulders block movement', () => {
  const [low, tall] = OUTDOOR_WALK_ROCKS;
  assert.equal(outdoorWalkRockHeight(low.x, low.z), low.height);
  assert.equal(outdoorGroundHeight(low.x, low.z), low.height);
  const slope = outdoorWalkRockHeight(low.x + low.width * .56, low.z);
  assert.ok(slope > 0 && slope < low.height);
  assert.equal(outdoorWalkRockHeight(low.x + low.width, low.z), 0);
  assert.equal(isOutdoorRockBlocked(low.x, low.z), false);
  assert.equal(isOutdoorRockBlocked(tall.x, tall.z), true);
  assert.equal(outdoorWalkRockHeight(tall.x, tall.z), 0);
});
test('seat reservation requires server-verified proximity',()=>{
  const p=seatPosition('C07');
  assert.equal(isWithinSeatRange(p,'C07'),true);
  assert.equal(isWithinSeatRange({x:24,z:24},'C07'),false);
  assert.equal(isWithinSeatRange({x:0,z:0},'invalid'),false);
});

test('movement replication sends initial state, meaningful changes and heartbeat only',()=>{
  assert.equal(shouldTransmitMovement({x:0,z:0},null,1000),true);
  const previous={x:0,z:0,rotation:0,at:1000};
  assert.equal(shouldTransmitMovement({x:0.001,z:0,rotation:0},previous,1100),false);
  assert.equal(shouldTransmitMovement({x:0.1,z:0,rotation:0},previous,1100),true);
  assert.equal(shouldTransmitMovement({x:0,z:0,rotation:0,headPitch:.03},previous,1100),false);
  assert.equal(shouldTransmitMovement({x:0,z:0,rotation:0,headPitch:.10},previous,1100),true);
  assert.equal(shouldTransmitMovement({x:0,z:0,rotation:0},previous,2300),true);
  assert.equal(shouldTransmitMovement({x:NaN,z:0},previous,1100),false);
});
test('character movement follows facing direction and S-turn takes the shortest half turn',()=>{
  const forward=walkVector(Math.PI,1,0),right=walkVector(Math.PI,0,1),turned=walkVector(0+Math.PI,1,0);
  assert.ok(Math.abs(forward.x)<1e-9);assert.ok(forward.z<-.999);
  assert.ok(right.x<-.999);assert.ok(Math.abs(right.z)<1e-9);
  assert.ok(Math.abs(turned.x)<1e-9);assert.ok(turned.z<-.999);
  assert.ok(Math.abs(Math.abs(shortestAngleDelta(0,Math.PI))-Math.PI)<1e-9);
  assert.ok(Math.abs(shortestAngleDelta(3.1,-3.1))<.1);
});
test('WASD headings follow camera view from rear, side and diagonal angles',()=>{
  for(const yaw of [Math.PI,Math.PI/2,.37]){
    const view={x:Math.sin(yaw),z:Math.cos(yaw)},w=walkVector(viewRelativeHeading(view,'KeyW'),1),s=walkVector(viewRelativeHeading(view,'KeyS'),1),a=walkVector(viewRelativeHeading(view,'KeyA'),1),d=walkVector(viewRelativeHeading(view,'KeyD'),1);
    assert.ok(Math.abs(w.x-view.x)<1e-9&&Math.abs(w.z-view.z)<1e-9);
    assert.ok(Math.abs(s.x+view.x)<1e-9&&Math.abs(s.z+view.z)<1e-9);
    assert.ok(Math.abs(a.x+d.x)<1e-9&&Math.abs(a.z+d.z)<1e-9);
    assert.ok(Math.abs(a.x*view.x+a.z*view.z)<1e-9);
    assert.ok(Math.abs(d.x*view.x+d.z*view.z)<1e-9);
  }
  assert.equal(viewRelativeHeading({x:0,z:0},'KeyW'),null);
});
test('seat navigation routes around occupied space and reports unreachable destinations',()=>{
  const path=findWalkPath({x:0,z:0},{x:1.4,z:0},(x,z)=>Math.abs(x-.7)<.3&&Math.abs(z)<.5,{step:.35,maxX:3,minZ:-3,maxZ:3});
  assert.ok(path?.length);assert.deepEqual(path.at(-1),{x:1.4,z:0});assert.ok(path.some(point=>point.z<-.35||point.z>.35));
  assert.equal(findWalkPath({x:0,z:0},{x:1.4,z:0},()=>true,{step:.35,maxX:1,minZ:-1,maxZ:1}),null);
});
test('live chat history only includes messages for the active livestream',()=>{
  const messages=[{message:'old stream',mediaId:'stream-a'},{message:'current stream',mediaId:'stream-b'}];
  assert.deepEqual(liveChatForMedia(messages,'stream-b'),[messages[1]]);
  assert.deepEqual(liveChatForMedia(messages,''),[]);
});
