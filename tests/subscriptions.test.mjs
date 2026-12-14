import {test} from 'node:test';
import assert from 'node:assert/strict';
import {subscriptionSnapshot,outstandingBalance,renewalDates,subscriptionDates} from '../src/lib/subscriptionRules.js';
const plan={id:'P1',name:'Performance',duration_months:3,price:150000,currency:'MMK',status:'Active'};
const promo={id:'PR1',code:'STRONG20',discount_type:'Percentage',discount_value:20,status:'Active',valid_from:'2026-12-01',valid_until:'2026-12-31'};

test('subscription dates follow plan duration with inclusive expiry',()=>{
 assert.deepEqual(subscriptionDates('2026-12-07',1),{start_date:'2026-12-07',end_date:'2027-01-06'});
 assert.equal(subscriptionDates('2026-12-07',3).end_date,'2027-03-06');
 assert.equal(subscriptionDates('2026-12-07',12).end_date,'2027-12-06');
 assert.equal(subscriptionDates('2028-02-01',1).end_date,'2028-02-29');
 assert.equal(subscriptionDates('2026-01-31',1).end_date,'2026-02-27');
});

test('subscription dates reject invalid dates and plan durations',()=>{
 for(const date of ['', '2026-02-30', 'bad-date'])assert.throws(()=>subscriptionDates(date,1));
 for(const duration of [0,-1,1.5,undefined])assert.throws(()=>subscriptionDates('2026-12-07',duration));
});
test('snapshot preserves purchase price and discount',()=>{
 const snapshot=subscriptionSnapshot(plan,promo,'2026-12-03');
 assert.equal(snapshot.final_price,120000);assert.equal(snapshot.discount_amount,30000);
 const changedPlan={...plan,price:200000};assert.equal(subscriptionSnapshot(changedPlan,null,'2026-12-03').base_price,200000);assert.equal(snapshot.base_price,150000);
});
test('invalid promotions and inactive plans are rejected',()=>{
 assert.throws(()=>subscriptionSnapshot(plan,promo,'2027-01-01'));
 assert.throws(()=>subscriptionSnapshot({...plan,status:'Inactive'},null,'2026-12-03'));
});
test('fixed discounts cannot make the subscription price negative',()=>{
 assert.equal(subscriptionSnapshot(plan,{...promo,discount_type:'Fixed',discount_value:200000},'2026-12-03').final_price,0);
});
test('balance counts only payments for the matching subscription',()=>{
 assert.equal(outstandingBalance({id:'S1',final_price:150000},[{subscription_id:'S1',amount:50000},{subscription_id:'S2',amount:100000}]),100000);
});
test('renewal starts after inclusive expiry and handles month boundaries',()=>{
 assert.deepEqual(renewalDates('2026-12-31',1),{start_date:'2027-01-01',end_date:'2027-01-31'});
 assert.deepEqual(renewalDates('2026-01-30',1),{start_date:'2026-01-31',end_date:'2026-02-27'});
});
test('registration fees are snapshotted once and renewal excludes them',()=>{
 const priced={...plan,registration_fee:10000,facilities:'Gym and pool',tier:'Premium'};
 const purchase=subscriptionSnapshot(priced,promo,'2026-12-03');
 assert.equal(purchase.final_price,130000);assert.equal(purchase.registration_fee_snapshot,10000);assert.equal(purchase.facilities_snapshot,'Gym and pool');
 assert.equal(subscriptionSnapshot(priced,null,'2026-12-03',{renewal:true}).final_price,150000);
});
test('promotion plan restrictions and caps are checked before purchase',()=>{
 assert.throws(()=>subscriptionSnapshot(plan,{...promo,plan_id:'another'},'2026-12-03'),/different plan/);
 assert.throws(()=>subscriptionSnapshot(plan,{...promo,max_uses:2},'2026-12-03',{usedCount:2}),/usage limit/);
 assert.equal(subscriptionSnapshot(plan,{...promo,bonus_days:7},'2026-12-03').bonus_days,7);
});
