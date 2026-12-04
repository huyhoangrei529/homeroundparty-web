let loader;

export function loadDash(){
  if(globalThis.dashjs?.MediaPlayer)return Promise.resolve(globalThis.dashjs);
  loader??=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://cdn.dashjs.org/v5.0.0/modern/umd/dash.all.min.js';
    const timer=setTimeout(()=>finish(false),10000);
    function finish(ready){
      clearTimeout(timer);
      if(ready&&globalThis.dashjs?.MediaPlayer)resolve(globalThis.dashjs);
      else {script.remove();reject(new Error('DASH_UNAVAILABLE'));}
    }
    script.onload=()=>finish(true);
    script.onerror=()=>finish(false);
    document.head.append(script);
  }).catch(error=>{loader=null;throw error;});
  return loader;
}

export async function attachDash(video,url,current,onError,onManifest){
  const dash=await loadDash();
  if(!current())return null;
  const player=dash.MediaPlayer().create();
  player.on(dash.MediaPlayer.events.ERROR,onError);
  player.on(dash.MediaPlayer.events.STREAM_INITIALIZED,()=>onManifest?.(player.isDynamic()));
  try{player.initialize(video,url,false);}
  catch(error){player.reset();throw error;}
  return player;
}
