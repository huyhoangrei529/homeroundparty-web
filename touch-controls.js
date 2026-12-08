const textEntry='input:not([type]),input:is([type="text"],[type="search"],[type="url"],[type="email"],[type="tel"],[type="password"],[type="number"]),textarea,[contenteditable]:not([contenteditable="false"])';
const gameplayKeys=new Set(['KeyW','KeyA','KeyS','KeyD','KeyE','KeyQ','KeyR','Space','Escape',
  'ArrowUp','ArrowLeft','ArrowDown','ArrowRight','ShiftLeft','ShiftRight','ControlLeft','ControlRight']);

const paths={
  minus:'M5 12h14',plus:'M5 12h14M12 5v14',shift:'M12 3 4 11h4v8h8v-8h4L12 3Z',
  ctrl:'M9 13 5 9l4-4m6 0 4 4-4 4M12 13v6m-4 0h8'
};
const iconMarkup=(icon,path=false)=>path?'<path d="'+paths[icon]+'"/>':'<use href="#'+icon+'"/>';

export function mountMobileControls(root,world,{isAvailable,isBlocked,readState,run}){
  function group(parent,name){
    const element=document.createElement('div');
    element.className=name;parent.append(element);return element;
  }
  const left=group(root,'touch-left'),right=group(root,'touch-right');
  const equipment=group(left,'touch-equipment'),context=group(left,'touch-context');
  const directions=group(left,'touch-directions'),zoom=group(right,'touch-zoom');
  const main=group(right,'touch-main');
  const stick=group(root,'touch-stick');
  stick.hidden=true;stick.setAttribute('aria-hidden','true');
  world.onTouchStick=input=>{
    stick.hidden=!input;
    if(!input)return;
    for(const [name,value] of Object.entries({left:input.left,top:input.top,size:input.radius*2,x:input.x,y:input.y})){
      stick.style.setProperty('--stick-'+name,value+'px');
    }
    stick.toggleAttribute('data-fast',input.fast);
  };
  context.setAttribute('role','group');context.setAttribute('aria-label','Tương tác');
  directions.setAttribute('role','group');directions.setAttribute('aria-label','Di chuyển');
  zoom.setAttribute('role','group');zoom.setAttribute('aria-label','Thu phóng camera');
  const equipped=['returnEventChair','oxygenControls'].map(id=>{
    const element=document.getElementById(id);
    return {element,parent:element.parentNode,next:element.nextSibling};
  });
  const held=new Map(),taps=new Map(),keyButtons=new Map();
  let active=false,refreshFrame=0,inputMode=null,lastTouch=-Infinity;
  const isPlaying=()=>active&&isAvailable()&&!isBlocked()&&!document.activeElement?.closest(textEntry)&&!document.hidden;
  const coarse=matchMedia('(any-pointer: coarse)'),fine=matchMedia('(any-pointer: fine)');
  const prefersTouch=()=>navigator.maxTouchPoints>0||coarse.matches;

  function bindTouchTap(element,activate){
    let ignoreClickUntil=0;
    element.addEventListener('pointerdown',event=>{
      if(event.pointerType!=='touch'||!isPlaying()||element.disabled||element.hasAttribute('data-touch-press'))return;
      event.preventDefault();ignoreClickUntil=performance.now()+750;
      world.sceneTouch.share();
      taps.set(event.pointerId,element);element.setAttribute('data-touch-press','');
      element.setPointerCapture(event.pointerId);
    });
    const finish=(event,tap)=>{
      if(taps.get(event.pointerId)!==element)return;
      taps.delete(event.pointerId);element.removeAttribute('data-touch-press');
      ignoreClickUntil=performance.now()+750;
      if(!tap||!isPlaying()||element.disabled)return;
      const r=element.getBoundingClientRect();
      if(event.clientX>=r.left&&event.clientX<=r.right&&event.clientY>=r.top&&event.clientY<=r.bottom)activate();
    };
    element.addEventListener('pointerup',event=>finish(event,true));
    for(const type of ['pointercancel','lostpointercapture'])element.addEventListener(type,event=>finish(event,false));
    element.addEventListener('click',event=>{
      if(event.pointerType!=='touch'&&!event.sourceCapabilities?.firesTouchEvents&&
        !(event.detail>0&&performance.now()<ignoreClickUntil))return;
      event.stopImmediatePropagation();event.preventDefault();
    },true);
  }

  function button(parent,command,label,{icon,path=false,key,hold=false}={}){
    const element=document.createElement('button');
    element.type='button';element.className='touch-button';element.dataset.touchCommand=command;
    element.title=label;element.setAttribute('aria-label',label);
    if(key)element.textContent=key;
    if(icon)element.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+iconMarkup(icon,path)+'</svg>';
    if(hold){
      keyButtons.set(command,element);
      element.addEventListener('pointerdown',event=>{
        if(event.pointerType!=='touch'||!isPlaying()||element.disabled)return;
        event.preventDefault();
        held.set(event.pointerId,{command,element});
        element.setPointerCapture(event.pointerId);
        publish();
      });
      const release=event=>{
        if(held.get(event.pointerId)?.element!==element)return;
        held.delete(event.pointerId);publish();
      };
      for(const event of ['pointerup','pointercancel','lostpointercapture'])element.addEventListener(event,release);
    }else{
      bindTouchTap(element,()=>run(command));
      element.onclick=()=>{if(isPlaying()&&!element.disabled)run(command);};
    }
    parent.append(element);return element;
  }
  const ctxQ=button(context,'exit','Q · Đứng dậy hoặc rời tương tác',{key:'Q'});
  const pray=button(context,'prostration','Quỳ lạy Phật',{key:'Quỳ lạy Phật'});
  pray.hidden=true;
  pray.setAttribute('data-context-label','');
  const ctxE=button(context,'interact','E · Tương tác',{key:'E'});
  for(const [key,label] of [['W','Đi tới'],['A','Sang trái'],['D','Sang phải'],['S','Lùi lại']]){
    button(directions,'Key'+key,`${key} · ${label}`,{key,hold:true});
  }
  const away=button(zoom,'zoomOut','Zoom ra',{icon:'minus',path:true});
  const near=button(zoom,'zoomIn','Zoom vào',{icon:'plus',path:true});
  const jump=button(main,'jump','Space · Nhảy',{icon:'action-jump'});
  const sprint=button(main,'ShiftLeft','Shift · Chạy hoặc kết hợp với Q hay E',{icon:'shift',path:true,hold:true});
  const control=button(main,'ControlLeft','Ctrl · Kết hợp với E để ngồi sàn',{icon:'ctrl',path:true,hold:true});
  for(const id of ['returnEventChair','oxygenBreathing','oxygenReturn']){
    const element=document.getElementById(id);
    bindTouchTap(element,()=>element.click());
  }
  sprint.setAttribute('aria-pressed','false');
  control.setAttribute('aria-pressed','false');
  root.addEventListener('contextmenu',event=>event.preventDefault());

  function publish(){
    const keys=Object.fromEntries([...held.values()].map(({command})=>[command,true]));
    world.setTouchKeys(held.size?keys:null);
    for(const [command,element] of keyButtons){
      element.toggleAttribute('data-held',!!keys[command]);
      if(element.hasAttribute('aria-pressed'))element.setAttribute('aria-pressed',String(!!keys[command]));
    }
    queueRefresh();
  }

  function cancel(){
    const captures=[...held.entries()];
    if(captures.length){
      held.clear();publish();
      for(const [id,{element}] of captures)if(element.hasPointerCapture(id))element.releasePointerCapture(id);
    }
    const pressed=[...taps.entries()];taps.clear();
    for(const [id,element] of pressed){
      element.removeAttribute('data-touch-press');
      if(element.hasPointerCapture(id))element.releasePointerCapture(id);
    }
    world.cancelTouchCamera();
  }
  function queueRefresh(){
    if(refreshFrame)return;
    refreshFrame=requestAnimationFrame(()=>{refreshFrame=0;refresh();});
  }
  function setActive(next){
    if(active===next)return;
    active=next;
    cancel();
    document.body.classList.toggle('touch-input',active);
    for(const {element,parent,next:after} of equipped){
      if(active)equipment.append(element);
      else parent.insertBefore(element,after);
    }
    if(active)queueRefresh();else root.hidden=true;
  }

  function labelContext(element,shortcut,fallback,state,hideInactive){
    const plain=Boolean(state?.plain),caption=state?.label||fallback;
    const label=plain?caption:`${shortcut} · ${caption}`;
    const content=plain?caption:shortcut;
    if(element.textContent!==content)element.textContent=content;
    element.toggleAttribute('data-context-label',plain);
    element.hidden=Boolean(hideInactive&&!state);
    if(element.title!==label){
      element.title=label;element.setAttribute('aria-label',label);
    }
    element.toggleAttribute('data-contextual',Boolean(state));
    element.disabled=Boolean(state?.disabled);
  }

  const docks=[...document.querySelectorAll('.cinema-bottom-bar,#plazaControls,#app .bottom-links,#restoreFunctions')];
  const rail=document.getElementById('functionRail'),roomHeader=document.querySelector('.cinema-top');
  const seatStatus=document.querySelector('.cinema-bottom'),chat=document.getElementById('floatingChatMessages');
  const caption=document.getElementById('mediaCaption');
  function visible(element){
    return element.getClientRects().length>0&&getComputedStyle(element).visibility==='visible';
  }
  function fit(){
    if(!active)return;
    const bottomEdges=docks.filter(visible).map(element=>innerHeight-element.getBoundingClientRect().top);
    const bottom=Math.max(0,...bottomEdges);
    const railClearance=visible(rail)?innerWidth-rail.getBoundingClientRect().left+6:0;
    root.style.setProperty('--touch-dock-bottom',Math.ceil(bottom)+'px');
    root.style.setProperty('--touch-rail-clearance',Math.ceil(railClearance)+'px');
    if(visible(roomHeader))seatStatus.style.setProperty('--touch-seat-top',Math.ceil(roomHeader.getBoundingClientRect().bottom+7)+'px');
    if(!root.hidden){
      const controlTop=Math.min(left.getBoundingClientRect().top,right.getBoundingClientRect().top);
      const aboveControls=Math.ceil(innerHeight-controlTop+7)+'px';
      chat.style.setProperty('--touch-overlay-bottom',aboveControls);
      caption.style.setProperty('--touch-overlay-bottom',aboveControls);
    }
  }

  function refresh(contextAction){
    if(!isPlaying()){
      root.hidden=true;
      if(active)cancel();
      return;
    }
    if(root.hidden){root.hidden=false;fit();}
    const state=readState(contextAction,world.touchKeys);
    labelContext(ctxE,'E','Tương tác',state.interact,state.hideInactive);
    labelContext(ctxQ,'Q','Đứng dậy hoặc rời tương tác',state.exit,state.hideInactive);
    pray.hidden=!state.prostration;
    control.disabled=!state.postures;
    jump.disabled=!state.jump;
    away.disabled=near.disabled=state.first;
  }

  function selectInput(mode){
    inputMode=mode;
    setActive(mode==='touch');
  }

  function fromMouse(event){
    if(!event.isTrusted||event.sourceCapabilities?.firesTouchEvents)return false;
    // A tap can also produce mouse events on browsers without sourceCapabilities.
    return fine.matches&&(Boolean(event.sourceCapabilities)||performance.now()-lastTouch>800);
  }

  document.addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch'){
      lastTouch=performance.now();selectInput('touch');
    }else if(event.pointerType==='pen'||event.pointerType==='mouse'&&fromMouse(event))selectInput('physical');
  },true);
  document.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch')lastTouch=performance.now();
    else if(active&&event.pointerType==='mouse'&&(event.movementX||event.movementY)&&fromMouse(event))selectInput('physical');
  },{capture:true,passive:true});
  for(const type of ['pointerup','pointercancel'])document.addEventListener(type,event=>{
    if(event.pointerType==='touch')lastTouch=performance.now();
  },{capture:true,passive:true});
  document.addEventListener('keydown',event=>{
    if(event.isTrusted&&gameplayKeys.has(event.code)&&!event.isComposing&&!event.target?.closest?.(textEntry))selectInput('physical');
  },true);
  document.addEventListener('wheel',event=>{if(fromMouse(event))selectInput('physical');},{capture:true,passive:true});
  document.addEventListener('focusin',event=>{
    if(event.target.closest?.(textEntry)){cancel();refresh();}
  });
  document.addEventListener('focusout',queueRefresh);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();queueRefresh();});
  window.addEventListener('blur',cancel);
  window.addEventListener('resize',()=>{fit();queueRefresh();});
  matchMedia('(orientation: portrait)').addEventListener('change',()=>{cancel();fit();queueRefresh();});
  coarse.addEventListener('change',()=>{if(!inputMode)setActive(prefersTouch());});
  const sizes=new ResizeObserver(fit);
  for(const element of [...docks,rail,roomHeader,left,right])sizes.observe(element);
  const display=new MutationObserver(()=>{fit();queueRefresh();});
  for(const element of document.querySelectorAll('dialog,.modal,#app,#cinemaPanel,#seatMap,#chatBox,#queueModal,#ownerPanel,#optionsPanel,#actionMenu,#cameraHelpPanel,#icuPanel,#icuBoardPanel')){
    display.observe(element,{attributes:true,attributeFilter:['class','open']});
  }
  setActive(prefersTouch());
  world.touchInputAllowed=isPlaying;
  world.onControlsReset=cancel;
  return {refresh,cancel};
}

