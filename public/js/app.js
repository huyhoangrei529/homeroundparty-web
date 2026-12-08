import {attachDash} from './dash-player.js';
import {loadVimeoPlayer} from './vimeo-player.js';
import {World3D} from './scene3d.js?v=20261208-02';
import {meditationAudioInside,nearestMeditationCushion,meditationBlocked,meditationOccupantBlocked,
  MEDITATION_ENTRY,MEDITATION_STEP_X,isMeditationCinemaPreset,meditationFootwearReady,meditationWheelchairBlocked} from './meditation-layout.js?v=20261207-04';
import {MeditationMusic} from './meditation-music.js?v=20261207-04';
import {canRetrieveMeditationShoes} from './meditation-footwear.js?v=20261207-04';
import {meditationPhase,findProstrationCushion} from './meditation-session.js?v=20261207-04';
import {mountMobileControls} from './touch-controls.js?v=20261208-02';
import {inIcu,ICU_CONDITIONS} from './t1-icu-layout.js';
import {CHEST_FADE,POSTURE_ACTIONS,postureTarget,postureBusy} from './character-postures.js';
import {oxygenBreathing,oxygenCanSit,oxygenNear} from './oxygen.js?v=4';
import {isValidVideoId,shouldTransmitMovement,liveChatForMedia,normalizeSeatId,rowJSeatIds,SEAT_MAP_COLUMNS,CINEMA_ROOM_IDS} from './shared.js?v=20261208-02';
import {detectMediaSource,playbackCapabilities} from './media-sources.js?v=20261127-02';
import {drawPlaybackCurrent,playbackError} from './playback-ui.js?v=20261207-06';
import {ui,icon,control,thumbnail,mediaLabel,queueVoteLabel,createCinemaQueue,createCinemaPoll} from './cinema-panels.js?v=20261207-06';
import {createModerationUi} from './moderation-ui.js?v=20261207-06';
import {T1_CINEMA_ID,isT1Action,t1CinemaSettings,t1ActionEnabled} from './t1-cinema.js';
import {EVENT_TIME_ZONE,CHAIR_COLLISION_RADIUS} from './event-items.js?v=20261128-01';
import {applyHlsVideoQuality} from './video-quality.js';
import {effectRank,BURSTS} from './cinema-effects.js?v=1';
import {mountMissionUi} from './mission-ui.js?v=20261208-01';
const $=id=>document.getElementById(id), socket=io({autoConnect:false});
let homepageActive=location.pathname==='/trang-chu',homepageLeaving=false,missionSession=0,missionUpdatedAt=0;
const missionUi=mountMissionUi($('missionModal'),{refresh:refreshMissions,claim:claimMilestone});
const meditationMusic=new MeditationMusic();
let meditationAudioActive=false;
const meditationDisabledPanels=['ownerPanel','seatMap','queueModal','mediaModal','pollPanel'];
let personalActivity={},activityClock=0;
const meditationWheelchairMessage='Không thể sử dụng xe lăn trong phòng thiền.';
let meditationChairNotice=-Infinity;
let shopCatalog=[],shopOwned=[],shopCoins=0,shopWalletRevision=-1,shopCategory='all',pendingOutfit=null,wardrobeOnly=false,wardrobeSelection='';
let plazaOwnerAccess=false;
let chatMode='cinema',pendingChatImage='',volumeLevel=Number(localStorage.getItem('epartyVolume')??70),volumeMuted=localStorage.getItem('epartyMuted')==='true',world, currentRoom='plaza', roomState=null, playerId=null, rooms=[], moveTimer=0, lastSentMovement=null, profileReady=false, mediaTab='video',mediaIntent='play',savedAvatar={gender:'male',skin:'#e6b38a',outfit:'#f2eee6',shirtColor:'#f2eee6',pantsColor:'#17202d',skirtColor:'#102b50',shortsColor:'#102b50',stripeColor:'#f2eee6',shoeColor:'#f5f0e7',hairColor:'#17263a',eyeColor:'#392719',faceShape:'round',hairstyle:'short',femaleHairStyle:'long',eyeStyle:'round',outfitStyle:'casual',accessory:'none',marking:'',markingColor:'#ffffff',showMarking:true,outfitId:'default',equippedItems:[],jacketColor:'#c8102e',femaleLowerOutfit:'skirt',tieColor:'#142750',formalShoesColor:'#17191d',muHomeColor:null,muAwayColor:null,muHomeShortsColor:null,muAwayShortsColor:null,muJerseyNumber:'',muShortsNumber:''},videoState={videoId:'',playing:false,time:0,updatedAt:Date.now(),media:null,playbackRate:1},ytPlayer=null,activeVideoId='',mediaLoadToken=0,meshVideo=null,hlsPlayer=null,webrtcPeer=null,webrtcSessionUrl='',webrtcRetryTimer=0,towerVideoState=null;
let wardrobeReturnToProfile=false,activeLowerColorTarget='',joinSequence=0,joinPendingRoom='';
const floatingChatSeenIds=new Set();
let ownChatIds=new Set();
const cameraBar=document.querySelector('.cinema-camera-controls'), cinemaCameraHome=cameraBar.parentNode;
const bottomBar=cinemaCameraHome.parentNode, cinemaBottomHome=bottomBar.parentNode;
const cinemaBottomAnchor=bottomBar.nextElementSibling;
const floatingChat=$('floatingChatMessages'),cinemaFloatingChatAnchor=floatingChat.nextElementSibling;
let eventLayout=null,equipmentPending=false;
let effectGrants={},effectPending=false;
let t1Settings=t1CinemaSettings();
const equipmentErrors={
  EVENT_LOCKED:'Trang bị chưa mở trong sự kiện.',PLAZA_ONLY:'Chỉ dùng thử xe lăn ở quảng trường.',
  ALREADY_ALLOCATED:'Bạn đã có một xe lăn trong khu vực này.',CHAIRS_FULL:'Rạp đã cấp hết 3 xe lăn.',
  NO_SPAWN_SPACE:'Chưa có vị trí đủ trống để đặt xe lăn.',CHAIR_SPAWNING:'Hãy đợi xe đi hết qua cổng.',
  TOO_FAR:'Hãy đến gần xe lăn hơn.',STAND_FIRST:'Hãy rời xe lăn trước.',
  OCCUPIED:'Hãy đứng lên hoặc chờ xe trống.',EMOTE_BUSY:'Nhân vật đang thực hiện động tác.',
  NO_CHAIR:'Xe lăn này hiện không dành cho bạn.'
};
const hostReplaceDialog=$('hostReplaceDialog');
let hostReplacementRequest=null;
const graphicsButton=$('graphicsQualityBtn'), graphicsMenu=$('graphicsQualityMenu');
let videoQuality=localStorage.getItem('epartyVideoQuality')==='performance'?'performance':'high';
function refreshVideoQualityStatus(){
  const status=$('videoQualityStatus');
  const plaza=currentRoom==='plaza';
  const media=plaza?towerVideoState?.faces?.[world?.towerAudio?.source]?.media??towerVideoState?.faces?.north.media:videoState.media;
  const type=media?.type||(plaza&&world?.towerRenderMode==='youtube'?'video':'');
  const players=plaza?[...world.towerScreens?.values()||[]].map(face=>face.feed?.hls):[hlsPlayer];
  if(type==='video'||type==='livestream')status.textContent='YouTube tự chọn chất lượng phát phù hợp với kết nối.';
  else if(type==='webrtc')status.textContent='Chất lượng WebRTC do nguồn phát và kết nối quyết định.';
  else if(type==='hls')status.textContent=players.some(player=>player?.levels?.length>1)
    ?'Áp dụng cho các đoạn video tiếp theo.'
    :players.some(player=>player?.levels?.length===1)?'Luồng HLS này chỉ cung cấp một mức chất lượng.'
      :'Đang chờ danh sách chất lượng HLS. Trình phát gốc tự chọn nếu dùng chế độ tương thích.';
  else if(type==='direct')status.textContent='Tệp video này chỉ cung cấp một mức chất lượng.';
  else if(type==='web')status.textContent='Chất lượng do trang nhúng quản lý.';
  else status.textContent='Ưu tiên sẽ được áp dụng khi nguồn phát hỗ trợ.';
}
function syncVideoQuality(){
  world.setTowerVideoQuality(videoQuality);
  applyHlsVideoQuality(hlsPlayer,videoQuality);
  $('graphicsQualityLabel').textContent=videoQuality==='high'?'Ưu tiên nét':'Ưu tiên nhẹ';
  graphicsMenu.querySelectorAll('[data-graphics]').forEach(option=>
    option.setAttribute('aria-pressed',String(option.dataset.graphics===videoQuality)));
}
function setGraphicsMenu(open){
  setFunctionalPanel(graphicsMenu.id,open);
  if(open){
    refreshVideoQualityStatus();
    const rect=graphicsButton.getBoundingClientRect();
    graphicsMenu.style.left=Math.max(8,Math.min(rect.left,innerWidth-graphicsMenu.offsetWidth-8))+'px';
    graphicsMenu.style.bottom=(innerHeight-rect.top+8)+'px';
  }
}
function updateRoomToolbars(){
  const waiting=currentRoom==='gathering',icu=Boolean(inLocalIcu()),usesDock=waiting||icu;
  const cinema=CINEMA_ROOM_IDS.includes(currentRoom);
  const dock=$('gatheringCameraDock');
  dock.classList.toggle('hidden',!usesDock);
  dock.classList.toggle('icu-dock',icu);
  if(usesDock)dock.append(bottomBar);
  else if(bottomBar.parentNode!==cinemaBottomHome)cinemaBottomHome.insertBefore(bottomBar,cinemaBottomAnchor);
  const chatHost=usesDock?dock:$('cinemaPanel');
  if(floatingChat.parentNode!==chatHost){
    chatHost.insertBefore(floatingChat,usesDock?bottomBar:cinemaFloatingChatAnchor);
  }
  floatingChat.setAttribute('aria-label',waiting?'Tin nhắn trong phòng chờ':'Tin nhắn trong rạp');
  bottomBar.querySelector('.cinema-volume').classList.toggle('hidden',waiting);
  $('gatheringActionBtn').classList.toggle('hidden',!usesDock);
  $('gatheringChatBtn').classList.toggle('hidden',!usesDock);
  cameraBar.append($('gatheringActionBtn'),$('gatheringChatBtn'));
  $('actionMenu').classList.toggle('cinema-actions-menu',cinema&&!icu);
  if(usesDock)bottomBar.append($('actionMenu'));
  else if(cinema)$('cinemaPanel').append($('actionMenu'));
  else document.body.append($('actionMenu'));
  if(cinema||waiting)cinemaCameraHome.append(graphicsButton);
  else $('plazaControls').prepend(graphicsButton);
  graphicsButton.classList.toggle('hidden',usesDock);
  setGraphicsMenu(false);
  updatePlazaAudioControls();
  if(usesDock)hideFunctionalPanel('cameraHelpPanel');
  refreshCameraButtons();
}
graphicsButton.onclick=()=>setGraphicsMenu(graphicsMenu.classList.contains('hidden'));
graphicsMenu.querySelectorAll('[data-graphics]').forEach(option=>option.onclick=()=>{
  videoQuality=option.dataset.graphics;
  localStorage.setItem('epartyVideoQuality',videoQuality);
  syncVideoQuality();
  setGraphicsMenu(false);
  graphicsButton.focus();
});
addEventListener('resize',()=>{if(!graphicsMenu.classList.contains('hidden'))setGraphicsMenu(true);});
const modalIds=['loginModal','rulesModal','roomsModal','adminModal','chatReportModal','profileModal','shopModal','supportModal','mediaModal','queueModal','pollPanel','missionModal','bugReportModal','contactCinemaModal','shareCinemaModal'];
const panelTriggers={
  loginModal:['googleSignIn'],rulesModal:['[data-panel="policy"]'],roomsModal:['roomsBtn','roomsFunction','cinemaRoomPicker','ticketBtn'],
  adminModal:['adminBtn'],profileModal:['profileBtn'],shopModal:['shopFunction','[data-panel="shop"]','wardrobeFunction'],
  supportModal:['[data-panel="support"]'],mediaModal:['cinemaSubmitBtn','chooseVideo','queueAddBtn'],towerMediaModal:['towerMediaBtn'],
  queueModal:['queueFunction','queueBtn'],bugReportModal:['reportFunction','[data-panel="report"]'],
  contactCinemaModal:['contactCinemaBtn','[data-panel="contact"]'],shareCinemaModal:['shareCinemaBtn'],
  seatMap:['seatsFunction','seatsBtn'],ownerPanel:['ownerFunction'],optionsPanel:['optionsFunction'],
  pollPanel:['pollFunction'],missionModal:['plazaMissions','cinemaMissions','homepageMissions'],
  chatBox:['gatheringChatBtn'],icuPanel:['icuFunction'],icuBoardPanel:[],
  actionMenu:['actionsBtn','emoteToggle','cinemaActionBtn','gatheringActionBtn'],cameraHelpPanel:['guideFunction','cameraHelpBtn','helpBtn'],
  [graphicsMenu.id]:[graphicsButton.id],plazaAudioSourceMenu:['plazaSourceButton'],plazaVolumeMenu:['plazaVolumeButton']
};
const functionalPanels=new Set([...modalIds,...Object.keys(panelTriggers)]);
let activeFunctionalPanel='',profileDraft=null;
function triggersFor(id){
  return (panelTriggers[id]||[]).map(trigger=>trigger.startsWith('[')?document.querySelector(trigger):$(trigger)).filter(Boolean);
}
function setFunctionalPanel(id,open=true){
  if(open&&cinemaPanelRestricted()&&meditationDisabledPanels.includes(id))return;
  if(open&&activeFunctionalPanel&&activeFunctionalPanel!==id&&
      !(id==='chatReportModal'&&activeFunctionalPanel==='chatBox'))hideFunctionalPanel(activeFunctionalPanel,id);
  $(id).classList.toggle('hidden',!open);
  for(const trigger of triggersFor(id)){
    trigger.setAttribute('aria-controls',id);
    trigger.setAttribute('aria-expanded',String(open));
  }
  if(open&&id==='cameraHelpPanel'&&world){
    world.clearKeyboardInput();world.cancelTapNavigation();world.cancelTouchCamera();
  }
  if(open)activeFunctionalPanel=id;
  else if(activeFunctionalPanel===id)activeFunctionalPanel='';
}
function hideFunctionalPanel(id,next=''){
  if(id==='pollPanel')drawRoomPoll.reset();
  if(id==='chatBox'||id==='chatReportModal'&&(currentRoom==='gathering'||inLocalIcu())){
    setFunctionalPanel('chatReportModal',false);
    setFunctionalPanel('chatBox',false);
  }
  if(id==='mediaModal')$('mediaPreview').replaceChildren();
  if(id==='profileModal'&&!(next==='shopModal'&&wardrobeReturnToProfile)){
    profileDraft={avatar:readAvatar(),name:$('profileName').value,outfit:pendingOutfit,selection:wardrobeSelection};
    world?.disposeAvatarPreview();
  }
  if(id==='shopModal'&&wardrobeReturnToProfile&&next!=='profileModal'){
    profileDraft={avatar:readAvatar(),name:$('profileName').value,outfit:pendingOutfit,selection:wardrobeSelection};
    wardrobeReturnToProfile=false;
    world?.disposeAvatarPreview();
  }
  setFunctionalPanel(id,false);
}
function toggleFunctionalPanel(id){
  if(activeFunctionalPanel===id&&!$(id).classList.contains('hidden'))hideFunctionalPanel(id);
  else setFunctionalPanel(id);
}
function closePanelOutside(event){
  if(!activeFunctionalPanel||hostReplaceDialog.open)return;
  const panel=$(activeFunctionalPanel);
  if(panel.classList.contains('hidden')){setFunctionalPanel(activeFunctionalPanel,false);return;}
  const content=panel.classList.contains('modal')?panel.querySelector('.modal-card')||panel:panel;
  if((currentRoom==='gathering'||inLocalIcu())&&['chatBox','chatReportModal'].includes(activeFunctionalPanel)&&
      ($('chatBox').contains(event.target)||bottomBar.querySelector('.inline-chat').contains(event.target)||
        $('gatheringChatBtn').contains(event.target)))return;
  if(content.contains(event.target)||triggersFor(activeFunctionalPanel).some(trigger=>trigger.contains(event.target)))return;
  event.dismissedGameplayPanel=true;
  hideFunctionalPanel(activeFunctionalPanel);
}
document.addEventListener('pointerdown',closePanelOutside,true);
document.addEventListener('click',event=>{if(event.detail===0)closePanelOutside(event);},true);
const guestAvatar = {...savedAvatar};
const PENDING_CINEMA = 'epartyPendingCinema';
let authenticated = false, googleEnabled = false, loginRoom = '', signingOut = false;
let platformRole='guest',eventPermissions=[],platformRestricted=false;
let pendingPolicy=null,policyReachedEnd=false,policySubmitting=false;
const policyGate=$('policyGate'),policyScroll=$('policyScroll');
const moderationUi=createModerationUi({
  openModal,closeModals,toast,socket,retryAccess:()=>loadProfile(),
  closeChatReport:()=>{
    setFunctionalPanel('chatReportModal',false);
    if((currentRoom==='gathering'||inLocalIcu())&&!$('chatBox').classList.contains('hidden'))setFunctionalPanel('chatBox');
  },
  signIn:()=>showLogin('', 'Đăng nhập Google để gửi hoặc báo cáo tin nhắn.')
});
const initialQuery = new URLSearchParams(location.search);
let authResult = initialQuery.get('auth');
let INVITED_ROOM_ID = CINEMA_ROOM_IDS.includes(initialQuery.get('room')) ? initialQuery.get('room') : '';
const T1_INVITATION_KEY='homeground-t1-invitation';
if(INVITED_ROOM_ID===T1_CINEMA_ID&&/^[\w-]{43}$/.test(initialQuery.get('invite')??'')){
  sessionStorage.setItem(T1_INVITATION_KEY,initialQuery.get('invite'));
}
let resumeCinema = sessionStorage.getItem(PENDING_CINEMA)||'';
if (!CINEMA_ROOM_IDS.includes(resumeCinema)) resumeCinema = '';
if (authResult) {
  initialQuery.delete('auth');
  history.replaceState(null,'',location.pathname+(initialQuery.size?'?'+initialQuery:'')+location.hash);
}

function buildPolicyContents(){
  const topics=[
    ['Bản quyền','M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9Zm-2-10 1.5 1.5L15 10'],
    ['Nền tảng phát','M7 4v16l13-8L7 4Z'],
    ['Cộng đồng','M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.2a4 4 0 0 1 0 7.6M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'],
    ['Quyền riêng tư','M6 11h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Zm2 0V7a4 4 0 0 1 8 0v4'],
    ['Báo cáo và xử lý','M5 22V3m0 1c5-4 9 4 15 0v11c-6 4-10-4-15 0'],
    ['Xác nhận','M12 22s7-3 7-9V5l-7-3-7 3v8c0 6 7 9 7 9Zm-2-10 1.5 1.5L15 10']
  ];
  const svgNamespace='http://www.w3.org/2000/svg';
  const originals=$('rulesModal').querySelectorAll('.rules-card > section');
  originals.forEach((original,index)=>{
    const section=original.cloneNode(true);
    section.id='policy-section-'+(index+1);
    const heading=section.querySelector('h3');
    const [title,pathData]=topics[index]||[heading.textContent];
    if(pathData){
      const icon=document.createElementNS(svgNamespace,'svg');
      const path=document.createElementNS(svgNamespace,'path');
      icon.setAttribute('class','toolbar-symbol');
      icon.setAttribute('viewBox','0 0 24 24');
      icon.setAttribute('aria-hidden','true');
      path.setAttribute('d',pathData);
      icon.append(path);
      heading.prepend(icon);
    }
    const link=document.createElement('a');
    link.href='#'+section.id;
    link.textContent=`${String(index+1).padStart(2,'0')} · ${title}`;
    link.onclick=event=>{
      event.preventDefault();
      section.scrollIntoView({block:'start'});
    };
    $('policySections').append(section);
    $('policyContents').append(link);
  });
}
function currentPolicyIsDisplayed(){
  return pendingPolicy?.version===$('rulesModal').dataset.policyVersion;
}
function updatePolicyControls(){
  if(!policyGate.open)return;
  if(policyScroll.scrollHeight-policyScroll.clientHeight-policyScroll.scrollTop<=3)policyReachedEnd=true;
  $('policyConsent').disabled=!currentPolicyIsDisplayed()||!policyReachedEnd||policySubmitting;
  $('policyAccept').disabled=$('policyConsent').disabled||!$('policyConsent').checked;
}
function showPolicyGate(session){
  const previous=pendingPolicy;
  pendingPolicy=session.policy;
  socket.disconnect();
  closeModals();
  world.resetControls();
  updateAuthUi();
  if(!$('policySections').children.length)buildPolicyContents();
  $('policyVersion').textContent='Phiên bản '+pendingPolicy.version;
  $('policyOutdated').hidden=currentPolicyIsDisplayed();
  $('policyOutdated').querySelector('a').href=location.pathname+location.search;
  $('policyWelcome').textContent=`Chào ${session.name||'bạn'}. Vui lòng đọc và xác nhận các quy tắc dưới đây trước khi tham gia.`;
  if(!policyGate.open||previous?.challenge!==pendingPolicy.challenge||previous?.version!==pendingPolicy.version){
    policyReachedEnd=false;
    $('policyConsent').checked=false;
    $('policyStatus').textContent='';
    if(!policyGate.open)policyGate.showModal();
    policyScroll.scrollTop=0;
    policyScroll.focus({preventScroll:true});
  }
  updatePolicyControls();
}
function closePolicyGate(){
  pendingPolicy=null;
  policyReachedEnd=false;
  $('policyConsent').checked=false;
  if(policyGate.open)policyGate.close();
}
policyGate.addEventListener('cancel',event=>event.preventDefault());
window.addEventListener('keydown',event=>{
  if(policyGate.open||hostReplaceDialog.open)event.stopImmediatePropagation();
},true);
policyScroll.addEventListener('scroll',updatePolicyControls,{passive:true});
new ResizeObserver(updatePolicyControls).observe(policyScroll);
$('policyConsent').onchange=updatePolicyControls;
$('policyLogout').onclick=signOut;
$('policyAcceptanceForm').onsubmit=async event=>{
  event.preventDefault();
  if(!currentPolicyIsDisplayed()||!policyReachedEnd||!$('policyConsent').checked||policySubmitting)return;
  policySubmitting=true;
  updatePolicyControls();
  $('policyStatus').textContent='Đang lưu xác nhận…';
  try{
    const {version,challenge}=pendingPolicy;
    const response=await fetch('/api/auth/policy',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({accepted:true,version,challenge})});
    const result=await response.json();
    if(result.restriction)return suspendPlatform(result.restriction);
    if(response.status===401||response.status===409)return await loadProfile();
    if(!response.ok||!result.ok)throw Error('POLICY_SAVE_FAILED');
    await loadProfile();
  }catch{
    $('policyStatus').textContent='Chưa lưu được xác nhận. Vui lòng thử lại.';
  }finally{
    policySubmitting=false;
    updatePolicyControls();
  }
};

function updateAuthUi() {
  for (const id of ['profileBtn','nameInput','logoutBtn','googleSignOut']) $(id).classList.toggle('hidden',!authenticated);
  $('googleSignIn').classList.toggle('hidden',authenticated);
  $('homepageSignIn').hidden=authenticated;
  $('homepageSignOut').hidden=!authenticated;
  if(homepageActive&&profileReady)renderHomepage();
  moderationUi.setRole(authenticated?platformRole:'guest',authenticated?eventPermissions:[]);
}

function showLogin(room = '', message = '') {
  loginRoom = room;
  const titles = {rap1:'Rạp 1',rap2:'Rạp 2',outdoor:'Rạp ngoài trời',t1:'Rạp T1'};
  $('loginTitle').textContent = titles[room] || 'Đăng nhập';
  $('loginMessage').textContent = room ? 'Đăng nhập để vào rạp cùng mọi người'
    : 'Đăng nhập Google để lưu diện mạo và trang phục';
  const status = message || (!googleEnabled ? 'Máy chủ chưa được cấu hình đăng nhập Google.' : '');
  $('loginStatus').textContent = status;
  $('loginStatus').hidden = !status;
  $('roomsModal').classList.add('hidden');
  $('chatBox').classList.add('hidden');
  openModal('loginModal');
  $('googleModalSignIn').focus();
}

function startGoogleLogin(room = '') {
  if (!googleEnabled) return showLogin(room);
  if (room) sessionStorage.setItem(PENDING_CINEMA,room);
  else sessionStorage.removeItem(PENDING_CINEMA);
  location.assign(homepageActive?'/auth/google?from=homepage':'/auth/google');
}

function openRules() {
  closeModals();
  world.resetControls();
  openModal('rulesModal');
  $('rulesModal').querySelector('[data-close]').focus();
}

function enterCurrentRoom() {
  if(homepageActive){renderHomepage();return;}
  const wanted = resumeCinema || INVITED_ROOM_ID || currentRoom;
  resumeCinema = '';
  if (!authenticated && CINEMA_ROOM_IDS.includes(wanted)) {
    join('plaza',false,wanted);
  } else {
    join(wanted);
  }
}

function refreshCinemaSession(roomId) {
  if(homepageActive){
    resumeCinema='';sessionStorage.removeItem(PENDING_CINEMA);socket.disconnect();
    loadProfile().then(()=>{if(!authenticated&&!pendingPolicy&&!platformRestricted)showLogin('','Vui lòng đăng nhập Google để vào rạp.');});
    return;
  }
  resumeCinema = roomId;
  sessionStorage.setItem(PENDING_CINEMA,roomId);
  socket.disconnect();
  loadProfile();
}

async function loadProfile() {
  profileReady = false;
  authenticated = false;
  clearMissionSession();
  savedAvatar = {...guestAvatar};
  shopOwned = [];
  shopCoins = 0;
  shopWalletRevision = -1;
  try {
    const check=await fetch('/api/auth/session');
    if(!check.ok)throw Error('SESSION_UNAVAILABLE');
    const session=await check.json();
    googleEnabled = session.enabled === true;
    if(session.restriction){suspendPlatform(session.restriction);return;}
    platformRestricted=false;
    $('accessRestrictionModal').classList.add('hidden');
    if(session.policy?.required)return showPolicyGate(session);
    closePolicyGate();
    authenticated = session.authenticated === true;
    platformRole=session.role||'guest';
    eventPermissions=session.eventPermissions||[];
    moderationUi.setMute(session.chatRestriction);
    if (authenticated) {
      const response = await fetch('/api/profile');
      if(response.status===403){
        const denied=await response.json();
        if(denied.restriction){suspendPlatform(denied.restriction);return;}
        if(denied.error==='POLICY_REQUIRED')return loadProfile();
        throw Error('PROFILE_UNAVAILABLE');
      }
      if (!response.ok) throw Error('PROFILE_UNAVAILABLE');
      const profile = await response.json();
      savedAvatar = {...guestAvatar,...profile.avatar};
      $('nameInput').value = profile.name || session.name || 'Khách';
      applyShopWallet(profile);
    }
  } catch {
    authenticated = false;
    if(policyGate.open){
      $('policyStatus').textContent='Chưa kiểm tra được phiên đăng nhập. Vui lòng thử lại.';
      return;
    }
    toast('Không lấy được phiên hoặc hồ sơ nhân vật.');
  }
  profileReady = true;
  updateAuthUi();
  if(homepageActive&&authResult&&authResult!=='success'){
    toast(({failed:'Đăng nhập chưa hoàn tất. Hãy thử lại.',cancelled:'Bạn đã hủy đăng nhập.',unavailable:'Máy chủ chưa bật đăng nhập Google.'})[authResult]||'');
  }
  if(homepageActive)authResult=null;
  if (socket.connected) enterCurrentRoom();
  else socket.connect();
}

