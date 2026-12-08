import {detectMediaSource,playbackCapabilities} from './media-sources.js?v=20261127-02';

const messages={
  PLAYBACK_FORBIDDEN:'Tài khoản này chưa có quyền điều khiển.',
  CINEMA_CONTEXT:'Tính năng này chỉ dùng trong khu vực chiếu phim.',
  SUGGESTION_DISABLED:'Chủ phòng đang tắt đề xuất cho loại nội dung này.',
  PLAYBACK_CHANGED:'Phòng vừa cập nhật. Hãy thử lại với trạng thái mới.',
  MEDIA_UNSUPPORTED:'Nguồn này không hỗ trợ thao tác đã chọn.',
  UNSUPPORTED_MEDIA:'Nguồn không hỗ trợ. Hãy nhập URL HTTPS hoặc mã video YouTube.',
  NO_MEDIA:'Chưa có nội dung đang phát.',QUEUE_FULL:'Hàng chờ đã đầy.',
  RATE_LIMIT:'Bạn thao tác quá nhanh. Hãy đợi một chút rồi thử lại.',
  MEDIA_UNAVAILABLE:'YouTube không tìm thấy video công khai hoặc không cho phép nhúng.',
  UNKNOWN_MEDIA:'Nội dung đã thay đổi.',INVALID_TIME:'Thời điểm phát không hợp lệ.',
  CONFIRM_REQUIRED:'Vui lòng xác nhận trước khi kết thúc nội dung hiện tại.'
};
export const playbackError=code=>messages[code]||'Không thể cập nhật phát nội dung.';

function el(tag,text,className){
  const element=document.createElement(tag);
  if(text!=null)element.textContent=text;
  if(className)element.className=className;
  return element;
}
function button(label,handler,disabled=false){
  const element=el('button',label);element.type='button';element.onclick=handler;element.disabled=disabled;
  return element;
}
function textInput(label,type='text'){
  const wrapper=el('label',label);
  const input=el('input');
  input.type=type;
  wrapper.append(input);
  return {wrapper,input};
}

function mediaDetails(item){
  const platform=({video:'YouTube',livestream:'YouTube',direct:'Video trực tiếp',hls:'HLS',webrtc:'WebRTC/WHEP',web:'Trang web'})[item.type]||item.type;
  const duration=item.duration>0?Math.round(item.duration):null;
  const time=duration?Math.floor(duration/60)+':'+String(duration%60).padStart(2,'0'):null;
  return [platform,item.live?'Livestream':item.type==='web'?'Trang nhúng':'Video',item.submittedBy,time,
    item.createdAt?new Date(item.createdAt).toLocaleString('vi-VN'):null].filter(Boolean).join(' · ');
}
export function drawPlaybackCurrent(root,state,admin,send){
  const item=state.media;
  root.classList.toggle('hidden',!item);
  root.replaceChildren();
  if(!item)return;
  const status=state.streamStatus==='connecting'?'Đang tải':state.playing?'Đang phát':'Tạm dừng';
  root.append(el('small',status),el('b',item.title||'Nội dung'),el('div',mediaDetails(item)));
  if(admin)root.append(button('Dừng nội dung',()=>send('stop')));
}
export function drawPlaybackQueue(list,items,admin,send,{hostItems=[],replaceAsHost,nextMediaId}={}){
  list.replaceChildren();
  let dragged='';
  for(const [index,item] of items.entries()){
    const row=el('li',null,'queue-item');
    row.append(el('b',`${index+1}. ${item.title||'Nội dung'}`),el('div',mediaDetails(item)));
    if(item.description)row.append(el('p',item.description));
    if(admin){
      const actions=el('div',null,'admin-row');
      const keep=el('input');keep.type='checkbox';
      const choice=el('label','Đưa nội dung đang phát về cuối hàng chờ ');choice.append(keep);
      const playNow=button('Phát ngay',()=>send('now',{id:item.id,keepInterrupted:keep.checked}));
      playNow.title='Play Now';
      const pinned=item.id===nextMediaId;
      const next=button(pinned?'Bỏ ưu tiên':'Phát kế tiếp',()=>send('pinNext',{id:pinned?null:item.id}));
      next.setAttribute('aria-pressed',String(pinned));
      actions.append(button('Lên',()=>send('move',{id:item.id,index:index-1}),index===0),
        button('Xuống',()=>send('move',{id:item.id,index:index+1}),index===items.length-1),
        next,
        button('Gỡ',()=>send('remove',{id:item.id})),playNow,choice);
      row.append(actions);
      row.draggable=true;
      row.addEventListener('dragstart',event=>{
        if(event.target.closest('button,input,label')){event.preventDefault();return;}
        dragged=item.id;event.dataTransfer.setData('text/plain',item.id);
        event.dataTransfer.effectAllowed='move';
      });
      row.addEventListener('dragover',event=>{if(dragged)event.preventDefault();});
      row.addEventListener('drop',event=>{
        event.preventDefault();
        if(dragged&&dragged!==item.id)send('move',{id:dragged,index});
        dragged='';
      });
      row.addEventListener('dragend',()=>{dragged='';});
    }else if(hostItems.includes(item.id)){
      row.append(button('Kết thúc nội dung hiện tại và phát ngay',()=>replaceAsHost(item)));
    }
    list.append(row);
  }
}

