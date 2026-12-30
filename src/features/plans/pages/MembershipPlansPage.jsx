import MembershipSettingsModal from '../components/MembershipSettingsModal';
import PlanEmptyState from '../components/PlanEmptyState';
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../auth/hooks/useAuth';
import { canWrite } from '../../../config/permissions';
import Button from '../../../components/ui/Button';
import PlanCard from '../components/PlanCard';
import PlanForm from '../components/PlanForm';
import { plansApi } from '../api/plansApi';
import { fetchMembershipSettings } from '../../members/api/memberRegisterApi';
import './PlansView.css';

const FILTER_TIERS = ['All', 'Express', 'Standard', 'Premium'];

export default function MembershipPlansPage({ onNavigate }) {
  const { user } = useAuth();
  const role = String(user?.role || '').toLowerCase();
  const canManage = canWrite(user?.role, 'plans');
  const canViewAllPlans = canManage || role === 'accountant';

  const [plans, setPlans] = useState([]);
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [selectedTier, setSelectedTier] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);

  const [membershipSettingsSaving, setMembershipSettingsSaving] = useState(false);
  const [saveSettingsError, setSaveSettingsError] = useState('');
  const [showMembershipSettings, setShowMembershipSettings] = useState(false);

  useEffect(() => {
    let active = true;
    plansApi.getMembershipPlans()
      .then(data => { if (active) setPlans(Array.isArray(data) ? data : []); })
      .catch(err => { if (active) setError(err.message || 'Failed to load membership plans.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const canViewSettings = canManage || user?.role === 'Receptionist';
  const settings = useQuery({
    queryKey: ['membership-settings'],
    queryFn: () => fetchMembershipSettings(),
    enabled: canViewSettings,
    retry: false,
  });
  const registrationFee = settings.data?.registrationFee ?? null;
  const membershipSettingsLoading = settings.isFetching;
  const membershipSettingsError = saveSettingsError || settings.error?.message || '';
  const loadMembershipSettings = () => settings.refetch();

  const visiblePlans = useMemo(() => {
    return plans.filter((plan) => {
      if (!canViewAllPlans && (!plan.announced || plan.status !== 'active')) {
        return false;
      }
      if (selectedTier === 'All') return true;
      return (plan.tier || '').toLowerCase() === selectedTier.toLowerCase();
    });
  }, [plans, canViewAllPlans, selectedTier]);

  async function handleSave(payload) {
    if (!canManage || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      if (editingPlan) {
        const updated = await plansApi.updateMembershipPlan(editingPlan.id, payload);
        setPlans((prev) =>
          prev.map((p) =>
            p.id === editingPlan.id ? { ...p, ...payload, ...(updated || {}) } : p
          )
        );
        setEditingPlan(null);
      } else {
        const created = await plansApi.createMembershipPlan(payload);
        const newItem = created?.id
          ? created
          : { ...payload, id: `mem-${Date.now()}`, announced: false };
        setPlans((prev) => [newItem, ...prev]);
      }
      setShowForm(false);
    } catch (err) {
      setError(err.message || 'Failed to save membership plan.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveMembershipSettings(fee) {
    if (!canManage || membershipSettingsSaving) return;
    if (!Number.isSafeInteger(fee) || fee < 0) {
      setSaveSettingsError('Registration fee must be a non-negative whole number.');
      return;
    }

    setMembershipSettingsSaving(true);
    setSaveSettingsError('');
    try {
      await plansApi.updateMembershipSettings(fee);
      queryClient.setQueryData(['membership-settings'], { registrationFee: fee, registration_fee: fee });
      setShowMembershipSettings(false);
    } catch (err) {
      setSaveSettingsError(
        err.message || 'Failed to save membership settings.'
      );
    } finally {
      setMembershipSettingsSaving(false);
    }
  }

  function handleEdit(plan) {
    if (!canManage) return;
    setEditingPlan(plan);
    setShowForm(true);
  }

  async function handleAnnounce(id) {
    if (!canManage) return;
    setError('');
    try {
      await plansApi.announceMembershipPlan(id);
      setPlans((prev) =>
        prev.map((p) => (p.id === id ? { ...p, announced: true } : p))
      );
    } catch (err) {
      setError(err.message || 'Failed to announce plan.');
    }
  }

  function handleCloseForm() {
    setEditingPlan(null);
    setShowForm(false);
  }

  function handleBuy(plan) {
    const planId = plan?.plan_id ?? plan?.id;
    if (planId == null) return;
    try {
      window.sessionStorage.setItem('selectedPlanId', String(planId));
    } catch {
      // Navigation still works if session storage is unavailable.
    }
    onNavigate?.('member-register');
  }

  return (
    <section className="pl-section">
      <div className="page-heading pl-header-row">
        <h2 className="pl-title">Membership Plans</h2>

        {canManage && (
          <div className="heading-actions">
            <Button
              variant="secondary"
              onClick={() => setShowMembershipSettings(true)}
            >
              Membership Settings
            </Button>
            <Button
              variant={showForm ? 'secondary' : 'primary'}
              onClick={() => {
                if (showForm) {
                  handleCloseForm();
                } else {
                  setEditingPlan(null);
                  setShowForm(true);
                }
              }}
            >
              {showForm ? 'Back to Plans' : '+ Add Plan'}
            </Button>
          </div>
        )}
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      {membershipSettingsError && !showMembershipSettings && (
        <div className="alert" role="alert">
          <p>{membershipSettingsError}</p>
          <Button
            variant="secondary"
            onClick={loadMembershipSettings}
            disabled={membershipSettingsLoading}
          >
            Retry Membership Settings
          </Button>
        </div>
      )}

      {showMembershipSettings && (
        <MembershipSettingsModal
          registrationFee={registrationFee}
          loading={membershipSettingsLoading}
          saving={membershipSettingsSaving}
          error={membershipSettingsError}
          onRetry={loadMembershipSettings}
          onSave={handleSaveMembershipSettings}
          onClose={() => {
            if (!membershipSettingsSaving) {
              setSaveSettingsError('');
              setShowMembershipSettings(false);
            }
          }}
        />
      )}

      {!showForm && (
        <div className="pl-filter-strip" role="group" aria-label="Membership plan tiers">
          {FILTER_TIERS.map((tier) => {
            const active = selectedTier === tier;
            return (
              <span
                key={tier}
                role="button"
                tabIndex={0}
                aria-pressed={active}
                className={active ? 'pl-chip is-active' : 'pl-chip'}
                onClick={() => setSelectedTier(tier)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedTier(tier);
                  }
                }}
              >
                {tier}
              </span>
            );
          })}
        </div>
      )}

      {loading ? (
        <div className="panel empty-state">
          <p>Loading membership plans...</p>
        </div>
      ) : canManage && showForm ? (
        <PlanForm
          title="Membership Plan"
          durationLabel="Duration (Months)"
          defaultDuration={1}
          editingPlan={editingPlan}
          onSubmit={handleSave}
          onCancel={handleCloseForm}
        />
      ) : visiblePlans.length === 0 ? (
        !error && (
          <PlanEmptyState
            tier={selectedTier}
            canManage={canManage}
            onViewAll={() => setSelectedTier('All')}
          />
        )
      ) : (
        <div className="pl-grid">
          {visiblePlans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              registrationFee={registrationFee}
              canManage={canManage}
              onEdit={handleEdit}
              onAnnounce={handleAnnounce}
              onBuy={canViewSettings ? handleBuy : undefined}
            />
          ))}
        </div>
      )}
    </section>
  );
}