async function signOut() {
  if(signingOut||!authenticated&&!pendingPolicy)return;
  signingOut = true;
  world.cancelTouchCamera();
  try {
    const response = await fetch('/api/auth/logout',{method:'POST'});
    if (!response.ok) throw Error('LOGOUT_FAILED');
    socket.disconnect();
    closePolicyGate();
    closeModals({discardProfile:true});
    currentRoom = 'plaza';
    INVITED_ROOM_ID = '';
    resumeCinema = '';
    sessionStorage.removeItem(PENDING_CINEMA);
    authenticated = false;
    clearMissionSession();
    $('nameInput').value='';
    platformRole='guest';
    eventPermissions=[];
    ownChatIds.clear();
    moderationUi.setMute(null);
    savedAvatar = {...guestAvatar};
    shopOwned = [];
    shopCoins = 0;
    shopWalletRevision = -1;
    updateAuthUi();
    profileReady = true;
    if(homepageActive)renderHomepage();
    socket.connect();
  } catch {
    if(policyGate.open)$('policyStatus').textContent='Không thể đăng xuất. Hãy thử lại.';
    else toast('Không thể đăng xuất. Hãy thử lại.');
  } finally {
    signingOut = false;
  }
}

$('googleSignIn').onclick=()=>startGoogleLogin();
$('googleModalSignIn').onclick=()=>startGoogleLogin(loginRoom);
$('logoutBtn').onclick=signOut;
$('googleSignOut').onclick=signOut;
$('homepageSignIn').onclick=()=>startGoogleLogin();
$('homepageSignOut').onclick=signOut;
$('checkAccessAgain').onclick=loadProfile;
$('verifyAccessAccount').onclick=()=>{location.assign('/auth/google');};
function suspendPlatform(restriction){
  if(!restriction)return;
  closePolicyGate();
  platformRestricted=true;profileReady=false;authenticated=false;platformRole='guest';
  clearMissionSession();
  socket.disconnect();
  currentRoom='plaza';roomState=null;playerId=null;plazaOwnerAccess=false;
  $('chatBox').classList.add('hidden');
  $('cinemaPanel').classList.add('hidden');
  $('app').classList.remove('cinema-mode','gathering-mode');updateRoomToolbars();
  syncTowerControls();clearFloatingChatMessages();
  if(world){
    world.resetControls();
    applyVideo({videoId:'',playing:false,media:null,updatedAt:Date.now()});
    world.clearWorld();
  }
  updateAuthUi();moderationUi.setMute(null);moderationUi.showRestriction(restriction);
  $('checkAccessAgain').focus();
}
function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>el.classList.remove('show'),2500)}
function openModal(id){
  if(policyGate.open)return;
  if(platformRestricted&&id!=='accessRestrictionModal')return;
  if(id==='roomsModal'){
    if($(id).classList.contains('hidden'))selectedRoomId='';
    renderRooms();
  }
  setFunctionalPanel(id);
}
function closeModals({discardProfile=false}={}){
  hostReplacementRequest=null;
  if(hostReplaceDialog.open)hostReplaceDialog.close();
  const supportOpen=!$('supportModal').classList.contains('hidden');
  if(activeFunctionalPanel)hideFunctionalPanel(activeFunctionalPanel);
  functionalPanels.forEach(id=>{if(id!=='chatBox'||currentRoom==='gathering')setFunctionalPanel(id,false);});
  if(discardProfile)profileDraft=null;
  pendingOutfit=null;world?.disposeAvatarPreview();
  if(supportOpen)document.querySelector('[data-panel="support"]').focus();
}
function syncTowerControls(){const allowed=currentRoom==='plaza'&&plazaOwnerAccess;$('towerMediaBtn').classList.toggle('hidden',!allowed);}
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>closeModals());
function forgetT1Invitation(){
  sessionStorage.removeItem(T1_INVITATION_KEY);
  if(resumeCinema===T1_CINEMA_ID)resumeCinema='';
  if(sessionStorage.getItem(PENDING_CINEMA)===T1_CINEMA_ID)sessionStorage.removeItem(PENDING_CINEMA);
  if(INVITED_ROOM_ID!==T1_CINEMA_ID)return;
  INVITED_ROOM_ID='';
  const url=new URL(location.href);
  url.searchParams.delete('room');
  url.searchParams.delete('invite');
  history.replaceState(null,'',url.pathname+url.search+url.hash);
}
function closedCinemaEntry(){
  if(homepageActive){toast('Rạp T1 đang ẩn. Hãy dùng liên kết mời còn hiệu lực.');return;}
  forgetT1Invitation();
  if(currentRoom===T1_CINEMA_ID)join('gathering',false,'',true);
  else if(!world.local)join('plaza',false,'',true);
  else toast('Rạp T1 đang ẩn. Hãy dùng liên kết mời còn hiệu lực.');
}
function join(roomId,authorized=false,loginAfterEntry='',closedT1=false){
  if(platformRestricted||pendingPolicy)return;
  const cinema = CINEMA_ROOM_IDS.includes(roomId);
  if(cinema&&!authenticated){showLogin(roomId);return;}
  if(cinema&&!authorized){socket.emit('ticket:buy',{roomId,invitation:roomId===T1_CINEMA_ID?sessionStorage.getItem(T1_INVITATION_KEY):null},res=>{if(!res?.ok){if(res?.error==='AUTH_REQUIRED'){refreshCinemaSession(roomId);return;}if(res?.error==='CINEMA_CLOSED'){closedCinemaEntry();return;}toast(res?.error==='SEATS_FULL'?'Rạp đã hết ghế':res?.error==='ROOM_FULL'?'Phòng đã đầy':'Không cấp được vé vào phòng');return;}join(roomId,true);});return;}
  if(joinPendingRoom===roomId)return;if(currentRoom!==roomId){closeModals();clearFloatingChatMessages();}const request=++joinSequence;joinPendingRoom=roomId;world.cancelTouchCamera();lastSentMovement=null;$('chatBox').classList.add('hidden');$('seatMap').classList.add('hidden');
  socket.emit('player:join',{roomId},res=>{
    if(request!==joinSequence)return;joinPendingRoom='';if(!res?.ok){if(res?.error==='AUTH_REQUIRED'){refreshCinemaSession(roomId);return;}if(res?.error==='CINEMA_CLOSED'){closedCinemaEntry();return;}if(closedT1&&roomId==='gathering'&&res?.error==='ROOM_FULL'){join('plaza',false,'',true);return;}toast(res?.error==='ROOM_FULL'?'Phòng đã đầy':res?.error==='TICKET_REQUIRED'?'Vé đã hết hạn, hãy chọn rạp lại':'Không thể vào phòng');return;}
    ownChatIds=new Set(res.ownChatIds||[]);
    personalActivity=res.personalActivity||{};
    if(res.room.serverTime)activityClock=res.room.serverTime-performance.now();
    if(homepageActive){
      homepageActive=false;history.replaceState(null,'','/');showHomepageView();world.setSuspended(false);
    }
    if(sessionStorage.getItem(PENDING_CINEMA)===roomId)sessionStorage.removeItem(PENDING_CINEMA);
    if(roomId!==currentRoom&&(roomId==='gathering'||currentRoom==='gathering')){
      $('inlineChatInput').value=$('chatInput').value='';pendingChatImage='';
    }
    if(roomId===INVITED_ROOM_ID){INVITED_ROOM_ID='';history.replaceState(null,'',location.pathname+location.hash);}if(currentRoom==='plaza'){towerVideoState=null;}currentRoom=roomId;roomState=res.room;playerId=res.player.id;plazaOwnerAccess=res.plazaOwner===true;syncTowerControls();closeModals();world.resetControls();world.setMode(cinema?'cinema':roomId,roomId,res.player);if(roomId==='plaza'&&!authenticated)world.showGuestPlazaOverview();const local=world.createAvatar(playerId,res.player.name,res.player.color,true);local.position.set(res.player.x,res.player.y??0,res.player.z);local.userData.local=true;local.rotation.y=res.player.rotation||0;local.userData.rotation=res.player.rotation||0;$('nameInput').value=res.player.name;document.getElementById('app').classList.toggle('cinema-mode',cinema);$('app').classList.toggle('gathering-mode',roomId==='gathering');updateRoomToolbars();$('cinemaQuickActions').classList.toggle('hidden',!cinema);$('homeBtn').querySelector('span').textContent=roomId==='gathering'?'Về quảng trường':'Phòng chờ';$('homeBtn').title=$('homeBtn').querySelector('span').textContent;
    if(roomId==='plaza')world.setCinemaAvailability(listedCinemas());
    showFunctionUi();
    if(!cinema){$('cinemaPanel').classList.add('hidden');$('ticketCard').classList.remove('nearby');$('heroTitle').innerHTML='Hẹn nhau<br>dưới ánh đèn.';$('heroDesc').textContent='Gặp bạn bè, khám phá quảng trường và chọn một rạp cùng xem.';$('roomHud').style.display='none';}else{$('cinemaPanel').classList.remove('hidden');$('roomHud').style.display='none';}
    applySnapshot(res.room,true);world.ensureLocalAvatarVisible();requestAnimationFrame(()=>{if(currentRoom===roomId&&playerId===res.player.id)world.ensureLocalAvatarVisible();});world.focusControls();
    toast(closedT1?'Rạp T1 đã đóng · Bạn đang ở '+res.room.name:'Đã vào '+res.room.name);
    if (loginAfterEntry) {
      const messages={cancelled:'Bạn đã hủy đăng nhập.',failed:'Đăng nhập chưa hoàn tất. Hãy thử lại.'};
      showLogin(loginAfterEntry,messages[authResult]||'');
    } else if (roomId==='plaza' && authResult && !authenticated && authResult!=='success') {
      const messages={unavailable:'Máy chủ chưa được cấu hình đăng nhập Google.',cancelled:'Bạn đã hủy đăng nhập.',failed:'Đăng nhập chưa hoàn tất. Hãy thử lại.'};
      showLogin(sessionStorage.getItem(PENDING_CINEMA)||'',messages[authResult]||'');
    }
    authResult = null;
  });
}function applySnapshot(s,syncVideo=false){roomState=s;world.meditationOccupancy=s.meditation??null;syncEventEquipment(s.eventEquipment);syncCinemaEffects(s.effects);syncOxygen(s.oxygen);world.icu?.sync(s.icu);world.syncT1Doors(s.sideDoors);refreshIcuUi();world.syncEmoteClock(s.serverTime);syncTowerControls();if(currentRoom==='plaza'&&s.towerVideo)applyTowerVideo(s.towerVideo);$('roomCount').textContent=`${s.count} / ${s.capacity} người`;syncCinemaRoomInfo(s);$('heroOnline').textContent=s.count;for(const p of s.players){if(p.id===playerId){if(p.avatar)world.setAvatarAppearance(world.local,p.avatar);syncPlayerSeat(p);if(p.emote?.emote)world.playEmote(p.id,p.emote);continue;}if(!world.remote.has(p.id))world.addRemote(p);world.setRemotePosition(p);if(p.avatar)world.setAvatarAppearance(world.remote.get(p.id),p.avatar);}for(const id of [...world.remote.keys()])if(!s.players.some(p=>p.id===id))world.removeRemote(id);world.setSeatOccupancy(s.seats,s.benches,s.footrests);if(!$('seatMap').classList.contains('hidden'))renderSeats();updateChatModes();renderChat(chatMode==='live'?currentLiveChat(s):(s.chat||[]));if(syncVideo)applyVideo(!CINEMA_ROOM_IDS.includes(currentRoom)?{videoId:'',playing:false,time:0,updatedAt:Date.now(),media:null}:(s.video||{videoId:'',playing:false,time:0,updatedAt:Date.now(),media:null}));renderQueue();refreshPlaybackControls();}
function syncCinemaRoomInfo(room){
  if(!room||!CINEMA_ROOM_IDS.includes(room.id))return;
  const role=canAdminPlayback()?'admin':room.hostId===playerId?'host':'guest';
  $('cinemaTitle').textContent=room.name;
  $('cinemaOnlineCount').textContent=room.count;
  $('cinemaOnlineCapacity').textContent='/'+room.capacity;
  $('cinemaOnline').setAttribute('aria-label',`${room.count} / ${room.capacity} người`);
  const label=$('cinemaLabel');
  label.dataset.role=role;
  label.textContent={admin:'Quản trị',host:'Chủ phòng',guest:'Khách'}[role];
}
function listedCinemas(){
  return rooms.filter(room=>room.id!==T1_CINEMA_ID||room.open!==false||canAdminPlayback());
}
let selectedRoomId='';
function canSelectCinema(room){
  return room.available||(room.id===T1_CINEMA_ID&&room.open===false&&canAdminPlayback()&&
    room.count<room.capacity&&room.availableSeats>0);
}
function renderRooms(list=listedCinemas()){
  const root=$('roomCards'),graphical=currentRoom==='plaza';
  const focused=document.activeElement?.dataset.roomId;
  $('roomsModal').classList.toggle('plaza-room-picker',graphical);
  $('roomsTitle').textContent=graphical?'Tối nay, tụi mình xem gì?':'Danh sách phòng';
  $('roomsDescription').textContent=graphical?'Chọn một rạp và gặp những người bạn mới cùng sở thích.':'Chọn một rạp để vào cùng bạn bè.';
  const selected=graphical?list.find(room=>room.id===selectedRoomId&&canSelectCinema(room)):null;
  selectedRoomId=selected?.id||'';
  $('roomConfirm').classList.toggle('hidden',!graphical);
  $('confirmTicket').disabled=!selected;
  $('selectedRoomSummary').textContent=selected
    ?`${selected.name} · vé vào cửa miễn phí · ${selected.count}/${selected.capacity} người · ${selected.availableSeats} ghế trống / ${selected.totalSeats}`
    :'Chọn một rạp để xem thông tin vé.';
  root.replaceChildren();
  for(const r of list){
    const card=document.createElement('button');
    const current=r.id===currentRoom,chosen=r.id===selectedRoomId;
    card.type='button';card.dataset.roomId=r.id;
    card.className='room-card'+(current||chosen?' selected':'');
    card.setAttribute(graphical?'aria-pressed':'aria-current',String(graphical?chosen:current));
    const art=document.createElement('span');
    art.setAttribute('aria-hidden','true');
    if(graphical){
      art.className='room-art'+(r.id==='outdoor'?' outdoor':r.id===T1_CINEMA_ID?' t1':'');
      const seats=document.createElement('span');seats.className='row-seats';art.append(seats);
    }else{
      art.className='room-list-icon';
      art.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM20 6 3 11 2 8a2 2 0 0 1 1.3-2.5l13.5-4a2 2 0 0 1 2.5 1.3zM6 5l3 4m3-6 3 4"/></svg>';
    }
    const info=document.createElement('span');
    info.className='room-card-info';
    const name=document.createElement('b');
    name.textContent=r.name;
    const small=document.createElement('small');
    const availability=r.open===false?'Đang ẩn':r.available?'Còn chỗ':'Đã đầy';
    small.textContent=graphical
      ?`${r.count} / ${r.capacity} người · ${r.availableSeats} ghế trống / ${r.totalSeats} · ${availability} · ${r.hostId?'Có chủ phòng':'Chưa có chủ phòng'}`
      :`${r.count} / ${r.capacity} người · ${availability}`;
    info.append(name,small);
    card.append(art,info);
    if(graphical){
      const media=document.createElement('small');
      media.textContent=r.videoId?`${r.playing?'Đang phát':'Đã chọn video'} · ${r.videoId}`:'Chưa chọn video';
      info.append(media);
      card.onclick=()=>{selectedRoomId=r.id;renderRooms();};
    }else{
      const entry=document.createElement('span');entry.className='room-list-entry';
      if(current)entry.textContent='Bạn ở đây';
      else entry.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-7-7 7 7-7 7"/></svg>';
      card.append(entry);
      card.onclick=current?closeModals:()=>join(r.id);
    }
    card.disabled=!current&&!canSelectCinema(r);
    root.append(card);
    if(focused===r.id&&!card.disabled)card.focus({preventScroll:true});
  }
}
$('confirmTicket').onclick=()=>{
  if(currentRoom==='plaza'&&listedCinemas().some(room=>room.id===selectedRoomId&&canSelectCinema(room)))join(selectedRoomId);
};
socket.on('connect',()=>{if(profileReady)enterCurrentRoom();});
socket.on('connect_error',error=>{
  if(error.data?.restriction)suspendPlatform(error.data.restriction);
  else if(error.message==='POLICY_REQUIRED')loadProfile();
});
socket.on('platform:restricted',suspendPlatform);
socket.on('platform:permissions',permissions=>{
  if(!authenticated||platformRestricted)return;
  platformRole=permissions.role;
  eventPermissions=permissions.eventPermissions||[];
  moderationUi.setRole(platformRole,eventPermissions);
  if(permissions.wallet)applyShopWallet(permissions.wallet);
  refreshT1Actions();
  moderationUi.setMute(permissions.chatRestriction);
  world?.setCinemaAvailability(listedCinemas());
  renderRooms();
  syncCinemaRoomInfo(roomState);
  refreshPlaybackControls();refreshCinemaEffectsControls();renderQueue();
});
socket.on('disconnect',reason=>{joinSequence++;joinPendingRoom='';lastSentMovement=null;plazaOwnerAccess=false;syncTowerControls();if(signingOut)return;if(reason==='io server disconnect'){loadProfile();return;}toast('Mất kết nối máy chủ · Đang thử kết nối lại…');});
socket.on('rooms:list',list=>{
  rooms=list;
  const listed=listedCinemas();
  world?.setCinemaAvailability(listed);
  renderRooms(listed);
  if(!$('homepagePanel').classList.contains('hidden'))renderHomepage();
  $('heroCinemaCount').textContent=listed.length;
  $('onlineCount').textContent=`● ${list.reduce((n,r)=>n+r.count,0)} online`;
});
socket.on('room:closed',({id,destination})=>{
  if(id!==T1_CINEMA_ID)return;
  forgetT1Invitation();
  if(joinPendingRoom&&joinPendingRoom!==id)return;
  if(currentRoom!==id&&joinPendingRoom!==id)return;
  world.resetControls();
  join(destination==='gathering'?'gathering':'plaza',false,'',true);
});
socket.on('t1:settings',settings=>{t1Settings=t1CinemaSettings(settings);refreshT1Actions();});
socket.on('presence:count',s=>{$('onlineCount').textContent=`● ${s.count} online`;$('heroOnline').textContent=s.count;});
socket.on('room:state',s=>{if(s.id===currentRoom)applySnapshot(s,false);});
socket.on('cinema:activity',({id,activity,serverTime,pollStarted})=>{
  if(id!==currentRoom||!roomState||activity.revision<(roomState.activity?.revision??0))return;
  activityClock=serverTime-performance.now();
  const changed=JSON.stringify(roomState.activity?.suggestions)!==JSON.stringify(activity.suggestions);
  roomState.activity=activity;
  renderQueue();
  if(changed&&activeFunctionalPanel==='mediaModal'&&mediaIntent!=='tower'){
    if($('queueAddBtn').disabled)hideFunctionalPanel('mediaModal');
    else setMediaTab(mediaTab);
  }
  prepareQueuedYoutube();
  if(pollStarted&&!cinemaPanelRestricted())toast('Có bình chọn mới');
});
socket.on('cinema:personal',state=>{
  if(state.id!==currentRoom||state.revision<(personalActivity.revision??0))return;
  personalActivity=state;renderQueue();
});
socket.on('t1:doors',state=>{
  if(currentRoom!==T1_CINEMA_ID)return;
  world.syncT1Doors(state);
  refreshContextPrompt();
});
socket.on('t1:meditation',occupancy=>{
  if(roomState?.id===T1_CINEMA_ID){roomState.meditation=occupancy;world.meditationOccupancy=occupancy;}
});
socket.on('icu:state',state=>{
  if(currentRoom!==T1_CINEMA_ID)return;
  world.icu?.sync(state);
  refreshIcuUi();
  refreshContextPrompt();
});
socket.on('icu:approach-blocked',()=>{
  if(currentRoom===T1_CINEMA_ID)toast('Lối đến giường đã bị chắn. Hãy chọn vị trí khác.');
});
socket.on('icu:position',p=>{
  if(currentRoom!==T1_CINEMA_ID||!world.local)return;
  if(p.id===playerId){
    world.seatPath=null;
    world.local.position.set(p.x,p.y,p.z);
    world.local.userData.rotation=world.local.rotation.y=p.rotation;
    if(world.cameraMode==='first'&&!world.icu.patient(playerId)){world.pointer.pitch=.48;world.pointer.yaw=0;}
    lastSentMovement=null;
  }else world.setRemotePosition(p);
});
socket.on('player:joined',p=>{if(!world.remote.has(p.id))world.addRemote(p);toast(`${p.name} đã tham gia`);});
socket.on('player:left',p=>{world.removeRemote(p.id);});
socket.on('player:moved',p=>world.setRemotePosition(p));
socket.on('player:posture',p=>{
  if(p.roomId!==currentRoom||!world.local)return;
  world.syncEmoteClock(p.serverTime);
  if(p.id===playerId){
    world.syncPosture(world.local,p);
    if(currentRoom===T1_CINEMA_ID)lastSentMovement=null;
    refreshPostureControls();
  }else world.setRemotePosition(p);
});
function syncPlayerSeat(p,positionChanged=false){
  if(!world.local)return;
  world.syncPosture(world.local,p);
  const wasInAction=world.seatAction;
  world.seatAction=!!p.seatAction;
  world.setLocalSeat(p.seated?p.seatId:null);
  world.setLocalBench(p.sitSpot||null);
  if(Object.hasOwn(p,'eventGear'))world.setAvatarEventGear(world.local,p.eventGear);
  if(Object.hasOwn(p,'wheelchairId'))world.setAvatarWheelchair(world.local,p.wheelchairId);
  refreshT1Actions();
  if(positionChanged&&Number.isFinite(p.x)&&!p.seated&&!p.sitSpot)world.placeLocalAtSeat(p);
  if(wasInAction!==world.seatAction||positionChanged)lastSentMovement=null;
  const cinema=CINEMA_ROOM_IDS.includes(currentRoom);
  $('seatStatus').textContent=cinema&&p.seatId||'Chưa chọn';
  $('leaveSeatBtn').classList.toggle('hidden',!cinema||!p.seatId);
}
socket.on('player:seat',p=>{
  if(p.id===playerId)syncPlayerSeat(p,true);
  else world.setRemotePosition(p);
});
socket.on('player:action-blocked',()=>toast('Không đủ khoảng trống để thực hiện động tác.'));
socket.on('player:sit',p=>{if(p.id===playerId)world.setLocalBench(p.sitSpot);else{const a=world.remote.get(p.id);if(a){world.setRemotePosition(p);}}});
socket.on('player:avatar',p=>{
  if(p.id===playerId&&p.avatar)savedAvatar={...guestAvatar,...p.avatar};
  const a=p.id===playerId?world.local:world.remote.get(p.id);
  if(a){world.setAvatarAppearance(a,p.avatar||{outfit:p.color});if(p.name)world.setAvatarName(a,p.name);}
});
socket.on('player:emote',event=>world.playEmote(event.id,event));
socket.on('event:settings',settings=>{
  for(const item of shopCatalog)if(item.trialOnly)Object.assign(item,settings.items[item.id]);
  if(!$('shopModal').classList.contains('hidden'))renderShop();
});
socket.on('shop:wallet',wallet=>{if(authenticated)applyShopWallet(wallet);});
socket.on('missions:state',({state,grants})=>{
  if(!authenticated)return;
  applyMissionState(state);
  if(grants?.length){
    const daily=grants.some(grant=>grant.reason==='daily');
    const levelXu=grants.filter(grant=>grant.reason==='level').reduce((sum,grant)=>sum+grant.amount,0);
    if(daily||levelXu)toast([daily&&'Hoàn thành 9 nhiệm vụ · +10 Xu',levelXu&&`Lên cấp · +${levelXu} Xu`].filter(Boolean).join(' · '));
  }
});
socket.on('event:gear',({roomId,id,gear})=>{
  if(roomId!==currentRoom)return;
  world.setAvatarEventGear(id===playerId?world.local:world.remote.get(id),gear);
  if(id===playerId)refreshT1Actions();
  if(id===playerId&&!$('shopModal').classList.contains('hidden'))renderShop();
});
socket.on('event:chairs',syncEventEquipment);
socket.on('chat:message',message=>receiveChatMessage(message));
socket.on('livechat:message',message=>receiveChatMessage(message,true));
socket.on('cinema:state',state=>{
  if(state.id!==currentRoom||!roomState||state.playbackRevision<roomState.playbackRevision)return;
  Object.assign(roomState,state,{media:state.video.media});
  applyVideo(state.video);
});socket.on('tower:state',s=>applyTowerVideo(s));socket.on('media:queue',items=>{if(roomState)roomState.queue=items;renderQueue();prepareQueuedYoutube();});
socket.on('cinema:effects',syncCinemaEffects);
socket.on('cinema:effects-permissions',grants=>{
  effectGrants=grants;
  refreshCinemaEffectsControls();
});
showHomepageView();world=new World3D($('scene'),seatId=>selectCinemaSeat(seatId),()=>openModal('roomsModal'),{suspended:homepageActive});world.onRules=openRules;world.onJump=()=>socket.emit('player:emote',{emote:'jump'},res=>{if(!res?.ok)toast(actionError(res));world.focusControls();});world.setTowerApiLoader(ensureYoutubeApi);world.setGraphicsQuality(localStorage.getItem('epartyGraphicsQuality'));syncVideoQuality();world.setCinemaAvailability(listedCinemas());$('cinemaPanel').append($('cinemaQuickActions'));loadProfile();
document.body.append($('chatBox'));
$('cinemaPanel').append($('queueModal'),$('ownerPanel'),$('pollPanel'));
world.onEventChair=id=>sendEquipment({action:'sit',id});
function ownedChair(source,id){
  if(eventLayout?.roomId!==currentRoom)return null;
  const own=eventLayout.chairs.filter(chair=>chair.ownerId===playerId&&(!source||chair.source===source));
  return id?own.find(chair=>chair.id===id):own.find(chair=>chair.occupant===playerId)??own[0];
}
function syncEventEquipment(state){
  if(state?.roomId!==currentRoom)return;
  const before=ownedChair('personal');
  eventLayout=state;
  world.syncEventChairs(state);
  updateChairClaimButton();
  const after=ownedChair('personal');
  if((before?.id!==after?.id||before?.portal?.phase!==after?.portal?.phase)&&!$('shopModal').classList.contains('hidden'))renderShop();
}
function updateChairClaimButton(){
  const button=$('claimEventChair');
  const active=eventLayout?.roomId===currentRoom&&eventLayout.enabled;
  button.classList.toggle('hidden',!active);
  const remaining=active?eventLayout.remaining:0,assigned=ownedChair('public');
  button.disabled=meditationAudioActive||equipmentPending||!remaining||!!assigned;
  button.title=assigned?'Trang bị mới · Bạn đã có xe':`Trang bị mới · Còn ${remaining}/3 xe lăn`;
}
async function sendEquipment(data){
  if(meditationAudioActive&&(data.action==='claim'||data.action==='sit'||data.item==='t1_wheelchair')){
    toast(meditationWheelchairMessage);return false;
  }
  if(equipmentPending||joinPendingRoom||policyGate.open||!socket.connected)return false;
  if(!authenticated){showLogin('','Đăng nhập Google để dùng trang bị sự kiện.');return false;}
  equipmentPending=true;
  updateChairClaimButton();
  const room=currentRoom;
  try{
    const result=await new Promise(resolve=>socket.timeout(4500).emit('event:equipment',data,
      (error,response)=>resolve(error?null:response)));
    if(!result?.ok){
      if(currentRoom===room)toast(result?.error==='MEDITATION_WHEELCHAIR'?meditationWheelchairMessage:
        equipmentErrors[result?.error]||'Không thực hiện được thao tác trang bị.');
      return false;
    }
    if(currentRoom===room){
      if(data.action==='claim')toast('Xe lăn đang đi qua cổng không gian.');
      if(!$('shopModal').classList.contains('hidden'))renderShop();
      if(['sit','exit','claim'].includes(data.action))world.focusControls();
    }
    return true;
  }finally{
    equipmentPending=false;
    updateChairClaimButton();
  }
}
$('claimEventChair').onclick=()=>sendEquipment({action:'claim'});
socket.on('cinema:source-error',state=>{if(state.id===currentRoom)toast('Không phát được '+state.title+'. Đã chuyển hàng chờ.');});
setInterval(()=>{
  if(!socket.connected||!world.local||world.seatAction||world.local.userData.meditation||
    world.icu?.patient(playerId)||world.doorActor(world.local)||
    world.local.userData.meditationFootwear&&!world.local.userData.meditationFootwear.bare)return;
  if(world.local.userData.wheelchairId){
    if(!joinPendingRoom){
      const movement=world.getMovementInput();
      const position=world.local.position,heading=movement?.heading;
      if(currentRoom===T1_CINEMA_ID&&Number.isFinite(heading)&&Math.sin(heading)<-.3&&
        meditationWheelchairBlocked(position.x+Math.sin(heading)*.53,position.z+Math.cos(heading)*.53,CHAIR_COLLISION_RADIUS)&&
        performance.now()-meditationChairNotice>2700){
        meditationChairNotice=performance.now();toast(meditationWheelchairMessage);
      }
      socket.volatile.emit('event:drive',{heading:movement?.heading??null,fast:movement?.fast??false});
    }
    return;
  }
  const steps=world.local.userData.posture;
  if(postureBusy(steps,world.postureTime())||postureTarget(steps)==='floor')return;
  const p=world.getLocalPosition();
  if(p&&shouldTransmitMovement(p,lastSentMovement,Date.now())){
    const sent=lastSentMovement={...p,at:Date.now()};
    const tapPath=world.seatPath?.tap?world.seatPath:null;
    if(tapPath||postureTarget(steps)==='prone'||currentRoom===T1_CINEMA_ID){
      const room=currentRoom;
      socket.emit('player:move',p,result=>{
        const local=world.local;
        if(room!==currentRoom||!local)return;
        if(result?.ok&&tapPath){tapPath.confirmed={...p,x:result.x,y:result.y,z:result.z};return;}
        if(lastSentMovement!==sent||result?.error!=='BLOCKED')return;
        const correction=Number.isFinite(result.x)?result:tapPath?.confirmed;
        if(!correction)return;
        if(tapPath&&world.seatPath===tapPath)world.cancelTapNavigation();
        world.placeLocalAtSeat(correction);
        local.userData.crawlThrottle=0;
        lastSentMovement=null;
      });
    }else socket.emit('player:move',p);
  }
},50);
setInterval(()=>{
  if(currentRoom==='plaza'){
    return;
  }
  if(!CINEMA_ROOM_IDS.includes(currentRoom)||!videoState.media)return;
  reportPlaybackMetadata();
  syncCinemaTransport();
},4000);
function selectCinemaSeat(seatId){if(meditationAudioActive)return;if(world.blocksStandingMovement())return toast('Hãy đứng lên trước khi chọn ghế.');const oxygen=ownedOxygen();if(oxygen?.phase==='standingBreathing'&&!oxygen.pending&&!oxygenPending){oxygenSeatRequest={seat:seatId,id:oxygen.id,owner:playerId};sendOxygen('pause');return;}if(!oxygenCanSit(oxygen))return toast('Hãy chờ nhân vật hoàn thành thao tác với bình oxy.');if(isT1Action(world.local?.userData.action?.kind))return toast('Hãy chờ nhân vật thực hiện xong động tác.');if(world.local?.userData.wheelchairId)return toast(equipmentErrors.STAND_FIRST);seatId=normalizeSeatId(seatId);if(!seatId)return;if(world.seatAction)return toast('Nhấn Q để hủy động tác và đổi ghế.');const owner=roomState?.seats?.[seatId];if(owner&&owner!==playerId){toast('Ghế này đã có người');return;}const start=()=>{if(!world.walkToSeat(seatId,()=>{const syncAndReserve=(attempt=0)=>{const position=world.getLocalPosition();if(!position){toast('Không xác định được vị trí nhân vật');return;}socket.emit('player:move',position,res=>{if(res?.ok){reserveSeat(seatId);return;}if(res?.error==='RATE_LIMIT'&&attempt<4){setTimeout(()=>syncAndReserve(attempt+1),280);return;}toast(res?.error==='BLOCKED'?'Không thể đến vị trí ghế':'Không thể đồng bộ vị trí ghế');});};setTimeout(()=>syncAndReserve(),280);})){toast('Không thể bắt đầu đường đi tới ghế');return;}};if(world.localSeat)socket.emit('seat:leave',res=>{if(!res?.ok){toast('Không thể rời ghế hiện tại');return;}world.setLocalSeat(null);start();});else start();world.focusControls();}
function reserveSeat(seatId){
  const room=currentRoom;
  socket.emit('seat:reserve',{seatId},res=>{
    if(currentRoom!==room||joinPendingRoom)return;
    if(!res?.ok){
      toast(oxygenErrors[res?.error]??(res?.error==='SEAT_OCCUPIED'?'Ghế này đã có người':res?.error==='TOO_FAR'?'Chưa đến đúng vị trí ghế':'Không thể chọn ghế'));
      if(CINEMA_ROOM_IDS.includes(room))refreshSeatSelectionSummary();
      return;
    }
    if(res.pending)return;
    const selected=res.seatId||seatId;
    world.setLocalSeat(selected);
    if(CINEMA_ROOM_IDS.includes(room)){
      $('seatStatus').textContent=selected;
      $('leaveSeatBtn').classList.remove('hidden');
      refreshSeatSelectionSummary();
      toast('Đã chọn ghế '+selected);
    }
  });
}
$('leaveSeatBtn').onclick=()=>ownedOxygen()?sendOxygen('stand'):socket.emit('seat:leave',res=>{if(res?.ok){world.setLocalSeat(null);$('seatStatus').textContent='Chưa chọn';$('leaveSeatBtn').classList.add('hidden');toast('Bạn đã đứng dậy');}});
$('towerMediaBtn').onclick=openTowerPanel;$('roomsBtn').onclick=()=>openModal('roomsModal');$('roomsBtnCinema').onclick=()=>openModal('roomsModal');$('ticketBtn').onclick=()=>openModal('roomsModal');$('homeBtn').onclick=()=>join(currentRoom==='gathering'?'plaza':'gathering');$('leaveRoomBtn').onclick=()=>join('plaza');$('seatStatus').textContent='Chưa chọn';function writeAvatarDraft(avatar=savedAvatar){
  const fields={skin:'skinColor',hairColor:'hairColor',shirtColor:'shirtColor',pantsColor:'pantsColor',skirtColor:'skirtColor',shortsColor:'shortsColor',stripeColor:'stripeColor',shoeColor:'shoeColor',femaleHairStyle:'femaleHairStyle',marking:'backMarking',markingColor:'markingColor',jacketColor:'jacketColor',tieColor:'tieColor',formalShoesColor:'formalShoesColor'};
  for(const [key,id] of Object.entries(fields))if($(id)&&avatar[key]!==undefined)$(id).value=avatar[key];
  if($('pantsColorStored'))$('pantsColorStored').value=avatar.pantsColor||'#17202d';
  activeLowerColorTarget='';
  if($('muJerseyNumber'))$('muJerseyNumber').value=String(avatar.muJerseyNumber||avatar.muShortsNumber||'').replace(/\D/g,'').slice(0,3);
  if($('muShortsColor'))$('muShortsColor').value=avatar.outfitId==='mu_kit_away'?(avatar.muAwayShortsColor||'#0860bd'):(avatar.muHomeShortsColor||'#d20b2f');
  if($('showMarking'))$('showMarking').checked=avatar.showMarking!==false;
  $('footwearStyle').value=avatar.footwearStyle||'shoes';
  if($('femaleHairStyle'))$('femaleHairStyle').value=avatar.femaleHairStyle||'long';
  if($('femaleLowerOutfit'))$('femaleLowerOutfit').value=avatar.femaleLowerOutfit==='shorts'?'shorts':'skirt';
  const gender=document.querySelector('input[name="avatarGender"][value="'+(avatar.gender==='female'?'female':'male')+'"]');if(gender)gender.checked=true;
}
function syncLowerColorControl(){
  const female=document.querySelector('input[name="avatarGender"]:checked')?.value==='female',target=female?($('femaleLowerOutfit')?.value==='shorts'?'shortsColor':'skirtColor'):'pants',visible=$('pantsColor');
  if(activeLowerColorTarget==='pants')$('pantsColorStored').value=visible.value;
  else if(activeLowerColorTarget==='skirtColor'||activeLowerColorTarget==='shortsColor')$(activeLowerColorTarget).value=visible.value;
  if(target!==activeLowerColorTarget)visible.value=target==='pants'?$('pantsColorStored').value:$(target).value;
  $('pantsColorLabel').textContent=!female?'Màu quần':target==='skirtColor'?'Màu váy':'Màu quần short';
  activeLowerColorTarget=target;
}
function readAvatar(){
  syncLowerColorControl();
  const gender=document.querySelector('input[name="avatarGender"]:checked')?.value||'male',lower=$('femaleLowerOutfit')?.value==='shorts'?'shorts':'skirt',outfitId=pendingOutfit?.id??savedAvatar.outfitId,muShortsColor=$('muShortsColor')?.value;
  const muNumber=String($('muJerseyNumber')?.value||'').replace(/\D/g,'').slice(0,3);
  return {...savedAvatar,gender,femaleHairStyle:$('femaleHairStyle')?.value||'long',femaleLowerOutfit:lower,outfitId,outfitStyle:pendingOutfit?.style??savedAvatar.outfitStyle,equippedItems:pendingOutfit?.pieces??savedAvatar.equippedItems??[],skin:$('skinColor').value,hairColor:$('hairColor').value,shirtColor:$('shirtColor').value,outfit:$('shirtColor').value,pantsColor:gender==='female'?$('pantsColorStored').value:$('pantsColor').value,skirtColor:$('skirtColor').value,shortsColor:$('shortsColor').value,stripeColor:$('stripeColor').value,shoeColor:$('shoeColor').value,footwearStyle:$('footwearStyle').value,marking:$('backMarking').value,markingColor:$('markingColor').value,showMarking:$('showMarking').checked,jacketColor:$('jacketColor').value,tieColor:$('tieColor').value,formalShoesColor:$('formalShoesColor').value,muHomeShortsColor:outfitId==='mu_kit_home'&&muShortsColor?muShortsColor:((pendingOutfit?.muHomeShortsColor??savedAvatar.muHomeShortsColor)||'#d20b2f'),muAwayShortsColor:outfitId==='mu_kit_away'&&muShortsColor?muShortsColor:((pendingOutfit?.muAwayShortsColor??savedAvatar.muAwayShortsColor)||'#0860bd'),muJerseyNumber:muNumber,muShortsNumber:muNumber};
}
function syncGenderOptions(){
  const avatar=readAvatar(),female=avatar.gender==='female',equipped=new Set(avatar.equippedItems||[]),inSuit=equipped.has('formal_jacket')&&shopOwned.includes('formal_jacket'),muKit=['mu_kit_home','mu_kit_away'].includes(avatar.outfitId)&&equipped.has(avatar.outfitId)&&shopOwned.includes(avatar.outfitId),t1Jersey=avatar.outfitId.startsWith('t1_jersey_')&&equipped.has(avatar.outfitId)&&shopOwned.includes(avatar.outfitId),formalShoes=equipped.has('formal_shoes')&&shopOwned.includes('formal_shoes'),shirtReplaced=inSuit||muKit||t1Jersey,lowerReplaced=shirtReplaced,isSkirt=avatar.femaleLowerOutfit==='skirt';
  document.querySelectorAll('[data-male-option]').forEach(el=>el.classList.toggle('hidden',female));
  document.querySelectorAll('[data-female-option]').forEach(el=>el.classList.toggle('hidden',!female));
  document.querySelectorAll('[data-formal-color]').forEach(el=>{const id=el.dataset.formalColor;el.classList.toggle('hidden',!shopOwned.includes(id)||!equipped.has(id));});
  document.querySelectorAll('[data-mu-option]').forEach(el=>el.classList.toggle('hidden',!muKit));
  $('shirtColorOption')?.classList.toggle('hidden',shirtReplaced);
  $('pantsColorOption')?.classList.toggle('hidden',lowerReplaced);
  $('basicShoeColorOption')?.classList.toggle('hidden',formalShoes);
  $('basicShoeStyleOption')?.classList.toggle('hidden',formalShoes);
  $('femaleLowerOutfit')?.closest('label')?.classList.toggle('hidden',!female||lowerReplaced);
  $('stripeColorOption')?.classList.toggle('hidden',!female||lowerReplaced||!isSkirt);
}
function applyDraft(){syncGenderOptions();world?.updateAvatarPreview(readAvatar());if(world?.preview)world.setAvatarName(world.preview.model,$('profileName').value.trim()||'Khách');}
$('footwearStyle').addEventListener('change',applyDraft);
function showProfileEditor(keepPending=false){if(!keepPending){pendingOutfit=profileDraft?.outfit||null;const equipped=savedAvatar.equippedItems||[];wardrobeSelection=savedAvatar.outfitId==='formal'||equipped.includes('formal_jacket')?'formal_jacket':equipped.includes('formal_shoes')?'formal_shoes':equipped.includes('formal_tie')?'formal_tie':'';}$('profileName').value=profileDraft?.name??$('nameInput').value;writeAvatarDraft(profileDraft?.avatar||savedAvatar);if(profileDraft)wardrobeSelection=profileDraft.selection;syncGenderOptions();openModal('profileModal');world.createAvatarPreview($('avatarPreview'),{...savedAvatar,...readAvatar()});world.setAvatarName(world.preview.model,$('profileName').value.trim()||'Khách');applyDraft();}$('profileBtn').onclick=()=>authenticated?showProfileEditor(false):showLogin();$('profileName').addEventListener('input',applyDraft);
['skinColor','hairColor','shirtColor','pantsColor','stripeColor','shoeColor','femaleHairStyle','markingColor','backMarking','showMarking','jacketColor','tieColor','formalShoesColor','muShortsColor'].forEach(id=>$(id)?.addEventListener('input',applyDraft));
$('muJerseyNumber')?.addEventListener('input',event=>{event.currentTarget.value=String(event.currentTarget.value||'').replace(/\D/g,'').slice(0,3);applyDraft();});
document.querySelectorAll('input[name="avatarGender"],#femaleLowerOutfit').forEach(el=>el.addEventListener('change',applyDraft));
$('previewFront').onclick=()=>{world.setAvatarPreviewFacing('front');$('previewFront').classList.add('active');$('previewBack').classList.remove('active');};$('previewBack').onclick=()=>{world.setAvatarPreviewFacing('back');$('previewBack').classList.add('active');$('previewFront').classList.remove('active');};$('cancelProfile').onclick=()=>closeModals({discardProfile:true});
$('randomAvatar').onclick=()=>{const pick=a=>a[Math.floor(Math.random()*a.length)];$('skinColor').value=pick(['#f2cfb0','#d39a70','#9b6547','#f0d7cb']);$('shirtColor').value=pick(['#f2eee6','#36b8d8','#ea86a4','#edba62','#8c9fea']);$('hairColor').value=pick(['#17263a','#5a3825','#d6ae59','#d5d8df','#e67865']);$('shoeColor').value='#f5f0e7';applyDraft();};
$('resetAvatar').onclick=()=>{const gender=readAvatar().gender;savedAvatar={...savedAvatar,gender,skin:'#e6b38a',outfit:'#f2eee6',shirtColor:'#f2eee6',pantsColor:'#17202d',skirtColor:'#102b50',stripeColor:'#f2eee6',shoeColor:'#f5f0e7',hairColor:'#17263a',eyeColor:'#392719',outfitStyle:'casual',outfitId:'default',marking:'',showMarking:true,equippedItems:[],femaleLowerOutfit:'skirt'};pendingOutfit=null;writeAvatarDraft(savedAvatar);$('backMarking').value='';applyDraft();};
$('saveProfile').onclick=()=>{const name=$('profileName').value.trim().slice(0,20)||'Khách',draft=readAvatar(),equipped=Array.isArray(draft.equippedItems)?draft.equippedItems:[],hasSuit=equipped.includes('formal_jacket');if(equipped.some(id=>id==='formal_pants'?!shopOwned.includes('formal_jacket'):!shopOwned.includes(id))){toast('Chỉ có thể mặc vật phẩm đã sở hữu');return;}if(draft.outfitId==='formal'&&(!shopOwned.includes('formal_jacket')||!hasSuit)){toast('Cần sở hữu bộ vest trước khi mặc');return;}if(draft.outfitId!=='default'&&draft.outfitId!=='formal'&&!shopOwned.includes(draft.outfitId)){toast('Hãy sở hữu trang phục trước');return;}draft.formalShirtColor='#ffffff';draft.formalPantsColor=draft.jacketColor;if(!authenticated)return showLogin();
if(!socket.connected||!playerId)return toast('Chưa kết nối được máy chủ để lưu diện mạo.');
$('saveProfile').disabled=true;
socket.timeout(6000).emit('avatar:update',{...draft,name},(error,res)=>{
  $('saveProfile').disabled=false;
  if(error||!res?.ok){if(res?.error==='AUTH_REQUIRED')loadProfile();else toast('Máy chủ chưa lưu được diện mạo.');return;}
  savedAvatar=res.avatar;
  pendingOutfit=null;
  $('nameInput').value=res.name;
  toast('Đã lưu diện mạo vào tài khoản');
  closeModals({discardProfile:true});
});};
async function loadShop(){
  try{
    const [catalogResponse,profileResponse]=await Promise.all([fetch('/api/shop'),authenticated?fetch('/api/profile'):null]);
    shopCatalog=await catalogResponse.json();
    if(profileResponse?.ok)applyShopWallet(await profileResponse.json(),false);
  }catch{shopCatalog=[];}
  renderShop();
}
function applyShopWallet(wallet,redraw=true){
  const revision=wallet.walletRevision??0;
  if(!authenticated||revision<shopWalletRevision)return;
  shopWalletRevision=revision;
  shopCoins=Number(wallet.coins)||0;
  missionUi.updateWallet(shopCoins);
  shopOwned=Array.isArray(wallet.ownedItems)?wallet.ownedItems:[];
  if(redraw&&!$('shopModal').classList.contains('hidden'))renderShop();
}
function drawJerseyShopPreview(item,preview){
  const year=item.id.slice(-4),file=`/assets/clothing-references/t1-jersey-${year}${year==='2024'?'.jpg':'.png'}`;
  const crops={2023:[65,80,420,380],2024:[35,0,306,260],2025:[14,5,164,150]},crop=crops[year];
  const canvas=document.createElement('canvas');canvas.className='jersey-product-image';canvas.width=420;canvas.height=290;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Mặt trước '+item.name);
  const ctx=canvas.getContext('2d');ctx.fillStyle='#f5f4f1';ctx.fillRect(0,0,canvas.width,canvas.height);preview.append(canvas);
  const image=new Image();image.onload=()=>{const [sx,sy,sw,sh]=crop,padding=8,scale=Math.min((canvas.width-padding*2)/sw,(canvas.height-padding*2)/sh),w=sw*scale,h=sh*scale;ctx.fillStyle='#f5f4f1';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,sx,sy,sw,sh,(canvas.width-w)/2,(canvas.height-h)/2,w,h);};image.onerror=()=>{ctx.fillStyle='#26384b';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#eaf3ff';ctx.font='15px sans-serif';ctx.textAlign='center';ctx.fillText('Chưa tải được ảnh áo',canvas.width/2,canvas.height/2);};image.src=file;
}
function drawMUShopPreview(item,preview){
  const home=item.id==='mu_kit_home',file=`/assets/clothing-references/${home?'mu-shop-home.png':'mu-shop-away.png'}`;
  const canvas=document.createElement('canvas');canvas.className='jersey-product-image';canvas.width=420;canvas.height=290;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Mặt trước '+item.name);
  const ctx=canvas.getContext('2d');ctx.fillStyle='#f5f4f1';ctx.fillRect(0,0,canvas.width,canvas.height);preview.append(canvas);
  const image=new Image();image.onload=()=>{const padding=8,scale=Math.min((canvas.width-padding*2)/image.naturalWidth,(canvas.height-padding*2)/image.naturalHeight),w=image.naturalWidth*scale,h=image.naturalHeight*scale;ctx.fillStyle='#f5f4f1';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h);};image.onerror=()=>{ctx.fillStyle='#26384b';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#eaf3ff';ctx.font='15px sans-serif';ctx.textAlign='center';ctx.fillText('Chưa tải được ảnh áo',canvas.width/2,canvas.height/2);};image.src=file;
}
function drawFormalShopPreview(preview){
  const canvas=document.createElement('canvas');canvas.className='formal-suit-shop-image';canvas.width=420;canvas.height=597;canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Ảnh minh họa bộ vest đỏ trong cửa hàng');preview.append(canvas);
  const image=new Image();image.onload=()=>{const top=Math.round(image.naturalHeight*.10);canvas.width=image.naturalWidth;canvas.height=image.naturalHeight-top;canvas.getContext('2d').drawImage(image,0,top,image.naturalWidth,canvas.height,0,0,canvas.width,canvas.height);};image.src='/assets/clothing-references/formal-suit-shop.png';
}
function drawFormalAccessoryPreview(preview,file,alt){const image=document.createElement('img');image.src=`/assets/clothing-references/${file}`;image.alt=alt;image.className='reference-garment-image';preview.append(image);}
function wardrobeItemParent(id){if(id==='mu_shorts_home')return 'mu_kit_home';if(id==='mu_shorts_away')return 'mu_kit_away';return id;}
function selectWardrobeItem(id,toggle=false){
  if(!shopOwned.includes(id))return;
  const itemId=wardrobeItemParent(id),editing=wardrobeReturnToProfile||!$('profileModal').classList.contains('hidden');
  const removeOtherOutfits=()=>{for(const ownedId of ['t1_jersey_2023','t1_jersey_2024','t1_jersey_2025','mu_kit_home','mu_shorts_home','mu_kit_away','mu_shorts_away'])pieces.delete(ownedId);};
  const current=editing?readAvatar():{...savedAvatar},pieces=new Set(current.equippedItems||[]);let outfitId=current.outfitId||'default',style=current.outfitStyle||'casual';
  if(itemId==='formal_jacket'){
    const active=pieces.has('formal_jacket')||outfitId==='formal';
    if(active&&toggle){pieces.delete('formal_jacket');pieces.delete('formal_pants');if(outfitId==='formal'){outfitId='default';style='casual';}}
    else{removeOtherOutfits();pieces.add('formal_jacket');pieces.add('formal_pants');outfitId='formal';style='formal';}
  }else if(itemId==='formal_shoes'||itemId==='formal_tie'){
    if(pieces.has(itemId)&&toggle)pieces.delete(itemId);else pieces.add(itemId);
  }else if(itemId.startsWith('t1_jersey_')||itemId.startsWith('mu_kit_')){
    const active=outfitId===itemId;
    if(active&&toggle){outfitId='default';style='casual';pieces.delete(itemId);if(itemId==='mu_kit_home')pieces.delete('mu_shorts_home');if(itemId==='mu_kit_away')pieces.delete('mu_shorts_away');}
    else{
      outfitId=itemId;style='jersey';removeOtherOutfits();pieces.delete('formal_jacket');pieces.delete('formal_pants');
      if(itemId==='mu_kit_home'){pieces.add('mu_kit_home');pieces.add('mu_shorts_home');current.muHomeShortsColor=current.muHomeShortsColor||'#d20b2f';}
      if(itemId==='mu_kit_away'){pieces.add('mu_kit_away');pieces.add('mu_shorts_away');current.muAwayShortsColor=current.muAwayShortsColor||'#0860bd';}
      if(itemId.startsWith('t1_jersey_'))pieces.add(itemId);
    }
  }
  wardrobeSelection=id;
  const draft={...current,outfitId,outfitStyle:style,equippedItems:[...pieces]};
  if(editing){pendingOutfit={id:outfitId,style,pieces:[...pieces],focusItem:id,muHomeShortsColor:draft.muHomeShortsColor,muAwayShortsColor:draft.muAwayShortsColor};if(draft.shirtColor&&$('shirtColor'))$('shirtColor').value=draft.shirtColor;if($('muShortsColor'))$('muShortsColor').value=outfitId==='mu_kit_away'?(draft.muAwayShortsColor||'#0860bd'):(draft.muHomeShortsColor||'#d20b2f');renderShop();applyDraft();return;}
  if(!socket.connected||!playerId){toast('Hãy kết nối trước khi thay trang phục');return;}
  socket.emit('avatar:update',{...draft,name:$('nameInput').value||'Khách'},res=>{
    if(!res?.ok){toast(res?.error==='PERSISTENCE_FAILED'?'Không lưu được trang phục':'Không cập nhật được trang phục');return;}
    savedAvatar={...res.avatar};if(world.local)world.setAvatarAppearance(world.local,savedAvatar);renderShop();toast(outfitId==='default'?'Đã tháo trang phục':'Đã cập nhật trang phục');
  });
}
function openWardrobe(returnToProfile=false){wardrobeReturnToProfile=returnToProfile;wardrobeOnly=true;shopCategory='all';if(returnToProfile)$('profileModal').classList.add('hidden');$('shopModal').classList.add('wardrobe-mode');$('shopTitle').textContent='Tủ đồ của bạn';$('shopBalance').classList.add('hidden');document.querySelectorAll('[data-shop-category]').forEach(b=>b.classList.toggle('active',b.dataset.shopCategory==='all'));openModal('shopModal');loadShop();}
$('wardrobeOpenBtn').onclick=()=>openWardrobe(true);
$('shopCloseButton').onclick=()=>{if(wardrobeReturnToProfile){setFunctionalPanel('profileModal');wardrobeReturnToProfile=false;wardrobeOnly=false;$('shopModal').classList.remove('wardrobe-mode');$('shopTitle').textContent='Cửa hàng thời trang';$('shopBalance').classList.remove('hidden');return;}closeModals();wardrobeOnly=false;$('shopModal').classList.remove('wardrobe-mode');$('shopTitle').textContent='Cửa hàng thời trang';$('shopBalance').classList.remove('hidden');};
function renderEventShopItem(item,preview,actions){
  const image=document.createElement('img');
  image.src='/assets/event/'+item.preview+'.png';
  image.alt=item.name;
  preview.append(image);
  const owned=shopOwned.includes(item.id);
  if(!owned&&!item.available){
    const status=document.createElement('small');
    status.textContent='Mở trong sự kiện';
    actions.append(status);
    return;
  }
  const wheelchair=item.id==='t1_wheelchair';
  const chair=wheelchair&&ownedChair('personal'),active=Boolean(chair||!wheelchair&&world.local?.userData.eventGear?.[item.id]);
  const allowedHere=currentRoom==='plaza'||canAdminPlayback()&&CINEMA_ROOM_IDS.includes(currentRoom);
  const button=document.createElement('button'),note=document.createElement('small');
  button.type='button';
  button.textContent=chair?.portal?'Đang qua cổng':active?(wheelchair?'Trả xe':'Tháo'):
    owned||wardrobeOnly?(wheelchair?'Gọi xe':'Trang bị'):'Thử';
  button.disabled=!!chair?.portal;
  if(wheelchair&&!allowedHere){
    button.disabled=true;
    button.title='Chỉ dùng thử tại quảng trường';
  }
  if(wheelchair&&!chair){
    button.dataset.meditationWheelchair='';
    button.dataset.outsideDisabled=String(button.disabled);
    button.disabled||=meditationAudioActive;
  }
  button.onclick=async()=>{
    button.disabled=true;
    const accepted=await sendEquipment(active
      ?wheelchair?{action:'return',id:chair.id}:{action:'unequip',item:item.id}
      :{action:'trial',item:item.id});
    if(accepted&&!active){
      hideFunctionalPanel('shopModal');
      world.focusControls();
      if(wheelchair)toast('Đến gần xe lăn và nhấn E để ngồi.');
    }
    button.disabled=wheelchair&&!chair&&meditationAudioActive;
  };
  note.textContent=owned?'Đã sở hữu':wardrobeOnly&&item.expiresAt
    ?'Dùng đến '+new Date(item.expiresAt).toLocaleString('vi-VN',{timeZone:EVENT_TIME_ZONE})
    :'(Dùng thử có thời hạn)';
  actions.append(button,note);
  if(wheelchair&&!allowedHere){
    const restriction=document.createElement('small');
    restriction.textContent='Chỉ tại quảng trường';
    actions.append(restriction);
  }
}
function renderShop(){
  if(!$('shopItems'))return;
  const balance=$('coinBalance'),value=String(shopCoins);
  if(balance.textContent!==value)balance.textContent=value;
  const root=$('shopItems');root.replaceChildren();
  const visibleItems=shopCatalog.filter(item=>!item.bundledOnly&&
    (shopCategory==='all'||item.category===shopCategory)&&
    (!wardrobeOnly||!item.upcoming&&(shopOwned.includes(item.id)||authenticated&&item.trialOnly&&item.available)));
  if(wardrobeOnly&&!visibleItems.length){const empty=document.createElement('p');empty.className='shop-notice';empty.textContent='Tủ đồ chưa có trang phục đã sở hữu.';root.append(empty);}
  for(const item of visibleItems){
    const card=document.createElement('article');card.className='wardrobe-card';
    const preview=document.createElement('div');preview.className='wardrobe-preview '+item.category;
    const title=document.createElement('b');title.textContent=item.name;
    if(item.upcoming){
      preview.textContent='Sắp mở bán';
      card.append(preview,title);
      root.append(card);
      continue;
    }
    if(item.trialOnly){
      const actions=document.createElement('div');
      actions.className='wardrobe-actions';
      card.classList.add('event-shop-card');
      renderEventShopItem(item,preview,actions);
      card.append(preview,title,actions);
      root.append(card);
      continue;
    }
    if(item.category==='jersey')drawJerseyShopPreview(item,preview);
    else if(item.category==='football'&&item.bundledOnly){preview.classList.add('mu-shorts-preview');preview.textContent='SHORTS';}
    else if(item.category==='football')drawMUShopPreview(item,preview);
    else if(item.id==='formal_jacket')drawFormalShopPreview(preview);
    else if(item.id==='formal_tie')drawFormalAccessoryPreview(preview,'formal-necktie-shop.png','Ảnh tham khảo cà vạt xanh navy');
    else if(item.id==='formal_shoes')drawFormalAccessoryPreview(preview,'formal-shoes-shop.png','Ảnh tham khảo giày loafer tây màu đen');
    else preview.textContent=item.category==='formal'?'SUIT':'MU';
    const owned=shopOwned.includes(item.id),actions=document.createElement('div');actions.className='wardrobe-actions';
    const price=document.createElement('small');
    if(owned)price.textContent='Đã sở hữu';
    else if(!item.available)price.textContent='Chưa có giá';
    else if(item.originalPrice){
      price.className='shop-promotion';
      const discounted=document.createElement('strong'),original=document.createElement('del');
      discounted.textContent=item.price+' Xu';original.textContent=item.originalPrice;
      const lightning=document.createElementNS('http://www.w3.org/2000/svg','svg');
      const use=document.createElementNS(lightning.namespaceURI,'use');
      use.setAttribute('href','#icon-shop-lightning');
      lightning.setAttribute('aria-hidden','true');lightning.append(use);
      price.append(discounted,' / ',original,lightning);
    }else price.textContent=item.price+' Xu';
    if(wardrobeOnly&&owned){
      const parent=wardrobeItemParent(item.id),state=wardrobeReturnToProfile?readAvatar():savedAvatar,pieces=new Set(state.equippedItems||[]),active=parent==='formal_jacket'?pieces.has('formal_jacket')||state.outfitId==='formal':parent==='formal_shoes'||parent==='formal_tie'?pieces.has(parent):state.outfitId===parent;
      const button=document.createElement('button');button.textContent=active?'Tháo':'Mặc';button.onclick=()=>selectWardrobeItem(item.id,true);actions.append(button);
      if(item.bundledLabel){const note=document.createElement('small');note.textContent=item.bundledLabel;actions.append(note);}
    }else if(owned){
      const tryButton=document.createElement('button');tryButton.textContent='Thử đồ';tryButton.onclick=()=>{ $('shopModal').classList.add('hidden');showProfileEditor(true);selectWardrobeItem(item.id,false);toast('Đang xem thử; bấm Lưu diện mạo để mặc');};actions.append(tryButton);
    }else if(item.available){
      const buyButton=document.createElement('button');buyButton.textContent='Mua';
      buyButton.onclick=async()=>{
        if(!authenticated){$('shopModal').classList.add('hidden');showLogin();return;}
        buyButton.disabled=true;
        try{
          const response=await fetch('/api/shop/purchase',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({itemId:item.id})});
          const result=await response.json();
          if(!response.ok||!result?.ok){
            const messages={INSUFFICIENT_COINS:'Bạn không đủ Xu',PERSISTENCE_FAILED:'Không lưu được giao dịch',
              ITEM_UNAVAILABLE:'Sản phẩm hiện chưa mở bán',INVALID_ITEM:'Sản phẩm không hợp lệ'};
            toast(messages[result?.error]||'Không thể mua vật phẩm');
            return;
          }
          applyShopWallet(result);
          toast(result.alreadyOwned?'Sản phẩm đã có trong tủ đồ':'Đã mua '+item.name);
        }catch{toast('Không kết nối được máy chủ cửa hàng');}
        finally{buyButton.disabled=false;}
      };
      actions.append(buyButton);
    }
    card.append(preview,title,price,actions);root.append(card);
  }
}
document.querySelectorAll('[data-shop-category]').forEach(button=>button.onclick=()=>{shopCategory=button.dataset.shopCategory;document.querySelectorAll('[data-shop-category]').forEach(b=>b.classList.toggle('active',b===button));renderShop();});
document.querySelectorAll('[data-panel]').forEach(b=>b.onclick=()=>{const type=b.dataset.panel;if(type==='shop'){wardrobeReturnToProfile=false;wardrobeOnly=false;$('shopModal').classList.remove('wardrobe-mode');$('shopTitle').textContent='Cửa hàng thời trang';$('shopBalance').classList.remove('hidden');openModal('shopModal');loadShop();return;}if(type==='report'){openModal('bugReportModal');return;}if(type==='policy'){openRules();return;}if(type==='contact'){$('contactFeedbackStatus').textContent='';openModal('contactCinemaModal');return;}if(type==='support'){openModal('supportModal');$('closeSupport').focus();}});
function toggleChatBox(){
  if(currentRoom==='gathering'||inLocalIcu()){
    if($('chatBox').classList.contains('hidden'))setFunctionalPanel('chatBox');
    else hideFunctionalPanel('chatBox');
    return;
  }
  if(activeFunctionalPanel)hideFunctionalPanel(activeFunctionalPanel);
  $('chatBox').classList.toggle('hidden');
  if($('chatBox').classList.contains('hidden'))$('chatReportModal').classList.add('hidden');
  else $('seatMap').classList.add('hidden');
}
$('chatToggle').onclick=toggleChatBox;
$('plazaChat').onclick=toggleChatBox;
$('gatheringChatBtn').onclick=toggleChatBox;
$('closeChat').onclick=()=>hideFunctionalPanel('chatBox');
function liveMediaId(){return String(roomState?.video?.media?.id||roomState?.media?.id||'');}
function currentLiveChat(state=roomState){const id=String(state?.video?.media?.id||state?.media?.id||'');return liveChatForMedia(state?.liveChat||[],id);}
function liveAvailable(){return CINEMA_ROOM_IDS.includes(currentRoom)&&roomState?.video?.media?.live===true;}
function updateChatModes(){
  const live=$('liveChatMode'),waiting=currentRoom==='gathering';
  live.disabled=!liveAvailable();
  live.title=live.disabled?'Chat live chỉ mở khi phòng đang phát livestream':'Chat gắn với livestream đang phát';
  live.parentElement.classList.toggle('hidden',waiting);
  if(live.disabled)chatMode='cinema';
  $('cinemaChatMode').classList.toggle('active',chatMode==='cinema');
  live.classList.toggle('active',chatMode==='live');
  $('chatInput').placeholder=chatMode==='live'?'Nhắn trong livestream…':'Gửi lời nhắn…';
  $('inlineChatInput').placeholder=waiting?'Nhắn với mọi người trong phòng chờ…':
    chatMode==='live'?'Chat với người xem livestream…':'Nhấn Enter để chat với cả rạp…';
  $('chatRoomContext').textContent=currentRoom==='plaza'?'QUẢNG TRƯỜNG · CHAT CHUNG':waiting?'PHÒNG CHỜ':
    `${roomState?.name||'RẠP'} · ${chatMode==='live'?'CHAT LIVE':'TRONG PHÒNG'}`;
}
function setChatMode(mode){
  chatMode=mode==='live'&&liveAvailable()?'live':'cinema';
  updateChatModes();
  renderChat(chatMode==='live'?currentLiveChat():(roomState?.chat||[]));
}
$('cinemaChatMode').onclick=()=>setChatMode('cinema');$('liveChatMode').onclick=()=>{if(!liveAvailable())return toast('Chat live khả dụng khi đang xem livestream');setChatMode('live');};
$('chatForm').onsubmit=e=>{e.preventDefault();sendChat($('chatInput').value.trim(),pendingChatImage,()=>{$('chatInput').value='';pendingChatImage='';});};
$('inlineChatForm').onsubmit=e=>{e.preventDefault();sendChat($('inlineChatInput').value.trim(),pendingChatImage,()=>{$('inlineChatInput').value='';pendingChatImage='';});};
function sendChat(message,image,onSuccess){
  if(platformRestricted||joinPendingRoom||(!message&&!image))return;
  if(!authenticated)return showLogin('','Đăng nhập Google để gửi tin nhắn.');
  const mediaId=roomState?.video?.media?.id||roomState?.media?.id||'';
  const roomId=currentRoom;
  const requestId=crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('');
  socket.emit('chat:send',{roomId,message,image,channel:chatMode==='live'?'live':'cinema',mediaId,requestId},res=>{
    if(currentRoom!==roomId||joinPendingRoom)return;
    if(res?.ok){onSuccess();return;}
    if(res?.error==='CHAT_RESTRICTED'){
      moderationUi.setMute(res.restriction);
      moderationUi.showMuteNotice();
    }else if(res?.error==='CHAT_AUTH_REQUIRED')showLogin('','Đăng nhập Google để gửi tin nhắn.');
    else if(res?.restriction)suspendPlatform(res.restriction);
    else toast(res?.error==='LIVE_CONTEXT_CHANGED'?'Livestream đã đổi, hãy chọn lại Chat rạp':'Không gửi được tin nhắn');
  });
}
$('chatImageInput').onchange=async()=>{const file=$('chatImageInput').files?.[0];$('chatImageInput').value='';if(!file)return;if(file.size>450000)return toast('Ảnh tối đa 450 KB');if(!['image/png','image/jpeg','image/webp'].includes(file.type))return toast('Chỉ hỗ trợ PNG, JPG hoặc WebP');const reader=new FileReader(),roomId=currentRoom;reader.onload=()=>{if(currentRoom!==roomId||joinPendingRoom)return;pendingChatImage=String(reader.result||'');toast('Ảnh đã đính kèm vào tin nhắn kế tiếp');};reader.readAsDataURL(file);};
function appendChat(m){const root=$('chatMessages'),el=document.createElement('div'),mine=m.playerId===playerId||ownChatIds.has(m.id);el.className='chat-msg '+(mine?'mine':'theirs');const b=document.createElement('b');b.textContent=m.name;const time=document.createElement('time');time.textContent=new Date(m.at||Date.now()).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});const p=document.createElement('p');p.textContent=m.message||'';el.append(b,time);if(m.message)el.append(p);if(m.image){const img=document.createElement('img');img.src=m.image;img.alt='Ảnh đính kèm';img.loading='lazy';el.append(img);}if(m.id&&!mine&&Date.now()-m.at<30*60_000)el.append(moderationUi.reportButton(m));root.append(el);root.scrollTop=root.scrollHeight;}
function isCurrentRoomChat(message){return (!joinPendingRoom||joinPendingRoom===currentRoom)&&message?.roomId===currentRoom;}
function receiveChatMessage(message,live=false){
  if(!roomState||!isCurrentRoomChat(message))return;
  const history=live?'liveChat':'chat';
  const messages=roomState[history]||[];
  if(CINEMA_ROOM_IDS.includes(currentRoom)||currentRoom==='gathering'&&!live)showFloatingChatMessage(message);
  if(messages.some(item=>item.id===message.id))return;
  roomState[history]=[...messages,message].slice(-100);
  if(live?chatMode==='live'&&message.mediaId===liveMediaId():chatMode==='cinema')appendChat(message);
}
function clearFloatingChatMessages(){const root=$('floatingChatMessages');root?.replaceChildren();floatingChatSeenIds.clear();}
function showFloatingChatMessage(message){const root=$('floatingChatMessages');if(!root||!message?.id||floatingChatSeenIds.has(message.id))return;floatingChatSeenIds.add(message.id);if(floatingChatSeenIds.size>300)floatingChatSeenIds.delete(floatingChatSeenIds.values().next().value);while(root.children.length>=4)root.firstElementChild.remove();const card=document.createElement('article');card.className='floating-chat-message'+(message.playerId===playerId?' mine':'');card.dataset.messageId=message.id;const sender=document.createElement('b');sender.textContent=message.name||'Người chơi';card.append(sender);if(message.message){const body=document.createElement('p');body.textContent=message.message;card.append(body);}if(message.image){const image=document.createElement('img');image.src=message.image;image.alt='Ảnh được gửi trong cuộc trò chuyện';image.loading='lazy';card.append(image);}if(!message.message&&!message.image){const body=document.createElement('p');body.textContent='Đã gửi tin nhắn';card.append(body);}root.append(card);setTimeout(()=>card.remove(),6500);}
function renderChat(items){$('chatMessages').replaceChildren();items.forEach(appendChat);}

