import { formatMMK } from '../api/dailyPassApi';

export default function PassPlanStep({
  plans,
  selectedPlanId,
  onSelectPlan,
  error,
  onNext,
}) {
  const planList = Array.isArray(plans) ? plans : [];
  const activePlanId = selectedPlanId != null ? String(selectedPlanId) : '';

  return (
    <form className="dp-step-form" onSubmit={onNext} noValidate>
      <h2>Choose Plan</h2>

      {planList.length === 0 ? (
        <div className="dp-info-box">
          <span className="muted">No daily pass plans available.</span>
        </div>
      ) : (
        <div className="dp-plan-mini-grid">
          {planList.map((plan, index) => {
            const planKey = plan.plan_id ?? plan.id ?? index;
            const valueId = String(planKey);
            const active = activePlanId === valueId;
            const subtitle =
              plan.subtitle ??
              plan.description ??
              (plan.duration_days ? `${plan.duration_days} Day Pass` : 'Daily Pass');
            const price = plan.price ?? plan.base_price ?? 0;

            return (
              <button
                key={planKey}
                type="button"
                className={`dp-plan-mini-card ${active ? 'is-selected' : ''}`}
                aria-pressed={active}
                onClick={() => onSelectPlan(planKey)}
              >
                <div className="dp-plan-mini-title">{plan.name || plan.plan_name}</div>
                <div className="dp-plan-mini-sub">{subtitle}</div>
                <div className={`dp-plan-mini-price ${active ? 'is-selected' : ''}`}>
                  {formatMMK(price)}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      <div className="dp-step-actions dp-actions-end">
        <button type="submit" className="button primary" disabled={planList.length === 0}>
          Next
        </button>
      </div>
    </form>
  );
}