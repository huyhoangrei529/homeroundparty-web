export const POSTURE_ACTIONS = ['prone', 'chest', 'floor'];
export const POSTURE_DURATION = {prone: 1680, floor: 870, standing: 870};
export const PRONE_RISE_MS = 2160;
export const CHEST_FADE = 680;
export const CRAWL_SPEED = 1.45;
export const CRAWL_STRIDE = 1.16;
export const smoothPose = t => {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
};

export function postureTimeline(previous, target, time, delay = 0) {
  const from = postureTarget(previous);
  const steps = [];
  if (from !== 'standing' && target !== 'standing') {
    const duration=from==='prone'?PRONE_RISE_MS:POSTURE_DURATION.standing;
    steps.push({from, to: 'standing', start: time, end: time + duration});
    time += duration;
  }
  const start = time + delay;
  const source=steps.length?'standing':from;
  const duration=source==='prone'&&target==='standing'?PRONE_RISE_MS:POSTURE_DURATION[target];
  steps.push({from:source, to: target, start, end: start + duration});
  return steps;
}

export const postureTarget = steps => steps?.at(-1)?.to ?? 'standing';
export const postureBusy = (steps, now) => (steps?.at(-1)?.end ?? 0) > now;
export function activePostureStep(steps,now){
  return steps?.find(step=>step.start<=now&&now<step.end);
}

// Time, pelvis height (fraction of standing height), pitch, reach,
// wrist elevation, floor-hand weight, knee-hand weight.
const PRONE_ENTRY = [
  [0,1,0,0,.89,0,0],
  [.20,.62,.25,.19,.55,.22,0],
  [.40,.39,.92,.53,.22,.85,0],
  [.53,.34,1.16,.59,.102,1,0],
  [.76,.37,1.43,.59,.102,1,0],
  [1,.335,Math.PI/2,.59,.102,1,0]
];
const PRONE_RECOVERY = [
  [0,.335,Math.PI/2,.59,.102,1,0],
  [.13,.335,Math.PI/2,.55,.102,1,0],
  [.31,.42,1.32,.55,.102,1,0],
  [.49,.45,1.08,.53,.102,1,0],
  [.60,.50,1.08,.38,.27,0,1],
  [.79,.72,1.04,.30,.46,0,1],
  [.88,.88,.88,.20,.68,0,.92],
  [.94,.97,.57,.10,.80,0,.50],
  [1,1,0,0,.89,0,0]
];
export function sampleProneTransition(entering,t){
  const track=entering?PRONE_ENTRY:PRONE_RECOVERY;
  const i=track.findIndex(frame=>frame[0]>t);
  const end=track[i<0?track.length-1:i],start=track[Math.max(0,(i<0?track.length:i)-1)];
  const blend=end===start?0:smoothPose((t-start[0])/(end[0]-start[0]));
  const [pelvis,pitch,reach,wristY,floorHands,kneeHands]=start.slice(1)
    .map((value,index)=>value+(end[index+1]-value)*blend);
  return {pelvis,pitch,reach,wristY,floorHands,kneeHands};
}
export function samplePosture(steps, now) {
  let prone = 0, floor = 0;
  for (const {from, to, start, end} of steps ?? []) {
    const amount = smoothPose((now - start) / (end - start));
    prone = from === 'prone' ? 1 - amount : to === 'prone' ? amount : 0;
    floor = from === 'floor' ? 1 - amount : to === 'floor' ? amount : 0;
    if (now < end) break;
  }
  return {prone, floor};
}

export function postureClear(posture, x, z, heading, blocked) {
  const points = posture === 'prone' ? [[-.80,.27],[-.42,.30],[0,.36],[.44,.37],[.82,.27],[1.02,.20]]
    : posture === 'floor' ? [[-.06,.28],[.16,.35],[.50,.28],[.73,.25]] : [[0,.31]];
  const sin = Math.sin(heading), cos = Math.cos(heading);
  return points.every(([distance, radius]) => !blocked(x + sin * distance, z + cos * distance, radius));
}

export function crawlRouteClear(x, z, rotation, targetX, targetZ, targetRotation, blocked) {
  const angle = Math.atan2(Math.sin(targetRotation - rotation), Math.cos(targetRotation - rotation));
  const steps = Math.max(1, Math.ceil(Math.hypot(targetX - x, targetZ - z) / .11), Math.ceil(Math.abs(angle) / .12));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!postureClear('prone', x + (targetX - x) * t, z + (targetZ - z) * t, rotation + angle * t, blocked)) return false;
  }
  return true;
}
