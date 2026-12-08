import {ui,icon} from './cinema-panels.js?v=20261207-06';

const clock=(milliseconds,full=false)=>{
  const seconds=Math.max(0,Math.floor(milliseconds/1000));
  const parts=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60];
  return (full?parts:parts.slice(1)).map(part=>String(part).padStart(2,'0')).join(':');
};

export function mountMissionUi(root,{refresh,claim}){
  const get=id=>root.querySelector('#'+id),daily=get('missionDaily'),rewards=get('missionRewards');
  const list=get('missionRows'),milestones=get('missionMilestones');
  const reset=get('missionReset'),attendance={element:null,mission:null};
  let state=null,syncedAt=0,tab='daily',pending=false,key='';
  function setTab(next){
    tab=next;daily.hidden=tab!=='daily';rewards.hidden=tab!=='rewards';
    for(const button of root.querySelectorAll('[data-mission-tab]')){
      button.setAttribute('aria-pressed',String(button.dataset.missionTab===tab));
    }
  }
  for(const button of root.querySelectorAll('[data-mission-tab]'))button.onclick=()=>setTab(button.dataset.missionTab);
  get('refreshMissions').onclick=refresh;
  function countdown(){
    if(!state||root.classList.contains('hidden'))return;
    const elapsed=Math.max(0,performance.now()-syncedAt),time=state.serverTime+elapsed;
    const remaining=clock(state.resetAt-time,true);
    if(reset.textContent!==remaining)reset.textContent=remaining;
    if(attendance.element){
      const mission=attendance.mission;
      const extra=state.attending&&!mission.completed?Math.min(elapsed,Math.max(0,state.resetAt-state.serverTime)):0;
      const limit=mission.completed?mission.target:mission.target-1;
      const label=`${clock(Math.min(limit,mission.progress+extra))} / ${clock(mission.target)}${mission.completed?' · Đã cộng XP':''}`;
      if(attendance.element.textContent!==label)attendance.element.textContent=label;
    }
  }
  setInterval(countdown,250);
  function render(next){
    state=next;syncedAt=performance.now();
    const summary=get('missionSummary');summary.hidden=!next;
    const status=get('missionStatus');status.textContent=next?'':'Đang tải nhiệm vụ…';
    if(!next){key='';list.replaceChildren();milestones.replaceChildren();attendance.element=null;return;}
    attendance.mission=next.missions.find(mission=>mission.id==='attendance');
    const updates=next.missions.map(mission=>mission.id==='attendance'?mission.completed:mission.progress);
    const updateKey=JSON.stringify([next.day,next.totalXp,next.coins,next.dailyClaimed,updates,next.milestones]);
    if(updateKey===key){countdown();return;}
    key=updateKey;
    get('missionLevelBadge').textContent=next.level;
    get('missionLevel').textContent=`Cấp ${next.level}`;
    get('missionXp').textContent=`${next.totalXp.toLocaleString('vi-VN')} điểm kinh nghiệm`;
    get('missionBar').max=next.xpPerLevel;get('missionBar').value=next.levelXp;
    get('missionLevelProgress').textContent=`${next.levelXp}/${next.xpPerLevel} XP đến cấp ${next.level+1}`;
    get('missionDailyAmount').textContent=`${next.dailyReward} Xu`;
    get('missionDailyHint').textContent=next.dailyClaimed?'Đã nhận thưởng hôm nay.':'Hoàn thành cả 9 nhiệm vụ để nhận thưởng.';
    get('missionBalance').textContent=`Số dư ${next.coins.toLocaleString('vi-VN')} Xu`;
    get('missionTotalXp').textContent=`${next.dailyXp}/${next.dailyMax} XP`;
    const completed=next.missions.filter(mission=>mission.completed).length;
    get('missionToday').textContent=`${next.day.slice(8)}-${next.day.slice(5,7)} · ${completed}/${next.missions.length} hoàn thành`;
    attendance.element=null;
    list.replaceChildren(...next.missions.map(mission=>{
      const row=ui('li',null,'mission-row'+(mission.completed?' is-complete':'')),mark=ui('span',null,'mission-mark');
      mark.append(icon(mission.completed?'mission-check':mission.icon));
      const details=ui('div'),progress=ui('small',mission.id==='attendance'?'':
        `${mission.progress}/${mission.target}${mission.completed?' · Đã cộng XP':''}`,'mission-counter');
      if(mission.id==='attendance')attendance.element=progress;
      details.append(ui('strong',mission.name),ui('p',mission.description),progress);
      const xp=ui('span',null,'mission-points');xp.append(ui('b',`+${mission.xp}`),ui('small','XP'));
      row.append(mark,details,xp);return row;
    }));
    milestones.replaceChildren(...next.milestones.map(milestone=>{
      const row=ui('li',null,'mission-row'),details=ui('div'),mark=ui('span',null,'mission-mark');
      const stateLabel={locked:'Chưa mở khóa',available:'Có thể nhận',claimed:'Đã nhận'};
      row.dataset.state=milestone.state;
      mark.append(icon(milestone.state==='claimed'?'mission-check':milestone.state==='locked'?'mission-lock':'mission-gift'));
      details.append(ui('strong',`Cấp ${milestone.level} · ${milestone.title}`),ui('p',stateLabel[milestone.state]));
      row.append(mark,details);
      if(milestone.state==='available'){
        const button=ui('button','Nhận thưởng');button.type='button';
        button.onclick=async()=>{if(pending)return;pending=true;button.disabled=true;
          try{await claim(milestone.id);}finally{pending=false;button.disabled=false;}};
        row.append(button);
      }
      return row;
    }));
    if(!next.milestones.length)milestones.append(ui('li','Chưa có mốc thưởng được công bố.','mission-empty'));
    countdown();
  }
  setTab('daily');
  return {render,setTab,error:message=>{get('missionStatus').textContent=message;},
    updateWallet:coins=>{if(state&&state.coins!==coins)render({...state,coins});}};
}
