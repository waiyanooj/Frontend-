import EmptyState from '../../../components/common/EmptyState';
import money from '../../../utils/formatCurrency';

export default function MemberPlanStep({
  plans = [],
  loading = false,
  unavailable = false,
  selectedPlanId,
  onSelectPlan,
  onNext,
}) {
  const safePlans = Array.isArray(plans) ? plans : [];

  if (!safePlans.length) {
    if (loading) return <div className="panel empty-state" role="status">Loading plans...</div>;
    return (
      <EmptyState
        panel
        icon="plans"
        title={unavailable ? 'Could not load plans' : 'No membership plans available'}
        description={unavailable
          ? 'Refresh the page to try again.'
          : 'An active, announced plan is required to register a member.'}
      />
    );
  }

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
            Number(plan?.duration_months ?? plan?.durationMonths ?? plan?.duration ?? plan?.months);
          const planPrice =
            plan?.price ?? plan?.base_price ?? plan?.amount ?? 0;

          return (
            <button
              key={`${planIdStr}-${idx}`}
              type="button"
              className={`mrf-plan-box ${active ? 'is-active' : ''}`}
              aria-pressed={active}
              onClick={() => onSelectPlan?.(planIdStr)}
            >
              <div>
                <strong>{planName}</strong>
                <small>
                  {durationMonths > 0
                    ? `${durationMonths} ${durationMonths === 1 ? 'month' : 'months'}`
                    : 'Duration unavailable'}
                </small>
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