const DAY=86_400_000,VIETNAM_OFFSET=7*3_600_000;
const XP_PER_LEVEL=50,DAILY_REWARD=10,LEVEL_REWARD=5,CHECKPOINT=15_000;

export const DAILY_MISSIONS=[
  ['login','Đăng nhập hằng ngày','Đăng nhập Google để điểm danh.','mission-login',1,5],
  ['cinema','Tham gia một phòng chiếu','Vào một rạp chiếu bất kỳ.','cinema-room',1,3],
  ['seat','Chọn một chỗ ngồi','Ngồi vào một ghế còn trống trong rạp.','context-seat',1,2],
  ['chat','Gửi trò chuyện 5 lần','Gửi 5 tin nhắn hợp lệ trong rạp.','contact',5,2],
  ['action','Thực hiện một hành động','Hoàn thành một động tác của nhân vật.','mission-action',1,3],
  ['media','Thêm một nội dung','Gửi một đường dẫn được rạp chấp nhận.','media-add',1,3],
  ['icu','Tham gia phòng ICU','Đi vào phòng ICU ở rạp T1.','icu-heart',1,2],
  ['meditation','Tham gia thiền tịnh','Hoàn thành một lượt thiền đủ 30 giây.','mission-meditation',1,5],
  ['attendance','Ở lại cùng bạn bè','Tích lũy 10 phút trong các phòng chiếu.','mission-clock',600_000,5]
].map(([id,name,description,icon,target,xp])=>({id,name,description,icon,target,xp}));
const byId=new Map(DAILY_MISSIONS.map(mission=>[mission.id,mission]));
const dailyMax=DAILY_MISSIONS.reduce((total,mission)=>total+mission.xp,0);
const levelOf=xp=>1+Math.floor(xp/XP_PER_LEVEL);

export function missionPeriod(now){
  const start=Math.floor((now+VIETNAM_OFFSET)/DAY)*DAY-VIETNAM_OFFSET;
  return {key:new Date(start+VIETNAM_OFFSET).toISOString().slice(0,10),start,end:start+DAY};
}

export function configureMilestones(input,catalog){
  if(!Array.isArray(input))throw Error('MISSION_MILESTONES must be an array');
  const ids=new Set(),items=new Map(catalog.filter(item=>item.available).map(item=>[item.id,item]));
  return input.map(entry=>{
    const {milestoneId:id,requiredLevel:level,rewardType:type,rewardAmount:amount,rewardItemId:itemId}=entry??{};
    if(typeof id!=='string'||!/^[\w-]{1,64}$/.test(id)||ids.has(id)||!Number.isSafeInteger(level)||level<1||
      !(type==='coins'&&Number.isSafeInteger(amount)&&amount>0||type==='item'&&items.has(itemId)))throw Error('Invalid mission milestone');
    ids.add(id);
    return {id,level,type,...(type==='coins'?{amount,title:`${amount} Xu`}:{itemId,title:items.get(itemId).name})};
  }).sort((a,b)=>a.level-b.level);
}

const freshDay=key=>({key,progress:{},xp:0,bonus:false,chatIds:[]});

