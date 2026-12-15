import money from '../../../utils/formatCurrency';

export default function MemberPlanStep({
  plans = [],
  selectedPlanId,
  onSelectPlan,
  onNext,
}) {
  const safePlans = Array.isArray(plans) ? plans : [];

  return (
    <div className="panel mrf-card">
      <h3>Choose Plan</h3>
      <div className="mrf-plan-grid">
        {safePlans.map((plan, idx) => {
          const rawId = plan?.plan_id ?? plan?.id ?? `plan-${idx}`;
          const planIdStr = String(rawId);
          const active = planIdStr === String(selectedPlanId);
          const planName = plan?.name || plan?.plan_name || 'Membership Plan';
          const durationMonths =
            plan?.duration_months ?? plan?.months ?? 1;
          const planPrice =
            plan?.price ?? plan?.base_price ?? plan?.amount ?? 0;

          return (
            <button
              key={`${planIdStr}-${idx}`}
              type="button"
              className={`mrf-plan-box ${active ? 'is-active' : ''}`}
              onClick={() => onSelectPlan?.(planIdStr)}
            >
              <div>
                <strong>{planName}</strong>
                <small>{durationMonths} month(s)</small>
              </div>
              <span>{money(planPrice)}</span>
            </button>
          );
        })}
      </div>

      <div className="mrf-bar-end">
        <button type="button" className="button primary" onClick={onNext}>
          Next
        </button>
      </div>
    </div>
  );
}