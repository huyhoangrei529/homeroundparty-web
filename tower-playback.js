import {randomUUID} from 'node:crypto';
import {TOWER_FACES,TOWER_DEFAULT_ID,TOWER_DEFAULT_STARTS,parseTowerTime,towerTargets} from './public/js/tower-state.js';
import {playbackCapabilities} from './public/js/media-sources.js';

export function makeTowerState(now=Date.now()){
  const media={id:'tower-default',type:'livestream',videoId:TOWER_DEFAULT_ID,title:'',live:true,
    url:'https://www.youtube.com/watch?v='+TOWER_DEFAULT_ID};
  return {revision:0,faces:Object.fromEntries(TOWER_FACES.map(face=>[face,
    {media,group:null,mode:'offsets',start:TOWER_DEFAULT_STARTS[face],time:TOWER_DEFAULT_STARTS[face],playing:true,updatedAt:now,rate:1}]))};
}

export function towerFaceTime(face,now){
  return face.time+(face.playing?Math.max(0,now-face.updatedAt)/1000*face.rate:0);
}

export function loadTowerState(state,input,media,now=Date.now()){
  if(!media||media.unavailable||media.type==='web')return {error:'UNSUPPORTED_MEDIA'};
  const {mode,face}=input;
  if(!['single','linked','offsets'].includes(mode)||!['all',...TOWER_FACES].includes(face))return {error:'INVALID_TARGET'};
  const targets=mode==='linked'||face==='all'?TOWER_FACES:[face];
  const starts=targets.map(side=>parseTowerTime(mode==='offsets'?input.offsets?.[side]:input.start));
  if(starts.some(seconds=>seconds===null))return {error:'INVALID_TIME'};
  if(starts.some(Boolean)&&(!playbackCapabilities(media).seek||!media.duration||starts.some(start=>start>=media.duration)))return {error:'OFFSET_UNAVAILABLE'};
  const group=mode==='linked'?randomUUID():null;
  const changes=targets.map((side,i)=>[side,{media,group,mode,start:starts[i],time:starts[i],playing:true,updatedAt:now,rate:1}]);
  return {revision:state.revision+1,faces:{...state.faces,...Object.fromEntries(changes)}};
}

export function commandTowerState(state,input,now=Date.now()){
  const targets=towerTargets(state,input.face);
  const seek=input.command==='seek';
  if(!targets.length||!['play','pause','seek'].includes(input.command))return {error:'INVALID_COMMAND'};
  const time=seek?parseTowerTime(input.start):null;
  if(seek&&(time===null||targets.some(side=>{
    const {media}=state.faces[side];
    return !playbackCapabilities(media).seek||!media.duration||time>=media.duration;
  })))return {error:'OFFSET_UNAVAILABLE'};
  const changes=targets.map(side=>{
    const previous=state.faces[side];
    return [side,{...previous,playing:seek?previous.playing:input.command==='play',
      time:time??towerFaceTime(previous,now),updatedAt:now}];
  });
  return {revision:state.revision+1,faces:{...state.faces,...Object.fromEntries(changes)}};
}