function parseVideo(value){const raw=String(value||'').trim();if(isValidVideoId(raw))return raw;try{const u=new URL(raw),host=u.hostname.toLowerCase().replace(/^www\./,'');if(host==='youtu.be')return u.pathname.split('/').filter(Boolean)[0]||'';if(['youtube.com','m.youtube.com','youtube-nocookie.com'].includes(host)){const direct=u.searchParams.get('v');if(direct)return direct;const m=u.pathname.match(/^\/(?:embed|live|shorts)\/([A-Za-z0-9_-]{11})/);return m?.[1]||'';}}catch{}return '';}
$('chooseVideo').onclick=$('cinemaSubmitBtn').onclick=()=>openMedia('queue');
let youtubeReady=null;
function ensureYoutubeApi(){if(window.YT?.Player)return Promise.resolve();if(!youtubeReady){const pending=new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(new Error('YOUTUBE_API_TIMEOUT')),12000),prev=window.onYouTubeIframeAPIReady;window.onYouTubeIframeAPIReady=()=>{clearTimeout(timeout);prev?.();resolve();};const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.onerror=()=>{clearTimeout(timeout);reject(new Error('YOUTUBE_API_UNAVAILABLE'));};document.head.append(script);});youtubeReady=pending.catch(error=>{youtubeReady=null;throw error;});}return youtubeReady;}
let dashPlayer=null;
function releaseMeshVideo(){nativeLive=null;dashPlayer?.reset();dashPlayer=null;if(hlsPlayer){hlsPlayer.destroy();hlsPlayer=null;}clearTimeout(webrtcRetryTimer);webrtcRetryTimer=0;if(webrtcPeer){webrtcPeer.close();webrtcPeer=null;}if(webrtcSessionUrl){fetch(webrtcSessionUrl,{method:'DELETE',keepalive:true}).catch(()=>{});webrtcSessionUrl='';}if(!meshVideo)return;meshVideo.pause();meshVideo.srcObject=null;meshVideo.removeAttribute('src');meshVideo.load();meshVideo.remove();meshVideo=null;world?.clearCinemaVideo();}
let hlsLoader=null;
function ensureHls(){if(window.Hls)return Promise.resolve(window.Hls);if(!hlsLoader)hlsLoader=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/hls.js@1.5.20/dist/hls.min.js';script.onload=()=>window.Hls?resolve(window.Hls):reject(Error('HLS_API_MISSING'));script.onerror=()=>reject(Error('HLS_API_UNAVAILABLE'));document.head.append(script);}).catch(error=>{hlsLoader=null;throw error;});return hlsLoader;}
let nativeLive=null, youtubeReadyId='', lastObservation='', lastObservationAt=0;
let sourceSignal='', sourceHasPlayed=false, autoplayMuted=false;
let cinemaServerTime=0,cinemaClockMark=0;
function playbackTarget(state,video){
  const now=cinemaServerTime+performance.now()-cinemaClockMark;
  const elapsed=state.streamStatus==='connecting'?0:Math.max(0,now-state.updatedAt)/1000;
  if(state.media?.live||nativeLive===true){
    const index=(video?.seekable?.length||0)-1;
    if(index<0)return null;
    const end=video.seekable.end(index),start=video.seekable.start(index);
    const hlsEdge=hlsPlayer?.liveSyncPosition;
    const edge=Number.isFinite(hlsEdge)?hlsEdge:end-.25;
    const delay=(state.liveDelay||0)+(state.playing?0:elapsed);
    return Math.max(start,Math.min(end-.05,edge-delay));
  }
  if(state.media?.type==='hls'&&state.media.live==null&&nativeLive==null)return null;
  const raw=Math.max(0,Number(state.time)||0)+(state.playing?elapsed*(state.playbackRate||1):0);
  return Number.isFinite(video?.duration)&&video.duration>0?Math.min(raw,Math.max(0,video.duration-.05)):raw;
}
function canAdminPlayback(){return platformRole==='admin'||platformRole==='owner';}
function cinemaPanelRestricted(){return meditationAudioActive||Boolean(inLocalIcu());}
function canReplaceFormerHostMedia(){
  return CINEMA_ROOM_IDS.includes(currentRoom)&&!canAdminPlayback()&&
    !!playerId&&roomState?.hostId===playerId&&roomState.hostCanReplace===true&&!!roomState.video?.media?.id;
}
function refreshPlaybackControls(){
  const visible=CINEMA_ROOM_IDS.includes(currentRoom), admin=canAdminPlayback();
  const host=roomState?.hostId===playerId, permissions=roomState?.hostPlayback||{};
  const caps=playbackCapabilities(videoState.media);
  const approval=roomState?.activity?.suggestions;
  const maySuggest=authenticated&&(admin||host||approval?.video!==false||approval?.live!==false);
  const rights={
    chooseVideo:maySuggest,cinemaSubmitBtn:maySuggest,playVideo:admin&&caps.transport,pauseVideo:admin&&caps.transport,
    nextMedia:admin&&!!roomState?.queue?.length,stopVideo:admin&&!!videoState.media,restartVideo:admin&&caps.seek,
    seekEarlier:admin&&(caps.seek||caps.dvr),seekLater:admin&&(caps.seek||caps.dvr),
    liveBack:caps.dvr&&(admin||host&&permissions.enabled&&permissions.back),
    liveEdge:admin?caps.goLive:caps.dvr&&host&&permissions.enabled&&permissions.live,
    queueAddBtn:maySuggest
  };
  const restricted=cinemaPanelRestricted(),hasQueue=!!roomState?.queue?.length;
  for(const [id,enabled] of Object.entries(rights)){
    $(id).disabled=restricted||!(visible&&enabled);
    if(id!=='cinemaSubmitBtn')$(id).classList.toggle('hidden',!visible||!enabled);
  }
  $('queueBtn').disabled=!visible||restricted;
  $('cinemaSubmitBtn').classList.toggle('hidden',!visible||!maySuggest||hasQueue);
  $('queuePreview').classList.toggle('hidden',!visible||!hasQueue);
  $('queuePreviewAdd').hidden=!maySuggest;
  $('queuePreviewAdd').disabled=restricted;
  $('queueNextPreview').disabled=restricted;
  $('ownerSeek').hidden=!visible||!admin||!caps.seek&&!caps.dvr;
  $('pollFunction').disabled=restricted||!visible;
  $('mediaAdminOverride').classList.toggle('hidden',!visible||!admin||mediaIntent==='tower');
  const replace=canReplaceFormerHostMedia()&&mediaIntent!=='tower';
  $('submitFormerHostReplacement').classList.toggle('hidden',!replace);
  $('submitMedia').textContent=mediaIntent==='tower'?'Phát trên màn hình tháp':replace?'Thêm vào hàng chờ':'Gửi vào hàng chờ';
  $('submitMediaNow').textContent=videoState.media?'Thay và phát ngay':'Phát ngay';
  $('ownerStatus').textContent=admin?'Bạn đang có quyền quản trị':
    host?'Bạn đang quản lý phòng':'Bạn đang tham gia phòng';
  $('playbackLimits').textContent=videoState.media?.type==='web'
    ?'Trang nhúng chưa có API điều khiển. Quản trị có thể dừng hoặc thay nội dung.'
    :caps.live&&!caps.dvr?'Nguồn live hiện chưa xác nhận cửa sổ DVR.'
      :!admin&&!caps.live?'Điều khiển video thường dành cho quản trị viên.':'';
}
function syncCinemaEffects(state){
  if(state?.id!==currentRoom)return;
  world?.syncCinemaEffects(state);
  refreshCinemaEffectsControls();
}
const effectMessages={EFFECT_FORBIDDEN:'Bạn chưa có quyền điều khiển thiết bị này.',
  EFFECT_LOCKED:'Thiết bị đang được giữ ở trạng thái do tài khoản có quyền cao hơn đặt.',
  EFFECT_BUSY:'Hãy chờ chu kỳ pháo giấy và dọn dẹp hoàn tất.',
  EFFECT_TARGET:'Hãy chọn mặt sàn trong rạp, cách màn chiếu một khoảng an toàn.',
  EFFECT_DISABLED:'Hãy bật đèn hiệu trước khi chọn vị trí.'};

function refreshCinemaEffectsControls(){
  const state=world?.cinemaEffects?.state;
  const active=state?.id===currentRoom&&authenticated;
  const rights={administrator:active&&canAdminPlayback(),grants:active?effectGrants[currentRoom]:{},
    host:active&&!!playerId&&roomState?.hostId===playerId,hostConfetti:active&&state.hostConfetti};
  const light=$('toggleCinemaLighting'),spot=$('toggleCinemaSpotlights'),fire=$('fireCinemaConfetti');
  const locked=rank=>rank>0&&rank<(state?.lighting.rank||0);
  const general=effectRank(rights,'lighting'),stage=effectRank(rights,'spotlight');
  const lightingOn=state?.lighting.on!==false&&!state?.firing,spotlightOn=state?.spotlight.on===true&&!state?.firing;
  const confettiBusy=!!state?.run;
  const disabled=!active||effectPending||!!state?.firing;
  light.querySelector('span').textContent=lightingOn?'Tắt đèn':'Bật đèn';
  light.querySelector('use').setAttribute('href',lightingOn?'#icon-cinema-light-off':'#icon-cinema-light');
  light.disabled=disabled||!general||locked(general);
  spot.querySelector('span').textContent=spotlightOn?'Tắt đèn hiệu':'Bật đèn hiệu';
  spot.disabled=meditationAudioActive||disabled||!stage||stage<(state?.spotlight.rank||0);
  spot.title=stage&&stage<(state?.spotlight.rank||0)?effectMessages.EFFECT_LOCKED:'';
  $('pickCinemaSpotlight').disabled=spot.disabled||!spotlightOn;
  $('resetCinemaSpotlight').disabled=$('pickCinemaSpotlight').disabled||!state?.spotlight.target;
  fire.disabled=!active||effectPending||confettiBusy||!effectRank(rights,'confetti');
  fire.querySelector('span').textContent=state?.firing?`Đang bắn ${state.bursts}/${BURSTS}`:
    confettiBusy&&state?.robot.state==='recovery'?'Còn giấy chưa dọn':
    confettiBusy&&state?.robot.state==='charging'?'Chờ giấy rơi':confettiBusy?'Đang dọn giấy':'Bắn pháo giấy';
  fire.title=!effectRank(rights,'confetti')?'Cần được cấp quyền bắn pháo giấy.':'';
  const note=$('cinemaLightingNote');
  note.textContent=locked(general)?'Đèn đã được tắt bởi tài khoản có quyền cao hơn.':
    state?.firing?'Đèn tạm tắt trong lúc bắn pháo giấy.':'';
  note.hidden=!note.textContent;
  if(world?.spotlightPick&&$('pickCinemaSpotlight').disabled)world.chooseSpotlightTarget(null);
}
async function sendCinemaEffect(data){
  if(meditationAudioActive&&data.action==='spotlight')return;
  if(effectPending||!socket.connected)return;
  const room=currentRoom;
  effectPending=true;refreshCinemaEffectsControls();
  try{
    const response=await new Promise(resolve=>socket.timeout(3500).emit('cinema:effects-control',data,
      (error,result)=>resolve(error?null:result)));
    if(room!==currentRoom)return;
    if(response?.ok)syncCinemaEffects(response.state);
    else toast(effectMessages[response?.error]||'Không thể cập nhật thiết bị trong rạp.');
  }finally{
    effectPending=false;refreshCinemaEffectsControls();
  }
}
$('toggleCinemaLighting').onclick=()=>sendCinemaEffect({action:'lighting',on:!world.cinemaEffects?.state?.lighting.on});
$('toggleCinemaSpotlights').onclick=()=>sendCinemaEffect({action:'spotlight',on:!world.cinemaEffects?.state?.spotlight.on});
$('fireCinemaConfetti').onclick=()=>sendCinemaEffect({action:'confetti'});
$('resetCinemaSpotlight').onclick=()=>sendCinemaEffect({action:'spotlight',target:null});
$('pickCinemaSpotlight').onclick=()=>{
  if(meditationAudioActive)return;
  hideFunctionalPanel('optionsPanel');
  world.focusControls();
  toast('Chọn một điểm trên sàn hoặc sân khấu. Nhấn Esc để hủy.');
  world.chooseSpotlightTarget(target=>{
    if(!target){toast(effectMessages.EFFECT_TARGET);return;}
    world.chooseSpotlightTarget(null);
    sendCinemaEffect({action:'spotlight',target});
  });
};
function reportPlaybackMetadata(){
  if(!authenticated||!socket.connected||!videoState.media||!CINEMA_ROOM_IDS.includes(currentRoom))return;
  const media=videoState.media, video=meshVideo;
  const next={mediaId:media.id,revision:roomState?.playbackRevision};
  if(sourceHasPlayed)next.ready=true;
  if(sourceSignal)next[sourceSignal]=true;
  if(video&&['hls','dash'].includes(media.type)){
    if(nativeLive==null&&video.readyState&&video.duration===Infinity)nativeLive=true;
    if(nativeLive!=null)next.live=nativeLive;
    if(nativeLive===true&&video.seekable.length){
      const i=video.seekable.length-1;
      next.liveWindow=Math.max(0,Math.floor((video.seekable.end(i)-video.seekable.start(i))/2)*2);
    }
  }
  if(!media.live&&(!['hls','dash'].includes(media.type)||nativeLive===false||media.live===false)){
    const duration=video?.duration??vimeoPlayback?.duration??(youtubeReadyId?ytPlayer?.getDuration?.():NaN);
    if(Number.isFinite(duration)&&duration>0)next.duration=duration;
  }
  if(Object.keys(next).length<3)return;
  const json=JSON.stringify(next);
  const now=Date.now();
  if(json===lastObservation&&now-lastObservationAt<15_000)return;
  lastObservation=json;
  lastObservationAt=now;
  socket.emit('cinema:observe',next,result=>{
    if(!result?.ok&&lastObservation===json)lastObservation='';
  });
}
function recordSourceSignal(signal){
  if(signal==='ready'){
    sourceHasPlayed=true;
    sourceSignal='';
  }else sourceSignal=signal;
  reportPlaybackMetadata();
}
function syncCinemaTransport(force=false){
  const state=videoState;
  if(!state.media)return;
  if(vimeoPlayback){
    const embed=vimeoPlayback;
    if(embed.busy)return;
    embed.busy=true;
    const target=playbackTarget(state,{duration:embed.duration});
    Promise.resolve().then(async()=>{
      if(target!==null&&Math.abs(await embed.player.getCurrentTime()-target)>(force?.35:2))await embed.player.setCurrentTime(target);
      if(state.playing)await embed.player.play();else await embed.player.pause();
    }).catch(()=>{}).finally(()=>{embed.busy=false;});
  }else if(meshVideo){
    const video=meshVideo;
    if(video.ended&&!force)return;
    if(video.readyState&&state.media.type!=='webrtc'){
      const target=playbackTarget(state,video);
      if(target!==null&&Math.abs(video.currentTime-target)>(force?.18:2.1))try{video.currentTime=target;}catch{}
    }
    if(state.playing&&video.paused)video.play().catch(error=>{
      if(error.name!=='NotAllowedError'||video!==meshVideo||autoplayMuted||video.muted)return;
      autoplayMuted=true;
      syncVolumeUi();
      video.play().catch(()=>{});
    });
    else if(!state.playing&&!video.paused)video.pause();
  }else if(youtubeReadyId===activeVideoId&&ytPlayer){
    const current=ytPlayer.getPlayerState?.();
    if(current===0&&!force)return;
    const target=playbackTarget(state);
    if(!state.media.live&&target!==null&&Math.abs((ytPlayer.getCurrentTime?.()||0)-target)>(force?.2:2.2)){
      ytPlayer.seekTo?.(target,true);
    }
    if(state.playing&&current!==1&&current!==3)ytPlayer.playVideo?.();
    else if(!state.playing&&current!==2)ytPlayer.pauseVideo?.();
  }
}
function setPlaybackStatus(message,error=false){const box=world?.cinemaSurface?.querySelector('#videoPlaceholder')||$('videoPlaceholder');box.querySelector('b').textContent=message;box.querySelector('span').textContent=error?'Kiểm tra URL, quyền phát công khai và CORS của nguồn.':'Nguồn phát được đồng bộ qua máy chủ phòng.';box.classList.toggle('error',error);box.classList.remove('hidden');if(error){world?.icu?.setNativeUnavailable(true);world?.setCinemaMessage(message);}}
function startHlsVideo(video,source){
  setPlaybackStatus('Đang kết nối luồng HLS');
  const native=Boolean(video.canPlayType('application/vnd.apple.mpegurl'));
  const useNative=()=>{
    if(video!==meshVideo)return;
    if(native)video.src=source;
    else setPlaybackStatus('Trình duyệt không hỗ trợ HLS này',true);
  };
  if(!window.MediaSource&&!window.ManagedMediaSource){useNative();return;}
  ensureHls().then(Hls=>{
    if(video!==meshVideo)return;
    if(!Hls.isSupported()){useNative();return;}
    const hls=new Hls({enableWorker:true,lowLatencyMode:true,backBufferLength:30});
    hlsPlayer=hls;
    hls.on(Hls.Events.MEDIA_ATTACHED,()=>hls.loadSource(source));
    hls.on(Hls.Events.LEVEL_LOADED,(_,data)=>{
      if(video!==meshVideo)return;
      nativeLive=data.details.live;
      reportPlaybackMetadata();
    });
    hls.on(Hls.Events.MANIFEST_PARSED,()=>{
      if(video!==meshVideo)return;
      applyHlsVideoQuality(hls,videoQuality,true);
      if(!graphicsMenu.classList.contains('hidden'))refreshVideoQualityStatus();
      if(videoState.playing)syncCinemaTransport();
      else setPlaybackStatus('Luồng HLS đã sẵn sàng');
    });
    hls.on(Hls.Events.ERROR,(_,data)=>{
      if(video!==meshVideo||!data.fatal)return;
      if(!sourceHasPlayed&&(data.details==='manifestParsingError'||
          data.details==='manifestLoadError'&&[401,403,404,410,451].includes(data.response?.code))){
        setPlaybackStatus('Danh sách phát HLS không khả dụng',true);
        recordSourceSignal('failed');
        return;
      }
      setPlaybackStatus(data.type==='networkError'?'Mất mạng · đang thử kết nối lại':'Luồng HLS gặp lỗi',true);
      if(data.type==='networkError')hls.startLoad();
      else if(data.type==='mediaError')hls.recoverMediaError();
      else hls.destroy();
    });
    hls.attachMedia(video);
  }).catch(useNative);
}
function startNativeVideo(media,state,token){
  releaseMeshVideo();
  ytPlayer?.destroy?.();
  ytPlayer=null;
  activeVideoId=[media.type,media.id,media.url].join(':');
  const video=meshVideo=document.createElement('video');
  video.id='activeNativeVideo';
  video.setAttribute('aria-hidden','true');
  Object.assign(video.style,{position:'fixed',left:'-2px',top:'-2px',width:'1px',height:'1px',
    opacity:'0',pointerEvents:'none',zIndex:'-1'});
  document.body.append(video);
  video.crossOrigin='anonymous';
  video.playsInline=true;
  video.preload='auto';
  video.muted=true;
  video.volume=volumeLevel/100;
  video.playbackRate=Number(state.playbackRate)||1;
  const current=()=>video===meshVideo&&token===mediaLoadToken;
  const pictureTimeout=setTimeout(()=>{
    if(current()&&!video.dataset.pictureReady)failNative('Không nhận được khung hình. Hãy thử URL khác.');
  },25000);
  world.setCinemaMessage(media.type==='hls'?'Đang kết nối HLS':media.type==='webrtc'?'Đang kết nối WebRTC':'Đang tải video');
  video.addEventListener('loadeddata',()=>{
    if(!current())return;
    world.cinemaSurface.style.visibility='hidden';
    world.setCssActive(false);
    if(!video.videoWidth||!video.videoHeight){failNative('Nguồn chỉ có âm thanh hoặc khung hình không được hỗ trợ.');return;}
    clearTimeout(pictureTimeout);
    video.dataset.pictureReady='true';
    world.setCinemaVideo(video);
    syncVolumeUi();
    syncCinemaTransport(true);
    reportPlaybackMetadata();
    if(!videoState.playing)setPlaybackStatus('Video đã sẵn sàng');
  },{once:true});
  video.addEventListener('canplay',()=>{if(current())world.icu?.setNativeUnavailable(false);});
  video.addEventListener('playing',()=>{
    if(!current()||!video.dataset.pictureReady)return;
    world.icu?.setNativeUnavailable(false);
    recordSourceSignal('ready');
  });
  video.addEventListener('ended',()=>{
    if(current()&&['hls','dash'].includes(media.type)&&nativeLive===false)recordSourceSignal('ended');
  });
  video.addEventListener('waiting',()=>{
    if(!current())return;
    world.icu?.setNativeUnavailable(true);
    setPlaybackStatus('Đang đệm luồng video');
  });
  video.addEventListener('stalled',()=>{
    if(!current())return;
    if(video.readyState<2)world.icu?.setNativeUnavailable(true);
    setPlaybackStatus('Mạng gián đoạn · đang đợi nguồn');
  });
  video.addEventListener('error',()=>{
    if(!current())return;
    failNative('Không tải được hình ảnh từ nguồn này. Hãy thử URL khác.');
  });
  const failNative=message=>{
    if(!current())return;
    clearTimeout(pictureTimeout);
    video.muted=true;
    video.pause();
    world.clearCinemaVideo();
    setPlaybackStatus(message,true);
    recordSourceSignal('failed');
    releaseMeshVideo();
  };
  if(media.type==='dash'){
    attachDash(video,media.url,current,()=>failNative('Không phát được luồng DASH.'),live=>{
      nativeLive=live;reportPlaybackMetadata();
    }).then(player=>{
      if(current())dashPlayer=player;
      else player?.reset();
    }).catch(()=>failNative('Trình duyệt chưa tải được bộ phát DASH.'));
  }else if(media.type==='hls')startHlsVideo(video,media.url);
  else if(media.type==='webrtc')startWhep(media.url,video,token);
  else {
    setPlaybackStatus('Đang tải video 3D');
    video.src=media.url;
  }
}
async function startWhep(url, video, token, attempt = 0) {
  setPlaybackStatus('Đang kết nối WebRTC/WHEP');
  let pc;
  const current = () => video === meshVideo && pc === webrtcPeer;
  try {
    pc = webrtcPeer = new RTCPeerConnection();
    pc.addTransceiver('video', {direction:'recvonly'});
    pc.addTransceiver('audio', {direction:'recvonly'});
    pc.ontrack = event => {
      if (!current()) return;
      video.srcObject = event.streams[0];
      world.setCinemaVideo(video);
      syncCinemaTransport(true);
    };
    pc.onconnectionstatechange = () => {
      if (!current() || webrtcRetryTimer || attempt >= 3 ||
          !['failed', 'disconnected'].includes(pc.connectionState)) return;
      world.icu?.setNativeUnavailable(true);
      setPlaybackStatus('WebRTC gián đoạn · đang kết nối lại');
      webrtcRetryTimer = setTimeout(() => {
        webrtcRetryTimer = 0;
        if (!current()) return;
        webrtcPeer = null;
        pc.close();
        if (webrtcSessionUrl) {
          fetch(webrtcSessionUrl, {method:'DELETE', keepalive:true}).catch(() => {});
          webrtcSessionUrl = '';
        }
        startWhep(url, video, token, attempt + 1);
      }, 1800);
    };
    await pc.setLocalDescription(await pc.createOffer());
    if (pc.iceGatheringState !== 'complete') await new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', check);
        resolve();
      };
      const check = () => { if (pc.iceGatheringState === 'complete') done(); };
      const timer = setTimeout(done, 1800);
      pc.addEventListener('icegatheringstatechange', check);
    });
    if (!current()) return;
    const response = await fetch(url, {method:'POST', headers:{'Content-Type':'application/sdp', Accept:'application/sdp'}, body:pc.localDescription.sdp});
    if (!response.ok) {
      if(current()&&!sourceHasPlayed&&[401,403,404,410,451].includes(response.status))recordSourceSignal('failed');
      throw Error(`WHEP ${response.status}`);
    }
    const location = response.headers.get('Location');
    const session = location ? new URL(location, url).href : '';
    if (!current()) {
      if (session) fetch(session, {method:'DELETE', keepalive:true}).catch(() => {});
      return;
    }
    webrtcSessionUrl = session;
    await pc.setRemoteDescription({type:'answer', sdp:await response.text()});
  } catch (error) {
    if (video !== meshVideo || (pc && !current())) return;
    setPlaybackStatus('WebRTC/WHEP không khả dụng', true);
    console.warn('WHEP playback failed', error);
  }
}
const plazaAudioSources=['north','east','west','south','off'];
let plazaAudioSource=localStorage.getItem('epartyPlazaAudioSource')||'off';
if(!plazaAudioSources.includes(plazaAudioSource))plazaAudioSource='off';
let plazaAudioVolume=Math.max(0,Math.min(100,Number(localStorage.getItem('epartyPlazaAudioVolume')??70)||0));
let plazaAudioMuted=localStorage.getItem('epartyPlazaAudioMuted')==='true';
function setPlazaAudioMenu(kind,open){
  const menu=$(kind==='source'?'plazaAudioSourceMenu':'plazaVolumeMenu');
  setFunctionalPanel(menu.id,open);
}
function updatePlazaAudioControls(){
  const show=currentRoom==='plaza';
  $('plazaControls').classList.toggle('hidden',!show);
  setPlazaAudioMenu('source',false);setPlazaAudioMenu('volume',false);
  if(show)syncPlazaAudio();
}
function syncPlazaAudio(activate=false){
  const silent=plazaAudioMuted||!plazaAudioVolume||plazaAudioSource==='off';
  const waves=silent?'m16 9 5 6m0-6-5 6':plazaAudioVolume<45?
    'M15.5 8.5a5 5 0 0 1 0 7':'M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13';
  $('plazaVolumeWaves').setAttribute('d',waves);
  $('plazaVolumeSlider').value=String(plazaAudioVolume);
  $('plazaMuteButton').textContent=plazaAudioMuted?'Bật tiếng':'Tắt tiếng';
  $('plazaMuteButton').setAttribute('aria-pressed',String(plazaAudioMuted));
  document.querySelectorAll('[data-plaza-source]').forEach(option=>
    option.setAttribute('aria-pressed',String(option.dataset.plazaSource===plazaAudioSource)));
  world.setTowerAudio(plazaAudioSource,plazaAudioVolume,plazaAudioMuted,activate);
}
function savePlazaAudio(){
  localStorage.setItem('epartyPlazaAudioSource',plazaAudioSource);
  localStorage.setItem('epartyPlazaAudioVolume',String(plazaAudioVolume));
  localStorage.setItem('epartyPlazaAudioMuted',String(plazaAudioMuted));
  syncPlazaAudio(true);
}
$('plazaSourceButton').onclick=()=>{
  setPlazaAudioMenu('volume',false);
  setPlazaAudioMenu('source',$('plazaAudioSourceMenu').classList.contains('hidden'));
};
$('plazaVolumeButton').onclick=()=>{
  setPlazaAudioMenu('source',false);
  setPlazaAudioMenu('volume',$('plazaVolumeMenu').classList.contains('hidden'));
};
document.querySelectorAll('[data-plaza-source]').forEach(option=>option.onclick=()=>{
  plazaAudioSource=option.dataset.plazaSource;
  if(plazaAudioSource!=='off')plazaAudioMuted=false;
  savePlazaAudio();setPlazaAudioMenu('source',false);
});
$('plazaVolumeSlider').oninput=event=>{
  plazaAudioVolume=Number(event.target.value);
  if(plazaAudioVolume)plazaAudioMuted=false;
  savePlazaAudio();
};
$('plazaMuteButton').onclick=()=>{plazaAudioMuted=!plazaAudioMuted;savePlazaAudio();};
updateRoomToolbars();
document.addEventListener('pointerdown',()=>{if(currentRoom==='plaza')syncPlazaAudio(true);},{once:true,capture:true});
function applyTowerVideo(state){
  if(currentRoom!=='plaza'||!state?.faces||state.revision<(towerVideoState?.revision??-1))return;
  towerVideoState=state;
  world.configureTower(state,ensureHls);
  if(!$('towerMediaModal').classList.contains('hidden'))refreshTowerPanel();
}
const towerNames={north:'Mặt 1 · Bắc',east:'Mặt 2 · Đông',south:'Mặt 3 · Nam',west:'Mặt 4 · Tây'};
function formatTowerTime(value){
  const total=Math.max(0,Math.floor(value||0));
  return [Math.floor(total/3600),Math.floor(total/60)%60,total%60].map(n=>String(n).padStart(2,'0')).join(':');
}
function refreshTowerPanel(){
  const faces=towerVideoState?.faces;
  if(!faces)return;
  const list=$('towerCurrent');
  list.replaceChildren();
  for(const [side,label] of Object.entries(towerNames)){
    const item=faces[side],li=document.createElement('li');
    const elapsed=item.playing?Math.max(0,(Date.now()+world.towerClockOffset-item.updatedAt)/1000):0;
    const duration=item.media.duration;
    li.textContent=label+' · '+(item.media.title||item.media.videoId||item.media.type.toUpperCase())+' · '+
      formatTowerTime(duration?Math.min(item.time+elapsed,duration):item.time+elapsed)+(duration?' / '+formatTowerTime(duration):'')+
      (item.playing?' · Đang phát':' · Đang dừng');
    list.append(li);
  }
  const url=$('towerUrl').value.trim();
  const selected=faces[$('towerFace').value];
  const known=Object.values(faces).find(face=>face.media.url===url)?.media;
  const type=detectMediaSource(url);
  const live=known?.live===true||type.kind==='webrtc'||/\/live\//.test(url);
  const offsets=$('towerMode').value==='offsets';
  $('towerOffsets').classList.toggle('hidden',!offsets);
  $('towerStartRow').classList.toggle('hidden',offsets);
  $('towerStart').disabled=live;
  document.querySelectorAll('[data-tower-offset]').forEach(input=>input.disabled=live);
  document.querySelector('[data-tower-command="seek"]').disabled=offsets||!selected?.media.duration||selected.media.live;
}
function populateTowerPanel(){
  const faces=towerVideoState?.faces;
  if(!faces)return;
  const current=faces[$('towerFace').value]??faces.north;
  $('towerUrl').value=current.media.url;
  $('towerName').value=current.media.title||'';
  $('towerMode').value=current.mode;
  $('towerStart').value=formatTowerTime(current.start);
  document.querySelectorAll('[data-tower-offset]').forEach(input=>{
    input.value=formatTowerTime(faces[input.dataset.towerOffset].start);
  });
  refreshTowerPanel();
}
function openTowerPanel(){
  if(!plazaOwnerAccess||currentRoom!=='plaza')return;
  $('towerStatus').textContent='';
  populateTowerPanel();
  openModal('towerMediaModal');
}
async function sendTower(event,payload){
  const result=await socket.timeout(8000).emitWithAck(event,{...payload,revision:towerVideoState?.revision??-1}).catch(()=>null);
  $('towerStatus').textContent=result?.ok?'Đã cập nhật màn hình.':
    {OFFSET_UNAVAILABLE:'Mốc phát cần nằm trong thời lượng đã xác nhận. Nếu chưa có thời lượng, hãy phát từ 00:00:00 trước.',
      INVALID_TIME:'Hãy nhập thời gian dạng HH:MM:SS.',PLAYBACK_CHANGED:'Tháp vừa được cập nhật. Hãy gửi lại.',
      UNSUPPORTED_MEDIA:'Hãy dùng YouTube hoặc đường dẫn luồng video được hỗ trợ.'}[result?.error]||'Không thể cập nhật màn hình.';
}
$('towerFace').onchange=populateTowerPanel;
$('towerMode').onchange=$('towerUrl').oninput=refreshTowerPanel;
$('towerMediaForm').onsubmit=event=>{
  event.preventDefault();
  const zero='00:00:00';
  sendTower('tower:load',{face:$('towerFace').value,mode:$('towerMode').value,
    url:$('towerUrl').value,title:$('towerName').value,start:$('towerStart').disabled?zero:$('towerStart').value,
    offsets:Object.fromEntries([...document.querySelectorAll('[data-tower-offset]')].map(input=>[input.dataset.towerOffset,input.disabled?zero:input.value]))});
};
document.querySelectorAll('[data-tower-command]').forEach(button=>button.onclick=()=>{
  sendTower('tower:command',{face:$('towerFace').value,command:button.dataset.towerCommand,start:$('towerStart').value});
});
world.onTowerDuration=(face,mediaId,duration,live)=>{
  if(currentRoom==='plaza'&&plazaOwnerAccess)socket.emit('tower:observe',{face,mediaId,duration,live},()=>{});
};

