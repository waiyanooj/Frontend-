import {test} from 'node:test';
import assert from 'node:assert/strict';
import {subscriptionSnapshot,outstandingBalance,renewalDates,subscriptionDates} from '../src/lib/subscriptionRules.js';
import {buildSubscriptionPaymentSummary,computeEndDateIso,computeNextSubscriptionPeriod,getDaysRemaining,hasReachedEndDate,normalizeSubscriptionStatus,updateSubscriptionStatusViaApi} from '../src/features/subscriptions/api/subscriptionsApi.js';
import {calculateMemberPricing} from '../src/features/members/api/memberRegisterApi.js';
const plan={id:'P1',name:'Performance',duration_months:3,price:150000,currency:'MMK',status:'Active'};
const promo={id:'PR1',code:'STRONG20',discount_type:'Percentage',discount_value:20,status:'Active',valid_from:'2026-12-01',valid_until:'2026-12-31'};

test('subscription dates add exactly 30 days per plan month without subtracting a day',()=>{
 assert.deepEqual(subscriptionDates('2026-12-07',1),{start_date:'2026-12-07',end_date:'2027-01-06'});
 assert.equal(subscriptionDates('2026-12-07',3).end_date,'2027-03-07');
 assert.equal(subscriptionDates('2026-12-07',12).end_date,'2027-12-02');
 assert.equal(subscriptionDates('2028-02-01',1).end_date,'2028-03-02');
 assert.equal(subscriptionDates('2026-01-31',1).end_date,'2026-03-02');
});

