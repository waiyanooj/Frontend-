import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { canWrite } from '../../../config/permissions';
import Button from '../../../components/ui/Button';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import PlanCard from '../components/PlanCard';
import DailyPassForm from '../components/DailyPassForm';
import DailyPassCheckout from '../components/DailyPassCheckout';
import { plansApi } from '../api/plansApi';
import './PlansView.css';

const FILTER_TIERS = ['All', 'Express', 'Standard', 'Premium'];

function toErrorMessage(err, fallback = 'Something went wrong.') {
  if (!err) return fallback;
  if (typeof err === 'string') return err;
  if (typeof err.message === 'string' && err.message) return err.message;
  if (typeof err.error === 'string' && err.error) return err.error;
  return fallback;
}

function extractPassList(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.dailyPasses)) return response.dailyPasses;
  if (Array.isArray(response?.plans)) return response.plans;
  return [];
}

function extractSinglePass(response) {
  if (!response || typeof response !== 'object') return null;
  if (response.id !== undefined || response.dailyPassId !== undefined) return response;
  if (response.data && typeof response.data === 'object') return response.data;
  if (response.plan && typeof response.plan === 'object') return response.plan;
  return null;
}

export default function DailyPassesPage() {
  const { user } = useAuth();
  const canManage = canWrite(user?.role, 'daily-passes');

  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [selectedTier, setSelectedTier] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [editingPass, setEditingPass] = useState(null);
  const [purchasingPass, setPurchasingPass] = useState(null);
  const [pendingDeletePass, setPendingDeletePass] = useState(null);

  const loadPasses = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await plansApi.getDailyPassPlans();
      setPlans(extractPassList(response));
    } catch (err) {
      setError(toErrorMessage(err, 'Failed to load daily pass plans.'));
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPasses();
  }, [loadPasses]);

  const visiblePlans = useMemo(() => {
    const safeList = Array.isArray(plans) ? plans : [];
    return safeList.filter((plan) => {
      if (!plan || typeof plan !== 'object') return false;
      if (!canManage && (!plan.announced || plan.status !== 'active')) {
        return false;
      }
      if (selectedTier === 'All') return true;
      const tierVal =
        typeof plan.tier === 'string'
          ? plan.tier
          : typeof plan.name === 'string'
            ? plan.name
            : '';
      return tierVal.toLowerCase() === selectedTier.toLowerCase();
    });
  }, [plans, canManage, selectedTier]);

  async function handleSave(payload) {
    if (!canManage || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      if (editingPass) {
        const targetId = editingPass.id ?? editingPass.dailyPassId;
        const rawUpdated = await plansApi.updateDailyPassPlan(targetId, payload);
        const updated = extractSinglePass(rawUpdated);

        setPlans((prev) =>
          prev.map((p) => {
            const currentId = p.id ?? p.dailyPassId;
            return currentId === targetId
              ? { ...p, ...payload, ...(updated || {}) }
              : p;
          })
        );
        setEditingPass(null);
      } else {
        const rawCreated = await plansApi.createDailyPassPlan({
          ...payload,
          announced: false
        });
        const created = extractSinglePass(rawCreated);
        const newItem = created
          ? { ...payload, ...created, id: created.id ?? created.dailyPassId }
          : { ...payload, id: `day-${Date.now()}`, announced: false };

        setPlans((prev) => [newItem, ...prev]);
      }
      setShowForm(false);
    } catch (err) {
      setError(toErrorMessage(err, 'Failed to save daily pass plan.'));
    } finally {
      setSubmitting(false);
    }
  }

  function handleEdit(passItem) {
    if (!canManage || !passItem || typeof passItem !== 'object') return;
    setError('');
    setPurchasingPass(null);
    setEditingPass(passItem);
    setShowForm(true);
  }

  function handleStartBuy(passItem) {
    if (!passItem || typeof passItem !== 'object') return;
    setError('');
    setShowForm(false);
    setEditingPass(null);
    setPurchasingPass(passItem);
  }

  function handlePaymentSuccess(paymentRecord) {
    setPurchasingPass(null);
    if (paymentRecord?.id) {
      window.location.hash = `#/receipt?payment=${encodeURIComponent(paymentRecord.id)}`;
    }
  }

  async function handleAnnounce(id) {
    if (!canManage || !id) return;
    setError('');
    try {
      await plansApi.announceDailyPassPlan(id);
      setPlans((prev) =>
        prev.map((p) => {
          const currentId = p.id ?? p.dailyPassId;
          return currentId === id ? { ...p, announced: true } : p;
        })
      );
    } catch (err) {
      setError(toErrorMessage(err, 'Failed to announce daily pass.'));
    }
  }

  async function handleConfirmDelete() {
    if (!canManage || !pendingDeletePass || submitting) return;
    setSubmitting(true);
    setError('');
    const targetId = pendingDeletePass.id ?? pendingDeletePass.dailyPassId;
    try {
      await plansApi.deleteDailyPassPlan(targetId);
      setPlans((prev) =>
        prev.filter((p) => (p.id ?? p.dailyPassId) !== targetId)
      );
      if (editingPass && (editingPass.id ?? editingPass.dailyPassId) === targetId) {
        setEditingPass(null);
        setShowForm(false);
      }
      if (purchasingPass && (purchasingPass.id ?? purchasingPass.dailyPassId) === targetId) {
        setPurchasingPass(null);
      }
      setPendingDeletePass(null);
    } catch (err) {
      setError(toErrorMessage(err, 'Failed to delete daily pass.'));
    } finally {
      setSubmitting(false);
    }
  }

  function handleCloseForm() {
    setEditingPass(null);
    setShowForm(false);
  }

  const isOverlayOpen = Boolean(purchasingPass) || Boolean(canManage && showForm);

  return (
    <section className="pl-section">
      <div className="page-heading pl-header-row">
        <h2 className="pl-title">Daily Pass Plans</h2>

        {canManage && (
          <div className="heading-actions">
            <Button
              variant={isOverlayOpen ? 'secondary' : 'primary'}
              onClick={() => {
                if (purchasingPass) {
                  setPurchasingPass(null);
                } else if (showForm) {
                  handleCloseForm();
                } else {
                  setPurchasingPass(null);
                  setEditingPass(null);
                  setShowForm(true);
                }
              }}
            >
              {isOverlayOpen ? 'Back to Plans' : '+ Add Pass'}
            </Button>
          </div>
        )}
      </div>

      {error && (
        <div className="alert" role="alert">
          {toErrorMessage(error)}
        </div>
      )}

      {!isOverlayOpen && (
        <div className="pl-filter-strip" role="group" aria-label="Daily pass tiers">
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
          <p>Loading daily pass plans...</p>
        </div>
      ) : purchasingPass ? (
        <DailyPassCheckout
          passPlan={purchasingPass}
          onCancel={() => setPurchasingPass(null)}
          onSuccess={handlePaymentSuccess}
        />
      ) : canManage && showForm ? (
        <DailyPassForm
          editingPass={editingPass}
          onSubmit={handleSave}
          onCancel={handleCloseForm}
        />
      ) : visiblePlans.length === 0 ? (
        <div className="panel empty-state">
          <h3>No {selectedTier} daily pass plans</h3>
          <p>No daily passes available to display here yet.</p>
        </div>
      ) : (
        <div className="pl-grid">
          {visiblePlans.map((plan, index) => (
            <PlanCard
              key={plan.id ?? plan.dailyPassId ?? `pass-${index}`}
              plan={plan}
              isDailyPass
              canManage={canManage}
              onEdit={handleEdit}
              onRequestDelete={(item) => setPendingDeletePass(item)}
              onAnnounce={handleAnnounce}
              onBuy={handleStartBuy}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDeletePass)}
        title="Delete Daily Pass Plan"
        message={
          pendingDeletePass
            ? `Are you sure you want to delete "${
                typeof pendingDeletePass.tier === 'string' && pendingDeletePass.tier
                  ? pendingDeletePass.tier
                  : 'this'
              } pass"? This action cannot be undone.`
            : ''
        }
        confirmLabel={submitting ? 'Deleting...' : 'Confirm Delete'}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDeletePass(null)}
      />
    </section>
  );
}