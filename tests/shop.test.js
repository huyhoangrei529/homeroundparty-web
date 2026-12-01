import test from 'node:test';
import assert from 'node:assert/strict';
import {createShop} from '../shop.js';

const account={profileId:'google_shop_test'};

test('wallet reward and MU purchase persist with one deduction and one transaction',()=>{
  let saved='',state={wallets:{}};
  const build=()=>createShop({state,persist:()=>{saved=JSON.stringify(state);},isPrivileged:()=>false});
  let shop=build();
  shop.start(account);
  shop.start(account);
  assert.equal(shop.view(account).coins,80);
  assert.equal(shop.view(account).walletRevision,0);
  for(const id of ['mu_kit_home','mu_kit_away']){
    const item=shop.catalog.find(item=>item.id===id);
    assert.equal(item.price,40);
    assert.equal(item.originalPrice,70);
  }
  assert.equal(shop.purchase(account,'mu_kit_home').walletRevision,1);
  state=JSON.parse(saved);
  shop=build();
  shop.start(account);
  assert.equal(shop.view(account).coins,40);
  assert.deepEqual(shop.view(account).ownedItems,['mu_kit_home','mu_shorts_home']);
  const duplicate=shop.purchase(account,'mu_kit_home');
  assert.equal(duplicate.alreadyOwned,true);
  assert.equal(duplicate.walletRevision,1);
  assert.equal(shop.purchase(account,'t1_jersey_2023').error,'INSUFFICIENT_COINS');
  assert.equal(JSON.parse(saved).wallets[account.profileId].transactions.length,1);
  assert.equal(shop.purchase(account,'mu_kit_away').coins,0);
  assert.equal(shop.view(account).walletRevision,2);
});

test('role entitlements are independent of purchased gear and failed purchases roll back',()=>{
  let admin=false,unwritable=false;
  const state={wallets:{[account.profileId]:{coins:123,ownedItems:['formal_jacket','t1_jacket_2023']}}};
  const shop=createShop({state,isPrivileged:()=>admin,prices:{formal_shoes:20,t1_jacket_2023:1},persist(){
    if(unwritable)throw Error('Unable to save');
  }});
  shop.start(account);
  assert.equal(shop.view(account).coins,123);
  unwritable=true;
  assert.equal(shop.purchase(account,'formal_shoes').error,'PERSISTENCE_FAILED');
  assert.equal(shop.view(account).coins,123);
  assert.deepEqual(shop.view(account).purchasedItems,['formal_jacket','formal_pants']);
  assert.equal(shop.purchase(account,'t1_jacket_2023').error,'ITEM_UNAVAILABLE');
  admin=true;
  assert.ok(shop.catalog.filter(item=>!item.upcoming).every(item=>shop.view(account).ownedItems.includes(item.id)));
  assert.ok(shop.catalog.filter(item=>item.upcoming).every(item=>!shop.view(account).ownedItems.includes(item.id)));
  assert.ok(shop.view(account).ownedItems.includes('t1_wheelchair'));
  assert.equal(shop.purchase(account,'t1_jacket_2023').error,'ITEM_UNAVAILABLE');
  admin=false;
  assert.deepEqual(shop.view(account).ownedItems,['formal_jacket','formal_pants']);
  assert.equal(shop.view(account).coins,123);
});

test('the catalog uses the new default prices and privileged accounts keep their existing reward policy',()=>{
  let privileged=true;
  const state={wallets:{}};
  const shop=createShop({state,persist(){},isPrivileged:()=>privileged});
  const expected={formal_jacket:70,formal_tie:10,formal_shoes:40,
    t1_jersey_2023:100,t1_jersey_2024:100,t1_jersey_2025:100};
  for(const [id,price] of Object.entries(expected)){
    const item=shop.catalog.find(item=>item.id===id);
    assert.equal(item.price,price);
    assert.equal(item.available,true);
  }
  shop.start(account);
  assert.equal(shop.view(account).coins,50);
  privileged=false;
  shop.start(account);
  assert.equal(shop.view(account).coins,50);
  assert.equal(shop.purchase(account,'formal_shoes').coins,10);
});

test('only untouched legacy 100 Xu starter balances migrate, once, at the rate for the account role',()=>{
  const player={profileId:'google_legacy_player'};
  const owner={profileId:'google_legacy_owner'};
  const previousPurchase={coins:40,ownedItems:['mu_kit_home']};
  const withActivity={coins:100,ownedItems:[],transactions:[{type:'reward',amount:20}],startingReward:{legacy:true}};
  const withReward={coins:100,ownedItems:[],startingReward:{amount:80,grantedAt:123}};
  let saves=0;
  const state={wallets:{
    [player.profileId]:{coins:100,ownedItems:[]},
    [owner.profileId]:{coins:100,ownedItems:['formal_jacket'],startingReward:{legacy:true}},
    google_previous_purchase:previousPurchase,google_with_activity:withActivity,google_with_reward:withReward
  }};
  const shop=createShop({state,persist:()=>{saves++;},isPrivileged:account=>account.profileId===owner.profileId});
  for(const account of [player,owner]){
    shop.start(account);
    shop.start(account);
    assert.equal(state.wallets[account.profileId].startingReward.migratedFrom,100);
  }
  assert.equal(saves,2);
  assert.equal(shop.view(player).coins,80);
  assert.equal(shop.view(owner).coins,50);
  assert.deepEqual(shop.view(owner).purchasedItems,['formal_jacket','formal_pants']);
  shop.start({profileId:'google_previous_purchase'});
  assert.equal(state.wallets.google_previous_purchase.coins,40);
  assert.deepEqual(state.wallets.google_previous_purchase.ownedItems,previousPurchase.ownedItems);
  shop.start({profileId:'google_with_activity'});
  shop.start({profileId:'google_with_reward'});
  assert.equal(state.wallets.google_with_activity,withActivity);
  assert.equal(state.wallets.google_with_reward,withReward);
});
