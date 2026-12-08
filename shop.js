import {randomUUID} from 'node:crypto';
import {EVENT_ITEMS} from './public/js/event-items.js';

const bundles={
  formal_jacket:['formal_jacket','formal_pants'],
  mu_kit_home:['mu_kit_home','mu_shorts_home'],
  mu_kit_away:['mu_kit_away','mu_shorts_away']
};
const bundle=id=>Object.hasOwn(bundles,id)?bundles[id]:[id];
const LEGACY_STARTER_BALANCE=100;

export function createShop({state,persist,isPrivileged,prices={}}){
  const priced=(id,name,category,defaultPrice,outfitId=id)=>{
    const configured=Object.hasOwn(prices,id)?prices[id]:null;
    const price=Number.isSafeInteger(configured)&&configured>0?configured:defaultPrice;
    return {id,name,category,outfitId,price,available:true};
  };
  const catalog=[
    ...[['formal_jacket','Bộ vest',70],['formal_shoes','Giày tây',40],['formal_tie','Cà vạt',10]]
      .map(([id,name,price])=>priced(id,name,'formal',price,'formal')),
    ...[2023,2024,2025].map(year=>priced(`t1_jersey_${year}`,`World T1 Jersey ${year}`,'jersey',100)),
    ...[2023,2024,2025].map(year=>({id:`t1_jacket_${year}`,name:`World T1 Jacket ${year}`,
      category:'jacket',price:null,available:false,upcoming:true})),
    ...[['home','Home'],['away','Away']].map(([side,label])=>({id:`mu_kit_${side}`,
      name:`Manchester United ${label} Kit`,category:'football',outfitId:`mu_kit_${side}`,
      price:40,originalPrice:70,available:true}))
  ];
  const privilegedItems=[...new Set(catalog.filter(item=>!item.upcoming).flatMap(item=>bundle(item.id))
    .concat(EVENT_ITEMS.map(item=>item.id)))];
  const byId=new Map(catalog.map(item=>[item.id,item]));

  function start(account){
    const id=account.profileId;
    const previous=state.wallets[id];
    // Older versions seeded 100 Xu without a reward entry or transaction log.
    const legacyStarter=previous?.coins===LEGACY_STARTER_BALANCE&&
      (!previous.startingReward||previous.startingReward.legacy===true)&&!previous.transactions?.length;
    if(previous?.startingReward&&!legacyStarter)return;
    const amount=legacyStarter&&!isPrivileged(account)?80:50;
    const startingReward=legacyStarter?{amount,migratedFrom:LEGACY_STARTER_BALANCE,migratedAt:Date.now()}:
      previous?{legacy:true}:{amount,grantedAt:Date.now()};
    state.wallets[id]={...previous,coins:legacyStarter?amount:(previous?.coins??amount),
      ownedItems:previous?.ownedItems??[],transactions:previous?.transactions??[],startingReward};
    try{persist();}catch(error){
      if(previous)state.wallets[id]=previous;
      else delete state.wallets[id];
      throw error;
    }
  }

  function view(account){
    const wallet=state.wallets[account.profileId];
    const purchasedItems=[...new Set((wallet?.ownedItems??[]).filter(id=>!byId.get(id)?.upcoming).flatMap(bundle))];
    return {coins:wallet?.coins??0,walletRevision:wallet?.transactions?.length??0,purchasedItems,
      ownedItems:isPrivileged(account)?[...new Set([...purchasedItems,...privilegedItems])]:purchasedItems};
  }

  function purchase(account,itemId){
    const item=byId.get(itemId);
    if(!item)return {ok:false,error:'INVALID_ITEM'};
    if(item.upcoming)return {ok:false,error:'ITEM_UNAVAILABLE'};
    if(view(account).ownedItems.includes(item.id))return {ok:true,alreadyOwned:true,...view(account)};
    if(!item.available)return {ok:false,error:'ITEM_UNAVAILABLE'};
    const id=account.profileId,wallet=state.wallets[id];
    if(!wallet)return {ok:false,error:'AUTH_REQUIRED'};
    if(wallet.coins<item.price)return {ok:false,error:'INSUFFICIENT_COINS'};
    const items=bundle(item.id);
    state.wallets[id]={...wallet,coins:wallet.coins-item.price,
      ownedItems:[...new Set([...wallet.ownedItems,...items])],
      transactions:[...(wallet.transactions??[]),{id:randomUUID(),type:'purchase',itemId,amount:item.price,createdAt:Date.now()}]};
    try{persist();}catch{
      state.wallets[id]=wallet;
      return {ok:false,error:'PERSISTENCE_FAILED'};
    }
    return {ok:true,...view(account),bundle:items};
  }

  function stageRewards(account,grants){
    const wallet=state.wallets[account.profileId];
    if(!wallet)throw Error('WALLET_UNAVAILABLE');
    const next={...wallet,transactions:[...(wallet.transactions??[])]};
    const recorded=new Set(next.transactions.map(transaction=>transaction.id));
    for(const grant of grants){
      if(recorded.has(grant.id))continue;
      if(grant.itemId){
        if(!byId.get(grant.itemId)?.available)throw Error('INVALID_REWARD');
        next.ownedItems=[...new Set([...(next.ownedItems??[]),...bundle(grant.itemId)])];
      }else{
        if(!Number.isSafeInteger(grant.amount)||grant.amount<1||!Number.isSafeInteger(next.coins+grant.amount))throw Error('INVALID_REWARD');
        next.coins+=grant.amount;
      }
      next.transactions.push({...grant,type:'progression_reward'});recorded.add(grant.id);
    }
    return next;
  }

  return {catalog,start,view,purchase,stageRewards};
}
