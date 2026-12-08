import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { canWrite } from '../../../config/permissions';
import Button from '../../../components/ui/Button';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import PlanCard from '../components/PlanCard';
import PlanForm from '../components/PlanForm';
import { plansApi } from '../api/plansApi';
import './PlansView.css';

const FILTER_TIERS = ['All', 'Express', 'Standard', 'Premium'];

export default function MembershipPlansPage() {
  const { user } = useAuth();
  const canManage = canWrite(user?.role, 'plans');

  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [selectedTier, setSelectedTier] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [pendingDeletePlan, setPendingDeletePlan] = useState(null);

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

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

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
        const created = await plansApi.createMembershipPlan({
          ...payload,
          announced: false
        });
        const newItem = created?.id ? created : { ...payload, id: `mem-${Date.now()}`, announced: false };
        setPlans((prev) => [newItem, ...prev]);
      }
      setShowForm(false);
    } catch (err) {
      setError(err.message || 'Failed to save membership plan.');
    } finally {
      setSubmitting(false);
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

  async function handleConfirmDelete() {
    if (!canManage || !pendingDeletePlan || submitting) return;
    setSubmitting(true);
    setError('');
    const targetId = pendingDeletePlan.id;
    try {
      await plansApi.deleteMembershipPlan(targetId);
      setPlans((prev) => prev.filter((p) => p.id !== targetId));
      if (editingPlan?.id === targetId) {
        setEditingPlan(null);
        setShowForm(false);
      }
      setPendingDeletePlan(null);
    } catch (err) {
      setError(err.message || 'Failed to delete membership plan.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleCloseForm() {
    setEditingPlan(null);
    setShowForm(false);
  }

  return (
    <section className="pl-section">
      <div className="page-heading pl-header-row">
        <h2 className="pl-title">Membership Plans</h2>

        {canManage && (
          <div className="heading-actions">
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
              unitLabel="Months"
              canManage={canManage}
              onEdit={handleEdit}
              onRequestDelete={(item) => setPendingDeletePlan(item)}
              onAnnounce={handleAnnounce}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeletePlan)}
        title="Delete Membership Plan"
        message={
          pendingDeletePlan
            ? `Are you sure you want to delete "${pendingDeletePlan.name}"? This action cannot be undone.`
            : ''
        }
        confirmLabel={submitting ? 'Deleting...' : 'Confirm Delete'}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDeletePlan(null)}
      />
    </section>
  );
}