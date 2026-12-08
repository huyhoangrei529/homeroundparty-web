import {createCinemaManager} from './playback-ui.js?v=20261207-06';
import {CHAIR_LIMIT,EVENT_PERMISSIONS,EVENT_TIME_ZONE,eventWindow} from './event-items.js?v=20261128-01';
import {T1_ACTIONS,t1CinemaSettings} from './t1-cinema.js';
import {CINEMA_EFFECTS,EFFECT_PERMISSIONS,ROBOT_LABELS,AUTHORITY_LABELS,BURSTS} from './cinema-effects.js?v=1';
const $=id=>document.getElementById(id);
const roles={owner:'Chủ sở hữu',admin:'Quản trị viên',player:'Người chơi',guest:'Khách'};
const types={chat:'Cấm chat',account:'Cấm tài khoản Google',ip:'Cấm IP',combined:'Cấm tài khoản và IP'};
const statuses={pending:'Chờ xử lý',review:'Đang xem xét',resolved:'Đã xử lý',dismissed:'Đã bỏ qua',
  active:'Đang hiệu lực',expired:'Đã hết hạn',revoked:'Đã gỡ'};
const categories={bug:'Báo lỗi',contact:'Liên hệ',chat:'Báo cáo chat'};
const errors={
  FORBIDDEN:'Bạn không có quyền thực hiện thao tác này.',OWNER_ONLY:'Chỉ chủ sở hữu có quyền thực hiện thao tác này.',
  OWNER_PROTECTED:'Tài khoản chủ sở hữu được bảo vệ.',AUTH_REQUIRED:'Hãy đăng nhập Google để tiếp tục.',
  NO_OBSERVED_IP:'Máy chủ chưa ghi nhận địa chỉ IP phù hợp cho tài khoản này.',
  IP_CHANGED:'IP đã thay đổi. Hãy tải lại hồ sơ và xác nhận IP mới.',
  INVALID_DURATION:'Thời hạn phải ở tương lai và nằm trong giới hạn cho phép.',
  INVALID_RESTRICTION:'Hãy nhập lý do từ 3 ký tự trở lên.',
  RESTRICTION_INACTIVE:'Hạn chế này đã hết hiệu lực.',MESSAGE_UNAVAILABLE:'Tin nhắn không còn trong phạm vi báo cáo.',
  MESSAGE_REQUIRED:'Hãy nhập lý do báo cáo.',RATE_LIMIT:'Bạn thao tác quá nhanh. Hãy thử lại sau.',
  DUPLICATE_REPORT:'Bạn đã báo cáo tin nhắn này.',
  PERSISTENCE_FAILED:'Máy chủ chưa lưu được thay đổi. Hãy thử lại.',
  UNKNOWN_ACCOUNT:'Chưa tìm thấy tài khoản Google đã đăng ký.',ACCESS_RESTRICTED:'Truy cập đã bị hạn chế.',
  EFFECT_BUSY:'Thiết bị đang bận trong một chu kỳ.',EFFECT_LOCKED:'Thiết bị đang bị khóa bởi quyền cao hơn.',
  EFFECT_IDLE:'Hiện không có thao tác phù hợp.',EFFECT_FORBIDDEN:'Bạn chưa có quyền điều khiển thiết bị này.'
};
const actionNames={admin_granted:'Bổ nhiệm quản trị viên',admin_revoked:'Thu hồi quyền quản trị',
  report_status:'Đổi trạng thái báo cáo',chat_created:'Cấm chat',account_created:'Cấm tài khoản',
  ip_created:'Cấm IP',combined_created:'Cấm tài khoản và IP',revoke:'Gỡ hạn chế',
  revoke_group:'Gỡ cả hai lệnh cấm',update:'Sửa hạn chế',ai_decision:'Duyệt nhận định Gemini',
  playback_add:'Thêm vào hàng chờ',playback_move:'Đổi thứ tự phát',playback_remove:'Gỡ mục khỏi hàng chờ',
  playback_now:'Phát ngay mục đã chọn',playback_replace:'Thay nội dung đang phát',playback_skip:'Bỏ qua nội dung',
  playback_stop:'Dừng phát',playback_pause:'Tạm dừng',playback_resume:'Phát tiếp',playback_restart:'Phát từ đầu',
  playback_seek:'Tua nội dung',playback_back:'Tua lùi trực tiếp',playback_live:'Về vị trí trực tiếp',
  playback_policy:'Đổi quyền phát của chủ phòng',event_trial:'Đổi chế độ dùng thử',
  event_distribution:'Đổi chế độ cấp xe lăn',event_remove:'Thu hồi xe lăn sự kiện',
  event_schedule:'Lưu lịch trang bị',event_end:'Kết thúc lịch trang bị',event_delegate:'Đổi quyền quản lý sự kiện',
  event_activated:'Tự động mở trang bị',event_expired:'Trang bị hết hạn',
  cinema_fx_lighting:'Đổi đèn trong rạp',cinema_fx_spotlight:'Điều khiển đèn hiệu',
  cinema_fx_releaseSpot:'Gỡ khóa đèn hiệu',cinema_fx_hostConfetti:'Đổi quyền bắn pháo giấy của chủ phòng',
  cinema_fx_confetti:'Bắn pháo giấy',cinema_fx_cancel:'Dừng bắn pháo giấy',
  cinema_fx_grant:'Đổi quyền thiết bị rạp',cinema_fx_retry:'Thử lại đường dọn giấy',
  t1_cinema_settings:'Cập nhật quyền truy cập và động tác Rạp T1'};
const date=value=>value?new Date(value).toLocaleString('vi-VN'):'—';
const expiry=value=>value===null?'Vĩnh viễn':date(value);
const label=(map,key)=>map[key]||key||'—';

