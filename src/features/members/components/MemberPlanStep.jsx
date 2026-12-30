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
  const plansByTier = safePlans.reduce((groups, plan, idx) => {
    const tier = String(plan?.tier || 'Standard').trim() || 'Standard';
    if (!groups.has(tier)) groups.set(tier, []);
    groups.get(tier).push({ plan, idx });
    return groups;
  }, new Map());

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
    <div className="panel mrf-card mrf-plan-step">
      <h3>Choose Plan</h3>
      <div className="mrf-plan-tier-list">
        {[...plansByTier].map(([tier, entries]) => (
          <section className="mrf-plan-tier-group" key={tier} aria-label={`${tier} tier plans`}>
            <h4 className="mrf-plan-tier-heading">{tier} Tier <span>{entries.length} {entries.length === 1 ? 'plan' : 'plans'}</span></h4>
            <div className="mrf-plan-grid">
              {entries.map(({ plan, idx }) => {
                const rawId = plan?.plan_id ?? plan?.id ?? `plan-${idx}`;
                const planIdStr = String(rawId);
                const active = planIdStr === String(selectedPlanId);
                const planName = plan?.name || plan?.plan_name || 'Membership Plan';
                const durationMonths = Number(
                  plan?.duration_months ?? plan?.durationMonths ?? plan?.duration ?? plan?.months
                );
                const planPrice = plan?.price ?? plan?.base_price ?? plan?.amount ?? 0;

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
          </section>
        ))}
      </div>

      <div className="mrf-bar-end">
        <button type="button" className="button primary" onClick={onNext}>
          Next
        </button>
      </div>
    </div>
  );
}
