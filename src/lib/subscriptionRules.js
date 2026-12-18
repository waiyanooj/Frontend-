const DEFAULT_REGISTRATION_FEE = 30000;

export function subscriptionSnapshot(plan,promotion,startDate,{renewal=false,usedCount=0,registrationFee=DEFAULT_REGISTRATION_FEE}={}){
  if(!plan||plan.status!=='Active')throw new Error('Select an active membership plan.');
  if(promotion&&(promotion.status!=='Active'||startDate<promotion.valid_from||startDate>promotion.valid_until))throw new Error('The promotion is not active for the subscription start date.');
  if(promotion?.plan_id&&promotion.plan_id!==plan.id)throw new Error('This promotion applies to a different plan.');
  if(promotion?.max_uses&&usedCount>=Number(promotion.max_uses))throw new Error('This promotion has reached its usage limit.');
  const registrationFeeValue=renewal?0:Number(registrationFee);
  const bonusDays=Number(promotion?.bonus_days||0);
  if(!Number.isFinite(registrationFeeValue)||registrationFeeValue<0||!Number.isInteger(bonusDays)||bonusDays<0)throw new Error('Invalid plan fee or promotion bonus days.');
  const discount=promotion?Math.min(plan.price,promotion.discount_type==='Percentage'?Math.round(plan.price*promotion.discount_value/100):promotion.discount_value):0;
  return {plan_name_snapshot:plan.name,duration_months_snapshot:plan.duration_months,facilities_snapshot:plan.facilities||'',tier_snapshot:plan.tier||null,registration_fee_snapshot:registrationFeeValue,bonus_days:bonusDays,base_price:plan.price,currency:plan.currency,discount_amount:discount,final_price:plan.price-discount+registrationFeeValue,promotion_id:promotion?.id||null,promotion_code_snapshot:promotion?.code||null,discount_type_snapshot:promotion?.discount_type||null,discount_value_snapshot:promotion?.discount_value||null};
}
export function outstandingBalance(subscription,payments){return Math.max(0,subscription.final_price-payments.filter(p=>p.subscription_id===subscription.id).reduce((sum,p)=>sum+p.amount,0))}
export function subscriptionDates(startDate, months) {
  const start = new Date(startDate + 'T00:00:00Z');
  const duration = Number(months);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== startDate) {
    throw new Error('Select a valid subscription start date.');
  }
  if (!Number.isInteger(duration) || duration < 1) throw new Error('The plan must have a valid duration in months.');
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + duration * 30 - 1);
  return { start_date: startDate, end_date: end.toISOString().slice(0, 10) };
}

export function renewalDates(endDate, months) {
  const start = new Date(endDate + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() + 1);
  return subscriptionDates(start.toISOString().slice(0, 10), months);
}
