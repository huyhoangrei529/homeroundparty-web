export const T1_CINEMA_ID='t1';
export const T1_CINEMA_MAX_PLAYERS=120;
export const T1_ACTIONS=Object.freeze({
  t1Shh:{label:'F — Shh!',duration:3350},
  t1Keria:{label:'K — Keria',duration:3850},
  t1Oner:{label:'O — Oner',duration:3850},
  t1Zeus:{label:'Z — Zeus',duration:3850}
});
export const isT1Action=action=>typeof action==='string'&&Object.hasOwn(T1_ACTIONS,action);

export function t1CinemaSettings(saved){
  return {open:saved?.open===true,actionsEnabled:saved?.actionsEnabled===true,
    actions:Object.fromEntries(Object.keys(T1_ACTIONS).map(id=>[id,saved?.actions?.[id]===true]))};
}

export function t1ActionEnabled(settings,id){
  return settings?.open===true&&settings.actionsEnabled===true&&isT1Action(id)&&settings.actions?.[id]===true;
}
