import test from 'node:test';
import assert from 'node:assert/strict';
import {applyMediaObservation,currentPlaybackPosition,planCinemaAction} from '../cinema-playback.js';
import {createChatFilter} from '../chat-filter.js';
import {buildModerationPayload,createGeminiReviewer,validateAssessment} from '../gemini-moderation.js';
import {inspectHlsMetadata,parseHlsMetadata} from '../hls-metadata.js';

const now=1_000_000;
const clip={id:'clip',type:'video',live:false,duration:120};
const second={id:'second',type:'direct',live:false};
const hls={id:'live',type:'hls',live:true,liveWindow:45};
const roomWith=media=>({video:{media,time:10,liveDelay:0,updatedAt:now-1000,playing:true},
  queue:[second],playbackRevision:3,hostPlayback:{enabled:true,back:true,live:true}});
const run=(room,action,who={},data={})=>planCinemaAction(room,{action,revision:3,...data},who,now);

test('viewers and hosts cannot control on-demand transport or reorder the queue',()=>{
  const room=roomWith(clip);
  for(const action of ['pause','resume','restart','back','seek','stop','skip','replace','now','move','remove','policy']){
    assert.equal(run(room,action).error,'PLAYBACK_FORBIDDEN');
    if(action!=='back')assert.equal(run(room,action,{host:true}).error,'PLAYBACK_FORBIDDEN');
  }
  assert.equal(run(room,'back',{host:true}).error,'MEDIA_UNSUPPORTED');
  assert.equal(run(room,'add',{},{}).error,'UNSUPPORTED_MEDIA');
  assert.equal(run(room,'add',{newMedia:hls}).queue.at(-1),hls);
  assert.equal(run(room,'add',{host:true,newMedia:hls}).queue.at(-1),hls);
  assert.equal(run(room,'pause',{admin:true}).video.time,11);
  assert.equal(run(room,'seek',{admin:true},{time:500}).video.time,120);
  assert.equal(run(room,'pause',{admin:true},{revision:2}).error,'PLAYBACK_CHANGED');
});

test('a host can start a new submission in an idle cinema while guest additions follow the queue',()=>{
  const idle={...roomWith(null),video:{media:null,time:0,playing:false,updatedAt:now},queue:[]};
  const first=run(idle,'add',{newMedia:clip},{revision:2});
  assert.equal(first.video.media,clip);
  assert.equal(first.video.streamStatus,'connecting');
  assert.equal(currentPlaybackPosition(first.video,now+5000),0);
  const existing=run({...idle,queue:[second]},'add',{host:true,newMedia:clip});
  assert.equal(existing.video.media,clip);
  assert.deepEqual(existing.queue,[second]);
  const guest=run({...idle,queue:[second]},'add',{newMedia:clip});
  assert.equal(guest.video.media,second);
  assert.deepEqual(guest.queue,[clip]);
  for(const playing of [true,false]){
    const room=roomWith(hls);room.video.playing=playing;
    const next=run(room,'add',{newMedia:clip});
    assert.equal(next.video.media,hls);
    assert.deepEqual(next.queue,[second,clip]);
  }
  assert.deepEqual(run(roomWith(clip),'replace',{admin:true,newMedia:hls},{keepInterrupted:true}).queue,[second,clip]);
});

test('former-host replacement needs confirmation, the exact current source and live host permissions',()=>{
  for(const media of [clip,hls,{id:'embed',type:'web',live:false}]){
    const room=roomWith(media);
    const data={mediaId:media.id,confirmed:true};
    const host={host:true,hostReplacement:true,newMedia:clip};
    assert.equal(run(room,'hostReplace',{...host,host:false},data).error,'PLAYBACK_FORBIDDEN');
    assert.equal(run(room,'hostReplace',{...host,hostReplacement:false},data).error,'PLAYBACK_FORBIDDEN');
    assert.equal(run(room,'hostReplace',host,{...data,confirmed:false}).error,'CONFIRM_REQUIRED');
    assert.equal(run(room,'hostReplace',host,{...data,mediaId:'old'}).error,'PLAYBACK_CHANGED');
    assert.equal(run({...room,hostPlayback:{...room.hostPlayback,replaceFormer:false}},'hostReplace',host,data).error,'PLAYBACK_FORBIDDEN');
    const replaced=run(room,'hostReplace',host,data);
    assert.equal(replaced.video.media,clip);
    assert.deepEqual(replaced.queue,[second]);
    const selected=run(room,'hostReplace',{...host,newMedia:second},{...data,id:second.id});
    assert.equal(selected.video.media,second);
    assert.deepEqual(selected.queue,[]);
  }
});

test('live DVR is bounded and administrative restrictions take effect immediately',()=>{
  const room=roomWith(hls);
  assert.equal(run(room,'back').error,'PLAYBACK_FORBIDDEN');
  assert.equal(run(room,'back',{host:true},{delta:600}).video.liveDelay,45);
  assert.equal(run(room,'seek',{admin:true},{delta:60}).video.liveDelay,0);
  assert.equal(run(room,'live',{host:true}).video.liveDelay,0);
  assert.equal(run(room,'pause',{host:true}).error,'PLAYBACK_FORBIDDEN');
  const restricted=run(room,'policy',{admin:true},{policy:{enabled:false,back:true,live:true}});
  assert.equal(run({...room,hostPlayback:restricted.hostPlayback},'back',{host:true}).error,'PLAYBACK_FORBIDDEN');
  assert.equal(run({...room,hostPlayback:restricted.hostPlayback},'back',{admin:true}).video.liveDelay,15);
  const realtime=roomWith({id:'webrtc',type:'webrtc',live:true});
  assert.equal(run(realtime,'live',{host:true}).error,'MEDIA_UNSUPPORTED');
  assert.equal(run(realtime,'pause',{admin:true}).video.playing,false);
  assert.equal(run(realtime,'live',{admin:true}).video.playing,true);
  assert.deepEqual(applyMediaObservation({...hls,live:null},{mediaId:hls.id,live:true,liveWindow:99999}),
    {...hls,liveWindow:10800});
  assert.equal(applyMediaObservation(hls,{mediaId:'previous',live:true}),null);
  assert.equal(currentPlaybackPosition({...room.video,playing:false,liveDelay:10},now),11);
});

