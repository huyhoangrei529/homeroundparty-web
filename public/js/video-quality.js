// Hls.js orders its quality levels by bandwidth. Manual loading changes
// future fragments without flushing the current buffer or seeking.
export function applyHlsVideoQuality(hls,mode,initial=false){
  const levels=hls?.levels;
  if(!levels||levels.length<2)return false;
  const videoLevels=levels.map((level,index)=>({level,index})).filter(({level})=>level.height||level.videoCodec);
  const candidates=videoLevels.length?videoLevels:levels.map((level,index)=>({level,index}));
  if(candidates.length<2)return false;
  if(mode==='performance'){
    const light=candidates.filter(({level})=>(!level.height||level.height<=720)&&level.bitrate<=2500000);
    const cap=(light.at(-1)||candidates[0]).index;
    hls.autoLevelCapping=cap;
    if(initial)hls.startLevel=-1;
    hls.loadLevel=-1;
  }else{
    const max=candidates.reduce((best,item)=>(item.level.height||0)>=(best.level.height||0)?item:best).index;
    hls.autoLevelCapping=-1;
    if(initial)hls.startLevel=max;
    hls.loadLevel=max;
  }
  return true;
}