export function createMissions({state,shop,persist,milestones=[],notify,clock=Date.now}){
  const records=state.missions??={},attendance=new Map(),membership=new Map(),closedAttendance=new Map();
  let batch=null;

  function snapshot(account,now=clock()){
    const period=missionPeriod(now),record=records[account.profileId],day=record?.day?.key===period.key?record.day:freshDay(period.key);
    const totalXp=record?.totalXp??0,entry=attendance.get(account.profileId);
    return {serverTime:now,resetAt:period.end,day:period.key,totalXp,level:levelOf(totalXp),levelXp:totalXp%XP_PER_LEVEL,xpPerLevel:XP_PER_LEVEL,
      dailyXp:day.xp,dailyMax,dailyReward:DAILY_REWARD,dailyClaimed:day.bonus,coins:shop.view(account).coins,
      attending:Boolean(entry),missions:DAILY_MISSIONS.map(mission=>{
        const progress=day.progress[mission.id]??0;
        const completed=progress>=mission.target;
        const pending=mission.id==='attendance'&&entry&&!completed?Math.max(0,now-Math.max(period.start,entry.cursor)):0;
        return {...mission,progress:completed?progress:Math.min(mission.target-1,progress+pending),completed};
      }),milestones:milestones.map(milestone=>({...milestone,state:record?.claimed.includes(milestone.id)?'claimed':
        record?.unlocked.includes(milestone.id)||levelOf(totalXp)>=milestone.level?'available':'locked'}))};
  }

  function transact(account,id,amount,now,eventId){
    const key=account.profileId,previous=records[key],period=missionPeriod(now);
    if(previous?.day.key>period.key)return false;
    const old=previous?.day.key===period.key?previous.day:freshDay(period.key);
    const mission=byId.get(id),progress=mission?old.progress[id]??0:0;
    if(mission&&(progress>=mission.target||id==='chat'&&eventId&&old.chatIds.includes(eventId)))return false;
    if(!mission&&previous?.day===old&&milestones.every(m=>m.level>levelOf(previous.totalXp)||previous.unlocked.includes(m.id)))return false;
    const day={...old,progress:{...old.progress}};
    const next={totalXp:previous?.totalXp??0,highestRewardedLevel:previous?.highestRewardedLevel??levelOf(previous?.totalXp??0),
      unlocked:[...(previous?.unlocked??[])],claimed:[...(previous?.claimed??[])],day};
    if(mission){
      day.progress[id]=Math.min(mission.target,progress+amount);
      if(id==='chat'&&eventId)day.chatIds=[...old.chatIds,eventId];
      if(day.progress[id]===mission.target){day.xp+=mission.xp;next.totalXp+=mission.xp;}
    }
    const grants=[],level=levelOf(next.totalXp);
    for(let gained=next.highestRewardedLevel+1;gained<=level;gained++){
      grants.push({id:`level:${gained}`,reason:'level',amount:LEVEL_REWARD,createdAt:now});
    }
    next.highestRewardedLevel=Math.max(next.highestRewardedLevel,level);
    for(const m of milestones)if(level>=m.level&&!next.unlocked.includes(m.id))next.unlocked.push(m.id);
    if(!day.bonus&&day.xp===dailyMax){
      day.bonus=true;grants.push({id:`daily:${day.key}`,reason:'daily',amount:DAILY_REWARD,createdAt:now});
    }
    save(account,previous,next,grants);
    if(batch){
      const entry=batch.notifications.get(key)??{account,grants:[]};
      entry.grants.push(...grants);batch.notifications.set(key,entry);
    }else notify?.(account,snapshot(account),grants);
    return true;
  }

  function save(account,previous,next,grants){
    const key=account.profileId,oldWallet=state.wallets[key];
    const wallet=grants.length?shop.stageRewards(account,grants):oldWallet;
    if(batch&&!batch.originals.has(key))batch.originals.set(key,{record:previous,wallet:oldWallet});
    records[key]=next;
    if(grants.length)state.wallets[key]=wallet;
    if(batch)return;
    try{persist();}catch(error){
      if(previous)records[key]=previous;else delete records[key];
      if(grants.length)state.wallets[key]=oldWallet;
      throw error;
    }
  }

  function flush(entry,now){
    while(entry.cursor<now){
      const previous=entry.cursor,end=Math.min(missionPeriod(previous).end,now);
      entry.cursor=end;
      try{transact(entry.account,'attendance',end-previous,end-1);}
      catch(error){entry.cursor=previous;throw error;}
    }
  }

  function flushClosed(account){
    const key=account.profileId,entries=closedAttendance.get(key);
    if(!entries)return;
    for(const entry of entries)flush(entry,entry.end);
    closedAttendance.delete(key);
  }

  function setPresence(account,socketId,eligible,now=clock()){
    if(!eligible){
      const previous=membership.get(socketId);
      if(!previous)return;
      const entry=attendance.get(previous);
      membership.delete(socketId);entry.sockets.delete(socketId);
      if(entry.sockets.size)return;
      attendance.delete(previous);
      const closed=closedAttendance.get(previous)??[];
      closed.push({...entry,end:now});closedAttendance.set(previous,closed);
      flushClosed(entry.account);
      notify?.(entry.account,snapshot(entry.account,now),[]);
      return;
    }
    if(membership.has(socketId))return;
    const key=account.profileId;
    const entry=attendance.get(key)??{account,cursor:now,sockets:new Set()};
    entry.sockets.add(socketId);attendance.set(key,entry);membership.set(socketId,key);
    if(entry.sockets.size===1)notify?.(account,snapshot(account,now),[]);
  }

  function checkpoint(now=clock()){
    const due=new Map();
    for(const entries of closedAttendance.values()){
      for(const entry of entries)due.set(entry,entry.cursor);
    }
    for(const entry of attendance.values()){
      const day=records[entry.account.profileId]?.day,remaining=byId.get('attendance').target-(day?.progress.attendance??0);
      if(now-entry.cursor>=CHECKPOINT||now-entry.cursor>=remaining&&remaining>0||
        entry.cursor<missionPeriod(now).start)due.set(entry,entry.cursor);
    }
    if(!due.size)return;
    const transaction=batch={originals:new Map(),notifications:new Map()};
    try{
      for(const entry of due.keys())flush(entry,entry.end??now);
      if(transaction.originals.size)persist();
      closedAttendance.clear();
    }catch(error){
      for(const [key,previous] of transaction.originals){
        if(previous.record)records[key]=previous.record;else delete records[key];
        state.wallets[key]=previous.wallet;
      }
      for(const [entry,cursor] of due)entry.cursor=cursor;
      throw error;
    }finally{batch=null;}
    for(const {account,grants} of transaction.notifications.values())notify?.(account,snapshot(account,now),grants);
  }

  function claim(account,id){
    const key=account.profileId,now=clock(),milestone=milestones.find(entry=>entry.id===id),previous=records[key];
    if(!milestone||!previous)return {ok:false,error:'MILESTONE_UNKNOWN'};
    if(previous.claimed.includes(id))return {ok:false,error:'MILESTONE_CLAIMED'};
    if(!previous.unlocked.includes(id)&&levelOf(previous.totalXp)<milestone.level)return {ok:false,error:'MILESTONE_LOCKED'};
    const next={...previous,claimed:[...previous.claimed,id]};
    const grant={id:`milestone:${id}`,reason:'milestone',createdAt:now,
      ...(milestone.type==='coins'?{amount:milestone.amount}:{itemId:milestone.itemId})};
    save(account,previous,next,[grant]);notify?.(account,snapshot(account),[grant]);
    return {ok:true,state:snapshot(account)};
  }

  function update(account,id,eventId,now=clock()){
    flushClosed(account);
    const entry=attendance.get(account.profileId);
    if(entry&&entry.cursor<missionPeriod(now).start)flush(entry,missionPeriod(now).start);
    return transact(account,id,id?1:0,now,eventId);
  }

  return {snapshot,record:update,reset:(account,now)=>update(account,null,null,now),setPresence,checkpoint,claim};
}