function clampVideoTime(video,time){const target=Math.max(0,Number(time)||0),duration=Number(video?.duration);return Number.isFinite(duration)&&duration>0?Math.min(target,Math.max(0,duration-.05)):target;}
function screenMessage(title,description,error=false){const box=world.cinemaSurface?.querySelector('#videoPlaceholder')||$('videoPlaceholder');box.querySelector('b').textContent=title;box.querySelector('span').textContent=description;box.classList.toggle('error',error);box.classList.remove('hidden');}
let queuedYoutube=null,activeYoutube=null;
let vimeoPlayback=null;
function releaseVimeo(){
  const previous=vimeoPlayback;
  vimeoPlayback=null;
  previous?.player.destroy().catch(()=>{});
}
function disposeYoutube(record){
  if(!record)return;
  record.slot.remove();
  record.instance?.destroy?.();
}
function clearQueuedYoutube(){disposeYoutube(queuedYoutube);queuedYoutube=null;}
function createYoutubeSlot(container,media,token=null){
  const slot=document.createElement('div');
  slot.className='cinema-youtube-slot';
  slot.hidden=token===null;
  slot.inert=true;
  const mount=document.createElement('div');
  slot.append(mount);
  if(token===null)container.append(slot);
  else container.prepend(slot);
  const record={slot,media,token,instance:null,ready:false,cued:false};
  const playing=()=>record===activeYoutube&&record.token===mediaLoadToken;
  ensureYoutubeApi().then(()=>{
    if(!slot.isConnected)return;
    record.instance=new YT.Player(mount,{
      videoId:media.videoId,width:'100%',height:'100%',
      playerVars:{playsinline:1,origin:location.origin,controls:0,disablekb:1,fs:0},
      events:{
        onReady:({target})=>{
          if(!slot.isConnected)return;
          record.ready=true;
          const iframe=target.getIframe();
          iframe.tabIndex=-1;iframe.inert=true;iframe.referrerPolicy='strict-origin-when-cross-origin';
          if(playing())useReadyYoutube(record);
          else {target.mute();target.cueVideoById(media.videoId);}
        },
        onStateChange:event=>{
          if(!slot.isConnected)return;
          if(event.data===5)record.cued=true;
          if(!playing())return;
          if(world.icu&&[0,1,3,-1].includes(event.data))world.icu.embedAvailable=event.data===1;
          if(event.data===1){
            world.cinemaSurface.querySelector('#videoPlaceholder')?.classList.add('hidden');
            recordSourceSignal('ready');
          }
          if(event.data===0)recordSourceSignal('ended');
        },
        onAutoplayBlocked:({target})=>{
          if(!playing()||!videoState.playing)return;
          if(!autoplayMuted&&!volumeMuted){autoplayMuted=true;target.mute();target.playVideo();}
          else screenMessage('Chạm để bật phát','Trình duyệt đang chờ thao tác của người xem.');
        },
        onError:({data})=>{
          if(!playing()){record.failed=true;return;}
          if(world.icu)world.icu.embedAvailable=false;
          screenMessage('Video không khả dụng','YouTube đã từ chối phát hoặc nhúng nội dung này.',true);
          if([2,100,101,150].includes(data))recordSourceSignal('failed');
        }
      }
    });
  }).catch(()=>{if(playing())screenMessage('YouTube chưa sẵn sàng','Kiểm tra kết nối và quyền nhúng video.',true);});
  return record;
}
function useReadyYoutube(record){
  ytPlayer=record.instance;
  youtubeReadyId=activeVideoId;
  syncVolumeUi();syncCinemaTransport(true);reportPlaybackMetadata();
}
function prepareQueuedYoutube(){
  const queue=roomState?.queue;
  const item=queue?.find(item=>item.id===roomState.activity?.nextId)??queue?.[0];
  if(currentRoom==='plaza'||!videoState.media||!item?.videoId||!['video','livestream'].includes(item.type)){
    clearQueuedYoutube();return;
  }
  if(queuedYoutube?.media.id===item.id)return;
  const container=world.cinemaSurface?.querySelector('#youtubePlayer');
  clearQueuedYoutube();
  if(container)queuedYoutube=createYoutubeSlot(container,item);
}
function activateCinemaYoutube(player,media,key,token){
  const staged=queuedYoutube;
  const prepared=staged?.media.id===media.id&&!staged.failed?staged:null;
  if(prepared)queuedYoutube=null;
  else clearQueuedYoutube();
  disposeYoutube(activeYoutube);
  ytPlayer=null;
  youtubeReadyId='';
  activeVideoId=key;
  for(const child of [...player.children])if(child!==prepared?.slot)child.remove();
  if(!prepared?.cued)screenMessage('Đang tải video','Đang kết nối màn chiếu với YouTube.');
  if(prepared){
    activeYoutube=prepared;
    prepared.token=token;
    prepared.slot.hidden=false;
    if(prepared.ready)useReadyYoutube(prepared);
  }else activeYoutube=createYoutubeSlot(player,media,token);
  prepareQueuedYoutube();
}