test('administrative queue overrides are atomic and optionally requeue interrupted content',()=>{
  const room=roomWith(clip);
  assert.deepEqual(run(room,'now',{admin:true},{id:second.id,keepInterrupted:false}).queue,[]);
  const state=run(room,'now',{admin:true},{id:second.id,keepInterrupted:true});
  assert.deepEqual(state.queue,[clip]);
  assert.equal(state.video.media,second);
  assert.equal(state.video.time,0);
  assert.equal(state.playbackRevision,4);
  assert.deepEqual(room.queue,[second]);
  assert.equal(run(room,'pause',{admin:true},{revision:state.playbackRevision}).error,'PLAYBACK_CHANGED');
  assert.equal(run(roomWith({id:'site',type:'web'}),'pause',{admin:true}).error,'MEDIA_UNSUPPORTED');
  assert.equal(run(room,'stop',{admin:true}).video.media,null);
});

test('HLS playlist inspection distinguishes DVR and finite media and rejects private destinations',async()=>{
  const manifest='#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6,\n1.ts\n#EXTINF:4.5,\n2.ts';
  assert.deepEqual(parseHlsMetadata(manifest),{live:true,liveWindow:10});
  assert.deepEqual(parseHlsMetadata(manifest+'\n#EXT-X-ENDLIST'),{live:false,duration:10.5});
  assert.deepEqual(parseHlsMetadata('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1000\nchild.m3u8'),{variant:'child.m3u8'});
  assert.equal(parseHlsMetadata('<p>Not an HLS playlist</p>'),null);
  assert.equal(await inspectHlsMetadata('https://127.0.0.1/private.m3u8'),null);
  assert.equal(await inspectHlsMetadata('https://[::1]/private.m3u8'),null);
});

test('chat filtering handles Unicode, simple substitutions, repeated characters and punctuation',()=>{
  const filter=createChatFilter('từ cấm');
  for(const term of ['ＦＵＣＫ','fuuuck','f_u_c_k','l ồ n','b1tch','F.U.C.K','Từ CẤM','asshole','sh!t']){
    assert.equal(filter(term+'!'),term.replace(/\S/gu,'*')+'!',term);
  }
  assert.equal(filter('a class near Scunthorpe. Xin chào Việt Nam!'),'a class near Scunthorpe. Xin chào Việt Nam!');
});

const report={id:'private-id',reporterName:'Người báo cáo',targetName:'Tên riêng',
  description:'xúc phạm Tên riêng bí danh khác',targetId:'secret-account',targetIp:'192.0.2.123',evidence:[
    {name:'Chủ đầu',message:'i will hurt you'},
    {name:'Tên riêng',message:'Tên riêng đồ ngu',reported:true},
    {name:'Chủ cuối',message:'nói đùa thôi Bí Danh'},
    {name:'Chủ cuối',message:'có ai ở đây không'}
  ]};
const assessment={violation:true,humanReview:false,severity:'low',confidence:.7,
  recommendation:'review_mute',categories:['insult'],rules:['R1'],explanation:'Có lời xúc phạm.'};

test('Gemini receives only sanitized text and at most one adjacent message on either side',()=>{
  const result=buildModerationPayload(report),serialized=JSON.stringify(result);
  assert.match(serialized,/đồ ngu/);
  assert.match(serialized,/nói đùa thôi/);
  assert.doesNotMatch(serialized,/riêng|bí danh|chủ cuối|secret-account|private-id|192\.0|có ai ở đây không/i);
  assert.equal(result.context.length,2);
  const pii=structuredClone(report);
  pii.evidence[1].message+=' user@example.net';
  assert.equal(buildModerationPayload(pii),null);
  pii.evidence[1].message='đồ ngu, 0901 123 456';
  assert.equal(buildModerationPayload(pii),null);
  pii.evidence[1]={...report.evidence[1],hasImage:true};
  assert.equal(buildModerationPayload(pii),null);
  assert.equal(validateAssessment({...assessment,confidence:1.1}),null);
  assert.equal(validateAssessment({...assessment,categories:['invalid']}),null);
});

test('Gemini worker saves an advisory result and does not transmit private reports',async()=>{
  let sent=0,last,pending=report;
  const reviewer=createGeminiReviewer({enabled:true,model:'gemini-fixture',key:'fixture-key',
    moderation:{pendingAiReport:()=>pending,saveAiReview:(id,result)=>{assert.equal(id,report.id);last=result;pending=null;}},
    fetcher:async (url,options)=>{
      sent++;
      assert.match(url,/^https:\/\/generativelanguage\.googleapis\.com\/.*:generateContent$/);
      assert.equal(options.headers['x-goog-api-key'],'fixture-key');
      assert.doesNotMatch(options.body,/private-id|secret-account|fixture-key|192\.0/);
      return {ok:true,json:async()=>({candidates:[{finishReason:'STOP',
        content:{parts:[{text:JSON.stringify(assessment)}]}}]})};
    }});
  await reviewer.tick();
  assert.equal(last.status,'completed');
  assert.equal(last.assessment.humanReview,true);
  pending={...report,description:'email private@example.net'};
  await reviewer.tick();
  assert.equal(sent,1);
  assert.deepEqual(last,{status:'manual',reason:'privacy'});
});
