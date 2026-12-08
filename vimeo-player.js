let sdk;

export function loadVimeoPlayer(frame){
  if(globalThis.Vimeo?.Player)return Promise.resolve(new globalThis.Vimeo.Player(frame));
  sdk??=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://player.vimeo.com/api/player.js';
    const timer=setTimeout(()=>finish(false),8000);
    function finish(ready){
      clearTimeout(timer);
      if(ready&&globalThis.Vimeo?.Player)resolve(globalThis.Vimeo.Player);
      else {script.remove();reject(new Error('VIMEO_UNAVAILABLE'));}
    }
    script.onload=()=>finish(true);
    script.onerror=()=>finish(false);
    document.head.append(script);
  }).catch(error=>{sdk=null;throw error;});
  return sdk.then(Player=>new Player(frame));
}
