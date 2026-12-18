import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { canWrite } from '../../../config/permissions';
import Button from '../../../components/ui/Button';
import PlanCard from '../components/PlanCard';
import PlanForm from '../components/PlanForm';
import MembershipSettingsModal from '../components/MembershipSettingsModal';
import { plansApi } from '../api/plansApi';
import './PlansView.css';

const FILTER_TIERS = ['All', 'Express', 'Standard', 'Premium'];

export default function MembershipPlansPage({ onNavigate }) {
  const { user } = useAuth();
  const canManage = canWrite(user?.role, 'plans');

  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [selectedTier, setSelectedTier] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [registrationFee, setRegistrationFee] = useState(null);
  const [membershipSettingsLoading, setMembershipSettingsLoading] =
    useState(true);
  const [membershipSettingsSaving, setMembershipSettingsSaving] =
    useState(false);
  const [membershipSettingsError, setMembershipSettingsError] = useState('');
  const [showMembershipSettings, setShowMembershipSettings] = useState(false);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await plansApi.getMembershipPlans();
      setPlans(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to load membership plans.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMembershipSettings = useCallback(async () => {
    setMembershipSettingsLoading(true);
    setMembershipSettingsError('');
    try {
      const settings = await plansApi.getMembershipSettings();
      setRegistrationFee(settings.registration_fee);
    } catch (err) {
      setRegistrationFee(null);
      setMembershipSettingsError(
        err.message || 'Failed to load membership settings.'
      );
    } finally {
      setMembershipSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  useEffect(() => {
    let active = true;
    plansApi.getMembershipSettings()
      .then((settings) => {
        if (active) setRegistrationFee(settings.registration_fee);
      })
      .catch((err) => {
        if (active) {
          setRegistrationFee(null);
          setMembershipSettingsError(
            err.message || 'Failed to load membership settings.'
          );
        }
      })
      .finally(() => {
        if (active) setMembershipSettingsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const visiblePlans = useMemo(() => {
    return plans.filter((plan) => {
      if (!canManage && (!plan.announced || plan.status !== 'active')) {
        return false;
      }
      if (selectedTier === 'All') return true;
      return (plan.tier || '').toLowerCase() === selectedTier.toLowerCase();
    });
  }, [plans, canManage, selectedTier]);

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
      setMembershipSettingsError('Registration fee must be a non-negative whole number.');
      return;
    }

    setMembershipSettingsSaving(true);
    setMembershipSettingsError('');
    try {
      await plansApi.updateMembershipSettings(fee);
      setRegistrationFee(fee);
      setShowMembershipSettings(false);
    } catch (err) {
      setMembershipSettingsError(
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
        <div className="panel empty-state">
          <h3>No {selectedTier} membership plans</h3>
          <p>No plans available to display here yet.</p>
        </div>
      ) : (
        <div className="pl-grid">
          {visiblePlans.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              registrationFee={registrationFee}
              unitLabel="Months"
              canManage={canManage}
              onEdit={handleEdit}
              onAnnounce={handleAnnounce}
              onBuy={handleBuy}
            />
          ))}
        </div>
      )}
    </section>
  );
}