async function applyVideo(state){
  const prior=videoState;
  cinemaServerTime=roomState?.serverTime||Date.now();
  cinemaClockMark=performance.now();
  videoState=state;
  const media=state.media;
  if(prior.media?.id!==media?.id)releaseVimeo();
  $('replayChoiceRow').classList.toggle('hidden',!state.automaticReplay);
  if(roomState){roomState.video=state;roomState.media=media;}
  const screen=world.cinemaSurface, player=screen?.querySelector('#youtubePlayer');
  const placeholder=screen?.querySelector('#videoPlaceholder');
  if(!player||!placeholder)return;
  updateChatModes();
  if(chatMode==='live')renderChat(currentLiveChat());
  refreshPlaybackControls();renderQueue();
  const caption=media?.titleSource==='auto'?'':media?.title?.trim();
  $('mediaCaption').classList.toggle('hidden',!caption||caption==='Nội dung chưa đặt tên'&&media.titleSource!=='manual');
  if(media){
    $('mediaTitle').textContent=caption||'';
    $('mediaDescription').textContent=media.description||'';
  }
  if(!media){
    ++mediaLoadToken;activeVideoId='';youtubeReadyId='';lastObservation='';
    disposeYoutube(activeYoutube);activeYoutube=null;clearQueuedYoutube();ytPlayer=null;releaseMeshVideo();world.clearCinemaVideo();
    world.setCssActive(false);player.replaceChildren();
    world.setCinemaMessage(state.replayAt?'Chờ đề xuất trước khi chiếu lại':'Hiện tại chưa có video nào để xem');
    screenMessage('Chưa có nội dung','Mở hàng chờ để đề xuất nội dung cho cả rạp.');
    return;
  }
  const changed=prior.media?.id!==media.id;
  const update=changed||prior.updatedAt!==state.updatedAt||prior.playing!==state.playing;
  if(changed){
    lastObservation='';sourceSignal='';sourceHasPlayed=false;autoplayMuted=false;
    if(world.icu)world.icu.embedAvailable=false;
  }
  if(['direct','hls','dash','webrtc'].includes(media.type)){
    if(changed||!meshVideo){
      disposeYoutube(activeYoutube);activeYoutube=null;ytPlayer=null;clearQueuedYoutube();
      player.replaceChildren();youtubeReadyId='';
      world.setCssActive(false);
      startNativeVideo(media,state,++mediaLoadToken);
    }else if(meshVideo.readyState>=2&&meshVideo.videoWidth&&world.cinemaVideoSource!==meshVideo)world.setCinemaVideo(meshVideo);
    if(update)syncCinemaTransport(true);
    prepareQueuedYoutube();
    return;
  }
  releaseMeshVideo();world.clearCinemaVideo();world.setCssActive(true);screen.style.visibility='visible';
  if(media.type==='web'){
    const key='web:'+media.id;
    if(activeVideoId===key){if(update)syncCinemaTransport(true);prepareQueuedYoutube();return;}
    const token=++mediaLoadToken;
    disposeYoutube(activeYoutube);activeYoutube=null;clearQueuedYoutube();ytPlayer=null;youtubeReadyId='';activeVideoId=key;
    player.replaceChildren();screenMessage('Đang mở trang nhúng','Nguồn này có thể từ chối hiển thị trong khung nhúng.');
    const iframe=document.createElement('iframe');
    iframe.title=media.title||'Trang nhúng';iframe.tabIndex=-1;iframe.inert=true;
    iframe.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');
    iframe.referrerPolicy='strict-origin-when-cross-origin';iframe.allow='autoplay; encrypted-media';
    const isVimeo=new URL(media.url).hostname==='player.vimeo.com';
    if(!isVimeo)iframe.addEventListener('load',()=>{
      if(!iframe.isConnected)return;
      if(world.icu)world.icu.embedAvailable=true;
      placeholder.classList.add('hidden');
    });
    if(!isVimeo)iframe.dataset.cinemaAudioSource=media.url;
    const source=new URL(media.url);
    if(currentRoom===T1_CINEMA_ID&&meditationAudioActive){
      source.searchParams.set(isVimeo?'muted':'mute',isVimeo?'1':'true');
      if(!isVimeo)iframe.allow="autoplay 'none'; encrypted-media";
    }
    iframe.src=source.href;player.append(iframe);prepareQueuedYoutube();
    if(isVimeo)attachCinemaVimeo(iframe,token,placeholder);
    return;
  }
  const key='yt:'+media.id;
  if(activeVideoId===key){if(update)syncCinemaTransport(true);prepareQueuedYoutube();return;}
  activateCinemaYoutube(player,media,key,++mediaLoadToken);
}
async function attachCinemaVimeo(frame,token,placeholder){
  const current=()=>token===mediaLoadToken&&frame.isConnected;
  let timer,player;
  const failure=()=>{
    if(!current())return;
    releaseVimeo();frame.remove();world.setCssActive(false);
    const message='Vimeo không phát được video này. Hãy thử nguồn khác.';
    world.setCinemaMessage(message);toast(message);recordSourceSignal('failed');
  };
  try{
    player=await loadVimeoPlayer(frame);
    await Promise.race([player.ready(),new Promise((_,reject)=>{timer=setTimeout(reject,9000);})]);
    const duration=await player.getDuration();
    if(!current()){player.destroy().catch(()=>{});return;}
    vimeoPlayback={player,duration,busy:false};
    await player.setMuted(true);
    player.on('playing',()=>{
      if(!current())return;
      placeholder.classList.add('hidden');
      if(world.icu)world.icu.embedAvailable=true;
      syncVolumeUi();recordSourceSignal('ready');
    });
    player.on('ended',()=>{if(current())recordSourceSignal('ended');});
    player.on('error',failure);
    syncCinemaTransport(true);
  }catch{
    if(player&&vimeoPlayback?.player!==player)player.destroy().catch(()=>{});
    failure();
  }finally{clearTimeout(timer);}
}
function cinemaAction(action,data={},done){
  if(cinemaPanelRestricted())return Promise.resolve(null);
  return new Promise(resolve=>socket.timeout(9000).emit('cinema:control',{action,revision:roomState?.playbackRevision,...data},(error,result)=>{
    if(error||!result?.ok)toast(playbackError(result?.error));
    else if(typeof done==='function')done(result);
    resolve(error?null:result);
  }));
}
$('playVideo').onclick=()=>cinemaAction('resume');
$('pauseVideo').onclick=()=>cinemaAction('pause');
$('nextMedia').onclick=()=>cinemaAction('skip');
$('stopVideo').onclick=()=>cinemaAction('stop');
$('restartVideo').onclick=()=>cinemaAction('restart');
$('seekEarlier').onclick=()=>cinemaAction('seek',{delta:-15});
$('seekLater').onclick=()=>cinemaAction('seek',{delta:15});
$('ownerSeekApply').onclick=()=>{
  const time=$('ownerSeekTime').valueAsNumber;
  if(Number.isFinite(time)&&time>=0)cinemaAction('seek',{time});
};
$('liveBack').onclick=()=>cinemaAction('back',{delta:15});
$('liveEdge').onclick=()=>cinemaAction('live');
document.addEventListener('pointerdown',event=>{
  if(event.isTrusted)unlockMeditationAudio();
  if(CINEMA_ROOM_IDS.includes(currentRoom)&&videoState.playing){
    if(autoplayMuted){autoplayMuted=false;syncVolumeUi();}
    syncCinemaTransport();
  }
});
document.addEventListener('pointerup',event=>{
  if(event.isTrusted&&event.pointerType==='touch')unlockMeditationAudio();
},true);
function postureShortcut(code,shift,ctrl){
  if(!CINEMA_ROOM_IDS.includes(currentRoom)||world.local?.userData.meditation)return null;
  if(shift&&!ctrl)return code==='KeyE'?'prone':code==='KeyQ'?'chest':null;
  return ctrl&&!shift&&code==='KeyE'?'floor':null;
}
function performGameInteraction(key){
  world.cancelTapNavigation();
  if(key==='R'){requestProstration();return;}
  if(world.local?.userData.meditation){controlSeatedMeditation(key);return;}
  if(key==='E'&&!handleContextInteraction('E')){
    if(currentRoom==='plaza'){
      if(world.nearTicket())openModal('roomsModal');
      else if(!world.localBench&&!world.seatAction)toast('Đến gần quầy vé, tháp màn hình hoặc ghế để tương tác');
    }else if(!world.localSeat&&!world.seatPath&&!world.seatAction)toast('Chọn ghế trên sơ đồ hoặc đến gần một ghế');
  }
  if(key==='Q'){
    if(postureExitState())requestAction('exit');
    else if(world.localSeat||world.localBench||world.seatAction||world.local?.userData.wheelchairId)requestAction('stand');
    else handleContextInteraction('Q');
  }
}
function gameplayKeyboardBlocked(event){
  return policyGate.open||hostReplaceDialog.open||homepageActive||activeFunctionalPanel==='cameraHelpPanel'||
    event.isComposing||Boolean(event.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="dialog"]'));
}
world.gameplayKeyboardBlocked=gameplayKeyboardBlocked;
window.addEventListener('keydown',e=>{
  if(!CINEMA_ROOM_IDS.includes(currentRoom)||gameplayKeyboardBlocked(e)||e.altKey||e.metaKey)return;
  const action=postureShortcut(e.code,e.shiftKey,e.ctrlKey);
  if(action){
    e.preventDefault();
    if(!e.repeat){
      if(e.shiftKey)world.sprintSuppressed=true;
      requestAction(action);
    }
  }
},true);
window.addEventListener('keydown',e=>{
  if(policyGate.open||hostReplaceDialog.open)return;
  if(e.code==='Escape'){
    if(world?.spotlightPick){world.chooseSpotlightTarget(null);return;}
    if($('app').classList.contains('functions-hidden')){showFunctionUi();e.preventDefault();return;}
    if(!activeFunctionalPanel)return;
    if(activeFunctionalPanel==='shopModal'&&wardrobeReturnToProfile)$('shopCloseButton').click();
    else {
      const opener=triggersFor(activeFunctionalPanel).find(trigger=>trigger.getClientRects().length);
      hideFunctionalPanel(activeFunctionalPanel);
      opener?.focus();
    }
    e.preventDefault();
    return;
  }
  if(gameplayKeyboardBlocked(e)||e.defaultPrevented||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;
  if(e.isTrusted&&!e.repeat&&inLocalIcu())world.icu.unlockAudio();
  if(e.isTrusted&&!e.repeat)unlockMeditationAudio();
  if(!e.repeat&&['KeyE','KeyQ','KeyR'].includes(e.code))performGameInteraction(e.code.slice(-1));
});
$('seatsBtn').onclick=()=>{renderSeats();refreshSeatSelectionSummary();toggleFunctionalPanel('seatMap');};
$('closeSeatMap').onclick=()=>hideFunctionalPanel('seatMap');
function formatSeatSelectionLabel(seatId){const double=seatId?.match(/^J([1-6])([LR])$/);return double?`J${double[1]} · ${double[2]==='L'?'bên trái':'bên phải'}`:seatId;}
function refreshSeatSelectionSummary(){const title=$('seatSelectionTitle'),detail=$('seatSelectionDetail');if(!title||!detail)return;const selected=world?.localSeat||world?.seatPath?.seatId;if(selected){title.textContent=`Ghế đang chọn · ${formatSeatSelectionLabel(selected)}`;detail.textContent=world?.localSeat?'Bạn đang ngồi tại ghế này.':'Đang di chuyển đến ghế đã chọn.';}else{title.textContent='Chọn một chỗ bạn thích';detail.textContent='Kéo chuột để nhìn quanh từ chỗ ngồi.';}}
function createSeatIcon(){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('width','24');svg.setAttribute('height','24');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');for(const d of ['M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3','M2 16v-2a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v2','M2 16h20','M4 16v4M20 16v4']){const path=document.createElementNS(ns,'path');path.setAttribute('d',d);svg.append(path);}svg.setAttribute('aria-hidden','true');return svg;}
function renderSeats(){const grid=$('seatGrid');grid.className='seat-grid';grid.replaceChildren();for(let row=0;row<10;row++){const letter=String.fromCharCode(65+row),isDoubleRow=row===9,line=document.createElement('div');line.className='seat-map-row'+(isDoubleRow?' paired-row':'');const label=document.createElement('b');label.className='seat-row-label';label.textContent=letter;line.append(label);if(isDoubleRow){const pairs=document.createElement('div');pairs.className='seat-pairs';pairs.style.gridColumn='2 / 16';for(let unit=1;unit<=6;unit++){const pair=document.createElement('div'),[leftId,rightId]=rowJSeatIds(unit);pair.className='seat-pair-unit';const pairLabel=document.createElement('span');pairLabel.className='seat-pair-label';pairLabel.textContent=String(unit);pair.append(pairLabel);for(const [seatId,side] of [[leftId,'left'],[rightId,'right']]){const owner=roomState?.seats?.[seatId],button=document.createElement('button');button.className='seat-cell seat-double-half '+(owner?(owner===playerId?'selected':'occupied'):'vip');button.type='button';button.dataset.seatId=seatId;button.append(createSeatIcon());button.setAttribute('aria-label',`Ghế đôi J${unit}, chỗ ${side==='left'?'bên trái':'bên phải'}${owner?(owner===playerId?', ghế của bạn':', đã có người'):''}`);button.title=`Ghế đôi J${unit} · ${side==='left'?'bên trái':'bên phải'} · ${owner?(owner===playerId?'Bạn đang ngồi':'Đã có người'):'Còn trống'}`;button.disabled=!!owner&&owner!==playerId;button.onclick=()=>{if(owner===playerId)return;selectCinemaSeat(seatId);$('seatMap').classList.add('hidden');};pair.append(button);}pairs.append(pair);}line.append(pairs);}else{for(let index=0;index<12;index++){const seatId=`${letter}${index+1}`,owner=roomState?.seats?.[seatId],button=document.createElement('button');button.className='seat-cell '+(owner?(owner===playerId?'selected':'occupied'):row<3?'regular':'vip');button.type='button';button.dataset.seatId=seatId;button.style.gridColumn=String(SEAT_MAP_COLUMNS[index]);button.append(createSeatIcon());const number=document.createElement('span');number.className='seat-number';number.textContent=String(index+1);button.append(number);const zone=row<3?'Khu phổ thông':'Khu VIP';button.title=`Ghế ${seatId} · ${owner?(owner===playerId?'Bạn đang ngồi':'Đã có người'):zone}`;button.setAttribute('aria-label',`Ghế ${seatId}${owner?(owner===playerId?', ghế của bạn':', đã có người'):''}`);button.disabled=!!owner&&owner!==playerId;button.onclick=()=>{if(owner===playerId)return;selectCinemaSeat(seatId);$('seatMap').classList.add('hidden');};line.append(button);}}grid.append(line);}}
function syncVolumeUi(){const slider=$('volumeSlider'),value=$('volumeValue'),mute=$('volumeMute'),soundOn=$('volumeOnIcon'),soundOff=$('volumeOffIcon');slider.value=String(volumeLevel);value.textContent=volumeMuted?'T\u1EAFt':`${volumeLevel}%`;soundOn.classList.toggle('hidden',volumeMuted);soundOff.classList.toggle('hidden',!volumeMuted);mute.title=volumeMuted?'B\u1EADt ti\u1EBFng':'T\u1EAFt ti\u1EBFng';mute.setAttribute('aria-label',mute.title);mute.setAttribute('aria-pressed',String(volumeMuted));syncCinemaMediaVolume();}
function unlockMeditationAudio(){
  if(!meditationAudioActive)return;
  world.woodenFishAudio?.unlock();
  meditationMusic.play();
}
function updateMeditationAudio(position){
  if(currentRoom===T1_CINEMA_ID&&position&&Math.hypot(position.x-MEDITATION_ENTRY.x,position.z-MEDITATION_ENTRY.z)<5){
    meditationMusic.prepare();
  }
  const inside=currentRoom===T1_CINEMA_ID&&meditationAudioInside(position,meditationAudioActive);
  if(inside===meditationAudioActive)return;
  meditationAudioActive=inside;
  document.body.classList.toggle('meditation-context',inside);
  syncCinemaMediaVolume();
  for(const id of ['ownerFunction','seatsFunction','queueFunction','seatsBtn','pollFunction'])$(id).disabled=inside;
  if(inside){
    for(const panel of meditationDisabledPanels){
      if(!$(panel).classList.contains('hidden'))hideFunctionalPanel(panel);
    }
    if(hostReplaceDialog.open)hostReplaceDialog.close();
    if(isMeditationCinemaPreset(world.cameraPresetName))world.cameraPreset('third');
  }
  refreshCameraButtons();
  refreshPlaybackControls();
  refreshCinemaEffectsControls();
  updateChairClaimButton();
  for(const button of $('shopModal').querySelectorAll('[data-meditation-wheelchair]')){
    button.disabled=inside||button.dataset.outsideDisabled==='true';
  }
}
function syncCinemaMediaVolume(){
  const muted=volumeMuted||autoplayMuted||meditationAudioActive,volume=meditationAudioActive?0:volumeLevel;
  const masterVolume=volumeMuted?0:volumeLevel/100;
  if(!meditationAudioActive)meditationMusic.setZone(false,masterVolume);
  world?.woodenFishAudio?.setVolume(meditationAudioActive?masterVolume:0);
  if(vimeoPlayback){vimeoPlayback.player.setVolume(volume/100).catch(()=>{});vimeoPlayback.player.setMuted(muted).catch(()=>{});}
  if(meshVideo){meshVideo.volume=volume/100;meshVideo.muted=!meshVideo.dataset.pictureReady||muted;}
  if(ytPlayer){ytPlayer.setVolume?.(volume);muted?ytPlayer.mute?.():ytPlayer.unMute?.();}
  if(currentRoom===T1_CINEMA_ID&&videoState.media?.type==='web'){
    const frame=world?.cinemaSurface?.querySelector('iframe[data-cinema-audio-source]');
    if(frame){
      // The native Dailymotion embed applies its audio settings on navigation.
      const source=new URL(frame.dataset.cinemaAudioSource);
      if(meditationAudioActive)source.searchParams.set('mute','true');
      if(frame.src!==source.href){
        frame.allow=meditationAudioActive?"autoplay 'none'; encrypted-media":'autoplay; encrypted-media';
        frame.src=source.href;
      }
    }
  }
  if(meditationAudioActive)meditationMusic.setZone(true,masterVolume);
}
function refreshCameraButtons(){const active=world.cameraPresetName||'third';document.querySelectorAll('[data-camera]').forEach(button=>{const selected=button.dataset.camera===active,hideFront=(button.dataset.camera==='front'&&active!=='third')||(currentRoom==='gathering'&&!['first','third'].includes(button.dataset.camera))||(inLocalIcu()&&!['first','third','screen'].includes(button.dataset.camera));button.setAttribute('aria-pressed',String(selected));button.classList.toggle('hidden',hideFront);button.setAttribute('aria-hidden',String(hideFront));button.disabled=meditationAudioActive&&isMeditationCinemaPreset(button.dataset.camera);button.tabIndex=hideFront||button.disabled?-1:0;});}document.querySelectorAll('[data-camera]').forEach(button=>button.onclick=()=>{if(button.disabled)return;world.cameraPreset(button.dataset.camera);refreshCameraButtons();});
let guideOpener;
for(const id of ['guideFunction','cameraHelpBtn','helpBtn']){
  $(id).onclick=()=>{
    if(!$('cameraHelpPanel').classList.contains('hidden'))return hideFunctionalPanel('cameraHelpPanel');
    guideOpener=$(id);
    $('guideSeats').disabled=$('seatsFunction').disabled;
    setFunctionalPanel('cameraHelpPanel');
    $('cameraHelpClose').focus();
  };
}
$('cameraHelpClose').onclick=()=>{
  hideFunctionalPanel('cameraHelpPanel');
  guideOpener?.focus();
};
$('guideSeats').onclick=()=>{
  if(!$('seatsFunction').disabled)$('seatsFunction').click();
};
refreshCameraButtons();$('volumeSlider').oninput=e=>{volumeLevel=Number(e.target.value);if(volumeLevel>0)volumeMuted=false;localStorage.setItem('epartyVolume',String(volumeLevel));localStorage.setItem('epartyMuted',String(volumeMuted));syncVolumeUi();};$('volumeMute').onclick=()=>{volumeMuted=!volumeMuted;localStorage.setItem('epartyMuted',String(volumeMuted));syncVolumeUi();};syncVolumeUi();
function actionError(result){
  if(result?.error==='OXYGEN_HANDS'||result?.error==='OXYGEN_BUSY')return oxygenErrors[result.error];
  if(result?.error==='ICU_BUSY')return 'Hãy hoàn tất tương tác với cửa hoặc rời giường ICU trước.';
  if(result?.error==='STAND_FIRST')return 'Hãy đứng lên trước';
  if(result?.error==='T1_ACTION_LOCKED')return 'Động tác này chưa được mở trong Rạp T1.';
  if(result?.error==='T1_EQUIPMENT_CONFLICT')return 'Hãy tháo cờ cầm tay hoặc rời xe lăn trước.';
  if(result?.error==='NO_ACTION_SPACE')return 'Không đủ khoảng trống để thực hiện động tác.';
  if(result?.error==='EMOTE_BUSY')return 'Nhân vật đang thực hiện một hành động';
  if(result?.error==='POSTURE_BUSY')return 'Hãy chờ nhân vật hoàn thành động tác.';
  if(result?.error==='POSTURE_EQUIPMENT')return 'Hãy dừng động tác, tháo cờ, trả bình oxy hoặc rời xe lăn trước.';
  if(result?.error==='POSTURE_CONFLICT')return 'Hãy dừng lết hoặc ôm ngực trước khi đổi động tác.';
  if(result?.error==='POSTURE_SPACE')return 'Không đủ khoảng trống để đổi tư thế.';
  if(result?.error==='OXYGEN_FLOOR_SPACE')return 'Không đủ chỗ đặt bình oxy cạnh bạn. Hãy tìm khoảng sàn trống.';
  if(result?.error==='OXYGEN_PRONE_SPACE')return 'Hãy lết đến gần bình hơn và chừa chỗ bên cạnh vai để đặt bình.';
  if(result?.error==='RATE_LIMIT')return 'Hãy đợi một chút rồi thử lại.';
  return 'Không thực hiện được hành động';
}
$('plazaEmote').onclick=()=>socket.emit('player:emote',{emote:'greet'},res=>{if(!res?.ok)toast(actionError(res));});

const mediaDrafts=new Map();
let mediaDraftKey='',submittingMedia=false;
function saveMediaDraft(){
  if(mediaDraftKey)mediaDrafts.set(mediaDraftKey,{tab:mediaTab,url:$('mediaUrl').value,title:$('mediaName').value,
    description:$('mediaDescriptionInput').value});
}
function setMediaTab(tab){
  const allowed=tab=>{
    if(mediaIntent==='tower'||canAdminPlayback()||roomState?.hostId===playerId)return true;
    return roomState?.activity?.suggestions?.[tab==='livestream'?'live':'video']!==false;
  };
  if(!allowed(tab))tab=['video','livestream','web'].find(allowed)||'video';
  mediaTab=tab;
  $('mediaPreview').replaceChildren();
  $('mediaPreview').classList.add('hidden');
  document.querySelectorAll('[data-media-tab]').forEach(button=>{
    button.hidden=!allowed(button.dataset.mediaTab);
    const active=button.dataset.mediaTab===tab;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  });
  $('mediaUrlLabel').textContent=tab==='web'?'Đường dẫn trang cho phép nhúng':tab==='livestream'?'Đường dẫn livestream':'Đường dẫn video';
  $('mediaUrl').placeholder=tab==='web'?'https://example.com/embed/…':tab==='livestream'?'YouTube Live, HLS hoặc WHEP':'https://www.youtube.com/watch?v=…';
  updateMediaSourceHint();
}
function openMedia(intent){
  if(cinemaPanelRestricted()&&intent!=='tower')return;
  if(intent==='tower'){
    if(!plazaOwnerAccess||currentRoom!=='plaza')return toast('Chỉ tài khoản chủ quảng trường đã xác thực mới được quản lý nội dung');
  }else if(!CINEMA_ROOM_IDS.includes(currentRoom)||!authenticated||
      intent==='host'&&!canAdminPlayback()&&roomState?.hostId!==playerId)return;
  saveMediaDraft();
  mediaIntent=intent;
  mediaDraftKey=intent==='tower'?'tower':currentRoom;
  const draft=mediaDrafts.get(mediaDraftKey);
  $('mediaUrl').value=draft?.url||'';
  $('mediaName').value=draft?.title||'';
  $('mediaDescriptionInput').value=draft?.description||'';
  $('keepInterruptedMedia').checked=false;
  $('mediaModalTitle').textContent=intent==='tower'?'Nguồn màn hình tháp':'Một điều hay để cùng xem.';
  $('submitMedia').textContent=intent==='tower'?'Phát trên màn hình tháp':'Gửi vào hàng chờ';
  $('mediaSubmitStatus').hidden=true;
  setMediaTab(draft?.tab||'video');
  refreshPlaybackControls();
  openModal('mediaModal');
  $('mediaUrl').focus();
}
$('queueBtn').onclick=()=>{renderQueue();toggleFunctionalPanel('queueModal');};
$('queueAddBtn').onclick=()=>openMedia('queue');
$('queuePreviewAdd').onclick=()=>openMedia('queue');
document.querySelectorAll('[data-media-tab]').forEach(button=>button.onclick=()=>setMediaTab(button.dataset.mediaTab));
$('mediaForm').addEventListener('input',saveMediaDraft);
$('contactCinemaBtn').onclick=()=>{if(!CINEMA_ROOM_IDS.includes(currentRoom))return;$('contactFeedbackStatus').textContent='';openModal('contactCinemaModal');};
$('contactFeedbackForm').addEventListener('submit',async event=>{event.preventDefault();const message=$('contactFeedbackText').value.trim();if(!message){$('contactFeedbackStatus').textContent='Vui lòng nhập nội dung trước khi gửi.';return;}const button=$('submitContactFeedback');button.disabled=true;$('contactFeedbackStatus').textContent='Đang gửi…';try{const response=await fetch('/api/contact/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message,roomId:currentRoom,playerName:$('nameInput').value})}),result=await response.json();if(!response.ok||!result.ok){const error=new Error(result.error||'SEND_FAILED');error.status=response.status;throw error;}$('contactFeedbackStatus').textContent=result.emailDelivered?'Đã gửi góp ý đến quản trị viên qua email.':'Đã lưu góp ý trong bảng quản trị. Email chưa được gửi.';$('contactFeedbackText').value='';}catch(error){$('contactFeedbackStatus').textContent=error.status===503?'Máy chủ chưa cấu hình dịch vụ email; tin nhắn chưa được gửi.':error.status===429?'Bạn vừa gửi liên hệ gần đây. Vui lòng đợi một chút rồi thử lại.':'Chưa gửi được tin nhắn. Vui lòng thử lại hoặc gửi qua email bên trên.';}finally{button.disabled=false;}});
$('shareCinemaBtn').onclick=async()=>{
  const room=currentRoom;
  if(!CINEMA_ROOM_IDS.includes(room))return;
  const invite=new URL(location.pathname,location.origin);
  invite.searchParams.set('room',room);
  if(room===T1_CINEMA_ID&&canAdminPlayback()){
    const response=await socket.timeout(6000).emitWithAck('cinema:invite').catch(()=>null);
    if(!response?.ok)return toast('Chưa tạo được liên kết mời.');
    if(room!==currentRoom)return;
    invite.searchParams.set('invite',response.token);
  }else if(room===T1_CINEMA_ID&&!rooms.find(entry=>entry.id===room)?.open){
    return toast('Quản trị viên cấp liên kết khi Rạp T1 đang ẩn.');
  }
  $('cinemaInviteUrl').value=invite.href;
  $('inviteRoomName').textContent=roomState?.name||$('cinemaTitle').textContent;
  $('inviteCopyStatus').textContent=invite.searchParams.has('invite')?'Liên kết có hiệu lực trong 7 ngày.':'Người có liên kết sẽ được đưa vào đúng phòng chiếu này.';
  $('nativeShareCinemaInvite').classList.toggle('hidden',typeof navigator.share!=='function');
  openModal('shareCinemaModal');
};
async function copyCinemaInvite(){const input=$('cinemaInviteUrl'),status=$('inviteCopyStatus');try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(input.value);else{input.focus();input.select();if(!document.execCommand('copy'))throw new Error('COPY_FAILED');}status.textContent='Đã sao chép liên kết mời.';}catch{status.textContent='Không sao chép tự động được. Hãy chọn và sao chép liên kết trong ô.';input.focus();input.select();}}
$('copyCinemaInvite').onclick=copyCinemaInvite;$('nativeShareCinemaInvite').onclick=async()=>{try{await navigator.share({title:'Mời bạn vào '+(roomState?.name||'phòng chiếu'),text:'Cùng vào xem phim với mình trên Homeground Party.',url:$('cinemaInviteUrl').value});$('inviteCopyStatus').textContent='Đã mở bảng chia sẻ.';}catch(error){if(error.name!=='AbortError')$('inviteCopyStatus').textContent='Không mở được bảng chia sẻ. Bạn có thể sao chép liên kết.';}};
$('fullscreenCinemaBtn').onclick=async()=>{if(!CINEMA_ROOM_IDS.includes(currentRoom))return;try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{$('fullscreenCinemaBtn').title='Trình duyệt không cho phép toàn màn hình';toast('Không thể bật toàn màn hình trong trình duyệt này');}};
document.addEventListener('fullscreenchange',()=>{const active=!!document.fullscreenElement,button=$('fullscreenCinemaBtn');button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));button.title=active?'Thoát toàn màn hình':'Bật toàn màn hình';button.setAttribute('aria-label',button.title);});
document.addEventListener('click',event=>{if(event.target.closest('#restoreFunctions')&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});});
$('reportFunction').onclick=()=>{openModal('bugReportModal');};
const bugReportText=$('bugReportText'),bugReportImages=$('bugReportImages'),bugReportStatus=$('bugReportStatus');
const bugReportPreview=$('bugReportPreview'),submitBugReport=$('submitBugReport');
let reportFiles=[],reportFileSelection=0;
function updateBugReportCount(){
  $('bugReportCount').textContent=bugReportText.value.length;
}
bugReportText.addEventListener('input',updateBugReportCount);
bugReportImages.addEventListener('change',async()=>{
  const selection=++reportFileSelection,files=[...bugReportImages.files];
  reportFiles=[];
  bugReportPreview.replaceChildren();
  bugReportStatus.textContent='';
  submitBugReport.disabled=false;
  const error=files.length>3?'Chỉ có thể đính kèm tối đa 3 ảnh.':
    files.some(file=>!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>500000)
      ?'Ảnh phải là PNG, JPG hoặc WebP và không quá 500 KB mỗi ảnh.':
      files.reduce((total,file)=>total+file.size,0)>1400000?'Tổng dung lượng ảnh vượt quá 1,4 MB.':'';
  if(error){
    bugReportImages.value='';
    bugReportStatus.textContent=error;
    return;
  }
  if(!files.length)return;
  submitBugReport.disabled=true;
  try{
    const attachments=await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve({name:file.name,type:file.type,data:reader.result});
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(file);
    })));
    if(selection!==reportFileSelection)return;
    reportFiles=attachments;
    for(const file of reportFiles){
      const image=document.createElement('img');
      image.src=file.data;
      image.alt=file.name;
      bugReportPreview.append(image);
    }
    bugReportStatus.textContent=`${reportFiles.length} ảnh sẵn sàng đính kèm.`;
  }catch{
    if(selection!==reportFileSelection)return;
    bugReportImages.value='';
    bugReportStatus.textContent='Không đọc được ảnh.';
  }finally{
    if(selection===reportFileSelection)submitBugReport.disabled=false;
  }
});
$('bugReportForm').addEventListener('submit',async event=>{
  event.preventDefault();
  if(submitBugReport.disabled)return;
  const description=bugReportText.value.trim();
  if(description.length<4){
    bugReportStatus.textContent='Hãy mô tả sự cố bằng ít nhất 4 ký tự.';
    bugReportText.focus();
    return;
  }
  submitBugReport.disabled=bugReportImages.disabled=true;
  bugReportStatus.textContent='Đang gửi báo cáo…';
  try{
    const response=await fetch('/api/reports',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({description,images:reportFiles,roomId:currentRoom,playerName:$('nameInput').value.slice(0,20)})
    });
    const result=await response.json();
    if(!response.ok||!result.ok)throw new Error(result.error||'FAILED');
    bugReportStatus.textContent=`Đã nhận báo cáo ${result.id}. Cảm ơn bạn.`;
    bugReportText.value=bugReportImages.value='';
    reportFiles=[];
    bugReportPreview.replaceChildren();
    updateBugReportCount();
  }catch(error){
    const messages={TOO_LARGE:'Tổng dung lượng ảnh vượt quá giới hạn.',
      DESCRIPTION_REQUIRED:'Hãy mô tả sự cố bằng ít nhất 4 ký tự.',
      RATE_LIMIT:'Bạn vừa gửi báo cáo. Vui lòng đợi một chút rồi thử lại.'};
    bugReportStatus.textContent=messages[error.message]||'Máy chủ chưa nhận được báo cáo. Vui lòng thử lại.';
  }finally{
    submitBugReport.disabled=bugReportImages.disabled=false;
  }
});
$('shopFunction').onclick=()=>{wardrobeReturnToProfile=false;wardrobeOnly=false;shopCategory='all';$('shopModal').classList.remove('wardrobe-mode');$('shopTitle').textContent='Cửa hàng thời trang';$('shopBalance').classList.remove('hidden');openModal('shopModal');loadShop();};
$('cinemaRoomPicker').onclick=$('roomsFunction').onclick=()=>$('roomsBtnCinema').click();$('lobbyFunction').onclick=()=>join('plaza');$('seatsFunction').onclick=()=>$('seatsBtn').click();$('queueFunction').onclick=()=>$('queueBtn').click();$('chatFunction').onclick=()=>$('chatToggle').click();
$('ownerFunction').onclick=()=>toggleFunctionalPanel('ownerPanel');$('optionsFunction').onclick=()=>toggleFunctionalPanel('optionsPanel');$('hideFunctions').onclick=()=>{document.getElementById('app').classList.add('functions-hidden');$('cinemaPanel').classList.add('functions-hidden');$('restoreFunctions').classList.remove('hidden');hideFunctionalPanel('optionsPanel');};function showFunctionUi(){document.getElementById('app').classList.remove('functions-hidden');$('cinemaPanel').classList.remove('functions-hidden');$('restoreFunctions').classList.add('hidden');}$('restoreFunctions').onclick=showFunctionUi;$('wardrobeFunction').onclick=()=>openWardrobe(false);
function buildMediaPayload(){const raw=$('mediaUrl').value.trim(),title=$('mediaName').value.trim(),description=$('mediaDescriptionInput').value.trim(),source=detectMediaSource(raw);if(source.kind==='unsupported')return null;const type=source.kind==='youtube'?(mediaTab==='livestream'?'livestream':'video'):source.kind;return {type,videoId:source.videoId||'',url:source.url,title,description};}
function updateMediaSourceHint(){
  const raw=$('mediaUrl').value.trim(),source=detectMediaSource(raw);
  const messages={youtube:'YouTube · video hoặc livestream công khai cho phép nhúng.',
    direct:'Video trực tiếp · nguồn cần cho phép CORS.',hls:'HLS · danh sách phát và đoạn video cần cho phép CORS.',
    webrtc:'WebRTC/WHEP · máy chủ nguồn cần cho phép kết nối.',
    web:'Chỉ dùng trang HTTPS cho phép nhúng. Trang nhúng có thể cần dừng thủ công.'};
  $('mediaWarning').textContent=raw?(messages[source.kind]||source.reason):mediaIntent==='tower'
    ?'Hỗ trợ YouTube và các nguồn phát trực tiếp tương thích.'
    :videoState.media?'Nội dung sẽ phát sau các mục đang chờ.':'Rạp đang trống. Đề xuất hợp lệ đầu tiên sẽ tự phát.';
}
$('mediaUrl').addEventListener('input',updateMediaSourceHint);
$('previewMedia').onclick=()=>{const item=buildMediaPayload();if(!item){toast('URL không hợp lệ hoặc không hỗ trợ');return;}const root=$('mediaPreview');root.replaceChildren();const title=document.createElement('b'),desc=document.createElement('span');title.textContent=item.title||'Xem thử';desc.textContent=item.type==='youtube'||item.type==='video'||item.type==='livestream'?'YouTube · iframe chính thức':item.type==='web'?'Trang nhúng bên ngoài':item.type==='webrtc'?'WebRTC/WHEP sẽ mở khi phát trực tiếp':'Nguồn được kết xuất bằng VideoTexture trên mesh 3D';root.append(title,desc);if(['direct','hls'].includes(item.type)){const video=document.createElement('video');video.controls=true;video.playsInline=true;video.preload='metadata';video.crossOrigin='anonymous';video.src=item.url;root.append(video);}else if(item.type==='web'||['video','livestream'].includes(item.type)){const frame=document.createElement('iframe');frame.title=title.textContent;frame.allow='encrypted-media; picture-in-picture';frame.allowFullscreen=true;frame.src=item.type==='web'?item.url:`https://www.youtube-nocookie.com/embed/${item.videoId}?playsinline=1`;root.append(frame);}root.classList.remove('hidden');};
function showMediaStatus(message){
  $('mediaSubmitStatus').hidden=!message;
  $('mediaSubmitStatus').textContent=message;
}
function confirmFormerHostReplacement(queued){
  if(!canReplaceFormerHostMedia()||hostReplaceDialog.open||submittingMedia)return;
  const media=queued?null:buildMediaPayload();
  if(!queued&&!media){
    showMediaStatus(detectMediaSource($('mediaUrl').value).reason||playbackError('UNSUPPORTED_MEDIA'));
    return;
  }
  const current=roomState.video.media;
  hostReplacementRequest={room:currentRoom,mediaId:current.id,confirmed:true,
    ...(queued?{id:queued.id}:{media})};
  $('hostReplaceMessage').textContent=`“${current.title}” sẽ kết thúc để phát “${queued?.title||media?.title||'nội dung mới'}”.`;
  hostReplaceDialog.returnValue='';
  hostReplaceDialog.showModal();
}
hostReplaceDialog.addEventListener('close',()=>{
  const request=hostReplacementRequest;
  hostReplacementRequest=null;
  if(hostReplaceDialog.returnValue!=='replace'||!request||request.room!==currentRoom||joinPendingRoom)return;
  if(request.id)cinemaAction('hostReplace',request,()=>toast('Đã thay nội dung đang phát'));
  else submitMedia(false,request);
});
async function submitMedia(override=false,replacement=null){
  if(submittingMedia)return;
  if(override&&(!canAdminPlayback()||mediaIntent==='tower'))return;
  const payload=replacement?.media||buildMediaPayload(),draftKey=mediaDraftKey,room=currentRoom;
  if(!payload){
    showMediaStatus(detectMediaSource($('mediaUrl').value).reason||playbackError('UNSUPPORTED_MEDIA'));
    return;
  }
  submittingMedia=true;
  $('submitMedia').disabled=$('submitMediaNow').disabled=$('submitFormerHostReplacement').disabled=true;
  showMediaStatus('Đang gửi…');
  try{
    const result=mediaIntent==='tower'
      ?await new Promise(resolve=>socket.timeout(9000).emit('tower:load',payload,(error,response)=>resolve(error?null:response)))
      :replacement?await cinemaAction('hostReplace',replacement)
        :await cinemaAction(override?'replace':'add',{media:payload,keepInterrupted:$('keepInterruptedMedia').checked,replay:$('replayChoice').value});
    if(!result?.ok){
      if(currentRoom===room&&mediaDraftKey===draftKey)showMediaStatus(playbackError(result?.error));
      return;
    }
    mediaDrafts.delete(draftKey);
    if(currentRoom===room&&mediaDraftKey===draftKey){
      mediaDraftKey='';
      $('mediaForm').reset();
      if(activeFunctionalPanel==='mediaModal')hideFunctionalPanel('mediaModal');
      toast(override||replacement||mediaIntent==='tower'?'Đã gửi nội dung để phát':'Đã gửi nội dung');
    }
  }finally{
    submittingMedia=false;
    $('submitMedia').disabled=$('submitMediaNow').disabled=$('submitFormerHostReplacement').disabled=false;
  }
}
$('mediaForm').onsubmit=event=>{event.preventDefault();submitMedia();};
$('submitMediaNow').onclick=()=>submitMedia(true);
$('submitFormerHostReplacement').onclick=()=>confirmFormerHostReplacement();
const participationErrors={
  CINEMA_CONTEXT:'Tính năng này chỉ dùng trong khu vực chiếu phim.',
  SUGGESTION_DISABLED:'Chủ phòng đang tắt đề xuất cho loại nội dung này.',
  POLL_CLOSED:'Bình chọn đã đóng hoặc vừa thay đổi.',
  POLL_INPUT:'Kiểm tra câu hỏi, phương án và thời gian bình chọn.',
  POLL_BUSY:'Hãy hoàn tất bình chọn hiện tại trước.',
  POLL_FINAL:'Câu trả lời đã được khóa.'
};
let participationPending=false,queueCurrentKey='',ownerKey='',homepageKey='',previewMediaId=null;
async function participate(data){
  if(participationPending||cinemaPanelRestricted()||!socket.connected||!authenticated)return null;
  participationPending=true;
  const id=currentRoom;
  try{
    const response=await socket.timeout(4200).emitWithAck('cinema:participate',{...data,roomId:id});
    if(id===currentRoom&&!response?.ok&&response?.error!=='VOTE_UNCHANGED'){
      toast(participationErrors[response?.error]||playbackError(response?.error));
    }
    return response;
  }catch{
    if(id===currentRoom)toast('Chưa nhận được phản hồi từ máy chủ.');
    return null;
  }finally{participationPending=false;}
}
const queueCards=createCinemaQueue($('queueItems'),{
  vote:(id,vote)=>participate({action:'queueVote',id,vote,turn:roomState?.activity?.turn}),
  remove:id=>cinemaAction('remove',{id}),
  pin:(id,on)=>cinemaAction('pinNext',{id:on?id:null}),
  play:(id,keepInterrupted)=>cinemaAction('now',{id,keepInterrupted}),
  replace:confirmFormerHostReplacement
});
const drawRoomPoll=createCinemaPoll($('pollBody'),poll=>participate({action:'poll',poll}));
$('pollFunction').onclick=()=>{renderQueue();toggleFunctionalPanel('pollPanel');};
$('queueNextPreview').onclick=()=>{
  if(cinemaPanelRestricted())return;
  const id=roomState?.activity?.nextId;
  if(!id)return;
  const host=roomState?.hostId===playerId,policy=roomState?.hostPlayback;
  if(canAdminPlayback())cinemaAction('now',{id});
  else if(host&&policy?.enabled&&!policy.lockQueue)cinemaAction('hostNext',{id});
  else toggleFunctionalPanel('queueModal');
};