function node(tag,text,className){
  const element=document.createElement(tag);
  if(text!=null)element.textContent=text;
  if(className)element.className=className;
  return element;
}
function button(text,handler,style){
  const element=node('button',text,style);
  element.type='button';
  element.onclick=handler;
  return element;
}
function select(options,value){
  const element=node('select');
  for(const [key,text] of Object.entries(options)){
    const option=node('option',text);
    option.value=key;element.append(option);
  }
  element.value=value;
  return element;
}
function field(text,control){
  const wrapper=node('label',text);
  wrapper.append(control);
  return wrapper;
}
function textInput(placeholder){
  const input=node('input');
  input.placeholder=placeholder;
  return input;
}
function keyValues(data){
  const list=node('dl',null,'admin-data');
  for(const [title,value] of Object.entries(data)){
    list.append(node('dt',title),node('dd',value||'—'));
  }
  return list;
}
function elapsedText(ms){
  if(ms===null)return 'Vĩnh viễn';
  const minutes=Math.max(0,Math.ceil(ms/60000));
  if(!minutes)return 'Đã hết hạn';
  const days=Math.floor(minutes/1440), hours=Math.floor(minutes%1440/60);
  return [days&&days+' ngày',hours&&hours+' giờ',minutes%60&&minutes%60+' phút'].filter(Boolean).join(' ');
}
function restrictionText(restriction,ms){
  return [label(types,restriction.type),restriction.reason,
    'Bắt đầu '+date(restriction.startsAt),'Hết hạn '+expiry(restriction.expiresAt),
    elapsedText(ms)].join(' · ');
}
async function request(section,query={},body){
  const url='/api/admin/'+section+(Object.keys(query).length?'?'+new URLSearchParams(query):'');
  const response=await fetch(url,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:undefined);
  const result=await response.json();
  if(!response.ok)throw new Error(result.error);
  return result;
}
function durationChooser(allowUnchanged=false){
  const durationTypes={minutes:'Phút',hours:'Giờ',days:'Ngày',weeks:'Tuần',months:'Tháng',
    custom:'Ngày giờ tùy chọn',permanent:'Vĩnh viễn',...(allowUnchanged?{unchanged:'Giữ thời hạn hiện tại'}:{})};
  const unit=select(durationTypes,allowUnchanged?'unchanged':'hours');
  const value=textInput('Số lượng');
  value.type='number';value.min='1';value.step='1';value.value='1';value.setAttribute('aria-label','Số lượng');
  const until=node('input');
  until.type='datetime-local';until.setAttribute('aria-label','Thời điểm hết hạn');
  const update=()=>{
    value.classList.toggle('hidden',['unchanged','custom','permanent'].includes(unit.value));
    until.classList.toggle('hidden',unit.value!=='custom');
  };
  unit.onchange=update;update();
  const controls=node('div',null,'admin-duration');
  unit.setAttribute('aria-label','Đơn vị thời hạn');controls.append(unit,value,until);
  return {controls,read(){
    if(unit.value==='unchanged')return undefined;
    if(unit.value==='custom'){
      const time=new Date(until.value);
      if(!Number.isFinite(time.getTime())||time.getTime()<=Date.now())throw new Error('INVALID_DURATION');
      return {unit:unit.value,until:time.toISOString()};
    }
    return {unit:unit.value,value:Number(value.value)};
  }};
}
function durationText(duration){
  if(!duration)return 'Giữ thời hạn hiện tại';
  const unit=duration.unit;
  if(unit==='permanent')return 'Vĩnh viễn';
  if(unit==='custom')return date(duration.until);
  return duration.value+' '+({minutes:'phút',hours:'giờ',days:'ngày',weeks:'tuần',months:'tháng'}[unit]||unit);
}

