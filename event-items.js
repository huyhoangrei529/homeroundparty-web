export const EVENT_ITEMS = Object.freeze([
  {id:'t1_glasses', name:'Kính gọng tròn', preview:'glasses'},
  {id:'t1_flag', name:'Cờ cầm tay T1', preview:'flag'},
  {id:'t1_wheelchair', name:'Xe lăn T1', preview:'wheelchair'}
]);
export const CHAIR_LIMIT = 3;
export const CHAIR_SEAT_TOP = .65;
export const CHAIR_REAR_RADIUS = .385;
export const CHAIR_CASTER_RADIUS = .124;
export const CHAIR_HALF_TRACK = .46;
export const CHAIR_COLLISION_RADIUS = .75;
export const PORTAL_RADIUS = 1.18;
export const PORTAL_DROP = 2.55;
export const PORTAL_START = -1.26;
export const PORTAL_END = 1.36;
export const PORTAL_OPEN_MS = 650;
export const PORTAL_TRAVEL_MS = 1800;
export const PORTAL_CLOSE_MS = 950;
export const PORTAL_TOTAL_MS = PORTAL_OPEN_MS + PORTAL_TRAVEL_MS + PORTAL_CLOSE_MS;
export const FLAG_WAVE_MS = 5300;

const clamp01 = value => Math.max(0,Math.min(1,value));
export const smooth = value => { const t=clamp01(value); return t*t*(3-2*t); };

export function portalFrame(elapsed,portal={}){
  const travel=clamp01((elapsed-PORTAL_OPEN_MS)/PORTAL_TRAVEL_MS);
  const progress=smooth(travel);
  const {type='vertical',phase='arrival',distance=PORTAL_END}=portal;
  const horizontal=type==='horizontal',returning=phase==='return';
  const start=horizontal?(returning?0:PORTAL_DROP):(returning?-distance:PORTAL_START);
  const end=horizontal?(returning?-PORTAL_DROP:0):(returning?-PORTAL_START:PORTAL_END);
  const offset=start+(end-start)*progress;
  const closing=clamp01((elapsed-PORTAL_OPEN_MS-PORTAL_TRAVEL_MS)/PORTAL_CLOSE_MS);
  const size=smooth(elapsed/PORTAL_OPEN_MS) *
    (1-smooth(closing));
  return {offset,size,travel:offset-start,speed:(end-start)*6*travel*(1-travel)/(PORTAL_TRAVEL_MS/1000),
    roll:horizontal?0:offset-start,rotation:horizontal?elapsed*.00048:smooth(closing)*1.2,
    closing,finished:elapsed>=PORTAL_TOTAL_MS};
}

export const EVENT_PERMISSIONS=Object.freeze({open:'Mở vật phẩm',schedule:'Hẹn giờ mở',
  duration:'Đặt thời hạn',edit:'Sửa lịch',end:'Hủy lịch hoặc kết thúc'});
export const EVENT_TIME_ZONE='Asia/Ho_Chi_Minh';

export function eventStatus(schedule,now=Date.now()){
  if(!schedule||schedule.endedAt)return 'closed';
  if(now<schedule.startsAt)return 'scheduled';
  return now<schedule.expiresAt?'active':'expired';
}

export function eventWindow(input,now,current){
  const start=input?.start==='now'?now:input?.start==='keep'?current?.startsAt:input?.startsAt;
  const {unit,amount,expiresAt}=input?.duration??{};
  const end=input?.duration===undefined&&current
    ?start+(current.expiresAt-current.startsAt)
    :unit==='days'?expiresAt
    :Number.isSafeInteger(amount)&&amount>0
      ?start+amount*(unit==='minutes'?60000:unit==='hours'?3600000:NaN):NaN;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||!Number.isFinite(new Date(end).getTime())||
      end<=start||end<=now||(input?.start==='scheduled'&&start<=now))return null;
  if(!['now','keep','scheduled'].includes(input?.start))return null;
  return {startsAt:start,expiresAt:end};
}

export function flagWaveFrame(elapsed){
  const rise=smooth((elapsed-270)/950);
  const lower=smooth((elapsed-4420)/880);
  const t=clamp01((elapsed-1220)/2870);
  const strength=smooth(t*8)*smooth((1-t)*8);
  const oscillation=Math.sin(t*Math.PI*7)*strength;
  return {lift:rise*(1-lower),sweep:oscillation,prepare:smooth(elapsed/500)*(1-lower)};
}