function drawOwner(room,activity,admin,host){
  if(!room)return;
  const key=JSON.stringify([room.id,room.hostId,room.players?.map(({id,name})=>[id,name]),admin,host,activity.suggestions,activity.suggestionLocks,room.hostPlayback]);
  if(ownerKey===key)return;
  ownerKey=key;
  const members=room.players||[],manager=admin||host;
  const name=members.find(p=>p.id===room.hostId)?.name||'Đang chờ';
  $('ownerName').textContent=host?`${name} (bạn)`:name;
  $('ownerMemberCount').textContent=members.length;
  $('ownerOnline').textContent=`${room.count} người trong phòng`;
  $('ownerMembers').replaceChildren(...members.map(player=>{
    const row=ui('li'),badge=ui('span',player.name.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase(),'owner-initials');
    const text=ui('div');text.append(ui('strong',player.id===playerId?`${player.name} (bạn)`:player.name));
    if(player.id===room.hostId)text.append(ui('small','Chủ phòng'));
    row.append(badge,text);
    if(manager&&player.id!==playerId&&player.id!==room.hostId)row.append(control('Nhường quyền',()=>{
      if(window.confirm(`Chuyển quyền chủ phòng cho ${player.name}?`))participate({action:'transferHost',id:player.id});
    }));
    return row;
  }));
  $('suggestionTitle').hidden=!manager;
  $('ownerSuggestions').replaceChildren();
  if(!manager)return;
  for(const [kind,label] of [['video','Cho phép đề xuất video và trang nhúng'],['live','Cho phép đề xuất livestream']]){
    const row=ui('div',null,'permission-row'),field=ui('label',label),toggle=ui('input');
    toggle.type='checkbox';toggle.checked=activity.suggestions?.[kind]!==false;
    const locked=activity.suggestionLocks?.[kind]===true;
    toggle.disabled=!admin&&locked;
    const update=(enabled,locked)=>participate({action:'suggestions',kind,enabled,locked});
    toggle.onchange=async()=>{
      const before=!toggle.checked,answer=await update(toggle.checked,locked);
      if(!answer?.ok)toggle.checked=before;
    };
    field.append(toggle);row.append(field);
    if(admin)row.append(control(locked?'Mở khóa quyền':'Khóa quyền',()=>update(toggle.checked,!locked),'queue-pin',true));
    $('ownerSuggestions').append(row);
  }
  if(admin){
    const locked=room.hostPlayback?.lockQueue===true;
    $('ownerSuggestions').append(control(locked?'Mở khóa chuyển hàng chờ':'Khóa chuyển hàng chờ',()=>cinemaAction('queueLock',{locked:!locked}),'queue-pin'));
  }
}

