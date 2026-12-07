export function subscriptionSnapshot(plan,promotion,startDate){
  if(!plan||plan.status!=='Active')throw new Error('Select an active membership plan.');
  if(promotion&&(promotion.status!=='Active'||startDate<promotion.valid_from||startDate>promotion.valid_until))throw new Error('The promotion is not active for the subscription start date.');
  const discount=promotion?Math.min(plan.price,promotion.discount_type==='Percentage'?Math.round(plan.price*promotion.discount_value/100):promotion.discount_value):0;
  return {plan_name_snapshot:plan.name,duration_months_snapshot:plan.duration_months,base_price:plan.price,currency:plan.currency,discount_amount:discount,final_price:plan.price-discount,promotion_id:promotion?.id||null,promotion_code_snapshot:promotion?.code||null,discount_type_snapshot:promotion?.discount_type||null,discount_value_snapshot:promotion?.discount_value||null};
}
export function outstandingBalance(subscription,payments){return Math.max(0,subscription.final_price-payments.filter(p=>p.subscription_id===subscription.id).reduce((sum,p)=>sum+p.amount,0))}
export function renewalDates(endDate,months){const start=new Date(endDate+'T00:00:00Z');start.setUTCDate(start.getUTCDate()+1);const end=new Date(start);const day=end.getUTCDate();end.setUTCDate(1);end.setUTCMonth(end.getUTCMonth()+Number(months));const days=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate();end.setUTCDate(Math.min(day,days));end.setUTCDate(end.getUTCDate()-1);return {start_date:start.toISOString().slice(0,10),end_date:end.toISOString().slice(0,10)}}
