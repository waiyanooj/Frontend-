import {test} from 'node:test';
import assert from 'node:assert/strict';
import {subscriptionSnapshot,outstandingBalance,renewalDates} from '../src/lib/subscriptionRules.js';
const plan={id:'P1',name:'Performance',duration_months:3,price:150000,currency:'MMK',status:'Active'};
const promo={id:'PR1',code:'STRONG20',discount_type:'Percentage',discount_value:20,status:'Active',valid_from:'2026-12-01',valid_until:'2026-12-31'};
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
