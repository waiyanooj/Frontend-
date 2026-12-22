import { useCallback, useEffect, useState } from 'react';
import * as dailyPassApi from '../api/dailyPassApi';
import './DailyPass.css';

const { formatMMK, savePlans } = dailyPassApi;
const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  '/api';

function getPlanId(plan) {
  return plan?.plan_id ?? plan?.id;
}

function getDurationDays(plan) {
  return Math.max(1, Number(plan?.duration_days ?? plan?.durationDays ?? 1) || 1);
}

function isPlanActive(plan) {
  if (plan?.active !== undefined) return Boolean(plan.active);
  if (plan?.is_active !== undefined) return Boolean(plan.is_active);
  if (plan?.status !== undefined) return String(plan.status).toLowerCase() === 'active';
  return true;
}

function normalizePlan(raw) {
  if (!raw) return null;
  const id = getPlanId(raw);
  const active = isPlanActive(raw);
  const durationDays = getDurationDays(raw);

  return {
    ...raw,
    id,
    plan_id: id,
    name: raw.name || raw.plan_name || '',
    code: raw.code || raw.plan_code || 'PASS',
    subtitle: raw.subtitle || raw.description || '',
    price: Number(raw.price ?? raw.base_price ?? 0),
    durationDays,
    duration_days: durationDays,
    active,
    is_active: active,
  };
}

export default function DailyPassPlanPage({ onNavigate }) {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [price, setPrice] = useState('');
  const [durationDays, setDurationDays] = useState('1');

  const loadPlansFromApi = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let list = null;
      if (typeof dailyPassApi.fetchDailyPassPlans === 'function') {
        const res = await dailyPassApi.fetchDailyPassPlans();
        list = Array.isArray(res) ? res : res?.data || res?.plans || null;
      } else {
        const res = await fetch(`${API_BASE}/daily-pass-plans`);
        if (res.ok) {
          const json = await res.json();
          list = Array.isArray(json) ? json : json?.data || json?.plans || null;
        }
      }

      if (Array.isArray(list)) {
        const normalized = list.map(normalizePlan).filter(Boolean);
        setPlans(normalized);
        savePlans(normalized);
      }
    } catch {
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlansFromApi();
  }, [loadPlansFromApi]);

  function startEdit(plan) {
    setError('');
    setNotice('');
    setEditingId(getPlanId(plan));
    setName(plan.name || '');
    setSubtitle(plan.subtitle || '');
    setPrice(String(plan.price ?? 0));
    setDurationDays(String(getDurationDays(plan)));
  }

  async function persistPlanUpdate(targetPlan, patchFields) {
    const targetId = getPlanId(targetPlan);
    const nextDuration = Math.max(
      1,
      Number(patchFields.durationDays ?? getDurationDays(targetPlan)) || 1
    );
    const nextActive =
      patchFields.active !== undefined
        ? Boolean(patchFields.active)
        : isPlanActive(targetPlan);

    const payload = {
      name: (patchFields.name ?? targetPlan.name ?? '').trim(),
      subtitle: (patchFields.subtitle ?? targetPlan.subtitle ?? '').trim(),
      description: (patchFields.subtitle ?? targetPlan.subtitle ?? '').trim(),
      price: Number(patchFields.price ?? targetPlan.price ?? 0),
      duration_days: nextDuration,
      durationDays: nextDuration,
      active: nextActive,
      is_active: nextActive,
      status: nextActive ? 'active' : 'inactive',
    };

    let savedRecord = null;
    try {
      if (typeof dailyPassApi.updateDailyPassPlan === 'function') {
        const res = await dailyPassApi.updateDailyPassPlan(targetId, payload);
        savedRecord = res?.data || res?.plan || res;
      } else {
        const res = await fetch(
          `${API_BASE}/daily-pass-plans/${encodeURIComponent(targetId)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          }
        );
        if (res.ok) {
          const json = await res.json();
          savedRecord = json?.data || json?.plan || json;
        }
      }
    } catch {
      // Fallback to local state when offline
    }

    const mergedPlan = normalizePlan({
      ...targetPlan,
      ...payload,
      ...(savedRecord && typeof savedRecord === 'object' ? savedRecord : {}),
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
    const numericPrice = Number(price);
    if (!cleanName) {
      setError('Plan name is required.');
      return;
    }
    if (Number.isNaN(numericPrice) || numericPrice < 0) {
      setError('Price must be 0 or greater.');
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
        name: cleanName,
        subtitle: subtitle.trim(),
        price: numericPrice,
        durationDays: Math.max(1, Number(durationDays) || 1),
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
    const nextActive = !isPlanActive(plan);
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
        {onNavigate && (
          <div className="heading-actions">
            <button
              type="button"
              className="button primary"
              onClick={() => onNavigate('pass-sales')}
            >
              Sell Daily Pass
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="mrf-alert" role="alert">
          {error}
        </div>
      )}

      {notice && <p className="dp-slip-notice">{notice}</p>}

      <div className="plan-grid">
        {plans.map((plan, index) => {
          const planId = getPlanId(plan) ?? index;
          const active = isPlanActive(plan);
          const days = getDurationDays(plan);

          return (
            <div
              key={planId}
              className={`plan-card ${active ? 'featured' : ''}`}
            >
              <div className="eyebrow">{plan.code || 'PASS'}</div>
              <h2>{plan.name || plan.plan_name}</h2>
              <p>{plan.subtitle || plan.description || ''}</p>
              <div className="plan-price">{formatMMK(plan.price ?? 0)}</div>
              <small className="muted">
                {days} day(s) ·{' '}
                <span className={active ? 'positive' : 'negative'}>
                  {active ? 'Active' : 'Inactive'}
                </span>
              </small>
              <div className="form-actions">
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
                type="number"
                min="0"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
              />
            </label>
          </div>
          <div className="dp-form-grid">
            <label>
              Description
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
              />
            </label>
            <label>
              Base Days
              <input
                type="number"
                min="1"
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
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
