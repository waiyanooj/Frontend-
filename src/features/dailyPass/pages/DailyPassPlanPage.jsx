import EmptyState from '../../../components/common/EmptyState';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { canCreate, canUpdate } from '../../../config/permissions.js';
import DailyPassForm from '../../plans/components/DailyPassForm';
import { plansApi } from '../../plans/api/plansApi';
import * as dailyPassApi from '../api/dailyPassApi';
import { isDailyPassTier, toMoneyInput, validateMoneyInput } from '../../../lib/planInput.js';
import {
  isDailyPassPlanActive,
  mergeDailyPassPlanUpdate,
  persistDailyPassPlanUpdate,
} from '../utils/dailyPassPlanUpdate.js';
import '../../plans/pages/PlansView.css';
import './DailyPass.css';

const { formatMMK, savePlans } = dailyPassApi;

function getPlanId(plan) {
  return plan?.plan_id ?? plan?.id;
}

function getDurationDays(plan) {
  return Math.max(1, Number(plan?.duration_days ?? plan?.durationDays ?? 1) || 1);
}

function normalizePlan(raw) {
  if (!raw) return null;
  const id = getPlanId(raw);
  const active = isDailyPassPlanActive(raw);
  const durationDays = getDurationDays(raw);

  return {
    ...raw,
    id,
    plan_id: id,
    name: raw.name || raw.tier || raw.plan_name || '',
    tier: raw.tier || raw.name || '',
    code: raw.code || raw.plan_code || 'PASS',
    subtitle: raw.subtitle || raw.description || '',
    price: raw.price ?? raw.base_price ?? 0,
    durationDays,
    duration_days: durationDays,
    active,
    is_active: active,
  };
}

