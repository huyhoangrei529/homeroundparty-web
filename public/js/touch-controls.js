const textEntry='input:not([type]),input:is([type="text"],[type="search"],[type="url"],[type="email"],[type="tel"],[type="password"],[type="number"]),textarea,[contenteditable]:not([contenteditable="false"])';
const gameplayKeys=new Set(['KeyW','KeyA','KeyS','KeyD','KeyE','KeyQ','KeyR','Space','Escape',
  'ArrowUp','ArrowLeft','ArrowDown','ArrowRight','ShiftLeft','ShiftRight','ControlLeft','ControlRight']);

const zoomPaths={zoomIn:'M5 12h14M12 5v14',zoomOut:'M5 12h14'};

export function mountMobileControls(root,world,{isAvailable,isBlocked,readState,run}){
  function group(parent,name){
    const element=document.createElement('div');
    element.className=name;parent.append(element);return element;
  }
  const left=group(root,'touch-left');
  const equipment=group(left,'touch-equipment'),context=group(left,'touch-context');
  const movement=group(left,'touch-movement'),zoom=group(movement,'touch-zoom');
  const stick=group(movement,'touch-stick');
  stick.setAttribute('role','group');stick.setAttribute('aria-label','Joystick di chuyển');
  stick.addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch'&&world.sceneTouch.startStick(event,stick.getBoundingClientRect()))event.preventDefault();
  });
  stick.addEventListener('pointermove',world.sceneTouch.updateStick);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])stick.addEventListener(type,world.sceneTouch.finishStick);
  world.onTouchStick=input=>{
    stick.style.setProperty('--stick-x',(input?.x??0)+'px');
    stick.style.setProperty('--stick-y',(input?.y??0)+'px');
    stick.toggleAttribute('data-fast',Boolean(input?.fast));
  };
  context.setAttribute('role','group');context.setAttribute('aria-label','Tương tác');
  zoom.setAttribute('role','group');zoom.setAttribute('aria-label','Thu phóng camera');
  const equipped=['returnEventChair','oxygenControls'].map(id=>{
    const element=document.getElementById(id);
    return {element,parent:element.parentNode,next:element.nextSibling};
  });
  const taps=new Map();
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

  function button(parent,command,label,key){
    const element=document.createElement('button');
    element.type='button';element.className='touch-button';element.dataset.touchCommand=command;
    element.title=label;element.setAttribute('aria-label',label);
    if(key)element.textContent=key;
    if(zoomPaths[command])element.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+zoomPaths[command]+'"/></svg>';
    bindTouchTap(element,()=>run(command));
    element.onclick=()=>{if(isPlaying()&&!element.disabled)run(command);};
    parent.append(element);return element;
  }
  const ctxQ=button(context,'exit','Q · Đứng dậy hoặc rời tương tác','Q');
  const pray=button(context,'prostration','Quỳ lạy Phật','Quỳ lạy Phật');
  pray.hidden=true;
  pray.setAttribute('data-context-label','');
  const ctxE=button(context,'interact','E · Tương tác','E');
  button(zoom,'zoomIn','Phóng to camera');
  button(zoom,'zoomOut','Thu nhỏ camera');
  for(const id of ['returnEventChair','oxygenBreathing','oxygenReturn']){
    const element=document.getElementById(id);
    bindTouchTap(element,()=>element.click());
  }
  root.addEventListener('contextmenu',event=>event.preventDefault());

  function cancel(){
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
    if(active)world.clearKeyboardInput();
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
  const roomHeader=document.querySelector('.cinema-top');
  const seatStatus=document.querySelector('.cinema-bottom'),chat=document.getElementById('floatingChatMessages');
  const caption=document.getElementById('mediaCaption');
  function visible(element){
    return element.getClientRects().length>0&&getComputedStyle(element).visibility==='visible';
  }
  function fit(){
    if(!active)return;
    const bottomEdges=docks.filter(visible).map(element=>innerHeight-element.getBoundingClientRect().top);
    const bottom=Math.max(0,...bottomEdges);
    root.style.setProperty('--touch-dock-bottom',Math.ceil(bottom)+'px');
    if(visible(roomHeader))seatStatus.style.setProperty('--touch-seat-top',Math.ceil(roomHeader.getBoundingClientRect().bottom+7)+'px');
    if(!root.hidden){
      const controlTop=left.getBoundingClientRect().top;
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
    const state=readState(contextAction);
    labelContext(ctxE,'E','Tương tác',state.interact,state.hideInactive);
    labelContext(ctxQ,'Q','Đứng dậy hoặc rời tương tác',state.exit,state.hideInactive);
    pray.hidden=!state.prostration;
    stick.toggleAttribute('data-fast',Boolean(world.touchStick?.fast&&world.canTouchSprint()&&!world.sprintSuppressed));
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
  for(const element of [...docks,roomHeader,left])sizes.observe(element);
  const display=new MutationObserver(()=>{
    if(root.closest('.functions-hidden'))cancel();
    fit();queueRefresh();
  });
  for(const element of document.querySelectorAll('dialog,.modal,#app,#cinemaPanel,#seatMap,#chatBox,#queueModal,#ownerPanel,#optionsPanel,#actionMenu,#cameraHelpPanel,#icuPanel,#icuBoardPanel')){
    display.observe(element,{attributes:true,attributeFilter:['class','open']});
  }
  setActive(prefersTouch());
  world.touchInputAllowed=isPlaying;
  world.touchButtonPressed=()=>taps.size>0;
  world.onControlsReset=cancel;
  return {refresh,cancel};
}

