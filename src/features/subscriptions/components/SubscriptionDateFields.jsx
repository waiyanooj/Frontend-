import { useState } from 'react';
import { today } from '../../../utils/formatDateTime';
import { subscriptionDates } from '../../../lib/subscriptionRules';

export default function SubscriptionDateFields({ plans }) {
  const [planId, setPlanId] = useState('');
  const [startDate, setStartDate] = useState(today);
  const plan = plans.find(item => item.id === planId);
  let endDate = '';
  let error = '';
  if (plan && startDate) {
    try { endDate = subscriptionDates(startDate, plan.duration_months).end_date; }
    catch (err) { error = err.message; }
  }

  return <>
    <label>Membership plan
      <select name="plan_id" value={planId} onChange={event => setPlanId(event.target.value)} required>
        <option value="" disabled>Select membership plan</option>
        {plans.filter(item => item.status === 'Active').map(item => <option key={item.id} value={item.id}>{item.name} — {item.duration_months} month{Number(item.duration_months) === 1 ? '' : 's'}</option>)}
      </select>
    </label>
    <label>Start date<input name="start_date" type="date" value={startDate} onChange={event => setStartDate(event.target.value)} required /></label>
    <label>End date<input name="end_date" type="date" value={endDate} readOnly aria-describedby="subscription-date-help" /></label>
    <p id="subscription-date-help" className="muted" aria-live="polite">{error || (endDate ? `${plan.duration_months}-month plan: ${startDate} to ${endDate} (last active day). End date updates automatically.` : 'Choose a plan and start date to calculate the last active day automatically.')}</p>
  </>;
}