export default function DailyPassPlanPage({ onNavigate }) {
  const { user } = useAuth();
  const role = user?.role?.name || user?.role;
  const canCreatePlan = canCreate(role, 'daily-package');
  const canAnnouncePlan = canUpdate(role, 'daily-package');

  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');

  const loadPlansFromApi = useCallback((signal) => {
    return dailyPassApi.fetchDailyPassPlans()
      .then((res) => {
        if (signal?.aborted) return false;
        const list = Array.isArray(res) ? res : res?.data || res?.plans || null;
        if (!Array.isArray(list)) return false;
        const normalized = list.map(normalizePlan).filter(Boolean);
        setPlans(normalized);
        savePlans(normalized);
        return true;
      })
      .catch((loadError) => {
        if (!signal?.aborted) {
          setPlans([]);
          setError(loadError?.message || 'Failed to load daily pass plans.');
        }
        return false;
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadPlansFromApi(controller.signal);
    return () => controller.abort();
  }, [loadPlansFromApi]);

  function startEdit(plan) {
    setError('');
    setNotice('');
    setShowCreateForm(false);
    setEditingId(getPlanId(plan));
    setName(plan.tier || plan.name || '');
    setPrice(toMoneyInput(plan.price) || '0');
  }

  function toggleCreateForm() {
    if (!canCreatePlan || creating) return;
    setError('');
    setNotice('');
    setEditingId(null);
    setShowCreateForm((open) => !open);
  }

  function closeCreateForm() {
    if (creating) return;
    setShowCreateForm(false);
  }

  async function handleCreate(payload) {
    if (!canCreatePlan || creating) return;

    setCreating(true);
    setError('');
    setNotice('');
    try {
      await plansApi.createDailyPassPlan(payload);
      setLoading(true);
      const reloaded = await loadPlansFromApi();
      setShowCreateForm(false);
      if (reloaded) {
        setNotice('Created daily pass plan.');
      }
    } catch (createError) {
      setError(createError?.message || 'Failed to create daily pass plan.');
    } finally {
      setCreating(false);
    }
  }

  async function handleAnnounce(plan) {
    if (!canAnnouncePlan || saving) return;
    const targetId = getPlanId(plan);
    if (targetId === undefined || targetId === null || targetId === '') return;

    setSaving(true);
    setError('');
    setNotice('');
    try {
      await plansApi.announceDailyPassPlan(targetId);
      setLoading(true);
      const reloaded = await loadPlansFromApi();
      if (reloaded) {
        setNotice(`Announced plan "${plan.name || plan.tier || 'Daily Pass'}".`);
      }
    } catch (announceError) {
      setError(announceError?.message || 'Failed to announce daily pass plan.');
    } finally {
      setSaving(false);
    }
  }

  async function persistPlanUpdate(targetPlan, patchFields) {
    const targetId = getPlanId(targetPlan);
    const { payload, savedRecord } = await persistDailyPassPlanUpdate({
      targetPlan,
      patchFields,
      updatePlan: dailyPassApi.updateDailyPassPlan,
    });

    const mergedPlan = normalizePlan({
      ...mergeDailyPassPlanUpdate(targetPlan, payload, savedRecord),
      id: targetId,
      plan_id: targetId,
    });

    const updatedList = plans.map((item) =>
      String(getPlanId(item)) === String(targetId) ? mergedPlan : item
    );

    setPlans(updatedList);
    savePlans(updatedList);
    return mergedPlan;
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!editingId || saving) return;

    const cleanName = name.trim();
    const cleanTier = cleanName.toLowerCase();
    const priceResult = validateMoneyInput(price, { allowZero: true });
    if (!isDailyPassTier(cleanTier)) {
      setError('Plan name must be Express, Standard, or Premium.');
      return;
    }
    if (!priceResult.ok) {
      setError(priceResult.error);
      return;
    }

    const currentPlan = plans.find(
      (p) => String(getPlanId(p)) === String(editingId)
    );
    if (!currentPlan) return;

    setSaving(true);
    setError('');
    setNotice('');
    try {
      await persistPlanUpdate(currentPlan, {
        tier: cleanTier,
        price: priceResult.value,
      });
      setEditingId(null);
      setNotice(`Saved plan "${cleanName}".`);
    } catch (err) {
      setError(err?.message || 'Failed to save plan changes.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(plan) {
    if (saving) return;
    const nextActive = !isDailyPassPlanActive(plan);
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await persistPlanUpdate(plan, { active: nextActive });
      setNotice(
        `${updated.name} is now ${nextActive ? 'Active' : 'Inactive'}.`
      );
    } catch (err) {
      setError(err?.message || 'Failed to update plan status.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="dp-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">DAILY PASSES</div>
          <h1>Daily Pass Plans</h1>
          <p>
            Configure single-day pass plans, pricing, and availability.
            {loading ? ' (Syncing…)' : ''}
          </p>
        </div>
        {(canCreatePlan || onNavigate) && (
          <div className="heading-actions">
            {canCreatePlan && (
              <button
                type="button"
                className={`button ${showCreateForm ? 'secondary' : 'primary'}`}
                onClick={toggleCreateForm}
                disabled={creating}
              >
                {showCreateForm ? 'Back to Plans' : '+ Add Pass'}
              </button>
            )}
            {onNavigate && (
              <button
                type="button"
                className="button primary"
                onClick={() => onNavigate('pass-sales')}
              >
                Sell Daily Pass
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="mrf-alert" role="alert">
          {error}
        </div>
      )}

      {notice && <p className="dp-slip-notice">{notice}</p>}

      {canCreatePlan && showCreateForm && (
        <DailyPassForm
          editingPass={null}
          onSubmit={handleCreate}
          onCancel={closeCreateForm}
        />
      )}

      {!loading && !error && !showCreateForm && !plans.length && (
        <EmptyState
          panel
          icon="nav-daily-passes"
          title="No daily pass plans yet"
          description={canCreatePlan
            ? 'Use Add Pass to set up your first daily pass.'
            : 'Available daily passes will appear here.'}
        />
      )}

      <div className="plan-grid">
        {plans.map((plan, index) => {
          const planId = getPlanId(plan) ?? index;
          const active = isDailyPassPlanActive(plan);
          const days = getDurationDays(plan);

          return (
            <div
              key={planId}
              className={`plan-card ${active ? 'featured' : ''}`}
            >
              <div className="eyebrow">{plan.code || 'PASS'}</div>
              <h2>{plan.name || plan.plan_name || 'Daily Pass'}</h2>
              <p>{plan.subtitle || plan.description || ''}</p>
              <div className="plan-price">{formatMMK(plan.price ?? 0)}</div>
              <small className="muted">
                {days} {days === 1 ? 'day' : 'days'} ·{' '}
                <span className={active ? 'positive' : 'negative'}>
                  {active ? 'Active' : 'Inactive'}
                </span>
                {' · '}
                <span className={plan.announced ? 'positive' : 'muted'}>
                  {plan.announced ? 'Announced' : 'Draft'}
                </span>
              </small>
              <div className="form-actions">
                {canAnnouncePlan && !plan.announced && (
                  <button
                    type="button"
                    className="button primary"
                    disabled={saving}
                    onClick={() => handleAnnounce(plan)}
                  >
                    Announce
                  </button>
                )}
                <button
                  type="button"
                  className="button secondary"
                  disabled={saving}
                  onClick={() => handleToggle(plan)}
                >
                  {active ? 'Disable' : 'Enable'}
                </button>
                <button
                  type="button"
                  className="button primary"
                  disabled={saving}
                  onClick={() => startEdit(plan)}
                >
                  Edit Plan
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {editingId && (
        <form
          className="panel operations-form record-form"
          style={{ marginTop: 24 }}
          onSubmit={handleSave}
        >
          <h2>Edit Daily Pass Plan</h2>
          <div className="dp-form-grid">
            <label>
              Plan Name
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              Price (MMK)
              <input
                type="text"
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </label>
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="button secondary"
              disabled={saving}
              onClick={() => setEditingId(null)}
            >
              Cancel
            </button>
            <button type="submit" className="button primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save Plan'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
