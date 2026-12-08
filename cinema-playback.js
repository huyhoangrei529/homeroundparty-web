import {playbackCapabilities} from './public/js/media-sources.js';
import {rankCinemaQueue} from './cinema-activities.js';
const THREE_HOURS=10800;
export const REPLAY_WAIT_MS=30_000;
export const defaultHostPlayback={enabled:true,back:true,live:true,replaceFormer:true};

export function currentPlaybackPosition(state,now=Date.now()){
  const elapsed=state.streamStatus==='connecting'?0:Math.max(0,(now-state.updatedAt)/1000);
  if(state.media?.live){
    const delay=Math.max(0,(state.liveDelay||0)+(state.playing?0:elapsed));
    return Math.min(state.media.liveWindow||THREE_HOURS,delay);
  }
  return Math.min(state.media?.duration||Infinity,Math.max(0,state.time)+(state.playing?elapsed*(state.playbackRate||1):0));
}

function active(media,now){
  return {media,videoId:media?.videoId||'',playing:!!media,time:media?.startTime??0,liveDelay:0,
    playbackRate:1,updatedAt:now,streamStatus:media?'connecting':'idle'};
}

export function planCinemaCompletion(room,now=Date.now(),replayEligible=true){
  const planned=planCinemaAction(room,{action:'skip'},{automatic:true},now);
  const completed=room.video.media;
  if(replayEligible&&!planned.video.media&&completed?.duration>0&&playbackCapabilities(completed).seek){
    planned.video={...planned.video,replayAt:now+REPLAY_WAIT_MS,replayMedia:completed,streamStatus:'replay-wait'};
  }
  return planned;
}

export function planCinemaReplay(room,now=Date.now()){
  const {video}=room;
  if(!video.replayMedia||now<video.replayAt||room.queue.length)return null;
  return {video:{...active(video.replayMedia,video.replayAt),automaticReplay:true},queue:room.queue,
    hostPlayback:room.hostPlayback,playbackRevision:room.playbackRevision+1};
}