test('subscription dates reject invalid dates and plan durations',()=>{
 for(const date of ['', '2026-02-30', 'bad-date'])assert.throws(()=>subscriptionDates(date,1));
 for(const duration of [0,-1,1.5,undefined])assert.throws(()=>subscriptionDates('2026-12-07',duration));
});
test('snapshot preserves purchase price and discount',()=>{
 const snapshot=subscriptionSnapshot(plan,promo,'2026-12-03');
 assert.equal(snapshot.final_price,150000);assert.equal(snapshot.discount_amount,30000);assert.equal(snapshot.registration_fee_snapshot,30000);
 const changedPlan={...plan,price:200000};assert.equal(subscriptionSnapshot(changedPlan,null,'2026-12-03').base_price,200000);assert.equal(snapshot.base_price,150000);
});
test('invalid promotions and inactive plans are rejected',()=>{
 assert.throws(()=>subscriptionSnapshot(plan,promo,'2027-01-01'));
 assert.throws(()=>subscriptionSnapshot({...plan,status:'Inactive'},null,'2026-12-03'));
});
test('fixed discounts cannot make the subscription price negative',()=>{
 assert.equal(subscriptionSnapshot(plan,{...promo,discount_type:'Fixed',discount_value:200000},'2026-12-03').final_price,30000);
});
test('balance counts only payments for the matching subscription',()=>{
 assert.equal(outstandingBalance({id:'S1',final_price:150000},[{subscription_id:'S1',amount:50000},{subscription_id:'S2',amount:100000}]),100000);
});
test('renewal starts after the prior period and adds the full 30-day duration',()=>{
 assert.deepEqual(renewalDates('2026-12-31',1),{start_date:'2027-01-01',end_date:'2027-01-31'});
 assert.deepEqual(renewalDates('2026-01-30',1),{start_date:'2026-01-31',end_date:'2026-03-02'});
});
test('renewal regression preserves the renewal start boundary and promotion bonus days',()=>{
 const renewal = renewalDates('2026-12-31',1);
 assert.deepEqual(renewal,{start_date:'2027-01-01',end_date:'2027-01-31'});
 const pricing = calculateMemberPricing({
  selectedPlan:{id:'P1',name:'Monthly',duration_months:1,price:50000,status:'Active'},
  selectedPromo:{benefit_type:'bonus_days',bonus_days:7,status:'Active'},
  startDate:renewal.start_date,
  waiveRegisterFee:true,
 });
 assert.equal(pricing.bonusDays,7);
 assert.equal(pricing.endDate,'2027-02-07');
});
test('registration and plan-switch pricing use the same authoritative 30-day math',()=>{
 const plan={id:'P1',name:'Performance',duration_months:3,price:150000,status:'Active'};
 const promotion={benefit_type:'bonus_days',bonus_days:5,status:'Active'};
 const registration=calculateMemberPricing({
  selectedPlan:plan,
  selectedPromo:promotion,
  startDate:'2026-12-07',
  registrationFee:30000,
 });
 const planSwitch=calculateMemberPricing({
  selectedPlan:plan,
  selectedPromo:promotion,
  startDate:'2026-12-07',
  registrationFee:30000,
  waiveRegisterFee:true,
 });
 assert.equal(registration.endDate,'2027-03-12');
 assert.equal(planSwitch.endDate,'2027-03-12');
 assert.equal(registration.registerFee,30000);
 assert.equal(planSwitch.registerFee,0);
});
test('subscription and renewal API dates use authoritative 30-day periods in Myanmar time',()=>{
 assert.equal(computeEndDateIso('2026-12-07',1),'2027-01-06T00:00:00.000Z');
 assert.deepEqual(
  {
   start: computeNextSubscriptionPeriod({end_date:'2027-01-06',duration_months:1},'2027-01-07').next_start_date,
   end: computeNextSubscriptionPeriod({end_date:'2027-01-06',duration_months:1},'2027-01-07').next_end_date,
  },
  {start:'2027-01-07',end:'2027-02-06'}
 );
 assert.equal(hasReachedEndDate('2026-12-15',new Date('2026-12-15T17:29:59.999Z')),false);
 assert.equal(hasReachedEndDate('2026-12-15',new Date('2026-12-15T17:30:00.000Z')),true);
 assert.equal(getDaysRemaining('2026-12-15',new Date('2026-12-14T18:30:00.000Z')),1);
});
test('switched backend status normalizes to terminal cancel status for the UI', () => {
 const resolvedEndIso='2027-02-22T00:00:00.000Z';
 assert.equal(normalizeSubscriptionStatus({status:'switched'},resolvedEndIso),'cancel');
 assert.equal(normalizeSubscriptionStatus({status:'cancelled'},resolvedEndIso),'cancel');
 assert.equal(normalizeSubscriptionStatus({status:'active'},resolvedEndIso),'active');
 assert.equal(normalizeSubscriptionStatus({status:'expired'},resolvedEndIso),'inactive');
});
test('status change sends only status and returns authoritative dates', async () => {
 const calls=[];
 const result=await updateSubscriptionStatusViaApi(1,'cancel',async (...args)=>{calls.push(args);return {subscription:{subscription_id:1,status:'cancel',start_date:'2026-12-23',end_date:'2027-02-22'}}});
 assert.deepEqual(calls,[['patch','/subscriptions/1/status',{json:{status:'cancel'}}]]);
 assert.equal(result.end_date,'2027-02-22');
 await assert.rejects(()=>updateSubscriptionStatusViaApi(1,'cancel',async()=>{throw Error('offline')}),/offline/);
});
test('registration fees are snapshotted once and renewal excludes them',()=>{
 const priced={...plan,registration_fee:10000,facilities:'Gym and pool',tier:'Premium'};
 const purchase=subscriptionSnapshot(priced,promo,'2026-12-03',{registrationFee:10000});
 assert.equal(purchase.final_price,130000);assert.equal(purchase.registration_fee_snapshot,10000);assert.equal(purchase.facilities_snapshot,'Gym and pool');
 assert.equal(subscriptionSnapshot(priced,null,'2026-12-03',{renewal:true}).final_price,150000);
});
test('promotion plan restrictions and caps are checked before purchase',()=>{
 assert.throws(()=>subscriptionSnapshot(plan,{...promo,plan_id:'another'},'2026-12-03'),/different plan/);
 assert.throws(()=>subscriptionSnapshot(plan,{...promo,max_uses:2},'2026-12-03',{usedCount:2}),/usage limit/);
 assert.equal(subscriptionSnapshot(plan,{...promo,bonus_days:7},'2026-12-03').bonus_days,7);
});

test('subscription history includes installments and scopes open balances to their subscription', () => {
  const summary = buildSubscriptionPaymentSummary([
    { subscription_id: 5, member_id: 7, status: 'paid', receipt_no: 'REG-2', amount: 20, settled_from_payment_id: 1 },
    { subscription_id: 5, member_id: 7, status: 'partial', receipt_no: 'REG-1', remaining_amount: '30.00' },
    { subscription_id: 4, member_id: 7, status: 'partial', remaining_amount: 60 },
    { member_id: 7, payment_type: 'daily', status: 'pending', remaining_amount: 10 },
  ], { subscription_id: '5', member_id: 7 });
  assert.equal(summary.payment_count, 2);
  assert.equal(summary.open_payment_count, 1);
  assert.equal(summary.has_partial_payment, true);
  assert.equal(summary.open_balance_receipt_no, 'REG-1');
  assert.equal(summary.latest_receipt_no, 'REG-2');
  assert.equal(summary.remaining_amount, 30);
  assert.deepEqual(summary.receipts, ['REG-2', 'REG-1']);
});
