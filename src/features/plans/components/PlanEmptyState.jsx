import EmptyState from '../../../components/common/EmptyState';

export default function PlanEmptyState({ tier, dailyPass = false, canManage, onViewAll }) {
  const kind = dailyPass ? 'daily pass' : 'membership';

  if (tier !== 'All') {
    return (
      <EmptyState panel icon="search" title={`No ${tier} ${kind} plans`}>
        <button type="button" className="text-button" onClick={onViewAll}>
          View all plans
        </button>
      </EmptyState>
    );
  }

  const action = dailyPass ? 'Add Pass' : 'Add Plan';
  return (
    <EmptyState
      panel
      icon={dailyPass ? 'nav-daily-passes' : 'plans'}
      title={`No ${kind} plans yet`}
      description={canManage
        ? `Use ${action} to create your first ${kind} plan.`
        : 'Active plans will appear here once they are announced.'}
    />
  );
}