export function planCinemaAction(room,data,{admin=false,host=false,hostReplacement=false,newMedia=null,automatic=false}={},now=Date.now()){
  const denied=error=>({ok:false,error});
  const command=data?.action;
  const policy=room.hostPlayback||defaultHostPlayback;
  if(!admin&&!automatic){
    const allowedRemoval=host&&command==='remove'&&!policy.lockQueue&&data.id!==room.nextMediaId;
    if(!allowedRemoval&&command!=='add'&&(!host||!policy.enabled||!((command==='back'&&policy.back)||(command==='live'&&policy.live)||
        (command==='hostNext'&&!policy.lockQueue)||(command==='hostReplace'&&hostReplacement&&policy.replaceFormer!==false)))){
      return denied('PLAYBACK_FORBIDDEN');
    }
  }
  const revision=room.playbackRevision||0;
  if(!automatic&&!['add','hostReplace'].includes(command)&&data.revision!==revision)return denied('PLAYBACK_CHANGED');
  let state={...room.video},queue=[...room.queue],hostPlayback=policy,nextMediaId=room.nextMediaId??null;
  const prioritized=()=>rankCinemaQueue(queue,room.activity?.votes,nextMediaId).nextId;
  const capabilities=playbackCapabilities(state.media);
  const position=currentPlaybackPosition(state,now);
  if(command==='policy'){
    if(!['enabled','back','live'].every(field=>typeof data.policy?.[field]==='boolean'))return denied('INVALID_POLICY');
    if(data.policy.replaceFormer!==undefined&&typeof data.policy.replaceFormer!=='boolean')return denied('INVALID_POLICY');
    hostPlayback={...policy,enabled:data.policy.enabled,back:data.policy.back,live:data.policy.live,
      replaceFormer:data.policy.replaceFormer??policy.replaceFormer??true};
  }else if(command==='queueLock'){
    if(typeof data.locked!=='boolean')return denied('INVALID_POLICY');
    hostPlayback={...policy,lockQueue:data.locked};
  }else if(command==='pinNext'){
    if(data.id!==null&&!queue.some(item=>item.id===data.id))return denied('UNKNOWN_MEDIA');
    nextMediaId=data.id;
  }else if(command==='hostNext'){
    if(!host||!policy.enabled||policy.lockQueue)return denied('PLAYBACK_FORBIDDEN');
    const id=prioritized(),index=queue.findIndex(item=>item.id===id);
    if(index<0||data.id!==id)return denied('PLAYBACK_CHANGED');
    state=active(queue.splice(index,1)[0],now);
  }else if(command==='hostReplace'){
    if(!host||!hostReplacement||!policy.enabled||policy.lockQueue||policy.replaceFormer===false)return denied('PLAYBACK_FORBIDDEN');
    if(!state.playing||!state.media||state.media.id!==data.mediaId)return denied('PLAYBACK_CHANGED');
    if(data.confirmed!==true)return denied('CONFIRM_REQUIRED');
    if(!newMedia)return denied('UNSUPPORTED_MEDIA');
    if(data.id){
      const selected=queue.findIndex(item=>item.id===data.id&&item.id===newMedia.id);
      if(selected<0)return denied('UNKNOWN_MEDIA');
      queue.splice(selected,1);
    }
    state=active(newMedia,now);
  }else if(command==='add'||command==='replace'){
    if(!newMedia)return denied('UNSUPPORTED_MEDIA');
    if(command==='add'){
      if(state.automaticReplay&&data.replay==='skip'&&(admin||host&&policy.enabled))state=active(newMedia,now);
      else if(!state.media&&host)state=active(newMedia,now);
      else {
        if(queue.length>=30)return denied('QUEUE_FULL');
        queue.push(newMedia);
        if(!state.media)state=active(queue.shift(),now);
      }
    }else {
      if(state.media&&data.keepInterrupted===true&&queue.length>=30)return denied('QUEUE_FULL');
      if(state.media&&data.keepInterrupted===true)queue.push(state.media);
      state=active(newMedia,now);
    }
  }else if(['move','remove','now'].includes(command)){
    const index=queue.findIndex(item=>item.id===data.id);
    if(index<0)return denied('UNKNOWN_MEDIA');
    const [item]=queue.splice(index,1);
    if(command==='move'){
      if(!Number.isInteger(data.index)||data.index<0||data.index>queue.length)return denied('INVALID_INDEX');
      queue.splice(data.index,0,item);
    }
    if(command==='now'){
      if(state.media&&data.keepInterrupted===true&&queue.length>=30)return denied('QUEUE_FULL');
      if(state.media&&data.keepInterrupted===true)queue.push(state.media);
      state=active(item,now);
    }
  }else if(command==='stop'||command==='skip'){
    const index=command==='skip'?queue.findIndex(item=>item.id===prioritized()):-1;
    state=active(index>=0?queue.splice(index,1)[0]:null,now);
  }else if(['pause','resume','seek','back','live','restart'].includes(command)){
    if(!state.media)return denied('NO_MEDIA');
    if((command==='pause'||command==='resume')&&!capabilities.transport)return denied('MEDIA_UNSUPPORTED');
    if(command==='live'&&!(admin?capabilities.goLive:capabilities.dvr))return denied('MEDIA_UNSUPPORTED');
    if(command==='restart'&&!capabilities.seek)return denied('MEDIA_UNSUPPORTED');
    if(command==='seek'&&!capabilities.seek&&!capabilities.dvr)return denied('MEDIA_UNSUPPORTED');
    if(command==='back'&&!capabilities.dvr)return denied('MEDIA_UNSUPPORTED');
    const delta=Number(data.delta), seconds=Number(data.time);
    if(command==='seek'&&!Number.isFinite(delta)&&!Number.isFinite(seconds))return denied('INVALID_TIME');
    if(capabilities.live){
      state.liveDelay=command==='live'?0:command==='back'
        ?Math.min(state.media.liveWindow,position+Math.max(1,Math.min(300,Math.abs(delta)||15)))
        :command==='seek'?Math.max(0,Math.min(state.media.liveWindow,Number.isFinite(delta)?position-delta:seconds))
          :position;
    }else{
      state.time=command==='restart'?0:command==='seek'
        ?Math.max(0,Math.min(state.media.duration||86400,Number.isFinite(delta)?position+delta:seconds))
        :position;
    }
    state.updatedAt=now;
    if(command==='pause')state.playing=false;
    if(command==='resume'||command==='restart'||(command==='live'&&admin))state.playing=true;
    state.streamStatus=state.playing?'playing':'paused';
  }else return denied('INVALID_COMMAND');
  if(!queue.some(item=>item.id===nextMediaId))nextMediaId=null;
  return {ok:true,video:state,queue,hostPlayback,nextMediaId,playbackRevision:revision+1};
}

export function applyMediaObservation(media,data){
  if(!media||media.id!==data?.mediaId)return null;
  const next={...media};
  if(['hls','dash'].includes(media.type)&&typeof data.live==='boolean'){
    next.live=data.live;
    next.liveWindow=data.live?Math.max(0,Math.min(THREE_HOURS,Math.floor(Number(data.liveWindow)||0))):0;
    if(data.live)delete next.duration;
  }
  if(next.live!==true&&playbackCapabilities({...next,live:false}).seek&&
      (!['hls','dash'].includes(media.type)||next.live===false)&&!media.duration){
    const duration=Number(data.duration);
    if(duration>0&&duration<172800)next.duration=duration;
  }
  if(next.live===media.live&&next.duration===media.duration&&next.liveWindow===media.liveWindow)return null;
  return next;
}