function renderQueue(){
  const items=roomState?.queue||[],admin=canAdminPlayback();
  const hostItems=canReplaceFormerHostMedia()?roomState.hostQueueIds||[]:[];
  const activity=roomState?.activity||{},host=!!playerId&&roomState?.hostId===playerId;
  const eligible=!!personalActivity.eligible&&!cinemaPanelRestricted();
  $('queueCount').textContent='HOMEGROUND PARTY ONLINE / '+items.length+' ĐỀ XUẤT';
  $('queueOnline').textContent=(roomState?.count||0)+' người đang cùng xem';
  $('queueEmpty').classList.toggle('hidden',!!items.length);
  const badge=$('queueBadge');badge.hidden=!items.length;badge.textContent=items.length||'';
  const next=items.find(item=>item.id===activity.nextId);
  if((next?.id??null)!==previewMediaId){
    $('queueNextPreview').querySelector('.media-thumb')?.remove();
    if(next)$('queueNextPreview').prepend(thumbnail(next));
    previewMediaId=next?.id??null;
  }
  $('queuePreviewTitle').textContent=next?.title||'Nội dung chưa đặt tên';
  $('queuePreviewVotes').textContent=next?queueVoteLabel(activity,next.id):'';
  $('ownerMedia').textContent=videoState.media?
    `${videoState.media.title||'Nội dung chưa đặt tên'} · ${mediaLabel(videoState.media)}`:'Chưa có nội dung đang phát';
  const key=JSON.stringify([currentRoom,videoState.media,videoState.playing,videoState.streamStatus,admin]);
  if(key!==queueCurrentKey){
    queueCurrentKey=key;
    drawPlaybackCurrent($('queueCurrent'),videoState,admin,cinemaAction);
  }
  queueCards({items,activity,personal:{...personalActivity,eligible},admin,host,
    locked:roomState?.hostPlayback?.lockQueue,pinned:roomState?.nextMediaId,hostItems});
  drawRoomPoll({poll:activity.poll,manage:eligible&&(admin||host),eligible,now:()=>activityClock+performance.now(),
    answer:personalActivity.pollId===activity.poll?.id?personalActivity.answer??null:null});
  $('pollOnline').textContent=`${activity.eligibleCount??0} người có thể bình chọn`;
  drawOwner(roomState,activity,admin,host);
  refreshPlaybackControls();
}

