export const TOWER_FACES=['north','east','south','west'];
export const TOWER_DEFAULT_ID='tF8nTlXTsRQ';
export const TOWER_DEFAULT_STARTS={north:2520,east:7620,south:18540,west:16200};

export function parseTowerTime(text){
  const match=/^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(String(text??'').trim());
  return match?Number(match[1])*3600+Number(match[2])*60+Number(match[3]):null;
}

export function towerTargets(state,face){
  if(face==='all')return TOWER_FACES;
  if(!TOWER_FACES.includes(face))return [];
  const group=state.faces[face].group;
  return group?TOWER_FACES.filter(side=>state.faces[side].group===group):[face];
}
