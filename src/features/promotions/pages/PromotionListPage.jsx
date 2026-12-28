import EmptyState from '../../../components/common/EmptyState';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { canWrite } from '../../../config/permissions';
import Button from '../../../components/ui/Button';
import PromotionCard from '../components/PromotionCard';
import {
  promotionsApi,
  normalizeApplicableTo,
  normalizeDescriptionJson,
} from '../api/promotionsApi';
import './PromotionListPage.css';

const EMPTY_FORM = {
  code: '',
  title: '',
  applicableTo: 'membership',
  benefitType: 'discount_percent',
  discountPercent: '',
  discountAmount: '',
  bonusDays: '',
  startDate: '',
  endDate: '',
  maxUses: '',
  descriptionText: '',
  status: 'active',
};

const TARGET_TABS = [
  { value: 'all', label: 'All' },
  { value: 'membership', label: 'Membership' },
  { value: 'daily_pass', label: 'Daily Pass' },
  { value: 'both', label: 'Both Plans' },
  { value: 'expired', label: 'Expired' },
];

function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isEndDateExpired(endDate) {
  if (!endDate) return false;
  const cleanEnd = String(endDate).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanEnd)) return false;
  return cleanEnd < getTodayDateString();
}

function isUsageLimitReached(maxUses, usedCount = 0) {
  if (maxUses === null || maxUses === undefined || maxUses === '') return false;
  const limit = Number(maxUses);
  if (Number.isNaN(limit) || limit <= 0) return false;
  const used = Number(usedCount ?? 0);
  return (Number.isNaN(used) ? 0 : used) >= limit;
}

function resolvePromotionStatus({
  endDate,
  maxUses,
  usedCount = 0,
  currentStatus = 'active',
}) {
  if (isEndDateExpired(endDate) || isUsageLimitReached(maxUses, usedCount)) {
    return 'expired';
  }

  const normalized = String(currentStatus || 'active').toLowerCase();
  return normalized || 'active';
}

function sanitizeIntegerInput(raw) {
  const digitsOnly = String(raw ?? '').replace(/[^0-9]/g, '');
  return digitsOnly.replace(/^0+/, '');
}

function sanitizeDecimalInput(raw) {
  const cleaned = String(raw ?? '').replace(/[^0-9.]/g, '');
  const parts = cleaned.split('.');
  const intPart = (parts[0] || '').replace(/^0+/, '');
  const decPart = parts.length > 1 ? parts.slice(1).join('') : null;

  if (decPart !== null) {
    const safeInt = intPart === '' ? '0' : intPart;
    return `${safeInt}.${decPart}`;
  }

  return intPart;
}

function formatDescriptionForForm(rawDescription) {
  const items = normalizeDescriptionJson(rawDescription);
  return items ? items.join('\n') : '';
}

function getPromoId(promo) {
  return promo?.promotion_id ?? promo?.id;
}

function getPromotionCardId(promo) {
  return `promotion-card-${encodeURIComponent(
    String(promo?.code || getPromoId(promo) || '').trim()
  )}`;
}

