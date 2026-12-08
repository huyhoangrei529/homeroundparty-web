const svgNS='http://www.w3.org/2000/svg';
const votePercent=new Intl.NumberFormat('vi-VN',{style:'percent',maximumFractionDigits:1});

export function queueVoteLabel(activity,id){
  return `${activity.counts?.[id]??0} phiếu · ${votePercent.format((activity.percentages?.[id]??0)/100)}`;
}

export function ui(tag,text,className){
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(className)node.className=className;
  return node;
}
export function icon(name){
  const svg=document.createElementNS(svgNS,'svg'),use=document.createElementNS(svgNS,'use');
  svg.setAttribute('aria-hidden','true');svg.setAttribute('class','toolbar-symbol');
  use.setAttribute('href','#icon-'+name);svg.append(use);return svg;
}
export function control(label,run,iconName,iconOnly=false){
  const button=ui('button');button.type='button';button.onclick=run;
  if(iconName)button.append(icon(iconName));
  if(iconOnly){button.title=label;button.setAttribute('aria-label',label);}
  else button.append(ui('span',label));
  return button;
}

export function thumbnail(media){
  const frame=ui('span',null,'media-thumb');
  frame.append(icon(media?.live?'media-live':'media-video'));
  if(!/^[\w-]{11}$/.test(media?.videoId||''))return frame;
  const image=ui('img');image.alt='';image.loading='lazy';image.decoding='async';image.width=320;image.height=180;
  image.referrerPolicy='no-referrer';
  image.addEventListener('error',()=>image.remove(),{once:true});
  image.src='https://i.ytimg.com/vi/'+media.videoId+'/mqdefault.jpg';
  frame.append(image);return frame;
}

const platform={video:'YouTube',livestream:'YouTube Live',hls:'HLS',dash:'DASH',webrtc:'WebRTC',
  direct:'Video từ URL',web:'Trang nhúng'};
export function mediaLabel(item){
  const seconds=Math.floor(item?.duration||0);
  return [platform[item?.type],seconds>0?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):null]
    .filter(Boolean).join(' · ');
}

export function createCinemaQueue(list,{vote,remove,pin,play,replace}){
  const rows=new Map();
  return ({items,activity,personal,admin,host,locked,pinned,hostItems})=>{
    const activeIds=new Set(items.map(item=>item.id));
    for(const [id,row] of rows){
      if(activeIds.has(id))continue;
      row.node.remove();rows.delete(id);
    }
    items.forEach((item,index)=>{
      let row=rows.get(item.id);
      if(!row){
        const node=ui('li',null,'queue-card');node.dataset.mediaId=item.id;
        const content=ui('div',null,'queue-card-body');
        const mark=ui('small',null,'queue-position'),title=ui('strong'),meta=ui('small'),description=ui('p');
        const priority=ui('small','Đạt 40% bình chọn','queue-priority');
        const actions=ui('div',null,'queue-card-actions');
        const ballot=control('Ưu tiên',()=>vote(item.id,ballot.getAttribute('aria-pressed')!=='true'),'queue-vote');
        const next=control('Ưu tiên quản trị',()=>pin(item.id,next.getAttribute('aria-pressed')!=='true'),'queue-pin',true);
        const now=control('Phát ngay',()=>play(item.id,keep.checked),'queue-next',true);
        const keep=ui('input');keep.type='checkbox';
        const keepLabel=ui('label','Giữ nội dung cũ');keepLabel.prepend(keep);
        const hostPlay=control('Thay nội dung của chủ phòng trước',()=>replace(item),'queue-next',true);
        const trash=control('Xóa khỏi hàng chờ',()=>remove(item.id),'queue-trash',true);
        trash.classList.add('queue-trash');
        actions.append(ballot,next,now,keepLabel,hostPlay);
        content.append(mark,title,meta,description,actions,priority);
        node.append(thumbnail(item),content,trash);
        row={node,mark,title,meta,description,priority,ballot,next,now,keepLabel,hostPlay,trash};rows.set(item.id,row);
      }
      const fingerprint=JSON.stringify([index,item,pinned,activity.nextId===item.id,activity.counts?.[item.id],
        activity.percentages?.[item.id],activity.priority?.[item.id],personal.eligible,personal.vote===item.id,
        admin,host,locked,hostItems.includes(item.id)]);
      if(list.children[index]!==row.node)list.insertBefore(row.node,list.children[index]??null);
      if(row.fingerprint===fingerprint)return;
      row.fingerprint=fingerprint;
      row.mark.textContent=pinned===item.id?'Quản trị chọn phát tiếp':activity.nextId===item.id?'Tiếp theo':`Vị trí ${index+1}`;
      row.title.textContent=item.title||'Nội dung chưa đặt tên';
      row.meta.textContent=[mediaLabel(item),item.submittedBy&&`Đề xuất bởi ${item.submittedBy}`].filter(Boolean).join(' · ');
      row.description.textContent=item.description||'';row.description.hidden=!item.description;
      const stats=queueVoteLabel(activity,item.id),selected=personal.vote===item.id;
      const label=selected?'Rút phiếu ưu tiên':'Bỏ phiếu ưu tiên';
      row.ballot.querySelector('span').textContent=stats;
      row.ballot.title=label;
      row.ballot.setAttribute('aria-label',`${label} · ${row.title.textContent} · ${stats}`);
      row.ballot.setAttribute('aria-pressed',String(selected));
      row.priority.hidden=!activity.priority?.[item.id];
      row.ballot.disabled=!personal.eligible;
      row.next.hidden=row.now.hidden=row.keepLabel.hidden=!admin;
      row.next.setAttribute('aria-pressed',String(pinned===item.id));
      row.hostPlay.hidden=!hostItems.includes(item.id);
      row.trash.hidden=!admin&&(!host||locked||pinned===item.id);
    });
  };
}

