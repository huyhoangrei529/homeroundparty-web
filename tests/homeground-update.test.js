import assert from 'node:assert/strict';
import test from 'node:test';
import {planCinemaAction,planCinemaCompletion,planCinemaReplay} from '../cinema-playback.js';
import {commandTowerState,loadTowerState,makeTowerState} from '../tower-playback.js';
import {detectMediaSource,officialEmbedUrl} from '../public/js/media-sources.js';
import {firstPersonMovement,footrestAmount,footrestBlocks,walkVector} from '../public/js/shared.js';

const media={id:'first',type:'direct',url:'https://example.org/film.mp4',duration:480,startTime:25};

test('a completed seekable film waits exactly 30 seconds and preserves its starting position',()=>{
  const room={video:{media,playing:true,time:480,updatedAt:1000},queue:[],playbackRevision:1};
  const waiting=planCinemaCompletion(room,1000);
  assert.equal(waiting.video.replayAt,31000);
  assert.equal(planCinemaReplay(waiting,30999),null);
  const replay=planCinemaReplay(waiting,31000);
  assert.equal(replay.video.automaticReplay,true);
  assert.equal(replay.video.time,25);
  assert.deepEqual(replay.queue,[]);
  assert.equal(planCinemaCompletion(room,1000,false).video.replayAt,undefined);
  const next={...media,id:'new'};
  const chosen=planCinemaAction(replay,{action:'add',replay:'skip'},{host:true,newMedia:next});
  assert.equal(chosen.video.media.id,'new');
  const denied=planCinemaAction(replay,{action:'add',replay:'skip'},{newMedia:next});
  assert.equal(denied.video.media.id,'first');
  assert.deepEqual(denied.queue,[next]);
});

test('tower faces can split from a synchronized group without replacing the other sources',()=>{
  const base=makeTowerState(0);
  const linked=loadTowerState(base,{face:'all',mode:'linked',start:'00:00:35'},media,100);
  assert.equal(new Set(Object.values(linked.faces).map(face=>face.group)).size,1);
  const split=loadTowerState(linked,{face:'east',mode:'single',start:'00:00:50'},{...media,id:'east'},200);
  assert.equal(split.faces.north,linked.faces.north);
  assert.equal(split.faces.east.start,50);
  const paused=commandTowerState(split,{face:'south',command:'pause'},300);
  assert.equal(paused.faces.west.playing,false);
  assert.equal(paused.faces.east.playing,true);
  const offsets={north:'00:00:10',east:'00:01:10',south:'00:02:10',west:'00:03:10'};
  const independent=loadTowerState(base,{face:'all',mode:'offsets',offsets},media,400);
  assert.deepEqual(Object.values(independent.faces).map(face=>face.start),[10,70,130,190]);
  assert.equal(loadTowerState(base,{face:'all',mode:'offsets',offsets},{...media,live:true},400).error,'OFFSET_UNAVAILABLE');
});

test('DASH is recognized and arbitrary web pages cannot be substituted for official embeds',()=>{
  assert.equal(detectMediaSource('https://example.org/live/manifest.mpd?q=1').kind,'dash');
  assert.equal(officialEmbedUrl('https://www.dailymotion.com/embed/video/abc123'),'https://www.dailymotion.com/embed/video/abc123');
  assert.equal(officialEmbedUrl('https://example.org/watch/abc123'),'');
  assert.equal(officialEmbedUrl('https://player.vimeo.com.example.org/video/123'),'');
});

test('first-person diagonals preserve unit walking speed and camera-relative body heading',()=>{
  const input=firstPersonMovement({KeyW:true,KeyA:true},Math.PI/2);
  const vector=walkVector(input.heading,1);
  assert.ok(Math.abs(Math.hypot(vector.x,vector.z)-1)<1e-9);
  assert.equal(input.facing,Math.PI/2);
  assert.ok(vector.x>0&&vector.z<0);
  assert.equal(firstPersonMovement({KeyW:true,KeyS:true},0),null);
});

test('a footrest occupies walking space only when its sampled geometry extends',()=>{
  const seat={x:0,z:0},opening={from:0,at:300,extended:true};
  assert.equal(footrestBlocks(seat,opening,250,0,-.6),false);
  assert.equal(footrestAmount(opening,460),.5);
  assert.equal(footrestBlocks(seat,opening,620,0,-.6),true);
  assert.equal(footrestBlocks(seat,{from:1,at:900,extended:false},1220,0,-.6),false);
});