export default function PromotionListPage() {
  const { user } = useAuth();
  const isReceptionist = String(user?.role || '').toLowerCase() === 'receptionist';
  const canManage = !isReceptionist && canWrite(user?.role, 'promotions');

  const [promotions, setPromotions] = useState([]);
  const [targetFilter, setTargetFilter] = useState('all');
  const [requestedPromoCode, setRequestedPromoCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [codeError, setCodeError] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingPromo, setEditingPromo] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadPromotions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const rows = await promotionsApi.getPromotions();
      setPromotions(rows);
    } catch (err) {
      setError(err.message || 'Failed to load promotions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPromotions();
  }, [loadPromotions]);

  useEffect(() => {
    try {
      const code = sessionStorage.getItem('promotions_preset_code');
      if (!code) return;
      sessionStorage.removeItem('promotions_preset_code');
      setRequestedPromoCode(code.trim());
      setTargetFilter('all');
    } catch {
      // Ignore unavailable session storage.
    }
  }, []);

  useEffect(() => {
    if (!requestedPromoCode || loading) return;
    const promotion = promotions.find(
      (item) =>
        String(item?.code || '').trim().toLowerCase() ===
        requestedPromoCode.toLowerCase()
    );
    if (!promotion) {
      if (!error) setError(`Promotion ${requestedPromoCode} was not found.`);
      return;
    }

    const card = document.getElementById(getPromotionCardId(promotion));
    if (!card) return;
    card.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    card.focus?.({ preventScroll: true });
  }, [error, loading, promotions, requestedPromoCode]);

  function handleOpenAdd() {
    if (!canManage) return;
    setEditingPromo(null);
    setForm(EMPTY_FORM);
    setError('');
    setCodeError('');
    setShowForm(true);
  }

  function handleEdit(promo) {
    if (!canManage || !promo) return;
    const endDate = String(promo.end_date || promo.endDate || '').slice(0, 10);
    const maxUsesVal = promo.max_uses ?? promo.maxUses ?? '';
    const usedCountVal = Number(promo.used_count ?? promo.usedCount ?? 0);
    const currentEffectiveStatus = resolvePromotionStatus({
      endDate,
      maxUses: maxUsesVal,
      usedCount: usedCountVal,
      currentStatus: promo.status,
    });

    if (currentEffectiveStatus === 'expired') {
      setError('Expired promotions cannot be edited.');
      return;
    }

    setEditingPromo(promo);
    setForm({
      code: promo.code || '',
      title: promo.title || '',
      applicableTo: normalizeApplicableTo(
        promo.applicable_to ?? promo.applicableTo
      ),
      benefitType: promo.benefit_type || promo.benefitType || 'discount_percent',
      discountPercent:
        promo.discount_percent != null && promo.discount_percent !== ''
          ? sanitizeDecimalInput(promo.discount_percent)
          : '',
      discountAmount:
        promo.discount_amount != null && promo.discount_amount !== ''
          ? sanitizeDecimalInput(promo.discount_amount)
          : '',
      bonusDays:
        promo.bonus_days != null && promo.bonus_days !== ''
          ? sanitizeIntegerInput(promo.bonus_days)
          : '',
      startDate: String(promo.start_date || promo.startDate || '').slice(0, 10),
      endDate,
      maxUses:
        maxUsesVal !== null && maxUsesVal !== ''
          ? sanitizeIntegerInput(maxUsesVal)
          : '',
      descriptionText: formatDescriptionForForm(promo.description),
      status: currentEffectiveStatus,
    });
    setError('');
    setCodeError('');
    setShowForm(true);
  }

  function handleCloseForm() {
    setEditingPromo(null);
    setForm(EMPTY_FORM);
    setError('');
    setCodeError('');
    setShowForm(false);
  }

  function handleChange(e) {
    const { name, value } = e.target;
    const currentUsedCount = Number(
      editingPromo?.used_count ?? editingPromo?.usedCount ?? 0
    );

    if (name === 'code') {
      setCodeError('');
    }

    if (name === 'discountPercent' || name === 'discountAmount') {
      setForm((prev) => ({ ...prev, [name]: sanitizeDecimalInput(value) }));
      return;
    }

    if (name === 'bonusDays') {
      setForm((prev) => ({ ...prev, [name]: sanitizeIntegerInput(value) }));
      return;
    }

    if (name === 'maxUses') {
      const sanitized = sanitizeIntegerInput(value);
      setForm((prev) => ({
        ...prev,
        maxUses: sanitized,
        status: resolvePromotionStatus({
          endDate: prev.endDate,
          maxUses: sanitized,
          usedCount: currentUsedCount,
          currentStatus: prev.status,
        }),
      }));
      return;
    }

    if (name === 'endDate') {
      setForm((prev) => ({
        ...prev,
        endDate: value,
        status: resolvePromotionStatus({
          endDate: value,
          maxUses: prev.maxUses,
          usedCount: currentUsedCount,
          currentStatus: prev.status,
        }),
      }));
      return;
    }

    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleBuyAndRegister(promo) {
    if (!promo?.code) return;
    const target = normalizeApplicableTo(
      promo.applicable_to ?? promo.applicableTo
    );
    try {
      sessionStorage.setItem('selectedPromoCode', promo.code);
      sessionStorage.setItem('selectedPromoTarget', target);
    } catch {
      // ignore storage errors
    }

    if (target === 'daily_pass') {
      window.location.hash = `#/pass-sales?promo=${encodeURIComponent(promo.code)}`;
      return;
    }

    window.location.hash = `#/members?promo=${encodeURIComponent(promo.code)}`;
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!canManage || submitting) return;

    setSubmitting(true);
    setError('');
    setCodeError('');

    const descriptionArray = normalizeDescriptionJson(form.descriptionText);
    const currentUsedCount = Number(
      editingPromo?.used_count ?? editingPromo?.usedCount ?? 0
    );
    const isUsed = Boolean(editingPromo) && currentUsedCount > 0;
    const finalStatus = resolvePromotionStatus({
      endDate: form.endDate,
      maxUses: form.maxUses,
      usedCount: currentUsedCount,
      currentStatus: form.status,
    });
    const normalizedTarget = normalizeApplicableTo(form.applicableTo);

    const effectiveBenefitType = isUsed
      ? editingPromo?.benefit_type || editingPromo?.benefitType || form.benefitType
      : form.benefitType;

    const payload = {
      code: isUsed ? editingPromo?.code : form.code.trim().toUpperCase(),
      applicable_to: normalizedTarget,
      title: form.title.trim(),
      description: descriptionArray,
      benefit_type: effectiveBenefitType,
      discount_percent:
        effectiveBenefitType === 'discount_percent' && form.discountPercent !== ''
          ? Number(form.discountPercent)
          : null,
      discount_amount:
        effectiveBenefitType === 'discount_amount' && form.discountAmount !== ''
          ? Number(form.discountAmount)
          : null,
      bonus_days:
        effectiveBenefitType === 'bonus_days' && form.bonusDays !== ''
          ? Number(form.bonusDays)
          : null,
      start_date: form.startDate || null,
      end_date: form.endDate || null,
      max_uses: form.maxUses !== '' ? Number(form.maxUses) : null,
      status: finalStatus,
    };

    try {
      const targetId = getPromoId(editingPromo);
      if (targetId) {
        const updated = await promotionsApi.updatePromotion(targetId, payload);
        setPromotions((prev) =>
          prev.map((item) =>
            getPromoId(item) === targetId
              ? { ...item, ...payload, ...(updated || {}) }
              : item
          )
        );
      } else {
        const created = await promotionsApi.createPromotion({
          ...payload,
          announced: false,
        });
        if (created) {
          setPromotions((prev) => [created, ...prev]);
        } else {
          await loadPromotions();
        }
      }

      handleCloseForm();
    } catch (err) {
      const isDuplicateCode =
        err?.status === 409 ||
        err?.code === 'PROMOTION_CODE_ALREADY_EXISTS' ||
        /already exists/i.test(err?.message || '');

      if (isDuplicateCode) {
        const dupMsg =
          'This promotion code already exists. Please use a different code.';
        setCodeError(dupMsg);
        setError(dupMsg);
      } else {
        setError(err.message || 'Failed to save promotion.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAnnounce(id) {
    if (!canManage || !id) return;
    setError('');

    try {
      const updated = await promotionsApi.announcePromotion(id);
      setPromotions((prev) =>
        prev.map((item) =>
          getPromoId(item) === id
            ? {
                ...item,
                announced: true,
                status: updated?.status || 'active',
                ...(updated || {}),
              }
            : item
        )
      );
    } catch (err) {
      setError(err.message || 'Failed to announce promotion.');
    }
  }

  const visiblePromotions = promotions.filter((promo) => {
    const isRequestedPromo =
      requestedPromoCode &&
      String(promo?.code || '').trim().toLowerCase() ===
        requestedPromoCode.toLowerCase();
    if (isRequestedPromo) return true;

    const status = resolvePromotionStatus({
      endDate: promo.end_date || promo.endDate,
      maxUses: promo.max_uses ?? promo.maxUses,
      usedCount: promo.used_count ?? promo.usedCount ?? 0,
      currentStatus: promo.status,
    });

    if (targetFilter === 'expired') {
      return canManage && status === 'expired';
    }

    if (status === 'expired') {
      return false;
    }

    if (!canManage && (!promo.announced || status !== 'active')) {
      return false;
    }

    const promoTarget = normalizeApplicableTo(
      promo.applicable_to ?? promo.applicableTo
    );
    if (targetFilter !== 'all' && promoTarget !== targetFilter) {
      return false;
    }

    return true;
  });

  const currentUsedCountInForm = Number(
    editingPromo?.used_count ?? editingPromo?.usedCount ?? 0
  );
  const isPromoUsedInForm = Boolean(editingPromo) && currentUsedCountInForm > 0;
  const isCodeLocked = isPromoUsedInForm;
  const isBenefitLocked = isPromoUsedInForm;
  const endDateExpiredInForm = isEndDateExpired(form.endDate);
  const usageLimitReachedInForm = isUsageLimitReached(
    form.maxUses,
    currentUsedCountInForm
  );
  const autoExpiredInForm = endDateExpiredInForm || usageLimitReachedInForm;

  const availableTabs = canManage
    ? TARGET_TABS
    : TARGET_TABS.filter((tab) => tab.value !== 'expired');

  return (
    <section className="pl-section">
      <div className="page-heading pl-header-row">
        <h2 className="pl-title">Promotions</h2>

        <div className="heading-actions">
          {canManage && (
            <Button
              variant={showForm ? 'secondary' : 'primary'}
              onClick={() => {
                if (showForm) {
                  handleCloseForm();
                } else {
                  handleOpenAdd();
                }
              }}
            >
              {showForm ? 'Back to Promotions' : '+ Add Promotion'}
            </Button>
          )}
        </div>
      </div>

      {!showForm && (
        <div
          className="pl-filter-bar"
          role="tablist"
          aria-label="Filter promotions by target"
        >
          <div className="pl-filter-pills">
            {availableTabs.map((tab) => {
              const isActive = targetFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`pl-filter-pill ${isActive ? 'is-active' : ''}`}
                  onClick={() => setTargetFilter(tab.value)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="panel empty-state">
          <p>Loading promotions...</p>
        </div>
      ) : canManage && showForm ? (
        <form className="panel pl-form" onSubmit={handleSave}>
          <div className="pl-form__top">
            <h3>{editingPromo ? 'Edit Promotion' : 'Add Promotion'}</h3>
          </div>

          <div className="pl-form__grid">
            <label className="pl-field-inline">
              <span>Code</span>
              <input
                type="text"
                name="code"
                maxLength={50}
                required
                disabled={isCodeLocked}
                placeholder="e.g. NEWYEAR20"
                value={form.code}
                onChange={handleChange}
              />
              {codeError && <span className="pl-error">{codeError}</span>}
            </label>

            <label className="pl-field-inline">
              <span>Title</span>
              <input
                type="text"
                name="title"
                maxLength={120}
                required
                placeholder="e.g. New Year Membership Offer"
                value={form.title}
                onChange={handleChange}
              />
            </label>

            <label className="pl-field-inline">
              <span>Applicable To</span>
              <select
                name="applicableTo"
                value={form.applicableTo}
                onChange={handleChange}
              >
                <option value="membership">Membership</option>
                <option value="daily_pass">Daily Pass</option>
                <option value="both">Both (Membership &amp; Daily Pass)</option>
              </select>
            </label>

            <label className="pl-field-inline">
              <span>Benefit Type</span>
              <select
                name="benefitType"
                disabled={isBenefitLocked}
                value={form.benefitType}
                onChange={handleChange}
              >
                <option value="discount_percent">Discount Percent (%)</option>
                <option value="discount_amount">Discount Amount (MMK)</option>
                <option value="bonus_days">Bonus Days</option>
              </select>
            </label>

            {form.benefitType === 'discount_percent' && (
              <label className="pl-field-inline">
                <span>Discount %</span>
                <input
                  type="text"
                  name="discountPercent"
                  inputMode="decimal"
                  required
                  disabled={isBenefitLocked}
                  placeholder="e.g. 20"
                  value={form.discountPercent}
                  onChange={handleChange}
                />
              </label>
            )}

            {form.benefitType === 'discount_amount' && (
              <label className="pl-field-inline">
                <span>Discount Amount</span>
                <input
                  type="text"
                  name="discountAmount"
                  inputMode="decimal"
                  required
                  disabled={isBenefitLocked}
                  placeholder="e.g. 15000"
                  value={form.discountAmount}
                  onChange={handleChange}
                />
              </label>
            )}

            {form.benefitType === 'bonus_days' && (
              <label className="pl-field-inline">
                <span>Bonus Days</span>
                <input
                  type="text"
                  name="bonusDays"
                  inputMode="numeric"
                  required
                  disabled={isBenefitLocked}
                  placeholder="e.g. 1"
                  value={form.bonusDays}
                  onChange={handleChange}
                />
              </label>
            )}

            <label className="pl-field-inline">
              <span>Start Date</span>
              <input
                type="date"
                name="startDate"
                value={form.startDate}
                onChange={handleChange}
              />
            </label>

            <label className="pl-field-inline">
              <span>End Date</span>
              <input
                type="date"
                name="endDate"
                value={form.endDate}
                onChange={handleChange}
              />
              {endDateExpiredInForm && (
                <span className="pl-error">
                  End date has passed — status will be set to expired automatically.
                </span>
              )}
            </label>

            <label className="pl-field-inline">
              <span>Max Uses</span>
              <input
                type="text"
                name="maxUses"
                inputMode="numeric"
                placeholder="Unlimited if blank"
                value={form.maxUses}
                onChange={handleChange}
              />
              {usageLimitReachedInForm && (
                <span className="pl-error">
                  Max uses reached ({currentUsedCountInForm}/{form.maxUses}) — increase max uses to reactivate.
                </span>
              )}
            </label>

            {editingPromo && (
              <label className="pl-field-inline">
                <span>Status</span>
                <select
                  name="status"
                  value={resolvePromotionStatus({
                    endDate: form.endDate,
                    maxUses: form.maxUses,
                    usedCount: currentUsedCountInForm,
                    currentStatus: form.status,
                  })}
                  disabled={autoExpiredInForm || form.status === 'expired'}
                  onChange={handleChange}
                >
                  <option value="active">active</option>
                  <option value="inactive">inactive</option>
                  <option value="expired">expired</option>
                </select>
              </label>
            )}

            <label className="pl-field-inline pl-field--full">
              <span>Description</span>
              <textarea
                name="descriptionText"
                rows={3}
                placeholder="e.g. New members only, Valid on monthly & annual plans, Limit 1 per member"
                value={form.descriptionText}
                onChange={handleChange}
              />
            </label>
          </div>

          <div className="pl-form__actions">
            <Button
              type="button"
              variant="secondary"
              onClick={handleCloseForm}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting
                ? 'Saving...'
                : editingPromo
                ? 'Update Promotion'
                : 'Save Promotion'}
            </Button>
          </div>
        </form>
      ) : visiblePromotions.length === 0 ? (
        !error && (
          <EmptyState
            panel
            icon="promotions"
            title={targetFilter === 'expired' ? 'No expired promotions' : 'No promotions available'}
            description={targetFilter !== 'all'
              ? 'There are no promotions in this category.'
              : canManage
                ? 'Use Add Promotion to create a new offer.'
                : 'Active offers will appear here once they are announced.'}
          >
            {targetFilter !== 'all' && (
              <button type="button" className="text-button" onClick={() => setTargetFilter('all')}>
                View all promotions
              </button>
            )}
          </EmptyState>
        )
      ) : (
        <div className="pl-grid">
          {visiblePromotions.map((promo) => {
            const promoId = getPromoId(promo);
            const effectiveStatus = resolvePromotionStatus({
              endDate: promo.end_date || promo.endDate,
              maxUses: promo.max_uses ?? promo.maxUses,
              usedCount: promo.used_count ?? promo.usedCount ?? 0,
              currentStatus: promo.status,
            });

            return (
              <PromotionCard
                key={promoId}
                cardId={getPromotionCardId(promo)}
                isFocused={
                  String(promo?.code || '').trim().toLowerCase() ===
                  requestedPromoCode.toLowerCase()
                }
                promotion={promo}
                effectiveStatus={effectiveStatus}
                canManage={canManage}
                onAnnounce={handleAnnounce}
                onEdit={handleEdit}
                onBuy={handleBuyAndRegister}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}