function renderHomepage(){
  const list=listedCinemas(),key=JSON.stringify([list,currentRoom,authenticated,$('nameInput').value]);
  if(key===homepageKey)return;
  homepageKey=key;
  $('homepageUser').textContent=authenticated?$('nameInput').value:'Khách';
  $('homepageCount').textContent=`${list.length} rạp chiếu`;
  const root=$('homepageCinemas'),focused=document.activeElement?.dataset.destination;
  root.replaceChildren(...list.map(room=>{
    const button=ui('button',null,'homepage-cinema');button.type='button';button.dataset.destination=room.id;
    const art=ui('span',null,'homepage-art');
    if(room.media&&room.playing){
      art.append(thumbnail(room.media),ui('span',room.media.title||'Đang chiếu','homepage-playing'));
    }else{
      const roomArt=ui('span',null,'room-art'+(room.id==='outdoor'?' outdoor':room.id===T1_CINEMA_ID?' t1':''));
      roomArt.append(ui('span',null,'row-seats'));art.append(roomArt);
    }
    const information=ui('span',null,'homepage-room-info');
    const name=ui('strong',null,'homepage-room-name');
    name.append(icon('cinema-room'),ui('span',room.name));
    information.append(name,ui('small',`${room.count} / ${room.capacity} người · ${
      room.id===currentRoom?'Bạn đang ở đây':room.open===false?'Đang ẩn':room.available?'Còn chỗ':'Đã đầy'}`));
    const arrow=icon('media-arrow');
    button.append(art,information,arrow);
    button.disabled=room.id!==currentRoom&&!canSelectCinema(room);
    button.onclick=()=>homeDestination(room.id);
    return button;
  }));
  if(focused)Array.from(root.children).find(button=>button.dataset.destination===focused)?.focus({preventScroll:true});
}
function homeDestination(id){
  if(homepageActive)join(id);
}
function showHomepageView(){
  document.body.classList.toggle('homepage-view',homepageActive);
  $('homepagePanel').classList.toggle('hidden',!homepageActive);
  $('app').inert=homepageActive;
}
$('homepageFunction').onclick=async()=>{
  if(homepageActive||homepageLeaving)return;
  homepageLeaving=true;
  sessionStorage.removeItem(PENDING_CINEMA);
  closeModals();
  applyVideo({media:null,videoId:'',playing:false,updatedAt:Date.now()});
  world.setSuspended(true);
  if(socket.connected){
    try{await socket.timeout(900).emitWithAck('player:leave',{});}catch{}
  }
  socket.disconnect();
  location.replace('/trang-chu');
};
$('homepageRefresh').onclick=async()=>{
  try{
    const response=await fetch('/api/rooms',{cache:'no-store'});
    if(!response.ok)throw Error('ROOMS_UNAVAILABLE');
    rooms=await response.json();renderHomepage();
  }
  catch{toast('Chưa cập nhật được danh sách rạp.');}
};
document.querySelectorAll('[data-home-room]').forEach(button=>button.onclick=()=>homeDestination(button.dataset.homeRoom));
document.querySelectorAll('[data-home-panel]').forEach(button=>button.onclick=()=>{
  if(!authenticated&&button.dataset.homePanel==='shop')return showLogin('','Vui lòng đăng nhập Google để sử dụng chức năng này.');
  document.querySelector(`[data-panel="${button.dataset.homePanel}"]`)?.click();
});
function clearMissionSession(){
  missionSession++;missionUpdatedAt=0;missionUi.render(null);missionUi.setTab('daily');
}
function applyMissionState(state){
  if(!state||state.serverTime<missionUpdatedAt)return;
  missionUpdatedAt=state.serverTime;missionUi.render(state);
}
async function refreshMissions(){
  const session=missionSession;
  try{
    const response=await fetch('/api/missions',{cache:'no-store'});
    if(!response.ok)throw Error('MISSION_LOAD_FAILED');
    const state=await response.json();
    if(authenticated&&session===missionSession)applyMissionState(state);
  }catch{if(session===missionSession)missionUi.error('Chưa tải được nhiệm vụ. Vui lòng thử lại.');}
}
async function claimMilestone(id){
  const session=missionSession;
  try{
    const response=await fetch('/api/missions/claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id})});
    const result=await response.json();
    if(session!==missionSession||!authenticated)return;
    if(!response.ok){
      await refreshMissions();
      const message={MILESTONE_LOCKED:'Mốc này chưa mở khóa.',MILESTONE_CLAIMED:'Bạn đã nhận phần thưởng này.'};
      return missionUi.error(message[result.error]||'Chưa nhận được phần thưởng. Vui lòng thử lại.');
    }
    applyMissionState(result.state);toast('Đã nhận phần thưởng.');
  }catch{if(session===missionSession)missionUi.error('Chưa nhận được phần thưởng. Vui lòng thử lại.');}
}
function openMissions(){
  if(!authenticated)return showLogin('','Vui lòng đăng nhập Google để sử dụng chức năng này.');
  openModal('missionModal');$('missionModal').querySelector('[data-close]').focus();refreshMissions();
}
for(const id of ['plazaMissions','cinemaMissions','homepageMissions'])$(id).onclick=openMissions;
function refreshT1Actions(){
  const menu=$('actionMenu'),gear=world?.local?.userData;
  const oxygen=Boolean(world?.oxygen?.owned(playerId));
  const conflict=!!(gear?.eventFlag||gear?.wheelchairId||oxygen);
  let visible=false;
  for(const button of menu.querySelectorAll('[data-t1-action]')){
    const allowed=canAdminPlayback()&&(currentRoom==='plaza'||CINEMA_ROOM_IDS.includes(currentRoom))||
      currentRoom===T1_CINEMA_ID&&t1ActionEnabled(t1Settings,button.dataset.action);
    button.classList.toggle('hidden',!allowed);
    button.disabled=conflict;
    button.title=oxygen?'Hãy trả bình oxy trước.':conflict?'Hãy tháo cờ cầm tay hoặc rời xe lăn trước.':'';
    visible||=allowed;
  }
  menu.classList.toggle('has-t1-actions',visible);
  refreshPostureControls();
}
function refreshPostureControls(){
  const cinema=CINEMA_ROOM_IDS.includes(currentRoom),menu=$('actionMenu'),u=world?.local?.userData;
  const target=postureTarget(u?.posture),oxygen=ownedOxygen();
  const active={prone:target==='prone',floor:target==='floor'||oxygen?.nextFloorPlacement||oxygen?.placement?.floorMode||
    oxygen?.floorMode&&oxygen.phase==='sittingTransition',chest:!!u?.chest?.active};
  menu.classList.toggle('has-posture-actions',cinema);
  for(const button of menu.querySelectorAll('[data-posture-action]')){
    button.classList.toggle('hidden',!cinema);
    button.setAttribute('aria-pressed',String(cinema&&!!active[button.dataset.action]));
  }
  $('postureHelp').classList.toggle('hidden',!cinema);
  $('oxygenPostureHelp').classList.toggle('hidden',currentRoom!==T1_CINEMA_ID);
}
function postureExitState(){
  const u=world?.local?.userData;
  if(!u||!CINEMA_ROOM_IDS.includes(currentRoom))return null;
  const now=world.postureTime(),oxygen=ownedOxygen(),target=postureTarget(u.posture);
  const body=target!=='standing'||postureBusy(u.posture,now)||oxygen?.proneMode||oxygen?.floorMode||
    oxygen?.nextFloorPlacement||oxygen?.placement?.floorMode;
  const chest=u.chest?.active||now-(u.chest?.stoppedAt??0)<CHEST_FADE;
  if(!body&&!chest)return null;
  const stand=body||world.localSeat||u.chest?.wasSeated;
  return {stand,disabled:postureBusy(u.posture,now)||Boolean(chest&&!u.chest?.active&&!body)||
    Boolean(oxygen?.proneMode&&['proneCollect','proneRecovery'].includes(oxygen.phase))};
}
for(const id of ['actionsBtn','emoteToggle','cinemaActionBtn','gatheringActionBtn']){
  $(id).onclick=()=>{refreshT1Actions();toggleFunctionalPanel('actionMenu');};
}
function requestAction(action){
  world.cancelTapNavigation();
  if(action==='exit'||action==='stand'&&postureExitState()||POSTURE_ACTIONS.includes(action)){
    if(!CINEMA_ROOM_IDS.includes(currentRoom)||joinPendingRoom)return;
    const command=action==='stand'?'exit':action;
    if(command==='exit'&&postureExitState()?.disabled)return;
    socket.emit('player:posture',{action:command},res=>{if(!res?.ok)toast(actionError(res));});
    return;
  }
  if(ownedOxygen()&&action!=='sit'){
    if(action==='stand')sendOxygen('stand');
    else toast(oxygenErrors.OXYGEN_HANDS);
    return;
  }
  if(action==='sit'){
    if(currentRoom==='plaza')requestBenchSit();
    else if(!interactWithNearbySeat())toast('Hãy đến gần một ghế trống để ngồi.');
    return;
  }
  socket.emit('interaction:action',{action},res=>{if(!res?.ok)toast(actionError(res));});
}
document.querySelectorAll('[data-action]').forEach(button=>button.onclick=()=>{
  hideFunctionalPanel('actionMenu');
  world.focusControls();
  requestAction(button.dataset.action);
});
$('postureExit').onclick=()=>{
  if(world.local?.userData.meditation)controlSeatedMeditation('Q');
  else requestAction('exit');
  world.focusControls();
};
function requestBenchSit(){const spot=world.nearestBench();if(!spot)return toast('Hãy đến gần một ghế đá');socket.emit('interaction:action',{action:'sit',spot},res=>{if(!res?.ok)toast(res.error==='OCCUPIED'?'Ghế này đang có người':'Hãy đến gần ghế đá hơn');else world.setLocalBench(spot);});}
function nearbySeat(){
  if(world.blocksStandingMovement())return null;
  const oxy=ownedOxygen();
  if(!oxygenCanSit(oxy)&&!(oxy.phase==='standingBreathing'&&!oxy.pending))return null;
  if(joinPendingRoom||!world.local||world.localSeat||world.localBench||world.seatPath||world.seatAction||world.local.userData.wheelchairId)return null;
  return currentRoom==='plaza'?world.nearestBench():world.nearestSeat();
}
function interactWithNearbySeat(){
  const seat=nearbySeat();
  if(!seat)return false;
  if(currentRoom==='plaza')requestBenchSit();
  else selectCinemaSeat(seat);
  $('sitPrompt').classList.add('hidden');
  return true;
}
function contextualAction(){
  if(joinPendingRoom||!world.local)return null;
  const u=world.local.userData,patient=world.icu?.patient(playerId);
  if(u.meditation){
    const phase=meditationPhase(u.meditation,world.postureTime());
    if(u.meditation.kind==='prostration'){
      const action=phase==='idle'?'prostrationResume':['prepare','prostrate'].includes(phase)?'prostrationStop':null;
      return action?{action,id:u.meditation.id}:null;
    }
    const action=phase==='idle'?(u.meditation.kind==='fish'?'woodenFishStart':'meditationStart'):
      ['strike','pickup'].includes(phase)?'woodenFishStop':
      ['active','prepare'].includes(phase)?'meditationStop':null;
    return action?{action,id:u.meditation.id}:null;
  }
  if(world.doorActor(world.local))return null;
  if(patient)return ['entering','releaseQueue','releaseCare','leaving'].includes(patient.phase)?null:{action:'icuLeave',id:patient.id};
  if(inLocalIcu()&&!u.wheelchairId&&!u.seated&&!u.chest?.active&&!world.blocksStandingMovement()&&!ownedOxygen()){
    const supply=world.icu.nearbySupply(world.local);
    if(supply)return {...supply,action:supply.open?'icuSupplyClose':'icuSupplyOpen'};
    const curtain=world.icu.nearbyCurtain(world.local);
    if(curtain)return {action:world.icu.state?.curtains?.[curtain]?.closed?'icuCurtainOpen':'icuCurtainClose',id:curtain};
    const bed=world.icu.nearby(world.local);
    if(bed)return {action:'icuReserve',id:bed};
  }
  if(u.wheelchairId)return {action:'exit',id:u.wheelchairId};
  const oxygen=world.oxygen?.nearest(world.local,world.postureTime());
  if(oxygen&&!world.seatPath&&!world.seatAction)return {action:'oxygen',id:oxygen};
  if(currentRoom===T1_CINEMA_ID&&!u.seated&&!world.seatAction&&!world.seatPath&&!ownedOxygen()&&
    postureTarget(u.posture)!=='floor'&&!postureBusy(u.posture,world.postureTime())){
    const door=world.nearbyT1Door();
    if(door&&(postureTarget(u.posture)!=='standing'||u.chest?.active))return null;
    if(door?.phase==='closed'||door?.phase==='ajar')return {action:'doorOpen',id:door.id};
    if(door?.phase==='open'&&!postureExitState())return {action:'doorClose',id:door.id};
  }
  if(world.blocksStandingMovement())return null;
  if(currentRoom===T1_CINEMA_ID&&u.meditationFootwear?.bare&&
    canRetrieveMeditationShoes(world.localMeditationShoes,world.local.position))return {action:'meditationShoes'};
  const chair=meditationAudioActive?null:world.nearestEventChair();
  if(chair)return {action:'sit',id:chair};
  if(currentRoom===T1_CINEMA_ID&&!ownedOxygen()&&!u.chest?.active){
    const cushion=nearestMeditationCushion(world.local.position,roomState?.meditation);
    if(cushion)return {action:'meditationSit',id:cushion.id};
  }
  if(nearbySeat())return {action:'seat'};
  if(currentRoom==='plaza'&&world.nearTicket())return null;
  if(u.eventFlag&&!u.seated&&!world.seatPath&&!world.seatAction&&!u.action)return {action:'wave'};
  return null;
}
const contextualLabels={seat:['Ngồi trên ghế','icon-context-seat'],sit:['Ngồi xe lăn','icon-event-wheelchair'],
  exit:['Rời xe lăn','icon-event-wheelchair'],wave:['Vẫy cờ','icon-event-flag'],oxygen:['Sử dụng bình oxy','icon-oxygen-cylinder'],
  doorOpen:['Mở cửa','icon-t1-door-open','E'],doorClose:['Đóng cửa','icon-t1-door-close','Q'],
  icuCurtainOpen:['Mở rèm','icon-t1-door-open','E'],icuCurtainClose:['Kéo rèm','icon-t1-door-close','E'],
  icuSupplyOpen:['Mở ngăn thiết bị','icon-t1-door-open','E'],icuSupplyClose:['Đóng ngăn thiết bị','icon-t1-door-close','E'],
  icuReserve:['Nằm trên giường','icon-icu-bed','E'],icuLeave:['Rời giường','icon-icu-bed','Q'],
  meditationSit:['Ngồi xuống','action-floor','E'],meditationStart:['Ngồi thiền','action-floor','E'],
  meditationStop:['Ngừng thiền','action-stand','Q'],woodenFishStart:['Gõ mõ','action-floor','E'],
  prostrationResume:['Lạy Phật','action-floor','E'],prostrationStop:['Ngừng lạy Phật','action-stand','Q'],
  woodenFishStop:['Dừng gõ mõ','action-stand','Q'],
  meditationShoes:['Mang lại giày dép','action-stand','E']};
let icuPending=false;
function inLocalIcu(){
  const position=world?.local?.position;
  return currentRoom===T1_CINEMA_ID&&!!world?.icu&&position&&inIcu(position.x,position.z);
}
function refreshIcuUi(){
  const inside=Boolean(inLocalIcu());
  $('functionRail').classList.toggle('icu-active',inside);
  $('icuFunction').classList.toggle('hidden',!inside);
  if(refreshIcuUi.inside!==inside){
    refreshIcuUi.inside=inside;
    $('cinemaPanel').classList.toggle('icu-active',inside);
    if(!inside)world?.restoreIcuFocus();
    else if(meditationDisabledPanels.includes(activeFunctionalPanel))hideFunctionalPanel(activeFunctionalPanel);
    updateRoomToolbars();
  }
  const focus=cameraBar.querySelector('[data-camera="screen"]');
  focus.disabled=meditationAudioActive||inside&&!world.icu.focus?.tv&&!world.icu.findFocusTv();
  const label=inside?'Tập trung nhìn vào màn hình':'Lấy nét màn chiếu';
  if(focus.title!==label){focus.title=label;focus.setAttribute('aria-label',label);}
  if(!inside){
    if(activeFunctionalPanel==='icuPanel')hideFunctionalPanel('icuPanel');
    if(activeFunctionalPanel==='icuBoardPanel')hideFunctionalPanel('icuBoardPanel');
    return;
  }
  const patient=world.icu.patient(playerId),name=ICU_CONDITIONS[patient?.condition];
  const state=!patient?'Đến cạnh giường trống và bấm E.':
    patient.phase==='releaseQueue'?'Đang chờ điều dưỡng…':patient.phase==='releaseCare'?'Điều dưỡng đang tháo thiết bị…':patient.phase==='entering'?'Đang lên giường…':patient.phase==='leaving'?'Đang rời giường…':!patient.ready?'Đang chuẩn bị thiết bị…':
    patient.condition==='recovering'?'Đang hồi phục…':`Giường ${patient.id} · ${name}`;
  if($('icuCurrent').textContent!==state)$('icuCurrent').textContent=state;
  for(const btn of $('icuPanel').querySelectorAll('[data-icu-condition]')){
    const condition=btn.dataset.icuCondition;
    btn.disabled=icuPending||!patient?.ready||['releaseQueue','releaseCare','leaving','recovering','examination'].includes(patient.phase)||
      (condition==='normal'?patient.condition==='normal':patient.condition!=='normal');
    btn.setAttribute('aria-pressed',String(patient?.condition===condition));
  }
}
function requestIcu(action,data={}){
  if(icuPending||!inLocalIcu())return;
  world.icu.unlockAudio();
  icuPending=true;
  refreshIcuUi();
  socket.timeout(3500).emit('icu:action',{action,...data},(error,result)=>{
    icuPending=false;
    refreshIcuUi();
    if(!inLocalIcu()||!error&&result?.ok)return;
    const messages={ICU_DISTANCE:'Hãy đến cạnh giường và dừng các tương tác đang thực hiện.',
      ICU_ROUTE:'Không có lối đến giường. Hãy mở rèm hoặc đến từ một vị trí khác.',
      ICU_OCCUPIED:'Giường này đang được sử dụng.',ICU_NOT_READY:'Điều dưỡng đang chuẩn bị thiết bị.',
      ICU_EQUIPMENT_BUSY:'Thiết bị đang được đội ICU sử dụng.',
      ICU_EQUIPMENT_BLOCKED:'Có người đứng trong khoảng mở ngăn thiết bị.'};
    toast(messages[result?.error]||'Chưa thể thực hiện thao tác ICU.');
  });
  if(action!=='condition')world.focusControls();
}
$('icuFunction').onclick=()=>{
  if(!inLocalIcu())return;
  world.icu.unlockAudio();
  refreshIcuUi();
  toggleFunctionalPanel('icuPanel');
};
$('icuPanel').onclick=event=>{
  const btn=event.target.closest('[data-icu-condition]');
  if(btn&&!btn.disabled)requestIcu('condition',{condition:btn.dataset.icuCondition});
};
$('closeIcuBoard').onclick=()=>hideFunctionalPanel('icuBoardPanel');
world.onIcuSupply=({id,index})=>requestIcu('supply',{id,index});
world.onIcuBoard=id=>{
  if(!inLocalIcu())return;
  socket.timeout(2500).emit('icu:action',{action:'board',bed:id},(error,result)=>{
    if(error||!result?.ok||!inLocalIcu()){toast('Đến gần bảng ở chân giường để xem.');return;}
    $('icuBoardTitle').textContent='Giường '+id.padStart(2,'0');
    $('icuBoardName').textContent=result.board?.name??'Giường trống';
    $('icuBoardGender').textContent=result.board?.gender??'—';
    $('icuBoardCondition').textContent=result.board?'Tiền sử bệnh tim, dễ tái phát khi xem T1 đánh.':'—';
    setFunctionalPanel('icuBoardPanel');
    $('closeIcuBoard').focus();
  });
};
let doorInteractionPending=false;
let meditationPending=false;
let prostrationTargetCache;
socket.on('t1:prostration-blocked',()=>toast('Không có bồ đoàn trống.'));
function canStartProstration(){
  const p=world.local?.position,u=world.local?.userData;
  return meditationAudioActive&&p&&p.x<=MEDITATION_STEP_X&&!world.blocksStandingMovement()&&
    meditationFootwearReady(u.meditationFootwear,u.avatarAppearance)&&!u.seated&&!u.wheelchairId&&
    !u.chest?.active&&!u.eventFlag&&!u.action&&!world.seatAction&&!ownedOxygen();
}
function hasProstrationTarget(){
  if(!canStartProstration())return false;
  const p=world.local.position,occupancy=world.meditationOccupancy;
  const cell=`${Math.round(p.x*2)},${Math.round(p.z*2)}`;
  if(prostrationTargetCache?.cell===cell&&prostrationTargetCache.occupancy===occupancy)return prostrationTargetCache.available;
  const target=findProstrationCushion(p,occupancy,(x,z)=>meditationBlocked(x,z,.31)||
    meditationOccupantBlocked(x,z,.31,occupancy,playerId,p));
  prostrationTargetCache={cell,occupancy,available:!!target};
  return !!target;
}
function requestProstration(){
  world.cancelTapNavigation();
  if(!canStartProstration()||meditationPending)return;
  unlockMeditationAudio();
  meditationPending=true;
  socket.timeout(3500).emit('t1:meditation-sit',{kind:'prostration'},(error,result)=>{
    meditationPending=false;
    if(!error&&result?.ok)return;
    toast(result?.error==='MEDITATION_NO_CUSHION'?'Không có bồ đoàn trống.':'Chưa thể quỳ lạy ở vị trí này.');
  });
  world.focusControls();
}
$('prostrationPrompt').onclick=requestProstration;
function controlSeatedMeditation(key){
  const session=world.local?.userData.meditation;
  if(!session||meditationPending)return;
  const phase=meditationPhase(session,world.postureTime());
  const command=key==='E'&&phase==='idle'?'start':key==='Q'&&['prepare','active','pickup','strike','prostrate'].includes(phase)?'stop':
    key==='Q'&&['idle','approach','enter'].includes(phase)?'stand':null;
  if(!command)return;
  if(session.kind==='fish')world.woodenFishAudio?.unlock();
  meditationPending=true;
  socket.timeout(3000).emit('t1:meditation-control',{command,revision:session.revision,sessionStart:session.start},()=>{meditationPending=false;});
}
function refreshContextPrompt(context=contextualAction()){
  const prompt=$('sitPrompt'),label=contextualLabels[context?.action];
  prompt.classList.toggle('hidden',!label);
  if(!label||prompt.dataset.action===context.action&&prompt.dataset.contextId===(context.id??''))return;
  const [text,icon,key='E']=label;
  prompt.dataset.action=context.action;
  prompt.dataset.contextId=context.id??'';
  prompt.setAttribute('aria-keyshortcuts',key);
  prompt.querySelector('kbd').textContent=key;
  $('contextPromptLabel').textContent=text;
  $('contextPromptIcon').setAttribute('href','#'+icon);
}
function handleContextInteraction(key){
  world.cancelTapNavigation();
  const context=contextualAction();
  if(world.local?.userData.meditation){
    controlSeatedMeditation(key??contextualLabels[context?.action]?.[2]);return true;
  }
  if(!context)return false;
  if(context.action==='meditationShoes'){
    if(key==='Q')return false;
    socket.timeout(2500).emit('t1:footwear-retrieve',{},(error,result)=>{
      if(error||!result?.ok)toast('Hãy đứng gần giày dép ở khu vực lối vào.');
    });
    world.focusControls();return true;
  }
  if(context.action==='meditationSit'){
    if(key==='Q')return false;
    if(meditationPending)return true;
    world.woodenFishAudio?.unlock();meditationPending=true;
    socket.timeout(3500).emit('t1:meditation-sit',{id:context.id},(error,result)=>{
      meditationPending=false;
      if(currentRoom!==T1_CINEMA_ID||!error&&result?.ok)return;
      toast(result?.error==='MEDITATION_OCCUPIED'?'Bồ đoàn đã có người.':'Chưa thể ngồi thiền ở vị trí này.');
    });
    world.focusControls();return true;
  }
  if(context.action==='icuSupplyOpen'||context.action==='icuSupplyClose'){
    if(!key||key==='E')requestIcu('supply',{id:context.id,index:context.index});
    return true;
  }
  if(context.action==='icuCurtainOpen'||context.action==='icuCurtainClose'){
    if(!key||key==='E')requestIcu('curtain',{bed:context.id});
    return true;
  }
  if(context.action==='icuReserve'||context.action==='icuLeave'){
    const reserve=context.action==='icuReserve';
    if(!key||key===(reserve?'E':'Q'))requestIcu(reserve?'reserve':'leave',{bed:context.id});
    return true;
  }
  if(context.action==='doorOpen'||context.action==='doorClose'){
    const prompt=$('sitPrompt'),open=context.action==='doorOpen';
    if(key&&key!==(open?'E':'Q'))return key==='E';
    if(doorInteractionPending||prompt.classList.contains('hidden')||
      prompt.dataset.action!==context.action||prompt.dataset.contextId!==context.id)return true;
    doorInteractionPending=true;
    socket.timeout(3500).emit('t1:door',{id:context.id,action:open?'open':'close'},(error,result)=>{
      doorInteractionPending=false;
      if(currentRoom!==T1_CINEMA_ID||!error&&result?.ok)return;
      if(result?.error==='DOOR_OBSTRUCTED')toast('Có người hoặc vật trong khoảng mở cửa.');
      else if(result?.error==='DOOR_DISTANCE')toast('Hãy đến gần cửa hơn.');
      else if(result?.error!=='DOOR_STATE')toast('Chưa thể thao tác với cửa.');
    });
    world.focusControls();
    return true;
  }
  if(key==='Q')return false;
  if(context.action==='seat')return interactWithNearbySeat();
  if(context.action==='oxygen'){useOxygen(context.id);return true;}
  sendEquipment(context);
  return true;
}
$('sitPrompt').onclick=()=>handleContextInteraction();
const oxygenErrors={OXYGEN_BUSY:'Bình oxy đang được sử dụng hoặc nhân vật đang chuyển động tác.',
  OXYGEN_HANDS:'Hãy trả bình oxy trước khi thực hiện động tác hoặc dùng thiết bị này.',
  OXYGEN_NO_SPACE:'Ghế này không có đủ chỗ đặt bình oxy. Hãy chọn ghế ở cạnh lối đi.',
  OXYGEN_PRONE_SPACE:'Hãy lết đến gần bình và chừa chỗ bên cạnh vai để đặt bình.',
  TOO_FAR:'Hãy đến gần vị trí cất bình oxy.'};
const ownedOxygen=()=>world?.oxygen?.owned(playerId);
let oxygenPending=false;
let oxygenSeatRequest=null;
function sendOxygen(action,id){
  if(oxygenPending||currentRoom!==T1_CINEMA_ID||joinPendingRoom)return;
  oxygenPending=true;
  socket.timeout(3500).emit('oxygen:action',{action,id},(error,result)=>{
    oxygenPending=false;
    if(currentRoom===T1_CINEMA_ID&&(error||!result?.ok))toast(oxygenErrors[result?.error]||'Không thể thao tác với bình oxy.');
  });
}
function syncOxygenPosition(action,id,attempt=0){
  if(currentRoom!==T1_CINEMA_ID||joinPendingRoom||!world.local)return;
  socket.timeout(2200).emit('player:move',world.getLocalPosition(),(error,result)=>{
    if(!error&&result?.ok)sendOxygen(action,id);
    else if(attempt<2&&result?.error==='RATE_LIMIT')setTimeout(()=>syncOxygenPosition(action,id,attempt+1),180);
    else toast('Chưa đồng bộ được vị trí để thao tác với bình oxy.');
  });
}
function useOxygen(id){
  const state=world.oxygen?.states.get(id);
  if(!state||world.oxygen.nearest(world.local,world.postureTime())!==id)return;
  if(postureTarget(world.local.userData.posture)==='prone'){
    world.local.userData.crawlThrottle=0;
    syncOxygenPosition('pickup',id);
    world.focusControls();
    return;
  }
  if(oxygenNear(world.local.position,state.storage)&&Math.hypot(world.local.position.x-state.storage.approach.x,world.local.position.z-state.storage.approach.z)<.095){
    syncOxygenPosition('pickup',id);return;
  }
  if(!world.walkToPosition(state.storage.approach,()=>syncOxygenPosition('pickup',id),{arrivalRadius:.06}))toast('Hãy đến gần bình oxy hơn.');
  world.focusControls();
}
function walkBackWithOxygen(state,retry=0){
  if(!state||state.phase!=='returning'||!world.local||world.localSeat)return;
  if(oxygenNear(world.local.position,state.storage)&&Math.hypot(world.local.position.x-state.storage.approach.x,world.local.position.z-state.storage.approach.z)<.095){
    syncOxygenPosition('store',state.id);return;
  }
  if(!world.walkToPosition(state.storage.approach,()=>syncOxygenPosition('store',state.id),{returningOxygen:true,retry,arrivalRadius:.06})){
    if(retry===0){
      setTimeout(()=>{
        const current=ownedOxygen();
        if(current?.id===state.id&&current.phase==='returning'&&!world.seatPath)walkBackWithOxygen(current,1);
      },650);
      return;
    }
    toast('Lối về đang bị chặn. Hãy tự mang bình về vị trí ban đầu rồi chọn Trả bình oxy.');
  }
}
function syncOxygen(state){
  if(state?.roomId!==currentRoom||!world.oxygen)return;
  const before=ownedOxygen()?.phase;
  world.oxygen.sync(state);
  refreshT1Actions();
  const item=ownedOxygen();
  if(item?.phase==='proneCollect'&&before!=='proneCollect'&&item.proneActor){
    world.placeLocalAtSeat(item.proneActor);
    world.local.userData.crawlThrottle=0;
  }
  if(before==='standingTransition'&&item?.phase==='carrying'&&item.floorError)toast(actionError({error:item.floorError}));
  if(item?.phase==='returning'&&before!=='returning')walkBackWithOxygen(item);
  if(!item||oxygenSeatRequest?.owner!==playerId)oxygenSeatRequest=null;
  else if(oxygenSeatRequest?.id===item.id&&item.phase==='carrying'&&before==='lowering'){
    const {seat}=oxygenSeatRequest;oxygenSeatRequest=null;
    queueMicrotask(()=>{if(currentRoom===T1_CINEMA_ID)selectCinemaSeat(seat);});
  }
}
socket.on('oxygen:state',syncOxygen);
world.onOxygen=useOxygen;
$('oxygenBreathing').onclick=()=>{
  const state=ownedOxygen();
  if(state)sendOxygen(oxygenBreathing(state)?'pause':'breathe');
  world.focusControls();
};
$('oxygenReturn').onclick=()=>{
  const state=ownedOxygen();
  if(state?.phase==='returning')walkBackWithOxygen(state);
  else if(state)sendOxygen('return');
  world.focusControls();
};
let oxygenWalkCheck=null;
function refreshOxygenControls(){
  const state=ownedOxygen(),breathing=oxygenBreathing(state);
  $('oxygenControls').classList.toggle('hidden',!state);
  $('oxygenBreathing').querySelector('span').textContent=breathing?'Tạm dừng':'Hít oxy';
  $('oxygenBreathingIcon').setAttribute('href',breathing?'#icon-oxygen-pause':'#icon-oxygen-cylinder');
  const stable=breathing||['carrying','seatedResting','proneResting'].includes(state?.phase);
  $('oxygenBreathing').disabled=!stable||oxygenPending||!!state?.pending;
  $('oxygenReturn').disabled=(!stable&&!['returning','proneRecovery'].includes(state?.phase))||oxygenPending||!!state?.pending;
  if(!world.seatPath?.returningOxygen){oxygenWalkCheck=null;return;}
  const {x,z}=world.local.position,time=performance.now();
  if(!oxygenWalkCheck||Math.hypot(x-oxygenWalkCheck.x,z-oxygenWalkCheck.z)>.07)oxygenWalkCheck={x,z,time};
  else if(time-oxygenWalkCheck.time>1400){
    const retry=world.seatPath.retry;
    world.seatPath=null;oxygenWalkCheck=null;
    if(!retry)walkBackWithOxygen(state,1);
    else toast('Lối về đang bị chặn. Hãy tự mang bình về vị trí ban đầu.');
  }
}
$('returnEventChair').onclick=()=>{
  const chair=ownedChair(null,contextualAction()?.id)??ownedChair();
  if(chair)sendEquipment({action:'return',id:chair.id});
};
function readTouchState(context=contextualAction()){
  const local=world.local?.userData;
  const postureExit=postureExitState(),contextLabel=contextualLabels[context?.action];
  if(local?.meditation){
    const idle=meditationPhase(local.meditation,world.postureTime())==='idle';
    const interact=contextLabel?.[2]==='E'?{label:contextLabel[0],plain:true}:null;
    const exit=idle?{label:'Đứng dậy',plain:true}:contextLabel?.[2]==='Q'?{label:contextLabel[0],plain:true}:null;
    return {interact,exit,hideInactive:true};
  }
  let interact=null,exit=null;
  if(contextLabel&&contextLabel[2]!=='Q'&&context.action!=='exit')interact={label:contextLabel[0],plain:context.action==='meditationSit'};
  else if(currentRoom==='plaza'&&world.nearTicket())interact={label:'Quầy vé'};
  if(postureExit)exit={label:postureExit.stand?'Đứng dậy':'Dừng ôm ngực',disabled:postureExit.disabled};
  else if(context?.action==='exit')exit={label:'Rời xe lăn'};
  else if(world.localSeat||world.localBench||world.seatAction)exit={label:'Đứng dậy'};
  else if(contextLabel?.[2]==='Q')exit={label:contextLabel[0]};
  return {interact,exit,hideInactive:true,prostration:hasProstrationTarget()};
}
const touchControls=mountMobileControls($('touchControls'),world,{
  isAvailable:()=>Boolean(!homepageActive&&!homepageLeaving&&!signingOut&&world.local&&socket.connected&&!joinPendingRoom&&!platformRestricted&&!pendingPolicy),
  isBlocked:()=>Boolean(policyGate.open||hostReplaceDialog.open||
    (activeFunctionalPanel&&$(activeFunctionalPanel)?.getClientRects().length)||
    [...document.querySelectorAll('.modal:not(.hidden)')].some(panel=>panel.getClientRects().length)),
  readState:readTouchState,
  run(command){
    if(inLocalIcu())world.icu.unlockAudio();
    if(command==='interact'||command==='exit')performGameInteraction(command==='interact'?'E':'Q');
    else if(command==='prostration')performGameInteraction('R');
    else if(command==='zoomIn'||command==='zoomOut')world.zoom(command==='zoomIn'?1:-1,{touch:true});
    touchControls.refresh();
  }
});
$('plazaTouchCamera').onclick=event=>{
  event.currentTarget.setAttribute('aria-pressed',String(world.toggleCameraMode()));
  refreshCameraButtons();touchControls.refresh();
};
socket.on('disconnect',()=>{world.cancelTapNavigation();touchControls.cancel();touchControls.refresh();});
world.onTouchCameraChanged=refreshCameraButtons;
const meditationTimer=$('meditationTimer'),meditationArc=$('meditationArc');
world.onMeditationAudioFrame=updateMeditationAudio;
world.onWoodenFishVolume=()=>meditationAudioActive&&!volumeMuted?volumeLevel/100:0;
world.onMeditationFrame=frame=>{
  const active=frame?.phase==='active';
  if(meditationTimer.hidden===active)meditationTimer.hidden=!active;
  if(active)meditationArc.setAttribute('stroke-dashoffset',String(1-frame.remaining));
};
setInterval(()=>{
  $('ticketCard').classList.toggle('nearby',currentRoom==='plaza'&&world.nearTicket());
  refreshOxygenControls();
  refreshIcuUi();
  const postureExit=postureExitState(),postureButton=$('postureExit');
  const seated=world.local?.userData.meditation;
  const meditationIdle=seated&&meditationPhase(seated,world.postureTime())==='idle';
  $('postureControls').classList.toggle('hidden',seated?!meditationIdle:!postureExit);
  postureButton.disabled=Boolean(!meditationIdle&&postureExit?.disabled);
  const standing=meditationIdle||postureExit?.stand;
  postureButton.querySelector('span').textContent=standing?'Đứng dậy':'Dừng ôm ngực';
  postureButton.querySelector('use').setAttribute('href',standing?'#action-stand':'#action-chest');
  const context=contextualAction();
  $('prostrationPrompt').classList.toggle('hidden',!hasProstrationTarget());
  refreshContextPrompt(context);
  touchControls.refresh(context);
  const returnable=ownedChair(null,context?.id)??ownedChair();
  $('returnEventChair').classList.toggle('hidden',!returnable);
  $('returnEventChair').disabled=!returnable||!!returnable.portal||equipmentPending;
},100);