export function createCinemaPoll(root,send){
  let last='',draft=false,model;
  let timer=null;
  const updateClock=()=>{
    if(!timer||timer.closest('.hidden'))return;
    const left=Math.max(0,Math.ceil((Number(timer.dataset.end)-model.now())/1000));
    const value=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
    if(timer.textContent!==value)timer.textContent=value;
  };
  setInterval(updateClock,250);
  function createDraft(){
    draft=true;
    const form=ui('form',null,'poll-draft');
    const field=(text,element)=>{const wrapper=ui('label',text);wrapper.append(element);return wrapper;};
    const question=ui('textarea');question.required=true;question.maxLength=180;question.rows=2;
    const options=ui('div',null,'poll-form-options'),correct=ui('select');
    const rows=[];
    const syncOptions=()=>{
      const value=correct.value;correct.replaceChildren(new Option('Không chọn đáp án đúng',''));
      rows.forEach((row,i)=>{
        row.label.textContent='Phương án '+(i+1);
        row.remove.disabled=rows.length<=2;
        correct.add(new Option('Phương án '+(i+1),String(i)));
      });
      correct.value=rows.some((_,i)=>String(i)===value)?value:'';
      add.disabled=rows.length>=8;
    };
    function addOption(){
      if(rows.length>=8)return;
      const input=ui('input');input.required=true;input.maxLength=100;
      const label=ui('span'),wrapper=ui('label');wrapper.append(label,input);
      const line=ui('div',null,'poll-form-option');
      const remove=control('Xóa phương án',()=>{
        const index=rows.findIndex(row=>row.input===input);
        rows.splice(index,1);line.remove();syncOptions();correct.value='';
      },'queue-trash',true);
      rows.push({input,label,remove});line.append(wrapper,remove);options.append(line);syncOptions();
    }
    const add=control('Thêm phương án',addOption,'media-add');
    addOption();addOption();
    const duration=ui('input');duration.type='number';duration.min=15;duration.max=3600;duration.value=120;duration.required=true;
    const final=ui('input');final.type='checkbox';
    const actions=ui('div',null,'queue-card-actions');
    const submit=ui('button','Bắt đầu bình chọn','primary');submit.type='submit';
    actions.append(submit,control('Hủy',()=>{draft=false;last='';draw(model);}));
    form.append(field('Câu hỏi',question),options,add,field('Thời gian bình chọn (giây)',duration),
      field('Đáp án đúng',correct),field('Khóa câu trả lời sau khi gửi',final),actions);
    form.onsubmit=async event=>{
      event.preventDefault();submit.disabled=true;
      const response=await send({action:'start',question:question.value,options:rows.map(row=>row.input.value),
        duration:duration.valueAsNumber,correct:correct.value===''?null:Number(correct.value),final:final.checked});
      submit.disabled=false;
      if(response?.ok){draft=false;last='';draw(model);}
    };
    root.replaceChildren(form);question.focus();
  }
  function draw(next){
    model=next;
    if(draft&&model.manage&&(!model.poll||['Completed','Cancelled'].includes(model.poll.status)))return;
    draft=false;
    const {poll,manage,eligible,answer}=model;
    const key=JSON.stringify([poll,manage,eligible,answer]);
    if(last===key)return;
    last=key;timer=null;root.replaceChildren();
    const done=!poll||['Completed','Cancelled'].includes(poll.status);
    if(!poll||poll.status==='Cancelled'){
      const empty=ui('div',null,'poll-empty');
      empty.append(icon('cinema-poll'),ui('strong',poll?'Bình chọn đã hủy':'Chưa có bình chọn'));
      root.append(empty);
    }else{
      const active=poll.status==='Active',results=poll.results;
      const heading=ui('div',null,'poll-heading');
      heading.append(ui('h3',poll.question),ui('small',`Bình chọn của ${poll.creator}`));
      if(active){
        timer=ui('time');timer.dataset.end=poll.endsAt;heading.append(timer);
      }
      root.append(heading);
      poll.options.forEach((text,index)=>{
        if(active){
          const option=control(text,()=>send({action:'vote',id:poll.id,answer:index}),'queue-vote');
          option.classList.add('poll-answer');
          option.setAttribute('aria-pressed',String(index===answer));
          option.disabled=!eligible||poll.final&&answer!==null;
          root.append(option);
        }else{
          const row=ui('div',null,'poll-result');
          row.append(ui('span',text));
          if(poll.correct===index){row.classList.add('correct');row.append(ui('small','Đáp án đúng'));}
          if(results){
            const count=results.counts[index],percent=results.percentages[index];
            const bar=ui('progress');bar.value=count;bar.max=results.total||1;bar.setAttribute('aria-label',text);
            row.append(ui('small',`${count} phiếu · ${percent.toLocaleString('vi-VN')}%`),bar);
          }
          root.append(row);
        }
      });
      if(results)root.append(ui('small',`${results.total} người đã trả lời`,'poll-status'));
      else if(!active)root.append(ui('small','Đã đóng phiếu. Đang chờ công bố kết quả.','poll-status'));
      else if(answer!==null)root.append(ui('small','Đã ghi nhận lựa chọn của bạn.','poll-status'));
      if(manage&&!done){
        const actions=ui('div',null,'queue-card-actions');
        const addAction=(label,action)=>actions.append(control(label,()=>send({action,id:poll.id})));
        if(active)addAction('Kết thúc bình chọn','close');
        if(poll.status==='VotingClosed')addAction('Công bố kết quả','publish');
        if(poll.status==='ResultsPublished'&&poll.hasAnswer)addAction('Công bố đáp án','reveal');
        if(['ResultsPublished','AnswerRevealed'].includes(poll.status))addAction('Hoàn tất','complete');
        if(active||poll.status==='VotingClosed')addAction('Hủy bình chọn','cancel');
        root.append(actions);
      }
    }
    if(done&&manage)root.append(control('Tạo bình chọn',createDraft,'media-add'));
    updateClock();
  }
  draw.reset=()=>{draft=false;last='';};
  return draw;
}