export function createModerationUi({openModal,closeModals,closeChatReport,toast,socket,signIn,retryAccess}){
  const groups=[
    {label:'Hộp thư',icon:'icon-admin-inbox',items:{reports:'Tổng hợp',chatReports:'Tin nhắn',bugReports:'Báo lỗi',contact:'Liên hệ'}},
    {label:'Hạn chế',icon:'icon-admin-shield',items:{all:'Tất cả',chat:'Cấm chat',account:'Cấm tài khoản',ip:'Cấm IP',combined:'Cấm kết hợp'}},
    {label:'Phòng chiếu',icon:'icon-media-video',items:{cinemas:'Phòng chiếu'}},
    {label:'Thiết bị rạp',icon:'icon-cinema-spotlight',items:{cinemaEffects:'Thiết bị rạp'}},
    {label:'T1',icon:'icon-event-flag',items:{eventEquipment:'Trang bị T1',t1Cinema:'Rạp T1'},disclosure:true},
    {label:'Nhật ký',icon:'icon-admin-history',items:{audit:'Nhật ký'},ownerOnly:true},
    {label:'Quản trị viên',icon:'icon-admin-users',items:{administrators:'Quản trị viên'},ownerOnly:true}
  ];
  const reportCategories={reports:'inbox',chatReports:'chat',bugReports:'bug',contact:'contact'};
  let role='guest',eventPermissions=[],tab='reports',query='',filter='all',typeFilter='all',offset=0,sequence=0;
  let saving=false,openReportId=null,eventManager=null,t1Manager=null,effectsManager=null,t1Expanded=false;
  let restriction=null,restrictionStart=0,mute=null,muteStart=0,reportMessage=null;
  const content=$('adminContent'), status=$('adminStatus');
  const navigation=$('adminTabs'),subnavigation=$('adminSubtabs');
  const setStatus=text=>{status.textContent=text||'';};
  const fullAdmin=()=>role==='admin'||role==='owner';
  const permitted=()=>fullAdmin()||eventPermissions.length>0;
  const accessibleGroups=()=>fullAdmin()?groups.filter(group=>!group.ownerOnly||role==='owner'):
    [{...groups.find(group=>group.disclosure),items:{eventEquipment:'Trang bị T1'}}];
  function setRole(next,permissions=[]){
    const previous=role,previousPermissions=eventPermissions.join();
    role=Object.hasOwn(roles,next)?next:'guest';
    eventPermissions=permissions;
    $('adminBtn').classList.toggle('hidden',!permitted());
    $('adminRole').textContent=!fullAdmin()&&eventPermissions.length?'Quản lý sự kiện':label(roles,role);
    if(previous===role&&previousPermissions===eventPermissions.join()||$('adminModal').classList.contains('hidden'))return;
    if(!permitted()){
      $('adminModal').classList.add('hidden');
      sequence++;
      content.replaceChildren();
      toast('Quyền quản trị đã được cập nhật.');
    }else if(!accessibleGroups().some(group=>Object.hasOwn(group.items,tab))){
      switchTo(fullAdmin()?'reports':'eventEquipment');
    }else{
      renderNavigation();
      if(tab==='eventEquipment')load();
    }
  }
  async function action(body,reload=load){
    if(saving)return;
    saving=true;
    const token=sequence;
    try{
      setStatus('Đang lưu…');
      await request('actions',{},body);
      toast('Đã lưu thay đổi.');
      if(token===sequence){setStatus('Đã lưu thay đổi.');await reload();}
    }catch(error){
      const message=errors[error.message]||'Không thực hiện được thao tác.';
      if(token===sequence)setStatus(message);
      else toast(message);
    }finally{saving=false;}
  }
  function renderNavigation(focusFrom){
    const available=accessibleGroups();
    const active=available.find(group=>Object.hasOwn(group.items,tab));
    function navButton(text,key,selected,icon){
      const element=button(text,()=>switchTo(key,element.parentNode),selected?'active':null);
      element.setAttribute('aria-pressed',String(selected));
      if(icon){
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        const use=document.createElementNS(svg.namespaceURI,'use');
        svg.classList.add('toolbar-symbol');
        svg.setAttribute('aria-hidden','true');
        use.setAttribute('href','#'+icon);
        svg.append(use);
        element.prepend(svg);
      }
      return element;
    }
    navigation.replaceChildren(...available.map(group=>{
      const first=Object.keys(group.items)[0];
      const element=navButton(group.label,first,group===active,group.icon);
      if(!group.disclosure)return element;
      element.classList.add('admin-disclosure');
      element.removeAttribute('aria-pressed');
      element.setAttribute('aria-controls',subnavigation.id);
      element.setAttribute('aria-expanded',String(group===active&&t1Expanded));
      element.insertAdjacentHTML('beforeend','<svg class="toolbar-symbol admin-disclosure-arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>');
      element.onclick=()=>{
        if(group===active){t1Expanded=!t1Expanded;renderNavigation();}
        else switchTo(first);
        navigation.querySelector('.admin-disclosure')?.focus();
      };
      return element;
    }));
    const items=Object.entries(active.items);
    subnavigation.hidden=active.disclosure?!t1Expanded:items.length===1;
    subnavigation.replaceChildren(...(subnavigation.hidden?[]:items.map(([key,text])=>navButton(text,key,key===tab))));
    focusFrom?.querySelector('[aria-pressed="true"]')?.focus();
  }
  function switchTo(key,focusFrom){
    tab=key;query='';filter='all';typeFilter='all';offset=0;setStatus('');
    t1Expanded=key==='eventEquipment'||key==='t1Cinema';
    renderNavigation(focusFrom);
    load();
  }
  function formActions({type='chat',targetId,reportId,person,ip,onSaved}){
    const form=node('form',null,'admin-action');
    const kind=select(types,type);
    const why=node('textarea');why.maxLength=1000;why.required=true;why.rows=2;
    const main=durationChooser(),second=durationChooser();
    const same=node('input');same.type='checkbox';same.checked=true;
    same.setAttribute('aria-label','Cùng thời hạn');
    const identical=field('Dùng cùng thời hạn cho IP',same);
    const forIp=field('Thời hạn cấm IP',second.controls);
    const warning=node('p',ip
      ?'IP '+ip+' có thể được nhiều người dùng chung. Lệnh cấm sẽ ảnh hưởng tới những người đang dùng IP này.'
      :'Máy chủ chưa ghi nhận IP phù hợp để áp dụng lệnh cấm.','admin-warning');
    const hint=node('p',null,'admin-form-status');hint.setAttribute('role','status');
    const submit=node('button','Áp dụng hạn chế','primary');submit.type='submit';
    let submitting=false;
    const update=()=>{
      const combo=kind.value==='combined';
      identical.classList.toggle('hidden',!combo);
      forIp.classList.toggle('hidden',!combo||same.checked);
      warning.classList.toggle('hidden',!['combined','ip'].includes(kind.value));
      submit.disabled=submitting||!ip&&['combined','ip'].includes(kind.value);
    };
    kind.onchange=update;same.onchange=update;update();
    form.append(field('Loại hạn chế',kind),field('Lý do',why),field('Thời hạn',main.controls),
      identical,forIp,warning,submit,hint);
    form.onsubmit=async event=>{
      event.preventDefault();
      if(submitting)return;
      try{
        const type=kind.value,duration=main.read(),ipDuration=type==='combined'&&!same.checked?second.read():undefined;
        const isIp=['ip','combined'].includes(type);
        const requireConfirmation=isIp||duration.unit==='permanent'||ipDuration?.unit==='permanent';
        if(requireConfirmation){
          const details=[label(types,type),person,why.value,
            type==='combined'?'Tài khoản '+durationText(duration)+' · IP '+durationText(ipDuration||duration):durationText(duration),
            isIp?warning.textContent:''];
          if(!window.confirm(details.filter(Boolean).join('\n')))return;
        }
        submitting=true;update();hint.textContent='Đang lưu…';
        await request('actions',{},{
          action:'create',type,targetId,reportId,reason:why.value,duration,ipDuration,
          sameDuration:same.checked,confirmed:requireConfirmation,expectedIp:isIp?ip:undefined
        });
        hint.textContent='Đã áp dụng hạn chế.';
        toast('Đã áp dụng hạn chế.');
        await onSaved?.();
      }catch(error){hint.textContent=errors[error.message]||'Không áp dụng được hạn chế.';}
      finally{submitting=false;update();}
    };
    return form;
  }
  function searchBar(section){
    const form=node('form',null,'admin-search');
    const search=textInput('Tìm theo tên, email, mã tài khoản hoặc mã hồ sơ');
    search.value=query;search.setAttribute('aria-label','Tìm kiếm');
    const submit=node('button','Tìm');
    form.append(search,submit);
    if(section==='restrictions'&&tab==='all'){
      const selectCategory=select({all:'Mọi trạng thái',active:'Đang hiệu lực',expired:statuses.expired,
        revoked:statuses.revoked,permanent:'Vĩnh viễn',combined:'Cả hai lệnh kết hợp đang hiệu lực'},filter);
      const selectType=select({all:'Mọi loại',chat:types.chat,account:types.account,ip:types.ip},typeFilter);
      selectCategory.setAttribute('aria-label','Lọc trạng thái');selectType.setAttribute('aria-label','Lọc loại');
      form.append(selectCategory,selectType);
      selectCategory.onchange=()=>{filter=selectCategory.value;offset=0;load();};
      selectType.onchange=()=>{typeFilter=selectType.value;offset=0;load();};
    }
    form.onsubmit=event=>{event.preventDefault();query=search.value.trim();offset=0;load();};
    return form;
  }
  function pagination(total){
    const nav=node('div',null,'admin-row');
    if(offset>0)nav.append(button('Trang trước',()=>{offset-=40;load();}));
    if(offset+40<total)nav.append(button('Trang sau',()=>{offset+=40;load();}));
    return nav;
  }
  function renderSubmission(row){
    const card=node('article',null,'admin-card');
    const status=node('span',label(statuses,row.status),'admin-report-status');
    status.dataset.status=row.status;
    const meta=node('small',date(row.createdAt));
    meta.append(status);
    card.append(node('b',label(categories,row.category)+' · '+(row.targetName||row.reporterName||'Khách')),
      meta,button('Mở chi tiết',()=>openReport(row.id)));
    return card;
  }
  async function openReport(id){
    const token=++sequence;
    try{
      const item=await request('report',{id});
      if(token!==sequence)return;
      const section=node('section',null,'admin-card');
      section.append(button('Quay lại danh sách',load),node('h3',label(categories,item.category)),
        keyValues({'Mã hồ sơ':item.id,'Người gửi':item.reporterName,'ID người gửi':item.reporterId,
          'Người bị báo cáo':item.targetName,'ID người bị báo cáo':item.targetId,
          'Thời gian':date(item.createdAt),'Phòng':item.roomId,'Kênh':item.channel,
          'Trạng thái':label(statuses,item.status)}));
      if(item.purgedAt)section.append(node('p','Nội dung chi tiết đã được xóa theo thời hạn lưu trữ.'));
      if(item.description||item.message)section.append(node('p',item.description||item.message,'admin-evidence-text'));
      for(const image of item.images||[])section.append(attachment(image.data));
      if(item.evidence?.length){
        section.append(node('h4','Tin nhắn và ngữ cảnh'));
        for(const message of item.evidence){
          const line=node('div',null,'admin-evidence'+(message.reported?' reported':''));
          line.append(node('b',message.name),node('time',date(message.at)),
            node('p',message.message||(message.hasImage?'Đã gửi ảnh':'')));
          if(message.image)line.append(attachment(message.image));
          section.append(line);
        }
      }
      if(item.category==='chat'){
        const ai=item.ai||{status:'manual'};
        const panel=node('section',null,'admin-card');
        const aiStates={pending:'Chờ Gemini đánh giá',completed:'Gemini đã đánh giá',failed:'Gemini xử lý thất bại',manual:'Cần duyệt thủ công'};
        panel.append(node('h4','Đánh giá tham khảo của Gemini'),
          keyValues({'Trạng thái':aiStates[ai.status],
            'Duyệt của quản trị viên':item.aiDecision?.decision==='accepted'?'Đã chấp nhận':
              item.aiDecision?.decision==='rejected'?'Đã bác bỏ':'Chưa quyết định'}));
        if(ai.assessment){
          const a=ai.assessment;
          const severity={none:'Không phát hiện',low:'Thấp',medium:'Vừa',high:'Cao',critical:'Nghiêm trọng',uncertain:'Chưa chắc'};
          const actions={none:'Không xử lý',warn:'Cân nhắc nhắc nhở',review_mute:'Cân nhắc cấm chat',review_ban:'Cân nhắc cấm truy cập',manual_review:'Duyệt thủ công'};
          panel.append(keyValues({'Có dấu hiệu vi phạm':a.violation?'Có':'Không',
            'Nhóm vi phạm':a.categories.join(', '),'Mức độ':severity[a.severity],
            'Độ tin cậy tham khảo':a.confidence==null?'—':Math.round(a.confidence*100)+'%',
            'Quy tắc':a.rules.join(', '),'Giải thích':a.explanation,'Đề xuất':actions[a.recommendation]}));
          const reason=node('textarea');reason.rows=2;reason.maxLength=1000;
          panel.append(field('Ghi chú duyệt',reason),
            button('Chấp nhận đánh giá',()=>action({action:'ai_decision',reportId:id,decision:'accepted',reason:reason.value},()=>openReport(id))),
            button('Bác bỏ đánh giá',()=>action({action:'ai_decision',reportId:id,decision:'rejected',reason:reason.value},()=>openReport(id))));
        }
        panel.append(button('Cập nhật đánh giá',()=>openReport(id)));
        section.append(panel);
      }
      const processing=select({pending:statuses.pending,review:statuses.review,resolved:statuses.resolved,dismissed:statuses.dismissed},item.status);
      const row=node('div',null,'admin-row');
      row.append(field('Trạng thái xử lý',processing),button('Lưu trạng thái',
        ()=>action({action:'report_status',reportId:id,status:processing.value},()=>openReport(id))));
      section.append(row);
      if(item.canAct){
        section.append(node('h4','Xử lý người bị báo cáo'),
          formActions({reportId:id,person:item.targetName,ip:item.targetIp,onSaved:()=>{
            if(openReportId===id)return openReport(id);
          }}));
      }
      const scroll=openReportId===id?content.scrollTop:0;
      content.replaceChildren(section);
      openReportId=id;
      content.scrollTop=scroll;
    }catch(error){
      if(token===sequence)setStatus(errors[error.message]||'Không tải được nội dung báo cáo.');
    }
  }
  function attachment(src){
    const image=node('img',null,'admin-attachment');
    image.alt='Ảnh đính kèm';image.loading='lazy';
    if(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(src||''))image.src=src;
    return image;
  }
  function restrictionCard(row,selectedId){
    const card=node('details',null,'admin-card');
    card.open=row.id===selectedId;
    const refresh=()=>load({selectedId:row.id});
    card.append(node('summary',label(types,row.type)+' · '+row.playerName+' · '+label(statuses,row.status)));
    card.append(keyValues({'Mã hạn chế':row.id,'Mã cấm kết hợp':row.group,'Nhân vật':row.playerName,
      'Email':row.email,'ID Google':row.targetId,'IP':row.ip,'Người thực hiện':row.actorName||row.actorId,
      'Lý do':row.reason,'Bắt đầu':date(row.startsAt),'Hết hạn':expiry(row.expiresAt),
      'Thời gian còn lại':row.status==='active'?elapsedText(row.remainingMs):label(statuses,row.status),
      'Ngày gỡ':row.revokedAt?date(row.revokedAt):null}));
    if(row.status!=='active')return card;
    const edit=node('form',null,'admin-action');
    const reason=node('textarea');reason.value=row.reason;reason.rows=2;reason.maxLength=1000;
    const duration=durationChooser(true);
    const save=node('button','Lưu thay đổi');save.type='submit';
    edit.append(field('Lý do',reason),field('Thời hạn mới',duration.controls),save);
    edit.onsubmit=event=>{
      event.preventDefault();
      try{
        const next=duration.read();
        const needs=!!next&&(row.type==='ip'||next.unit==='permanent');
        if(needs&&!confirm('Cập nhật '+label(types,row.type)+' · '+row.playerName+
          '\n'+durationText(next)+(row.type==='ip'?'\nIP có thể dùng chung.':'')+'?'))return;
        action({action:'update',id:row.id,reason:reason.value,duration:next,confirmed:needs},refresh);
      }catch(error){setStatus(errors[error.message]);}
    };
    card.append(edit,button(row.group?'Chỉ gỡ lệnh '+label(types,row.type):'Gỡ hạn chế',()=>{
      if(confirm('Gỡ lệnh hạn chế '+row.id+'?'))action({action:'revoke',id:row.id},refresh);
    }));
    if(row.group)card.append(button('Gỡ cả hai lệnh',()=>{
      if(confirm('Gỡ cả lệnh cấm tài khoản và IP đang hiệu lực trong nhóm '+row.group+'?')){
        action({action:'revoke_group',id:row.id,confirmed:true},refresh);
      }
    }));
    return card;
  }
  function accountBrowser(initial){
    const details=node('details',null,'admin-card');
    const result=node('div',null,'admin-list');
    const search=textInput('Tên nhân vật, email hoặc ID Google');
    const form=node('form',null,'admin-search');
    form.append(search,node('button','Tìm tài khoản'));
    details.append(node('summary','Áp dụng hạn chế mới'),form,result);
    search.setAttribute('aria-label','Tìm tài khoản');
    form.onsubmit=async event=>{
      event.preventDefault();
      result.replaceChildren(node('p','Đang tìm…'));
      try{
        const items=await request('accounts',{q:search.value.trim()});
        result.replaceChildren();
        for(const item of items.items){
          const card=node('details',null,'admin-card');
          card.append(node('summary',item.name+' · '+item.email),
            keyValues({'ID Google':item.id,'IP máy chủ đã ghi nhận':item.ip}),
            formActions({type:initial,targetId:item.id,person:item.name,ip:item.ip,onSaved:()=>{
              if(content.contains(details))return load({accountSearch:details});
            }}));
          result.append(card);
        }
        if(!items.items.length)result.append(node('p','Chưa tìm thấy tài khoản.'));
      }catch(error){result.replaceChildren(node('p',errors[error.message]||'Không tải được danh sách.'));}
    };
    return details;
  }
  function administratorCard(item){
    const card=node('article',null,'admin-card');
    card.append(node('b',item.name),node('small',item.email+' · '+item.id),
      button(item.admin?'Thu hồi quyền':'Bổ nhiệm',()=>{
        if(confirm((item.admin?'Thu hồi quyền quản trị của ':'Cấp quyền quản trị cho ')+item.email+'?')){
          action({action:'administrator',targetId:item.id,grant:!item.admin});
        }
      }));
    return card;
  }
  function auditCard(row){
    const card=node('details',null,'admin-card');
    card.append(node('summary',date(row.at)+' · '+label(actionNames,row.action)),
      keyValues({'Người thực hiện':(row.actorName||'')+' · '+row.actorId,'Tài khoản bị tác động':row.targetId,
        ...(row.rank?{'Cấp quyền':AUTHORITY_LABELS[row.rank]}:{}),
        'Lý do':row.reason,'Trạng thái áp dụng':row.enforcement.map(item=>item.id+' '+label(statuses,item.status)).join(' · ')}));
    for(const [title,value] of [['Giá trị trước',row.before],['Giá trị sau',row.after]]){
      if(value==null)continue;
      card.append(node('h4',title));
      for(const entry of Array.isArray(value)?value:[value]){
        if(typeof entry==='boolean'){card.append(node('p',entry?'Đang mở':'Đang khóa'));continue;}
        if(row.action.startsWith('cinema_fx_')){
          card.append(keyValues({'Đang bật':entry.on===undefined?null:entry.on?'Có':'Không',
            'Khóa':AUTHORITY_LABELS[entry.rank],'Vị trí chiếu':entry.target?JSON.stringify(entry.target):null,
            'Mã đợt bắn':entry.id,'Số loạt':entry.bursts,'Tài khoản':entry.accountId,
            'Quyền':entry.permissions&&Object.keys(entry.permissions).map(key=>EFFECT_PERMISSIONS[key]).join(', '),
            'Robot':ROBOT_LABELS[entry.state]}));
          continue;
        }
        if(row.action==='t1_cinema_settings'){
          card.append(keyValues({'Rạp T1':entry.open?'Đang mở':'Đang khóa',
            'Hành động đặc biệt':entry.actionsEnabled?'Đang bật':'Đang tắt',
            'Động tác đã chọn':Object.keys(T1_ACTIONS).filter(id=>entry.actions[id]).map(id=>T1_ACTIONS[id].label).join(', ')}));
          continue;
        }
        card.append(keyValues({'Mã hồ sơ':entry.id,'Nội dung phát':entry.title,'Hàng chờ':entry.queue?.join(', '),
          ...(row.action==='event_trial'?{'Dùng thử':entry.enabled?'Đang mở':'Đang khóa','Thời hạn':entry.minutes+' phút'}:{}),
          'Quyền chủ phòng':entry.policy?JSON.stringify(entry.policy):null,
          'Quyết định AI':entry.decision,'Loại':entry.type?label(types,entry.type):null,
          'Trạng thái hồ sơ':entry.status?label(statuses,entry.status):null,
          'Lý do':entry.reason,'Bắt đầu':entry.startsAt?date(entry.startsAt):null,
          'Hết hạn':entry.expiresAt!==undefined?expiry(entry.expiresAt):null,
          'Thời hạn ban đầu':entry.startsAt?(entry.expiresAt===null?'Vĩnh viễn':elapsedText(entry.expiresAt-entry.startsAt)):null,
          'Đã gỡ':entry.revokedAt?date(entry.revokedAt):null,
          'Quản trị viên':entry.admin===undefined?null:entry.admin?'Có':'Không'}));
      }
    }
    return card;
  }
  async function load({selectedId,accountSearch}={}){
    if(!permitted())return;
    openReportId=null;
    eventManager=null;
    t1Manager=null;
    effectsManager=null;
    if(tab==='t1Cinema'){
      sequence++;
      t1Manager=createT1Manager();
      content.replaceChildren(t1Manager.root);
      t1Manager.load();
      return;
    }
    if(tab==='eventEquipment'){
      sequence++;
      eventManager=createEventManager();
      content.replaceChildren(eventManager.root);
      eventManager.refresh();
      return;
    }
    if(tab==='cinemas'){
      sequence++;
      content.replaceChildren(createCinemaManager());
      return;
    }
    if(tab==='cinemaEffects'){
      sequence++;
      effectsManager=createEffectsManager();
      content.replaceChildren(effectsManager.root);
      effectsManager.refresh();
      return;
    }
    const section=Object.hasOwn(reportCategories,tab)?'reports':tab==='audit'?'audit':
      tab==='administrators'?'accounts':'restrictions';
    const token=++sequence;
    content.replaceChildren(node('p','Đang tải…'));
    const params={q:query,offset};
    if(section==='reports')params.category=reportCategories[tab];
    if(section==='restrictions'){
      params.category=tab==='all'?filter:tab;
      params.type=typeFilter;
    }
    if(section==='accounts'&&!query)params.admin='1';
    try{
      const result=await request(section,params);
      if(token!==sequence)return;
      content.replaceChildren();
      if(section!=='audit')content.append(searchBar(section));
      if(section==='restrictions')content.append(accountSearch||accountBrowser(tab==='all'?'chat':tab));
      if(section==='accounts'&&!query)content.append(node('p','Tìm theo email hoặc tên nhân vật để bổ nhiệm tài khoản đã đăng ký.'));
      const render={reports:renderSubmission,restrictions:restrictionCard,accounts:administratorCard,audit:auditCard}[section];
      for(const row of result.items)content.append(render(row,selectedId));
      if(!result.items.length)content.append(node('p',query?'Không tìm thấy kết quả.':'Chưa có mục nào.'));
      const pages=pagination(result.total);
      if(pages.childElementCount)content.append(pages);
      content.scrollTop=0;
      if(selectedId)content.querySelector('details[open]')?.scrollIntoView({block:'nearest'});
    }catch(error){
      if(token===sequence)content.replaceChildren(node('p',errors[error.message]||'Không tải được dữ liệu quản trị.'));
    }
  }
  function open(){
    if(!permitted())return;
    closeModals();openModal('adminModal');switchTo(fullAdmin()?'reports':'eventEquipment');
  }
  function createT1Manager(){
    const root=node('section',null,'admin-card event-admin-card t1-admin-card');
    root.append(node('h3','Rạp T1 và hành động đặc biệt'));
    let current=t1CinemaSettings(),busy=false,ready=false,revision=0;
    const rows=new Map();
    for(const [id,label] of [
      ['open','Hiện Rạp T1 trong danh sách công khai'],['actionsEnabled','Mở hành động đặc biệt'],
      ...Object.entries(T1_ACTIONS).map(([action,value])=>[action,value.label])
    ]){
      const input=node('input');
      input.type='checkbox';input.disabled=true;
      const state=node('span',null,'t1-setting-status');
      const row=field(label,input);
      row.append(state);
      root.append(row);
      rows.set(id,{input,state});
      input.onchange=async()=>{
        if(!ready||busy)return;
        const enabled=input.checked;
        busy=true;
        for(const {input} of rows.values())input.disabled=true;
        try{
          const response=await request('t1-cinema',{},{control:id,enabled});
          render(response);setStatus('Đã lưu thay đổi.');
        }catch(error){
          render(current);setStatus(errors[error.message]||'Không thể cập nhật Rạp T1.');
        }finally{
          busy=false;
          for(const {input} of rows.values())input.disabled=false;
        }
      };
    }
    function render(settings){
      revision++;current=t1CinemaSettings(settings);ready=true;
      for(const [id,{input,state}] of rows){
        input.checked=current.actions[id]??current[id];
        input.disabled=busy;
        state.textContent=id==='open'?(input.checked?'Công khai':'Đang ẩn'):(input.checked?'Đang bật':'Đang tắt');
      }
    }
    async function load(){
      const start=revision;
      try{
        const state=await request('t1-cinema');
        if(revision===start&&root.isConnected)render(state);
      }catch(error){
        if(root.isConnected)setStatus(errors[error.message]||'Không tải được trạng thái Rạp T1.');
      }
    }
    return {root,load,render};
  }
  socket.on('t1:settings',settings=>t1Manager?.render(settings));
  function createEffectsManager(){
    const root=node('div',null,'admin-list event-manager');
    const room=select(CINEMA_EFFECTS,'rap1');
    const lightInfo=node('p'),spotInfo=node('p'),paperInfo=node('p'),robotInfo=node('p');
    const panel=(name,info,...controls)=>{
      const section=node('section',null,'admin-card event-admin-card');
      const actions=node('div',null,'admin-row');actions.append(...controls);
      section.append(node('h4',name),info,actions);
      return section;
    };
    const lightToggle=button('Tắt đèn',()=>save({action:'lighting',on:!state.lighting.on}));
    const holdLight=button('Giữ đèn tắt',()=>save({action:'lighting',on:false}));
    const spotToggle=button('Bật đèn hiệu',()=>save({action:'spotlight',on:!state.spotlight.on}));
    const resetSpot=button('Đặt lại hướng',()=>save({action:'spotlight',target:null}));
    const releaseSpot=button('Gỡ khóa',()=>save({action:'releaseSpot'}));
    const hostToggle=node('input');hostToggle.type='checkbox';
    const fire=button('Bắn pháo giấy',()=>save({action:'confetti'}));
    const stop=button('Dừng bắn',()=>{
      if(confirm('Dừng các loạt pháo còn lại và để robot dọn giấy đã bắn?'))save({action:'cancel'});
    });
    const retry=button('Thử lại đường dọn',()=>save({action:'retry'}));
    const permissions=node('details',null,'admin-card event-admin-card');
    const query=textInput('Tên nhân vật hoặc email');
    const accounts=select({'':'Chọn tài khoản'},'');
    const grantFlags=Object.entries(EFFECT_PERMISSIONS).map(([key,label])=>{
      const input=node('input');input.type='checkbox';input.value=key;
      input.onchange=()=>save({action:'grant',accountId:accounts.value,permission:key,enabled:input.checked});
      return field(label,input);
    });
    const checks=grantFlags.map(label=>label.querySelector('input'));
    const search=button('Tìm',async()=>{
      try{
        const {items}=await request('accounts',{q:query.value.trim()});
        searchResults=items;
        drawAccounts();
      }catch(error){setStatus(errors[error.message]||'Không tìm được tài khoản.');}
    });
    let state=null,inFlight=false,sequence=0,searchResults=[];
    hostToggle.onchange=()=>save({action:'hostConfetti',enabled:hostToggle.checked});
    accounts.onchange=drawGrant;
    room.onchange=()=>{state=null;searchResults=[];draw();refresh();};
    const searchRow=node('div',null,'admin-row');searchRow.append(query,search);
    permissions.append(node('summary','Cấp quyền cá nhân'),searchRow,accounts,...grantFlags);
    root.append(field('Chọn rạp',room),panel('Đèn trong rạp',lightInfo,lightToggle,holdLight),
      panel('Đèn hiệu',spotInfo,spotToggle,resetSpot,releaseSpot),
      panel('Pháo giấy',paperInfo,field('Cho phép chủ phòng bắn',hostToggle),fire,stop),
      panel('Robot hút bụi',robotInfo,retry),permissions);
    function drawGrant(){
      const granted=state?.grants.find(account=>account.id===accounts.value)?.permissions;
      for(const input of checks){
        input.disabled=!state||inFlight||!accounts.value;
        input.checked=!!granted?.[input.value];
      }
    }
    function drawAccounts(){
      const current=accounts.value,rows=new Map([...(state?.grants??[]),...searchResults].map(account=>[account.id,account]));
      const options={'':'Chọn tài khoản'};
      for(const account of rows.values())options[account.id]=account.name+' · '+account.email;
      accounts.replaceChildren(...select(options,current).options);
      accounts.value=Object.hasOwn(options,current)?current:'';
      drawGrant();
    }
    function draw(){
      const ready=!!state,locked=!ready||inFlight;
      lightToggle.textContent=state?.lighting.on===false?'Bật đèn':'Tắt đèn';
      lightToggle.disabled=spotToggle.disabled=locked||state.firing;
      holdLight.hidden=!ready||state.lighting.on||state.lighting.rank>=3;
      holdLight.disabled=lightToggle.disabled;
      spotToggle.textContent=state?.spotlight.on?'Tắt đèn hiệu':'Bật đèn hiệu';
      resetSpot.disabled=spotToggle.disabled||!state.spotlight.target;
      releaseSpot.disabled=spotToggle.disabled||!state.spotlight.rank;
      lightInfo.textContent=!ready?'Đang tải…':state.firing?'Tạm tắt trong lúc bắn giấy':
        state.lighting.on?'Đang bật':'Đang tắt · '+AUTHORITY_LABELS[state.lighting.rank];
      const target=state?.spotlight.target;
      spotInfo.textContent=!ready?'Đang tải…':(state.spotlight.on?'Đang bật':'Đang tắt')+
        (target?(' · Điểm chiếu '+target.x.toFixed(2)+', '+target.z.toFixed(2)):' · Hướng sân khấu')+
        (state.spotlight.rank?' · '+AUTHORITY_LABELS[state.spotlight.rank]:'');
      hostToggle.disabled=locked;hostToggle.checked=!!state?.hostConfetti;
      fire.disabled=locked||!!state.run;stop.disabled=locked||!state.firing;
      paperInfo.textContent=state?.firing?`Đã bắn ${state.bursts}/${BURSTS} loạt`:state?.run?'Chu kỳ đang chạy':'Sẵn sàng';
      const status=state?.robot.state;
      robotInfo.textContent=status?(ROBOT_LABELS[status]||status)+
        (state.total?` · Còn ${state.remaining}/${state.total} mảnh`:'')+
        (state.unreachable?` · ${state.unreachable} mảnh chưa có đường tiếp cận`:''):'Đang tải…';
      retry.disabled=locked||status!=='recovery';
      drawGrant();
    }
    async function save(body){
      if(inFlight||!state)return;
      const id=room.value;
      inFlight=true;++sequence;draw();
      try{
        const result=await request('cinema-effects/'+id,{},body);
        if(id===room.value){state=result;drawAccounts();}
        setStatus('Đã lưu thay đổi.');
      }catch(error){setStatus(errors[error.message]||'Không cập nhật được thiết bị rạp.');}
      finally{inFlight=false;draw();if(id!==room.value)refresh();}
    }
    async function refresh(){
      if(inFlight||!root.isConnected)return;
      const token=++sequence,id=room.value;
      try{
        const result=await request('cinema-effects/'+id);
        if(token!==sequence||!root.isConnected)return;
        const grantsChanged=JSON.stringify(state?.grants)!==JSON.stringify(result.grants);
        state=result;
        if(grantsChanged)drawAccounts();
        draw();
      }catch(error){if(token===sequence)setStatus(errors[error.message]||'Không tải được trạng thái rạp.');}
    }
    draw();
    return {root,refresh};
  }
  setInterval(()=>{
    if(!$('adminModal').classList.contains('hidden'))effectsManager?.refresh();
  },1450);
  function createEventManager(){
    const root=node('div',null,'admin-list event-manager');
    const eventDate=value=>new Date(value).toLocaleString('vi-VN',{timeZone:EVENT_TIME_ZONE,dateStyle:'short',timeStyle:'short'});
    const states={closed:'Chưa mở',scheduled:'Đã lên lịch',active:'Đang mở',expired:'Đã kết thúc'};
    const localParts=value=>new Date(value+7*3600000).toISOString().slice(0,16).split('T');
    const readDate=(day,time)=>day&&time?Date.parse(`${day}T${time}+07:00`):NaN;
    const names={rap1:'Rạp 1',rap2:'Rạp 2',outdoor:'Rạp ngoài trời',t1:'Rạp T1'};
    let changing=false,fetchId=0,editing='',lastState,serverClock;
    const can=key=>fullAdmin()||lastState?.permissions.includes(key);
    const serverNow=()=>serverClock?serverClock.time+performance.now()-serverClock.received:Date.now();
    const layout=node('div',null,'admin-list');
    root.append(node('h3','Lịch dùng thử trong cửa hàng'),layout);

    async function submit(data,section='event-equipment'){
      if(changing)return false;
      changing=true;
      const buttons=[...root.querySelectorAll('button:not(:disabled)')];
      buttons.forEach(button=>{button.disabled=true;});
      setStatus('Đang lưu…');
      try{
        let state=await request(section,{},data);
        if(section!=='event-equipment')state=await request('event-equipment');
        ++fetchId;
        if(section==='event-equipment'&&['schedule','end'].includes(data.action))editing='';
        render(state);
        setStatus('Đã lưu thay đổi.');
        return true;
      }catch(error){
        setStatus(errors[error.message]||'Không cập nhật được trang bị sự kiện.');
        return false;
      }finally{
        buttons.forEach(button=>{button.disabled=false;});
        changing=false;
      }
    }
    function scheduleEditor(item){
      const current=['active','scheduled'].includes(item.status)?item.schedule:null;
      const form=node('form',null,'admin-action event-schedule-form');
      const startChoices={...(current?{keep:'Giữ giờ mở'}:{}),...(can('open')?{now:'Mở ngay'}:{}),
        ...(can('schedule')?{scheduled:'Hẹn giờ mở'}:{})};
      const startMode=select(startChoices,current?'keep':'now');
      const durationChoices={...(current?{keep:'Giữ thời lượng'}:{}),minutes:'Phút',hours:'Giờ',days:'Ngày'};
      const unit=select(durationChoices,current?'keep':'minutes');
      const amount=node('input');amount.type='number';amount.min='1';amount.step='1';amount.value='30';
      const datePart=type=>{const input=node('input');input.type=type;return input;};
      const startDate=datePart('date'),startTime=datePart('time'),endDate=datePart('date'),endTime=datePart('time');
      [startDate.value,startTime.value]=localParts(current?.startsAt??serverNow()+3600000);
      [endDate.value,endTime.value]=localParts(current?.expiresAt??serverNow()+86400000);
      const startFields=node('div',null,'event-schedule-fields');
      startFields.append(field('Từ ngày',startDate),field('Giờ mở',startTime));
      const endFields=node('div',null,'event-schedule-fields');
      endFields.append(field('Đến ngày',endDate),field('Giờ kết thúc',endTime));
      const numeric=field('Thời lượng',amount),unitField=field('Đơn vị',unit);
      const selectors=node('div',null,'event-schedule-fields');
      selectors.append(field('Bắt đầu',startMode),unitField);
      unitField.hidden=!can('duration');
      const preview=node('small');preview.setAttribute('aria-live','polite');
      const save=node('button','Lưu lịch');save.type='submit';
      const actions=node('div',null,'admin-row');
      actions.append(save,button('Hủy chỉnh sửa',()=>{editing='';draw();}));
      form.append(selectors,startFields,numeric,endFields,preview,actions);
      function read(){
        const start=startMode.value,time=Math.round(serverNow());
        const duration=!can('duration')||unit.value==='keep'?undefined:unit.value==='days'
          ?{unit:'days',expiresAt:readDate(endDate.value,endTime.value)}
          :{unit:unit.value,amount:Number(amount.value)};
        const data={action:'schedule',id:item.id,start,startsAt:readDate(startDate.value,startTime.value),duration};
        return {data,window:eventWindow(data,time,current)};
      }
      function update(){
        const scheduled=startMode.value==='scheduled',calendar=can('duration')&&unit.value==='days';
        startFields.hidden=!scheduled&&!calendar;
        endFields.hidden=!calendar;
        numeric.hidden=!can('duration')||calendar||unit.value==='keep';
        startDate.disabled=startTime.disabled=!scheduled;
        if(!scheduled)[startDate.value,startTime.value]=localParts(startMode.value==='keep'?current.startsAt:serverNow());
        const {window}=read();
        preview.textContent=window?`${eventDate(window.startsAt)} → ${eventDate(window.expiresAt)} (giờ Việt Nam)`:
          'Kiểm tra ngày giờ mở và thời hạn. Lịch phải kết thúc sau giờ mở và chưa hết hạn.';
        save.disabled=!window;
      }
      form.oninput=update;update();
      form.onsubmit=event=>{
        event.preventDefault();
        const {data,window}=read();
        const notice=item.status==='active'&&data.start==='scheduled'?' Quyền dùng thử đang hoạt động sẽ được thu hồi.':'';
        if(window&&confirm(`Lưu lịch cho ${item.name} từ ${eventDate(window.startsAt)} đến ${eventDate(window.expiresAt)} (giờ Việt Nam)?${notice}`))submit(data);
      };
      return form;
    }
    function itemRow(item){
      const row=node('section',null,'admin-card event-admin-card');
      const live=['active','scheduled'].includes(item.status);
      const heading=node('div',null,'admin-row');
      heading.append(node('h4',item.name),node('strong',states[item.status],'event-state'));
      row.append(heading);
      if(item.schedule){
        row.append(node('small',`${eventDate(item.schedule.startsAt)} → ${eventDate(item.schedule.expiresAt)}`));
        if(item.status==='active'){
          const remaining=node('small');remaining.dataset.eventEnds=item.schedule.expiresAt;
          row.append(remaining);
        }
      }
      const actions=node('div',null,'admin-row');
      if(live?can('edit'):can('open')&&can('duration')){
        actions.append(button(item.status==='active'?'Sửa lịch / gia hạn':live?'Sửa lịch':'Đặt lịch',()=>{
          editing=editing===item.id?'':item.id;draw();
        }));
      }
      if(live&&can('end'))actions.append(button(item.status==='scheduled'?'Hủy lịch':'Kết thúc sớm',()=>{
        if(confirm(item.status==='scheduled'?`Hủy lịch ${item.name}?`:`Kết thúc ${item.name} và thu hồi quyền dùng thử đang hoạt động?`)){
          submit({action:'end',id:item.id});
        }
      }));
      if(actions.childElementCount)row.append(actions);
      if(editing===item.id)row.append(scheduleEditor(item));
      return row;
    }
    function cinemaRow(room){
      const card=node('section',null,'admin-card event-admin-card');
      const toggle=node('input');toggle.type='checkbox';toggle.checked=room.enabled;
      toggle.onchange=async()=>{
        const enabled=toggle.checked;
        if(!enabled&&room.allocations.length&&!confirm(`Dừng cấp xe và thu hồi xe công cộng ở ${names[room.id]}?`)){
          toggle.checked=room.enabled;
          return;
        }
        toggle.disabled=true;
        if(!await submit({action:'distribution',id:room.id,enabled}))toggle.checked=room.enabled;
        toggle.disabled=false;
      };
      const header=node('div',null,'admin-row');
      header.append(node('h4',names[room.id]),field('Mở cấp xe',toggle));
      card.append(header,node('small',`Còn ${room.remaining}/${CHAIR_LIMIT} suất`));
      for(const allocation of room.allocations){
        const entry=node('div',null,'admin-row');
        const revoke=button('Thu hồi',()=>{
          if(confirm('Thu hồi xe lăn đã cấp cho '+allocation.owner+'?'))submit({action:'remove',roomId:room.id,id:allocation.id});
        });
        revoke.disabled=allocation.spawning;
        entry.append(node('span',allocation.owner+' · '+(allocation.spawning?'Đang qua cổng':allocation.occupied?'Đang dùng':'Đang đỗ')),revoke);
        card.append(entry);
      }
      return card;
    }
    function delegateForm(delegates){
      const panel=node('details',null,'admin-card event-admin-card');
      panel.append(node('summary','Ủy quyền quản lý sự kiện'));
      const query=textInput('Tên nhân vật hoặc email'),results=node('div',null,'admin-list');
      const display=users=>results.replaceChildren(...users.map(account=>{
        const row=node('details',null,'event-delegate-row');
        row.append(node('summary',`${account.name} · ${account.email}`));
        const checks=Object.entries(EVENT_PERMISSIONS).map(([id,label])=>{
          const input=node('input');input.type='checkbox';input.value=id;
          input.checked=delegates.find(entry=>entry.id===account.id)?.permissions.includes(id)??false;
          return field(label,input);
        });
        row.append(...checks,button('Lưu quyền',()=>{
          const permissions=[...row.querySelectorAll('input:checked')].map(input=>input.value);
          submit({action:'event_delegate',targetId:account.id,permissions},'actions');
        }));
        return row;
      }));
      const search=async()=>{
        try{
          const result=await request('accounts',{q:query.value.trim()});
          display(result.items.filter(account=>!account.admin));
          if(!results.childElementCount)results.append(node('small','Không thấy tài khoản phù hợp.'));
        }catch(error){setStatus(errors[error.message]||'Không tìm được tài khoản.');}
      };
      const searchRow=node('div',null,'admin-row');
      searchRow.append(query,button('Tìm',search));
      query.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();search();}};
      panel.append(searchRow,results);display(delegates);
      return panel;
    }
    function remaining(){
      for(const element of root.querySelectorAll('[data-event-ends]')){
        element.textContent='Còn '+elapsedText(Number(element.dataset.eventEnds)-serverNow()).toLowerCase();
      }
    }
    function draw(){
      layout.replaceChildren(...lastState.items.map(itemRow));
      if(lastState.cinemas.length)layout.append(node('h3','Cấp xe lăn công cộng'),...lastState.cinemas.map(cinemaRow));
      if(fullAdmin())layout.append(delegateForm(lastState.delegates));
      remaining();
    }
    function render(state){
      lastState=state;serverClock={time:state.serverTime,received:performance.now()};
      if(!editing||!layout.childElementCount)draw();
    }
    async function refresh(){
      if(changing)return;
      const token=++fetchId;
      try{
        const state=await request('event-equipment');
        if(token===fetchId&&root.isConnected&&!changing)render(state);
      }catch(error){
        if(root.isConnected)setStatus(errors[error.message]||'Không tải được trang bị sự kiện.');
      }
    }
    return {root,refresh,remaining};
  }
  for(const event of ['event:settings','event:allocation','event:schedules']){
    socket.on(event,()=>{
      if(permitted()&&!$('adminModal').classList.contains('hidden'))eventManager?.refresh();
    });
  }
  setInterval(()=>{
    if(!$('adminModal').classList.contains('hidden'))eventManager?.remaining();
  },1000);
  function showRestriction(info){
    restriction=info;restrictionStart=performance.now();
    closeModals();openModal('accessRestrictionModal');updateNotices();
  }
  function setMute(info){
    if(info&&(!mute||mute.reason!==info.reason||mute.expiresAt!==info.expiresAt)){
      toast(restrictionText(info,info.remainingMs));
    }
    mute=info;muteStart=performance.now();updateNotices();
  }
  function updateNotices(){
    if(mute){
      const left=mute.remainingMs===null?null:mute.remainingMs-(performance.now()-muteStart);
      if(left!==null&&left<=0)mute=null;
      else $('chatModerationNotice').textContent=restrictionText(mute,left);
    }
    $('chatModerationNotice').classList.toggle('hidden',!mute);
    if(restriction){
      const left=restriction.remainingMs===null?null:Math.max(0,restriction.remainingMs-(performance.now()-restrictionStart));
      $('accessRestrictionMessage').textContent=restrictionText(restriction,left);
      if(left===0){
        restriction=null;
        retryAccess();
      }
    }
  }
  function reportButton(message){
    const flag=button('',()=>{
      if(role==='guest')return signIn();
      reportMessage=message;
      $('chatReportReason').value='';
      $('chatReportStatus').textContent='';
      $('chatReportTitle').textContent='Lý do báo cáo '+message.name;
      openModal('chatReportModal');
      $('chatReportReason').focus();
    },'chat-report-link');
    flag.setAttribute('aria-label','Báo cáo tin nhắn của '+message.name);
    flag.title='Báo cáo tin nhắn';
    flag.dataset.messageId=message.id;
    const ns='http://www.w3.org/2000/svg',icon=document.createElementNS(ns,'svg');
    for(const [key,value] of Object.entries({viewBox:'0 0 24 24',width:'14',height:'14',fill:'none',
      stroke:'currentColor','stroke-width':'1.8','stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':'true'})){
      icon.setAttribute(key,value);
    }
    const line=document.createElementNS(ns,'path');
    line.setAttribute('d','M5 21V4m0 1c5-5 8 4 14 0v10c-6 4-9-5-14 0');
    icon.append(line);flag.append(icon);
    return flag;
  }
  $('cancelChatReport').onclick=()=>{
    reportMessage=null;
    closeChatReport();
  };
  $('chatReportForm').onsubmit=event=>{
    event.preventDefault();
    if(!reportMessage)return;
    if(!$('chatReportReason').value.trim()){
      $('chatReportStatus').textContent='Hãy nhập lý do báo cáo.';return;
    }
    const submit=$('submitChatReport');
    submit.disabled=true;
    socket.timeout(5000).emit('chat:report',{
      messageId:reportMessage.id,channel:reportMessage.channel,reason:$('chatReportReason').value
    },(error,result)=>{
      submit.disabled=false;
      if(error||!result?.ok){
        $('chatReportStatus').textContent=errors[result?.error]||'Không gửi được báo cáo.';
        return;
      }
      closeChatReport();reportMessage=null;
      toast('Đã gửi báo cáo tin nhắn.');
    });
  };
  $('adminBtn').onclick=open;
  setInterval(updateNotices,1000);
  return {setRole,setMute,showRestriction,reportButton,showMuteNotice:()=>{if(mute)toast($('chatModerationNotice').textContent);}};
}