export function createCinemaManager(){
  const root=el('div',null,'admin-list');
  const selector=el('select');
  const message=el('p',null,'admin-form-status');message.setAttribute('role','status');
  const details=el('div',null,'admin-list');
  let all=[],chosen='rap1',updating=false;
  const fetchAll=async()=>{
    try{
      const response=await fetch('/api/admin/cinemas');
      const result=await response.json();
      if(!response.ok)throw Error(result.error);
      all=result.items;
      selector.replaceChildren(...all.map(room=>{
        const option=el('option',room.name);option.value=room.id;return option;
      }));
      selector.value=chosen;render();
    }catch(error){message.textContent=playbackError(error.message);}
  };
  selector.setAttribute('aria-label','Phòng chiếu');
  selector.onchange=()=>{chosen=selector.value;render();};
  const header=el('div',null,'admin-row');
  header.append(selector,button('Cập nhật',fetchAll));
  root.append(header,message,details);

  async function send(action,fields={}){
    if(updating)return;
    const room=all.find(item=>item.id===chosen);
    if(!room)return;
    updating=true;
    try{
      const response=await fetch('/api/admin/cinemas/'+room.id,{method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action,revision:room.playbackRevision,...fields})});
      const result=await response.json();
      if(!response.ok)throw Error(result.error);
      all=all.map(item=>item.id===room.id?{...room,...result}:item);
      message.textContent='Đã cập nhật '+room.name+'.';
      render();
    }catch(error){
      message.textContent=playbackError(error.message);
      if(error.message==='PLAYBACK_CHANGED')await fetchAll();
    }finally{updating=false;}
  }
  function render(){
    const room=all.find(item=>item.id===chosen);
    if(!room)return;
    const media=room.video.media,caps=playbackCapabilities(media);
    const current=el('section',null,'admin-card');
    current.append(el('h3',media?.title||'Chưa có nội dung'),
      el('p',media?(room.video.playing?'Đang phát':'Đang tạm dừng'):'Màn chiếu đang trống'));
    const controls=el('div',null,'admin-row');
    for(const [label,action,data,enabled] of [
      ['Tạm dừng','pause',{},caps.transport&&room.video.playing],['Phát tiếp','resume',{},caps.transport&&!room.video.playing],
      ['−15 giây','seek',{delta:-15},caps.seek||caps.dvr],['+15 giây','seek',{delta:15},caps.seek||caps.dvr],
      ['Phát từ đầu','restart',{},caps.seek],['Về trực tiếp','live',{},caps.goLive],
      ['Dừng','stop',{},!!media],['Bỏ qua','skip',{},!!media||!!room.queue.length]
    ])controls.append(button(label,()=>send(action,data),!enabled));
    current.append(controls);
    if(media&&!caps.transport)current.append(el('p','Nguồn này chưa có API điều khiển phát. Có thể dừng, bỏ qua hoặc thay thế.'));
    if(caps.live&&!caps.dvr)current.append(el('p','Chưa có cửa sổ DVR được xác nhận cho nguồn này.'));

    const policy=el('section',null,'admin-card');
    policy.append(el('h3','Quyền phát của chủ phòng'));
    const flags={};
    for(const [key,label] of [['enabled','Bật quyền điều khiển của chủ phòng'],['back','Tua lùi trong DVR'],
        ['live','Về vị trí trực tiếp'],['replaceFormer','Cho phép thay nội dung của chủ phòng đã rời rạp']]){
      const check=el('input');check.type='checkbox';check.checked=room.hostPlayback[key]!==false;flags[key]=check;
      const wrapper=el('label',label+' ');wrapper.append(check);policy.append(wrapper);
    }
    policy.append(button('Lưu quyền',()=>send('policy',{
      policy:Object.fromEntries(Object.entries(flags).map(([key,check])=>[key,check.checked]))
    })));
    const source=el('section',null,'admin-card'),form=el('div',null,'admin-action admin-source-form');
    const url=textInput('URL HTTPS hoặc mã YouTube'),title=textInput('Tiêu đề');
    const live=el('input');live.type='checkbox';
    const liveLabel=el('label',null,'admin-live-source');
    liveLabel.append(live,el('span','Nguồn YouTube trực tiếp nếu metadata chưa có'));
    const sourceAction=action=>{
      const detected=detectMediaSource(url.input.value);
      if(detected.kind==='unsupported'){message.textContent=playbackError('UNSUPPORTED_MEDIA');return;}
      const type=detected.kind==='youtube'?(live.checked?'livestream':'video'):detected.kind;
      send(action,{media:{type,url:detected.url,videoId:detected.videoId,title:title.input.value}});
    };
    form.append(url.wrapper,title.wrapper,liveLabel,button('Thay nội dung và phát',()=>sourceAction('replace')),
      button('Thêm vào hàng chờ',()=>sourceAction('add')));
    source.append(form);
    const queue=el('ol',null,'admin-list');
    drawPlaybackQueue(queue,room.queue,true,send,{nextMediaId:room.nextMediaId});
    details.replaceChildren(current,policy,source,el('h3','Hàng chờ'),queue);
  }
  fetchAll();
  return root;
}
