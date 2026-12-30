import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useData } from '../../../lib/useData';
import money from '../../../utils/formatCurrency';
import PaymentReceiptModal from '../../../components/common/PaymentReceiptModal';
import PaymentSuccessBanner from '../../../components/common/PaymentSuccessBanner';
import CheckoutPreviewStep from '../../../components/common/CheckoutPreviewStep';
import CheckoutPaymentStep from '../../../components/common/CheckoutPaymentStep';
import * as memberRegisterApi from '../api/memberRegisterApi';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';
import { createSwitchPreviewLoader, fetchSwitchPreview } from '../api/switchPreview.js';
import { recheckSettlement, resolveSettlement } from '../api/settlement.js';
import {
  normalizeSettlementResponse,
  settlePaymentViaApi,
} from '../../payments/api/paymentsApi';
import MemberPlanStep from '../components/MemberPlanStep';
import MemberFormStep, { formatPromoOptionLabel } from '../components/MemberFormStep';
import useMemberPhoto from '../components/useMemberPhoto';
import { photoError } from '../api/memberPhoto';
import { loadAllMembers } from '../api/membersApi';
import './MemberRegisterPage.css';

const EM_DASH = '\u2014';

const {
  buildRegistrationReceiptItem,
  calculateMemberPricing,
  clearPendingRenewalFromSession,
  clearPlanSwitchFromSession,
  ensureStartsWith09,
  fetchMembershipSettings,
  getPreselectedPlan,
  getTodayIso,
  processMemberRegistration,
  readPendingRenewalFromSession,
  readPlanSwitchFromSession,
  savePreselectedPlan,
  submitMemberRegistration,
  toEnglishOnly,
  validateMemberFormInput,
} = memberRegisterApi;

const EMPTY_CATALOG = [];

const INITIAL_FORM = {
  full_name: '',
  phone: '09',
  email: '',
  start_date: getTodayIso(),
  promotion_id: '',
  billing_mode: 'one_time',
  payment_method: 'cash',
  mobile_wallet: 'KPay',
  allow_partial: false,
  paid_amount_input: '',
  reference_id: '',
  slip_image_name: '',
  slip_image_preview: '',
  simulate_payment_fail: false,
};

function normalizePromoTarget(promo) {
  const raw = String(
    promo?.applicable_to ?? promo?.applicableTo ?? 'both'
  )
    .trim()
    .toLowerCase();
  if (raw === 'membership' || raw === 'memberships') return 'membership';
  if (raw === 'daily_pass' || raw === 'dailypass' || raw === 'daily') {
    return 'daily_pass';
  }
  return 'both';
}
function parsePromoDateStartMs(raw) {
  if (!raw) return null;
  const match = String(raw).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      0,
      0,
      0,
      0
    );
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}
function parsePromoDateEndMs(raw) {
  if (!raw) return null;
  const match = String(raw).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      23,
      59,
      59,
      999
    );
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}
function isPromoAvailableForSelection(promo, referenceDateStr) {
  if (!promo || typeof promo !== 'object') return false;
  const status = String(promo.status || 'active').toLowerCase();
  if (status !== 'active') return false;
  const refMs = referenceDateStr
    ? parsePromoDateStartMs(referenceDateStr) ?? Date.now()
    : Date.now();
  const startMs = parsePromoDateStartMs(
    promo.start_date ?? promo.startDate ?? promo.starts_at
  );
  if (startMs != null && refMs < startMs) return false;
  const endMs = parsePromoDateEndMs(
    promo.end_date ?? promo.endDate ?? promo.expires_at ?? promo.expiry_date
  );
  if (endMs != null && refMs > endMs) return false;
  const usedCount = Number(
    promo.used_count ?? promo.usedCount ?? promo.redemptions_count ?? 0
  );
  const maxUsesRaw =
    promo.max_uses ?? promo.maxUses ?? promo.usage_limit ?? promo.limit;
  if (maxUsesRaw !== null && maxUsesRaw !== undefined && maxUsesRaw !== '') {
    const maxUses = Number(maxUsesRaw);
    if (Number.isFinite(maxUses) && usedCount >= maxUses) return false;
  }
  const remainingRaw =
    promo.remaining_uses ?? promo.remainingUses ?? promo.remaining;
  if (remainingRaw !== null && remainingRaw !== undefined && remainingRaw !== '') {
    if (Number(remainingRaw) <= 0) return false;
  }
  return true;
}
function readPendingSettleFromSession() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem('member_register_settle');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function clearPendingSettleFromSession() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.removeItem('member_register_settle');
    window.sessionStorage.removeItem('member_register_step');
  } catch {
    // ignore storage error
  }
}

function readInitialStepFromSession() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return 'select_plan';
    }
    const step = window.sessionStorage.getItem('member_register_step');
    if (step === 'payment') return 'payment';
    return 'select_plan';
  } catch {
    return 'select_plan';
  }
}

async function fetchJsonSafe(path, signal) {
  try {
    if (path === '/members') return await loadAllMembers({ signal });
    return await authenticatedApiRequest('get', path, { signal });
  } catch {
    return null;
  }
}

const catalogEndpoints = {
  plans: '/membership-plans',
  promotions: '/promotions',
  subscriptions: '/subscriptions',
  members: '/members',
  payments: '/payments',
};

async function fetchRegisterCatalog(signal) {
  const entries = await Promise.all(Object.entries(catalogEndpoints).map(async ([key, path]) => {
    const response = await fetchJsonSafe(path, signal);
    const rows = response?.data ?? response;
    return Array.isArray(rows) ? [key, rows] : null;
  }));
  return Object.fromEntries(entries.filter(Boolean));
}

export default function MemberRegisterPage({ onNavigate }) {
  const { data, save } = useData();
  const queryClient = useQueryClient();
  const [registrationFee, setRegistrationFee] = useState(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsError, setSettingsError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const settings = await fetchMembershipSettings();
        if (cancelled) return;
        setRegistrationFee(settings.registrationFee);
        setSettingsError('');
      } catch (err) {
        if (cancelled) return;
        setRegistrationFee(null);
        setSettingsError(
          `Unable to load the configured registration fee: ${
            err?.message || 'Unknown error'
          }`
        );
      } finally {
        if (!cancelled) setSettingsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const [catalogLoading, setCatalogLoading] = useState(true);
  const [apiCatalog, setApiCatalog] = useState({
    plans: null,
    promotions: null,
    subscriptions: null,
    members: null,
    payments: null,
  });
  const [renewalCreditSnapshot, setRenewalCreditSnapshot] = useState({ memberId: null, balance: null, loading: false });

  async function syncRegisterCatalog() {
    const updated = await fetchRegisterCatalog();
    setApiCatalog(prev => ({ ...prev, ...updated }));
  }

  useEffect(() => {
    const controller = new AbortController();
    fetchRegisterCatalog(controller.signal).then(updated => {
      if (controller.signal.aborted) return;
      setApiCatalog(prev => ({ ...prev, ...updated }));
      setCatalogLoading(false);
    });
    return () => controller.abort();
  }, []);

  const plans = (apiCatalog.plans ?? data?.plans ?? []).filter(
    (plan) =>
      String(plan?.status || '').toLowerCase() === 'active' &&
      (plan?.announced === true || plan?.announced === 1)
  );
  const promotions = apiCatalog.promotions ?? data?.promotions ?? EMPTY_CATALOG;
  const subscriptions = apiCatalog.subscriptions ?? data?.subscriptions ?? EMPTY_CATALOG;
  const members = apiCatalog.members ?? data?.members ?? EMPTY_CATALOG;
  const fileInputRef = useRef(null);
  const [photoFile, setPhotoFile] = useState();
  const submitLockRef = useRef(false);

  const [pendingSettlement, setSettleMeta] = useState(() =>
    readPendingSettleFromSession()
  );
  const [renewalMeta, setRenewalMeta] = useState(() =>
    readPendingRenewalFromSession()
  );
  const [planSwitchMeta, setPlanSwitchMeta] = useState(() =>
    readPlanSwitchFromSession()
  );
  const [stage, setStage] = useState(() =>
    pendingSettlement ? 'payment' : readInitialStepFromSession()
  );
  const [renewalPaymentStarted, setRenewalPaymentStarted] = useState(false);
  const [chosenPlanId, setSelectedPlanId] = useState(() => {
    const pending = readPendingRenewalFromSession();
    if (pending?.plan_id) return String(pending.plan_id);
    const saved = getPreselectedPlan();
    if (saved) return saved;
    return '';
  });
  const selectedPlanId = chosenPlanId || String(plans[0]?.plan_id ?? plans[0]?.id ?? '');

  const [draft, setForm] = useState(() => {
    if (pendingSettlement) return { ...INITIAL_FORM };
    const pending = readPendingRenewalFromSession();
    if (pending) {
      return {
        ...INITIAL_FORM,
        full_name: pending.member_name || pending.full_name || '',
        phone: ensureStartsWith09(pending.member_phone || pending.phone || '09'),
        start_date: pending.next_start_date || getTodayIso(),
        billing_mode: 'one_time',
        payment_method: 'cash',
      };
    }

    const sw = readPlanSwitchFromSession();
    if (sw) {
      return {
        ...INITIAL_FORM,
        full_name: sw.full_name || '',
        phone: ensureStartsWith09(sw.phone || '09'),
        start_date: getTodayIso(),
      };
    }

    return INITIAL_FORM;
  });

  const [error, setError] = useState('');
  const [formErrors, setFormErrors] = useState({});
  const [paymentReferenceError, setPaymentReferenceError] = useState('');
  const [paymentSlipError, setPaymentSlipError] = useState('');
  const [result, setResult] = useState(null);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Resolve server details without resetting the payment method or form on refresh.
  const settleMeta = useMemo(
    () => resolveSettlement(pendingSettlement, apiCatalog.payments),
    [pendingSettlement, apiCatalog.payments]
  );
  const switchMember = planSwitchMeta && !renewalMeta ? members.find((row) =>
    (planSwitchMeta.member_id != null &&
      String(row.member_id ?? row.id ?? '') === String(planSwitchMeta.member_id)) ||
    (planSwitchMeta.member_code && String(row.member_code) === String(planSwitchMeta.member_code))
  ) : null;
  const photoUrl = useMemberPhoto(switchMember, photoFile);
  const form = useMemo(() => {
    if (settleMeta) {
      return {
        ...draft,
        full_name: settleMeta.payer_name || draft.full_name,
        phone: ensureStartsWith09(settleMeta.payer_phone || draft.phone),
        email: settleMeta.pending_registration?.email || draft.email,
        paid_amount_input: draft.allow_partial ? draft.paid_amount_input : String(settleMeta.remaining_amount),
      };
    }
    const member = switchMember;
    if (!member) return draft;
    return {
      ...draft,
      full_name: member.full_name || draft.full_name,
      phone: ensureStartsWith09(member.phone || draft.phone),
      email: member.email || draft.email,
    };
  }, [draft, switchMember, settleMeta]);

  const selectedPlan = useMemo(
    () =>
      plans.find(
        (p) => String(p.plan_id ?? p.id) === String(selectedPlanId)
      ) || null,
    [plans, selectedPlanId]
  );

  const isSettleMode = Boolean(pendingSettlement);
  const isRenewalMode = Boolean(
    !isSettleMode && renewalMeta && renewalMeta.mode === 'subscription_update'
  );
  const renewalSubscriptionCode =
    renewalMeta?.subscription_code ||
    subscriptions.find((sub) =>
      String(sub.subscription_id ?? sub.id ?? '') === String(renewalMeta?.subscription_id ?? '')
    )?.subscription_code ||
    (renewalMeta?.subscription_id ? `SUB-${renewalMeta.subscription_id}` : '');
  const renewalMember = useMemo(() => members.find((member) =>
    (renewalMeta?.member_id != null &&
      String(member.member_id ?? member.id ?? '') === String(renewalMeta.member_id)) ||
    (renewalMeta?.member_code &&
      String(member.member_code || '').toLowerCase() === String(renewalMeta.member_code).toLowerCase())
  ) || null, [members, renewalMeta?.member_id, renewalMeta?.member_code]);
  const renewalCreditMemberId = renewalMeta?.member_id ?? renewalMember?.member_id ?? renewalMember?.id ?? null;
  const renewalCreditLoading = Boolean(isRenewalMode && renewalCreditMemberId != null && renewalCreditSnapshot.memberId !== String(renewalCreditMemberId));
  const renewalCreditBalance = Math.max(0, Number(
    renewalCreditSnapshot.memberId === String(renewalCreditMemberId)
      ? renewalCreditSnapshot.balance
      : renewalMember?.credit_balance
  ) || 0);

  useEffect(() => {
    if (!isRenewalMode || renewalCreditMemberId == null) return undefined;
    const controller = new AbortController();
    const memberId = String(renewalCreditMemberId);
    setRenewalCreditSnapshot((current) => ({ ...current, loading: true }));
    fetchJsonSafe(`/members/${encodeURIComponent(memberId)}`, controller.signal)
      .then((payload) => {
        if (controller.signal.aborted) return;
        const member = payload?.member ?? payload?.data?.member ?? payload?.data ?? payload;
        const balance = Number(member?.credit_balance);
        setRenewalCreditSnapshot({
          memberId,
          balance: Number.isFinite(balance) && balance >= 0
            ? balance
            : Number(renewalMember?.credit_balance) || 0,
          loading: false,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRenewalCreditSnapshot({
            memberId,
            balance: Number(renewalMember?.credit_balance) || 0,
            loading: false,
          });
        }
      });
    return () => controller.abort();
  }, [isRenewalMode, renewalCreditMemberId, renewalMember?.credit_balance]);
  const isPlanSwitchMode = Boolean(
    !isSettleMode &&
      !isRenewalMode &&
      planSwitchMeta &&
      (planSwitchMeta.create_new_member === false ||
        planSwitchMeta.switch_from_subscription_id)
  );

  const activePromos = useMemo(
    () =>
      promotions.filter((pr) => {
        if (normalizePromoTarget(pr) === 'daily_pass' || !isPromoAvailableForSelection(pr, form.start_date)) return false;
        if (isPlanSwitchMode && (pr.new_member_only || pr.first_time_only)) {
          return false;
        }
        return true;
      }),
    [promotions, isPlanSwitchMode, form.start_date]
  );

  const selectedPromo = useMemo(
    () =>
      activePromos.find(
        (pr) => String(pr.promotion_id ?? pr.id) === String(form.promotion_id)
      ) || null,
    [activePromos, form.promotion_id]
  );

  const switchMemberId = planSwitchMeta?.member_id;
  const switchPlanId = selectedPlan?.plan_id ?? selectedPlan?.id;
  const switchPromoCode = selectedPromo?.code || '';
  const switchKey = isPlanSwitchMode && switchMemberId && switchPlanId
    ? JSON.stringify([String(switchMemberId), String(switchPlanId), form.start_date, switchPromoCode])
    : '';
  const [switchPreviewState, setSwitchPreviewState] = useState({ key: '', preview: null, error: '' });
  const switchLoader = useMemo(() => createSwitchPreviewLoader(fetchSwitchPreview, setSwitchPreviewState), []);
  useEffect(() => {
    if (switchKey) {
      switchLoader.load(switchKey, { memberId: switchMemberId, planId: switchPlanId, startDate: form.start_date, promoCode: switchPromoCode });
    }
    return () => switchLoader.invalidate();
  }, [switchKey, switchLoader, switchMemberId, switchPlanId, form.start_date, switchPromoCode]);
  const switchPreview = switchKey && switchPreviewState.key === switchKey ? switchPreviewState.preview : null;
  const previousSwitchSubscription = useMemo(() => {
    if (!planSwitchMeta?.switch_from_subscription_id) return null;
    return subscriptions.find((sub) =>
      String(sub.subscription_id ?? sub.id ?? '') ===
      String(planSwitchMeta.switch_from_subscription_id)
    ) || null;
  }, [subscriptions, planSwitchMeta?.switch_from_subscription_id]);
  const previousSwitchSubscriptionCode =
    previousSwitchSubscription?.subscription_code ||
    planSwitchMeta?.subscription_code ||
    (planSwitchMeta?.switch_from_subscription_id
      ? `SUB-${planSwitchMeta.switch_from_subscription_id}`
      : EM_DASH);
  const planSwitchMember = useMemo(() => members.find((member) =>
    (planSwitchMeta?.member_id != null &&
      String(member.member_id ?? member.id ?? '') === String(planSwitchMeta.member_id)) ||
    (planSwitchMeta?.member_code &&
      String(member.member_code || '').toLowerCase() === String(planSwitchMeta.member_code).toLowerCase())
  ) || null, [members, planSwitchMeta?.member_id, planSwitchMeta?.member_code]);
  const memberCreditBalanceValue = planSwitchMember?.credit_balance;
  const parsedMemberCreditBalance =
    memberCreditBalanceValue == null || memberCreditBalanceValue === ''
      ? null
      : Number(memberCreditBalanceValue);
  const switchCreditBalance = switchPreview?.availableCredit ??
    (Number.isFinite(parsedMemberCreditBalance) ? parsedMemberCreditBalance : null);
  const switchCreditRemaining = switchPreview?.remainingCredit ??
    (switchCreditBalance != null && switchPreview
      ? Math.max(0, switchCreditBalance - switchPreview.appliedCredit)
      : null);

  const waiveRegisterFee = Boolean(isRenewalMode || isPlanSwitchMode);

  const basePricing = useMemo(
    () =>
      calculateMemberPricing({
        selectedPlan,
        selectedPromo,
        startDate: form.start_date,
        registrationFee: registrationFee ?? 0,
        waiveRegisterFee,
      }),
    [
      selectedPlan,
      selectedPromo,
      form.start_date,
      registrationFee,
      waiveRegisterFee,
    ]
  );

  const renewalPlanPrice = isRenewalMode ? Math.max(0, Number(basePricing.finalPrice) || 0) : 0;
  const renewalCreditApplied = isRenewalMode
    ? Math.min(renewalCreditBalance, renewalPlanPrice)
    : 0;
  const renewalCreditRemaining = isRenewalMode
    ? Math.max(0, renewalCreditBalance - renewalCreditApplied)
    : 0;
  const renewalAmountAfterCredit = isRenewalMode
    ? Math.ceil(Math.max(0, renewalPlanPrice - renewalCreditApplied) / 100) * 100
    : 0;
  const creditOnlyRenewal = isRenewalMode && renewalCreditApplied > 0 && renewalAmountAfterCredit === 0;
  const showRenewalCreditReview = isRenewalMode && renewalCreditApplied > 0 && renewalAmountAfterCredit > 0 && !renewalPaymentStarted;

  const pricing = useMemo(() => {
    if (isPlanSwitchMode) return { ...basePricing, finalPrice: switchPreview?.payable ?? 0 };
    if (isRenewalMode) return { ...basePricing, finalPrice: renewalAmountAfterCredit };
    if (!isSettleMode) return basePricing;
    const dueAmt = Number(settleMeta?.remaining_amount || 0);
    return {
      ...basePricing,
      planPrice: dueAmt,
      registerFee: 0,
      planDiscount: 0,
      feeDiscount: 0,
      finalPrice: dueAmt,
    };
  }, [isPlanSwitchMode, switchPreview, isRenewalMode, renewalAmountAfterCredit, isSettleMode, settleMeta, basePricing]);

  const effectivePaidAmount = useMemo(() => {
    const partialEnabled = form.allow_partial && !isSettleMode && !isRenewalMode && form.billing_mode !== 'auto_recurring' && form.payment_method !== 'stripe';
    if (!partialEnabled) {
      return pricing.finalPrice;
    }
    const rawText = String(form.paid_amount_input ?? '').trim();
    if (rawText === '') return null;
    const raw = Number(rawText);
    if (!Number.isFinite(raw)) return null;
    return raw;
  }, [
    form.allow_partial,
    form.billing_mode,
    form.payment_method,
    isSettleMode,
    isRenewalMode,
    form.paid_amount_input,
    pricing.finalPrice,
  ]);

  const remainingBalance = useMemo(() => {
    if (!form.allow_partial || isSettleMode || isRenewalMode || form.billing_mode === 'auto_recurring' || form.payment_method === 'stripe') return 0;
    return Math.max(0, pricing.finalPrice - effectivePaidAmount);
  }, [
    form.allow_partial,
    form.billing_mode,
    form.payment_method,
    isSettleMode,
    isRenewalMode,
    pricing.finalPrice,
    effectivePaidAmount,
  ]);

  const receiptItem = useMemo(
    () =>
      buildRegistrationReceiptItem({
        result,
        pricing,
        selectedPlan,
        selectedPromo,
        form,
        activeReceipt,
      }),
    [result, pricing, selectedPlan, selectedPromo, form, activeReceipt]
  );

  function clearFeedback() {
    setError('');
    setFormErrors({});
    setPaymentReferenceError('');
    setPaymentSlipError('');
    setResult(null);
  }

  function handleGoToMemberList() {
    if (typeof onNavigate === 'function') {
      onNavigate('members');
    }
    if (typeof window !== 'undefined') {
      window.location.hash = '#/members';
    }
  }

  function handleSelectPlan(planId) {
    setSelectedPlanId(planId);
    clearFeedback();
    savePreselectedPlan(planId);
  }

  function handleTextChange(e) {
    const { name, value, type, checked } = e.target;
    clearFeedback();
    if (name === 'reference_id') setPaymentReferenceError('');

    if (type === 'checkbox') {
      setForm((prev) => ({
        ...prev,
        [name]: checked,
        paid_amount_input:
          name === 'allow_partial' && !checked
            ? String(pricing.finalPrice ?? 0)
            : prev.paid_amount_input,
      }));
      return;
    }

    if (name === 'full_name') {
      setForm((prev) => ({ ...prev, full_name: [...value].slice(0, 120).join('') }));
      return;
    }

    if (name === 'phone') {
      setForm((prev) => ({ ...prev, phone: ensureStartsWith09(value) }));
      return;
    }

    if (name === 'email') {
      const cleanedEmail = toEnglishOnly(value, false).slice(0, 150);
      setForm((prev) => ({ ...prev, email: cleanedEmail }));
      return;
    }

    if (name === 'paid_amount_input') {
      if (value === '') {
        setForm((prev) => ({ ...prev, paid_amount_input: '' }));
        return;
      }
      const parsed = Number(value);
      if (
        !Number.isFinite(parsed) ||
        parsed < 0 ||
        parsed > pricing.finalPrice
      ) {
        return;
      }
      setForm((prev) => ({ ...prev, paid_amount_input: String(parsed) }));
      return;
    }

    if (name === 'billing_mode') {
      setForm((prev) => ({
        ...prev,
        billing_mode: value,
        payment_method: value === 'auto_recurring' ? 'stripe' : (prev.payment_method === 'stripe' ? 'cash' : prev.payment_method),
        allow_partial: false,
        paid_amount_input: String(pricing.finalPrice ?? 0),
      }));
      return;
    }

    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handlePromoChange(e) {
    const nextPromoId = e.target.value;
    clearFeedback();
    setForm((prev) => ({
      ...prev,
      promotion_id: nextPromoId,
    }));
  }

  function handleImageFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    clearFeedback();

    e.target.value = '';
    const validationError = photoError(file);
    if (validationError) return setError(validationError);
    setPhotoFile(file);
  }

  function handleRemoveImage() {
    clearFeedback();
    setPhotoFile(undefined);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function handleReplaceImage() {
    clearFeedback();
    fileInputRef.current?.click();
  }

  function handleProceedFromPlan() {
    clearFeedback();
    if (!selectedPlan) {
      setError('Please select a plan first.');
      return;
    }

    if (
      !isPlanSwitchMode &&
      !isRenewalMode &&
      !waiveRegisterFee &&
      (settingsLoading || registrationFee === null)
    ) {
      setError(
        settingsError ||
          (settingsLoading
            ? 'Loading the configured registration fee...'
            : 'The configured registration fee could not be loaded. Registration is unavailable until the server settings load.')
      );
      return;
    }

    if (isPlanSwitchMode) {
      if (!switchPreview) {
        setError(switchPreviewState.key === switchKey && switchPreviewState.error || 'Plan switch pricing is still loading or unavailable.');
        return;
      }
      setStage('preview');
      return;
    }

    setStage('form');
  }

  function handleProceedFromForm(e) {
    e.preventDefault();
    clearFeedback();

    const check = validateMemberFormInput({
      full_name: form.full_name,
      phone: form.phone,
      email: form.email,
    });

    if (!check.ok) {
      setFormErrors(check.errors || {});
      setError('');
      return;
    }

    setForm((prev) => ({
      ...prev,
      full_name: check.cleaned.full_name,
      phone: check.cleaned.phone,
      email: check.cleaned.email,
    }));
    setStage('preview');
  }

  async function handleOpenReceiptModal() {
    if (!receiptItem) return;
    const idKey = receiptItem.receipt_no;
    if (idKey) {
      try {
        const dataJson = await authenticatedApiRequest(
          'get',
          `/receipts/${encodeURIComponent(idKey)}`
        );
        const rec = dataJson?.receipt || dataJson?.payment;
        if (rec) {
          setActiveReceipt({
            ...receiptItem,
            ...rec,
            receipt_no: rec.receipt_no || receiptItem.receipt_no,
          });
          return;
        }
      } catch {
        // Fallback to server-derived receiptItem
      }
    }
    setActiveReceipt(receiptItem);
  }

  async function handleConfirmPayment(e) {
    const creditOnly = Boolean(e?.creditOnly);
    const checkoutForm = creditOnly
      ? {
          ...form,
          billing_mode: 'one_time',
          payment_method: 'cash',
          allow_partial: false,
          paid_amount_input: '0',
          reference_id: '',
          slip_image_name: '',
          slip_image_preview: '',
        }
      : form;
    e?.preventDefault?.();
    if (isSubmitting || submitLockRef.current || (isSettleMode && !settleMeta)) return;

    clearFeedback();

    if (creditOnly && !(
      (isPlanSwitchMode && switchPreview?.payable === 0 && switchPreview.appliedCredit > 0) ||
      (isRenewalMode && creditOnlyRenewal)
    )) {
      setError('Credit can confirm this payment only when it fully covers the amount due.');
      return;
    }

    if (!isSettleMode && !selectedPlan) {
      setError('Selected plan is missing.');
      return;
    }

    if (isPlanSwitchMode && !switchPreview) {
      setError(switchPreviewState.key === switchKey && switchPreviewState.error || 'Plan switch pricing is still loading or unavailable.');
      return;
    }

    if (
      !isSettleMode &&
      !waiveRegisterFee &&
      (settingsLoading || registrationFee === null)
    ) {
      setError(
        settingsError ||
          (settingsLoading
            ? 'Loading the configured registration fee...'
            : 'The configured registration fee could not be loaded. Registration is unavailable until the server settings load.')
      );
      return;
    }

    const partialEnabled = checkoutForm.allow_partial && !isSettleMode && !isRenewalMode && checkoutForm.billing_mode !== 'auto_recurring' && checkoutForm.payment_method !== 'stripe';
    if (isSettleMode && checkoutForm.allow_partial) {
      if (!(effectivePaidAmount > 0 && effectivePaidAmount < settleMeta.remaining_amount)) {
        setError('Enter an amount above zero and below the outstanding balance, or turn off partial payment to settle in full.');
        return;
      }
    } else if (partialEnabled) {
      const rawPartial = String(checkoutForm.paid_amount_input ?? '').trim();
      const parsedPartial = rawPartial === '' ? NaN : Number(rawPartial);
      const validPartial =
        Number.isFinite(parsedPartial) &&
        parsedPartial >= 0 &&
        (pricing.finalPrice > 0
          ? parsedPartial < pricing.finalPrice
          : parsedPartial === 0);
      if (!validPartial || effectivePaidAmount === null) {
        setError(
          pricing.finalPrice > 0
            ? `Partial amount must be between 0 MMK and ${Math.max(
                0,
                pricing.finalPrice - 1
              ).toLocaleString()} MMK.`
            : 'Partial amount must be 0 MMK when the total is zero.'
        );
        return;
      }
    }

    if (checkoutForm.payment_method === 'mobile_banking') {
      const hasReference = Boolean(checkoutForm.reference_id.trim());
      const hasSlip = Boolean(checkoutForm.slip_image_preview || checkoutForm.slip_image_name);
      if (!hasReference) {
        setPaymentReferenceError('Please enter a mobile banking transaction reference no.');
      }
      if (!hasSlip) {
        setPaymentSlipError('Please attach a payment slip screenshot.');
      }
      if (!hasReference || !hasSlip) {
        return;
      }
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      if (isSettleMode) {
        // A second cashier may have settled this balance while checkout was open.
        const latest = await fetchJsonSafe('/payments');
        const settleNow = recheckSettlement(settleMeta, latest?.data ?? latest);
        if (!settleNow) {
          setApiCatalog(prev => ({ ...prev, payments: null }));
          return;
        }
        const settledNow = form.allow_partial ? effectivePaidAmount : settleNow.remaining_amount;
        const paidAtIso = new Date().toISOString();
        const paidDateIso = getTodayIso();

        const paymentMethodLabel =
          form.payment_method === 'mobile_banking'
            ? `Mobile Banking (${form.mobile_wallet})`
            : form.payment_method === 'stripe'
              ? 'Stripe'
            : 'Cash';

        const targetPayId = settleNow.payment_id;
        const targetRcptNo = settleNow.receipt_no;
        const pendingRegistration = settleNow.pending_registration;
        const cleanPhone = settleNow.payer_phone;
        const cleanName = settleNow.payer_name;
        let resolvedMemberId = settleNow.member_id ?? null;
        let resolvedMemberCode = settleNow.member_code ?? null;
        let resolvedSubId = settleNow.subscription_id ?? null;

        // A pending registration has no member yet. OTM links it on settlement.
        const apiRes = await settlePaymentViaApi(targetPayId, {
          receipt_no: targetRcptNo,
          member_id: resolvedMemberId,
          full_name: cleanName,
          phone: cleanPhone,
          email: pendingRegistration?.email || settleNow.member?.email || null,
          settle_amount: settledNow,
          payment_method: form.payment_method,
          mobile_provider: form.payment_method === 'mobile_banking' ? form.mobile_wallet : null,
          reference_id: form.reference_id.trim() || null,
          payment_proof_url: form.slip_image_preview || null,
        });

        let settlement = normalizeSettlementResponse(apiRes);
        if (settlement.isUnconfirmed) {
          const reconcileIdentifier = targetRcptNo || targetPayId;
          if (reconcileIdentifier) {
            try {
              const receiptData = await authenticatedApiRequest(
                'get',
                `/receipts/${encodeURIComponent(String(reconcileIdentifier))}`
              );
              const receiptBody =
                receiptData?.data &&
                typeof receiptData.data === 'object' &&
                (receiptData.data.receipt || receiptData.data.payment)
                  ? receiptData.data
                  : receiptData;
              const receiptPayment =
                receiptBody?.receipt || receiptBody?.payment || null;
              if (receiptPayment) {
                settlement = normalizeSettlementResponse({
                  ...(apiRes && typeof apiRes === 'object' ? apiRes : {}),
                  original_payment: receiptPayment,
                  remaining_amount: receiptPayment.remaining_amount,
                });
              }
            } catch {
              // Keep the unconfirmed state and let the user reconcile in Payments.
            }
          }
        }

        if (settlement.isUnconfirmed) {
          setActiveReceipt(null);
          setStage('receipt');
          setResult({
            type: 'unconfirmed',
            isUnconfirmed: true,
            isSettleComplete: false,
            paymentType:
              settleNow.payment_type ||
              'registration',
            paymentMethod:
              form.payment_method,
            paymentStatus: 'unconfirmed',
            title: 'Settlement Status Unconfirmed',
            detail: `The server accepted the settlement request but did not return a complete original-payment balance${
              settlement.reason ? ` (${settlement.reason})` : ''
            }. Check the Payments list or receipt before trying again.`,
            paymentId: settlement.receiptNo || null,
            receiptNo: settlement.receiptNo || null,
            memberCode: resolvedMemberCode,
            subscriptionId: resolvedSubId,
            memberName: cleanName,
            phone: cleanPhone,
            paidAmount: settlement.settledNow ?? null,
            remainingAmount: settlement.originalRemaining ?? null,
            statusBadge: 'unconfirmed',
          });
          return;
        }

        const apiSettlementPayment = settlement.settlementPayment;
        const apiOriginalPayment = settlement.originalPayment;
        const settleReceiptNo = settlement.receiptNo;
        const serverRemaining = settlement.originalRemaining;
        const serverSettledNow = settlement.settledNow;
        const settlementRemaining = settlement.settlementRemaining;
        const isFullySettledNow = settlement.isFullySettled;
        const settlementPaidAtRaw =
          apiSettlementPayment.paid_at ||
          apiSettlementPayment.created_at ||
          paidAtIso;
        const settlementPaidAtDate = new Date(settlementPaidAtRaw);
        const serverPaidAtIso = Number.isNaN(settlementPaidAtDate.getTime())
          ? paidAtIso
          : settlementPaidAtDate.toISOString();
        const serverPaidDateIso = getTodayIso(settlementPaidAtDate);

        const apiMember =
          settlement.member ||
          apiRes?.member ||
          apiRes?.registration?.member ||
          null;
        const apiSubscription =
          settlement.subscription ||
          apiRes?.subscription ||
          apiRes?.registration?.subscription ||
          null;

        let memberRecordToSave = null;
        let subscriptionRecordToSave = null;

        if (apiMember) {
          const apiMemberId =
            apiMember.member_id ?? apiMember.memberId ?? apiMember.id;
          const apiMemberCode =
            apiMember.member_code || apiMember.memberCode || resolvedMemberCode;
          resolvedMemberId = apiMemberId ?? resolvedMemberId;
          resolvedMemberCode = apiMemberCode ?? resolvedMemberCode;

          memberRecordToSave = {
            ...apiMember,
            id: apiMemberId ?? resolvedMemberId,
            member_id: apiMemberId ?? resolvedMemberId,
            member_code: apiMemberCode,
            full_name:
              apiMember.full_name ||
              apiMember.fullName ||
              pendingRegistration?.full_name ||
              cleanName,
            phone:
              apiMember.phone || pendingRegistration?.phone || cleanPhone,
          };
        }

        if (apiSubscription) {
          const apiSubscriptionId =
            apiSubscription.subscription_id ??
            apiSubscription.subscriptionId ??
            apiSubscription.id;
          resolvedSubId = apiSubscriptionId ?? resolvedSubId;

          subscriptionRecordToSave = {
            ...apiSubscription,
            id: apiSubscriptionId ?? resolvedSubId,
            subscription_id: apiSubscriptionId ?? resolvedSubId,
            subscription_code:
              apiSubscription.subscription_code ||
              apiSubscription.subscriptionCode ||
              null,
            member_id: resolvedMemberId,
            member_code: resolvedMemberCode,
            member_name:
              memberRecordToSave?.full_name ||
              pendingRegistration?.full_name ||
              cleanName,
            plan_id:
              apiSubscription.plan_id ??
              apiSubscription.planId ??
              pendingRegistration?.plan_id ??
              null,
            plan_name:
              apiSubscription.plan_name_snapshot ||
              apiSubscription.plan_name ||
              apiSubscription.planName ||
              pendingRegistration?.plan_name_snapshot ||
              pendingRegistration?.plan_name ||
              'Membership Plan',
            start_date:
              apiSubscription.start_date ||
              pendingRegistration?.start_date ||
              paidDateIso,
            end_date:
              apiSubscription.end_date ||
              pendingRegistration?.end_date ||
              paidDateIso,
            status: apiSubscription.status || 'active',
          };
        }

        if (typeof save === 'function') {
          const sourcePayment =
            apiOriginalPayment ||
            apiRes?.source_payment ||
            apiRes?.original_payment ||
            settleNow;
          const originalPaidAmount = Number(
            settlement.paidTotalSoFar ??
              sourcePayment.original_paid_amount_snapshot ??
              sourcePayment.paid_amount_snapshot ??
              sourcePayment.paid_amount ??
              sourcePayment.amount ??
              settleNow.paid_amount ??
              0
          );
          save('payments', {
            ...sourcePayment,
            id: sourcePayment.id ?? targetPayId,
            payment_id: sourcePayment.payment_id ?? targetPayId,
            receipt_no: sourcePayment.receipt_no || targetRcptNo,
            member_id: resolvedMemberId ?? sourcePayment.member_id ?? null,
            member_code:
              resolvedMemberCode ?? sourcePayment.member_code ?? null,
            member_name: cleanName,
            payer_name: cleanName,
            payer_code: resolvedMemberCode ?? sourcePayment.payer_code ?? null,
            subscription_id:
              resolvedSubId ?? sourcePayment.subscription_id ?? null,
            subscription_code:
              subscriptionRecordToSave?.subscription_code ??
              sourcePayment.subscription_code ??
              null,
            original_paid_amount_snapshot: originalPaidAmount,
            remaining_amount: serverRemaining,
            balance_due: serverRemaining,
            status: isFullySettledNow ? 'paid' : 'partial',
            is_settled: isFullySettledNow,
            settled_at: isFullySettledNow ? serverPaidAtIso : null,
            registration_pending: Boolean(
              pendingRegistration && !isFullySettledNow
            ),
          });

          if (memberRecordToSave) {
            save('members', memberRecordToSave);
          }
          if (subscriptionRecordToSave) {
            save('subscriptions', subscriptionRecordToSave);
          }
        }

        const settledPlanName =
          subscriptionRecordToSave?.plan_name ||
          pendingRegistration?.plan_name_snapshot ||
          pendingRegistration?.plan_name ||
          settleNow.subscription?.plan_name_snapshot ||
          settleNow.item_name_snapshot ||
          settleNow.item_name ||
          'Membership Plan';

        const newSettlementTransactionRow = {
          ...(apiSettlementPayment || {}),
          id:
            apiSettlementPayment?.payment_id ??
            apiSettlementPayment?.id ??
            settleReceiptNo,
          payment_id:
            apiSettlementPayment?.payment_id ??
            apiSettlementPayment?.id ??
            settleReceiptNo,
          receipt_no: settleReceiptNo,
          payment_type:
            settleNow.payment_type ||
            'registration',
          settled_from_payment_id: targetPayId || null,
          settled_from_receipt_no: targetRcptNo || null,
          member_id: resolvedMemberId,
          member_code: resolvedMemberCode,
          payer_code: resolvedMemberCode,
          subscription_id: resolvedSubId,
          subscription_code:
            subscriptionRecordToSave?.subscription_code ||
            apiSettlementPayment?.subscription_code ||
            null,
          member_name: cleanName,
          payer_name: cleanName,
          phone: cleanPhone,
          payer_phone: cleanPhone,
          plan_name: settledPlanName,
          item_name_snapshot: `${settledPlanName} (Settlement)`,
          billing_mode: 'one_time',
          method: paymentMethodLabel,
          payment_method:
            form.payment_method,
          provider: paymentMethodLabel,
          reference_id: form.reference_id.trim() || null,
          amount: serverSettledNow,
          paid_amount: serverSettledNow,
          paid_amount_snapshot: serverSettledNow,
          remaining_amount:
            settlementRemaining != null ? settlementRemaining : 0,
          balance_due:
            settlementRemaining != null ? settlementRemaining : 0,
          status: apiSettlementPayment.status || 'paid',
          paid_date: serverPaidDateIso,
          paid_at: serverPaidAtIso,
        };

        if (typeof save === 'function') {
          save('payments', newSettlementTransactionRow);
        }

        await syncRegisterCatalog();

        clearPendingSettleFromSession();
        setSettleMeta(null);
        setActiveReceipt(null);
        setStage('receipt');
        setResult({
          type: isFullySettledNow ? 'success' : 'warning',
          isSettleComplete: true,
          paymentType:
            apiSettlementPayment.payment_type ||
            settleNow.payment_type ||
            'registration',
          paymentMethod:
            apiSettlementPayment.payment_method ||
            form.payment_method,
          paymentStatus: isFullySettledNow ? 'paid' : 'partial',
          title: isFullySettledNow
            ? 'Balance Settled & Paid'
            : 'Partial Settlement Saved',
          detail: isFullySettledNow
            ? `ယခုပေးချေငွေ ${money(serverSettledNow)} (Remaining: 0 MMK) ကို သီးခြား transaction အဖြစ် မှတ်တမ်းတင်ပြီးပါပြီ။`
            : `ယခုပေးချေငွေ ${money(serverSettledNow)} ကို မှတ်တမ်းတင်ပြီးပါပြီ · ကျန်ရှိငွေ: ${money(serverRemaining)}။`,
          paymentId: settleReceiptNo,
          receiptNo: settleReceiptNo,
          memberCode: resolvedMemberCode,
          subscriptionId:
            subscriptionRecordToSave?.subscription_code || resolvedSubId,
          memberName: cleanName,
          phone: cleanPhone,
          planName: settledPlanName,
          paidAmount: serverSettledNow,
          remainingAmount: serverRemaining,
          settlementRemainingAmount:
            settlementRemaining != null ? settlementRemaining : 0,
          baseAmount: serverSettledNow,
          discountAmount: 0,
          paidDate: serverPaidDateIso,
          paidAtLabel: serverPaidAtIso,
          statusBadge: isFullySettledNow ? 'paid' : 'partial',
        });
        return;
      }

      const pendingBeforeSubmit = readPendingRenewalFromSession() || renewalMeta;
      const switchBeforeSubmit = readPlanSwitchFromSession() || planSwitchMeta;
      const wasRenewalUpdate = Boolean(
        pendingBeforeSubmit &&
          pendingBeforeSubmit.mode === 'subscription_update' &&
          pendingBeforeSubmit.subscription_id
      );
      const wasPlanSwitch = Boolean(
        !wasRenewalUpdate &&
          switchBeforeSubmit &&
          (switchBeforeSubmit.create_new_member === false ||
            switchBeforeSubmit.switch_from_subscription_id)
      );

      let preservedMember = null;
      if (wasPlanSwitch) {
        preservedMember =
          members.find(
            (m) =>
              (switchBeforeSubmit.member_id != null &&
                String(m.member_id ?? m.id ?? '') ===
                  String(switchBeforeSubmit.member_id)) ||
              (switchBeforeSubmit.member_code &&
                m.member_code &&
                String(m.member_code).toLowerCase() ===
                  String(switchBeforeSubmit.member_code).toLowerCase()) ||
              (switchBeforeSubmit.phone &&
                m.phone &&
                String(m.phone).replace(/\D/g, '') ===
                  String(switchBeforeSubmit.phone).replace(/\D/g, ''))
          ) || null;
      }

      const effectiveForm = wasRenewalUpdate
        ? {
            ...checkoutForm,
            billing_mode: 'one_time',
            full_name:
              form.full_name.trim() || pendingBeforeSubmit.member_name || '',
            phone:
              ensureStartsWith09(form.phone) !== '09'
                ? form.phone
                : ensureStartsWith09(pendingBeforeSubmit.member_phone || '09'),
            start_date:
              form.start_date ||
              pendingBeforeSubmit.next_start_date ||
              getTodayIso(),
          }
        : wasPlanSwitch
          ? {
              ...checkoutForm,
              full_name:
                form.full_name.trim() ||
                preservedMember?.full_name ||
                switchBeforeSubmit.full_name ||
                '',
              phone:
                ensureStartsWith09(form.phone) !== '09'
                  ? form.phone
                  : ensureStartsWith09(
                      preservedMember?.phone || switchBeforeSubmit.phone || '09'
                    ),
              member_id:
                preservedMember?.member_id ??
                preservedMember?.id ??
                switchBeforeSubmit.member_id,
              member_code:
                preservedMember?.member_code || switchBeforeSubmit.member_code,
              start_date: form.start_date || getTodayIso(),
              switched_from_subscription_id:
                switchBeforeSubmit.switch_from_subscription_id,
            }
          : { ...checkoutForm, start_date: checkoutForm.start_date || getTodayIso() };

      const runner =
        typeof processMemberRegistration === 'function'
          ? processMemberRegistration
          : submitMemberRegistration;

      const summary = await Promise.resolve(
        runner({
          form: effectiveForm,
          photoFile,
          selectedPlan,
          selectedPromo,
          pricing,
          effectivePaidAmount: creditOnly ? 0 : effectivePaidAmount,
          remainingBalance,
          existingSubscriptions: subscriptions,
          existingMember: preservedMember,
          save,
        })
      );

      await syncRegisterCatalog();

      if (wasRenewalUpdate && summary?.type !== 'error') {
        setRenewalMeta(null);
        void queryClient.invalidateQueries({ queryKey: ['member-profile'] });
      }
      if (wasPlanSwitch && summary?.type !== 'error') {
        setPlanSwitchMeta(null);
      }

      setActiveReceipt(null);
      setStage('receipt');
      setResult({
        ...summary,
        paymentId: summary?.paymentId || summary?.receiptNo || null,
        receiptNo: summary?.receiptNo || summary?.paymentId || null,
        subscriptionId: summary?.subscriptionId || null,
        isRenewalUpdate: wasRenewalUpdate,
        isPlanSwitch: wasPlanSwitch,
        memberCode:
          summary?.memberCode ||
          preservedMember?.member_code ||
          switchBeforeSubmit?.member_code ||
          null,
        memberName:
          summary?.memberName ||
          effectiveForm.full_name.trim() ||
          preservedMember?.full_name ||
          pendingBeforeSubmit?.member_name ||
          switchBeforeSubmit?.full_name ||
          'Member',
        phone:
          summary?.memberPhone ||
          summary?.phone ||
          effectiveForm.phone.trim() ||
          preservedMember?.phone ||
          pendingBeforeSubmit?.member_phone ||
          switchBeforeSubmit?.phone ||
          EM_DASH,
        planName: summary?.planName || selectedPlan?.name || 'Membership Plan',
        paidAmount: summary?.paidAmount ?? null,
        remainingAmount: summary?.remainingAmount ?? null,
        paidDate: summary?.paidDate || getTodayIso(),
        paidAtLabel: summary?.paidAtLabel || new Date().toISOString(),
        statusBadge:
          summary?.statusBadge ||
          summary?.paymentStatus ||
          (summary?.type === 'success'
            ? 'paid'
            : summary?.type === 'warning'
              ? 'partial'
              : 'failed'),
      });
    } catch (submitError) {
      setError(
        `Registration/payment was not saved to the database: ${
          submitError?.message ||
          'Please check the backend connection and try again.'
        }`
      );
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  }

  function handleDoneReset() {
    clearPendingSettleFromSession();
    clearPendingRenewalFromSession();
    clearPlanSwitchFromSession();
    setSettleMeta(null);
    setRenewalMeta(null);
    setPlanSwitchMeta(null);
    setActiveReceipt(null);
    clearFeedback();
    setForm({ ...INITIAL_FORM, start_date: getTodayIso() });
    setPhotoFile(undefined);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setStage('select_plan');

    try {
      sessionStorage.setItem('payments_preset_tab', 'membership');
      sessionStorage.removeItem('payments_preset_query');
    } catch {
      // Payment list still opens with its default view if storage is unavailable.
    }
    if (typeof onNavigate === 'function') {
      onNavigate('payments');
    }
    if (typeof window !== 'undefined') {
      window.location.hash = '#/payments';
    }
  }

  const isReceiptReady =
    result?.type === 'success' ||
    result?.type === 'warning' ||
    result?.type === 'unconfirmed';
  const visibleError = error || (isReceiptReady || isSettleMode ? '' : settingsError);

  function returnToPayments() {
    clearPendingSettleFromSession();
    setSettleMeta(null);
    if (typeof onNavigate === 'function') onNavigate('payments');
    if (typeof window !== 'undefined') window.location.hash = '#/payments';
  }

  if (isSettleMode && !isReceiptReady && !settleMeta) {
    return (
      <section className="mrf-page">
        <h2>Settle Remaining Balance</h2>
        {catalogLoading ? (
          <p role="status">Checking the current balance…</p>
        ) : (
          <p role="alert">The payment changed or its outstanding balance could not be verified. Reopen it from Payments.</p>
        )}
        <button type="button" className="button secondary" onClick={returnToPayments}>
          Back to Payments
        </button>
      </section>
    );
  }

  return (
    <section className="mrf-page">
      <div className="page-heading">
        <div>
          <h1>
            {isReceiptReady
              ? result.title || 'Payment Completed'
              : isSettleMode
                ? `Settle Remaining Balance · ${settleMeta.receipt_no || settleMeta.payment_id || ''}`
                : isPlanSwitchMode
                  ? 'Change Member Plan'
                  : isRenewalMode
                    ? 'Subscription Renewal Payment'
                    : 'New Member Registration'}
          </h1>
          <p className="muted">
            {isReceiptReady
              ? result.detail || ''
              : isSettleMode
                ? `${settleMeta.payer_name || settleMeta.full_name} (${settleMeta.payer_phone || settleMeta.phone || EM_DASH}) · Due: ${money(settleMeta.remaining_amount)}`
                : isPlanSwitchMode && planSwitchMeta
                  ? `Existing Member: ${planSwitchMeta.full_name} (${planSwitchMeta.member_code}) · Register Fee: 0 MMK (Already Registered)`
                  : isRenewalMode && renewalMeta
                  ? `${renewalSubscriptionCode} · Paid Date: ${getTodayIso()} · Next Period: ${renewalMeta.next_start_date} → ${pricing.endDate}`
                    : 'Auto today start date & register fee'}
          </p>
        </div>

        {!isReceiptReady && stage === 'select_plan' && (
          <div className="heading-actions">
            {isPlanSwitchMode && (
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  clearPlanSwitchFromSession();
                  setPlanSwitchMeta(null);
                  if (typeof onNavigate === 'function') {
                    onNavigate('subscriptions');
                  }
                  if (typeof window !== 'undefined') {
                    window.location.hash = '#/subscriptions';
                  }
                }}
              >
                Cancel Plan Change
              </button>
            )}
            <button
              type="button"
              className="button primary"
              onClick={handleGoToMemberList}
            >
              Member List
            </button>
          </div>
        )}
      </div>

      {visibleError && (
        <div className="mrf-alert" role="alert">
          {visibleError}
        </div>
      )}

      {isReceiptReady ? (
        <>
          {result.photoWarning && <div className="mrf-notice is-warning" role="status">{result.photoWarning}</div>}
          <PaymentSuccessBanner
            variant={result.type === 'success' ? 'success' : 'warning'}
            badgeText={`${(result.type === 'success' && !result.isSettleComplete ? (result.isRenewalUpdate ? 'RENEWED' : result.isPlanSwitch ? 'UPDATED' : 'REGISTERED') : (result.statusBadge || result.type)).toUpperCase()}${
              result.paymentId ? ` · ${result.paymentId}` : ''
            }`}
            codeLabel={
              result.memberCode ? `Member Code: ${result.memberCode}` : ''
            }
            title={
              result.type === 'success'
                ? result.isRenewalUpdate
                  ? 'Membership renewed successfully'
                  : result.isPlanSwitch
                    ? 'Membership plan updated successfully'
                    : 'Member registered successfully'
                : result.title || 'Payment Pending'
            }
            summaryText={`${result.memberName} (${result.planName})`}
            paidAmount={result.paidAmount}
            remainingAmount={result.remainingAmount}
            onViewSlip={receiptItem ? handleOpenReceiptModal : undefined}
            onDone={handleDoneReset}
          />

          <PaymentReceiptModal
            item={activeReceipt}
            onClose={() => setActiveReceipt(null)}
            onPrint={(nextItem) => setActiveReceipt(nextItem)}
          />
        </>
      ) : (
        <>
          {result && (
            <div className={`mrf-notice is-${result.type}`} role="status">
              <strong>{result.title}</strong>
              <p>{result.detail}</p>
            </div>
          )}

          {stage === 'select_plan' && (
            <MemberPlanStep
              plans={plans}
              loading={catalogLoading}
              unavailable={apiCatalog.plans === null}
              selectedPlanId={selectedPlanId}
              onSelectPlan={handleSelectPlan}
              onNext={handleProceedFromPlan}
            />
          )}

          {stage === 'form' && (
            <MemberFormStep
              photoUrl={photoUrl}
              errors={formErrors}
              existingMembers={members}
              canProceed={!settingsLoading && (isRenewalMode || isPlanSwitchMode || registrationFee !== null)}
              form={form}
              pricing={pricing}
              activePromos={activePromos}
              fileInputRef={fileInputRef}
              isRenewalMode={isRenewalMode}
              renewalMeta={renewalMeta}
              onTextChange={handleTextChange}
              onPromoChange={handlePromoChange}
              onImageFile={handleImageFile}
              onReplaceImage={handleReplaceImage}
              onRemoveImage={handleRemoveImage}
              onBack={() => {
                clearFeedback();
                setStage('select_plan');
              }}
              onSubmit={handleProceedFromForm}
            />
          )}

          {stage === 'preview' && isPlanSwitchMode && (
            <div className="panel mrf-switch-preview">
              <div className="mrf-switch-preview__header">
                <div>
                  <h3>Review Plan Change</h3>
                  <p className="muted">Check the new plan and credit before confirming.</p>
                </div>
                <span className="badge green">Plan Change</span>
              </div>

              <div className="mrf-switch-preview__details">
                <div className="mrf-switch-preview__identity-card">
                  <span>Member</span>
                  <strong>{form.full_name || planSwitchMeta?.full_name || EM_DASH} · {planSwitchMeta?.member_code || EM_DASH}</strong>
                </div>
                <div className="mrf-switch-preview__identity-card">
                  <span>Previous Subscription</span>
                  <strong>{previousSwitchSubscriptionCode}</strong>
                </div>
                <div className="mrf-switch-preview__identity-card">
                  <span>New Plan</span>
                  <strong>
                    {selectedPlan?.name || EM_DASH} · {selectedPlan?.duration_months ?? selectedPlan?.duration ?? '—'} mo
                    {selectedPlan?.tier ? ` · ${selectedPlan.tier} Tier` : ''}
                  </strong>
                </div>
              </div>

              <div className="mrf-switch-preview__calculation">
                <h4>Credit &amp; Payment Calculation</h4>
                <div className="mrf-switch-preview__row">
                  <span>Plan Price</span>
                  <strong>{money(selectedPlan?.price ?? pricing.planPrice)}</strong>
                </div>
                <div className="mrf-switch-preview__row">
                  <span>Register Fee</span>
                  <strong>0 MMK (waived)</strong>
                </div>
                {selectedPromo && (
                  <div className="mrf-switch-preview__row">
                    <span>Promotion</span>
                    <strong>{selectedPromo.code}</strong>
                  </div>
                )}
                {(pricing.planDiscount || 0) > 0 && (
                  <div className="mrf-switch-preview__row">
                    <span>Promotion Discount</span>
                    <strong>−{money(pricing.planDiscount)}</strong>
                  </div>
                )}
                <div className="mrf-switch-preview__row">
                  <span>Current Credit Balance</span>
                  <strong>{switchCreditBalance != null ? money(switchCreditBalance) : switchPreview ? money(switchPreview.appliedCredit) : 'Calculating…'}</strong>
                </div>
                <div className="mrf-switch-preview__row">
                  <span>Credit Used</span>
                  <strong>{switchPreview ? money(switchPreview.appliedCredit) : 'Calculating…'}</strong>
                </div>
                <div className="mrf-switch-preview__row">
                  <span>Credit Remaining</span>
                  <strong>{switchCreditRemaining != null ? money(switchCreditRemaining) : switchPreview ? '0 MMK' : 'Calculating…'}</strong>
                </div>
                <div className="mrf-switch-preview__row mrf-switch-preview__row--due">
                  <span>Additional Payment Due</span>
                  <strong>{switchPreview ? money(switchPreview.payable) : 'Calculating…'}</strong>
                </div>
              </div>

              <label className="mrf-switch-preview__promo" htmlFor="plan-switch-promo">
                <span>Promotion Code (Optional)</span>
                <select
                  id="plan-switch-promo"
                  className="payp-select"
                  value={form.promotion_id}
                  onChange={handlePromoChange}
                >
                  <option value="">No Promotion</option>
                  {activePromos.map((pr) => {
                    const prId = pr.promotion_id ?? pr.id;
                    return <option key={prId} value={String(prId)}>{formatPromoOptionLabel(pr)}</option>;
                  })}
                </select>
              </label>

              {switchPreviewState.key === switchKey && switchPreviewState.error && (
                <div className="mrf-switch-preview__error" role="alert">{switchPreviewState.error}</div>
              )}

              <div className="mrf-bar-between mrf-switch-preview__actions">
                <button type="button" className="button secondary" disabled={isSubmitting} onClick={() => { clearFeedback(); setStage('select_plan'); }}>
                  Back
                </button>
                <button
                  type="button"
                  className="button primary"
                  disabled={!switchPreview || isSubmitting}
                  onClick={() => {
                    clearFeedback();
                    if (!switchPreview) return;
                    if (switchPreview.payable === 0 && switchPreview.appliedCredit > 0) {
                      handleConfirmPayment({ preventDefault() {}, creditOnly: true });
                      return;
                    }
                    setForm((prev) => ({ ...prev, paid_amount_input: String(switchPreview.payable) }));
                    setStage('payment');
                  }}
                >
                  {isSubmitting ? 'Confirming…' : switchPreview?.payable === 0 && switchPreview?.appliedCredit > 0 ? 'Confirm with Credit' : 'Continue to Payment'}
                </button>
              </div>
            </div>
          )}

          {stage === 'preview' && !isPlanSwitchMode && (
            <CheckoutPreviewStep
              title="Member Registration Preview"
              customerTitle="Member Details"
              summaryTitle="Membership Summary"
              avatarText={form.full_name?.trim().slice(0, 2).toUpperCase() || 'MB'}
              avatarImage={photoUrl}
              customerRows={[
                { label: 'Full Name', value: form.full_name },
                { label: 'Phone', value: form.phone },
                { label: 'Email', value: form.email || EM_DASH },
              ]}
              summaryRows={[
                { label: 'Plan', value: selectedPlan?.name },
                { label: 'Start Date', value: form.start_date },
                { label: 'End Date', value: pricing.endDate },
                ...(selectedPromo ? [{ label: 'Promotion', value: selectedPromo.code }] : []),
                { label: 'Register Fee', value: money(pricing.registerFee) },
                { label: 'Plan Price', value: money(pricing.planPrice) },
                ...((pricing.planDiscount || 0) + (pricing.feeDiscount || 0) > 0 ? [{ label: 'Discount', value: `-${money((pricing.planDiscount || 0) + (pricing.feeDiscount || 0))}` }] : []),
                { label: 'Total Payable', value: money(pricing.finalPrice) },
              ]}
              onBack={() => { clearFeedback(); setStage('form'); }}
              onNext={() => {
                clearFeedback();
                setForm((prev) => ({ ...prev, paid_amount_input: String(pricing.finalPrice ?? 0) }));
                setStage('payment');
              }}
            />
          )}

          {stage === 'payment' && isPlanSwitchMode && !switchPreview && (
            <div role="alert">{switchPreviewState.key === switchKey && switchPreviewState.error || 'Loading authoritative plan switch pricing…'}</div>
          )}
          {stage === 'payment' && showRenewalCreditReview && (
            <div className="panel mrf-switch-preview mrf-renewal-review">
              <div className="mrf-switch-preview__header">
                <div>
                  <h3>Review Renewal Credit</h3>
                  <p className="muted">Credit will be used first. Pay the remaining amount in the next step.</p>
                </div>
                <span className="badge green">Subscription Renewal</span>
              </div>

              <div className="mrf-switch-preview__details">
                <div className="mrf-switch-preview__identity-card">
                  <span>Subscription</span>
                  <strong>{renewalSubscriptionCode}</strong>
                </div>
                <div className="mrf-switch-preview__identity-card">
                  <span>Renewal Plan</span>
                  <strong>{selectedPlan?.name || renewalMeta?.plan_name || EM_DASH}</strong>
                </div>
                <div className="mrf-switch-preview__identity-card">
                  <span>Next Period</span>
                  <strong>{renewalMeta?.next_start_date || EM_DASH} · {pricing.endDate}</strong>
                </div>
              </div>

              <div className="mrf-switch-preview__calculation">
                <h4>Credit &amp; Payment Calculation</h4>
                <div className="mrf-switch-preview__row">
                  <span>Plan Price</span>
                  <strong>{money(renewalPlanPrice)}</strong>
                </div>
                {selectedPromo && (
                  <div className="mrf-switch-preview__row">
                    <span>Promotion</span>
                    <strong>{selectedPromo.code}</strong>
                  </div>
                )}
                <div className="mrf-switch-preview__row">
                  <span>Current Credit Balance</span>
                  <strong>{money(renewalCreditBalance)}</strong>
                </div>
                <div className="mrf-switch-preview__row">
                  <span>Credit Used</span>
                  <strong>−{money(renewalCreditApplied)}</strong>
                </div>
                <div className="mrf-switch-preview__row">
                  <span>Credit Remaining</span>
                  <strong>{money(renewalCreditRemaining)}</strong>
                </div>
                <div className="mrf-switch-preview__row mrf-switch-preview__row--due">
                  <span>Additional Payment Due</span>
                  <strong>{money(renewalAmountAfterCredit)}</strong>
                </div>
              </div>

              <div className="mrf-bar-between mrf-switch-preview__actions">
                <button
                  type="button"
                  className="button secondary"
                  disabled={isSubmitting || renewalCreditLoading}
                  onClick={() => {
                    clearFeedback();
                    clearPendingRenewalFromSession();
                    setRenewalMeta(null);
                    onNavigate?.('subscriptions');
                    if (typeof window !== 'undefined') window.location.hash = '#/subscriptions';
                  }}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="button primary"
                  disabled={isSubmitting || renewalCreditLoading}
                  onClick={() => {
                    clearFeedback();
                    setForm((prev) => ({ ...prev, paid_amount_input: String(renewalAmountAfterCredit) }));
                    setRenewalPaymentStarted(true);
                  }}
                >
                  Continue to Payment
                </button>
              </div>
            </div>
          )}
          {stage === 'payment' && (!isPlanSwitchMode || switchPreview) && !showRenewalCreditReview && (
            <CheckoutPaymentStep
              title={
                isSettleMode
                  ? `Settle Balance · ${settleMeta.receipt_no || settleMeta.payment_id || ''}`
                  : isPlanSwitchMode
                    ? `Plan Change Payment (${planSwitchMeta?.member_code || ''})`
                    : isRenewalMode
                      ? `Subscription Renewal Payment (${renewalSubscriptionCode})`
                      : 'Membership Payment'
              }
              form={form}
              pricing={pricing}
              effectivePaidAmount={effectivePaidAmount}
              remainingBalance={remainingBalance}
              renewalPlanPrice={renewalPlanPrice}
              renewalCreditBalance={renewalPaymentStarted ? 0 : renewalCreditBalance}
              renewalCreditApplied={renewalPaymentStarted ? 0 : renewalCreditApplied}
              renewalCreditRemaining={renewalPaymentStarted ? 0 : renewalCreditRemaining}
              creditOnly={creditOnlyRenewal}
              submitLabel={creditOnlyRenewal ? 'Confirm with Credit' : 'Pay & Complete'}
              isSubmitting={isSubmitting || (isSettleMode && catalogLoading) || renewalCreditLoading}
              allowPartialPayment={!isRenewalMode && !isSettleMode}
              includeStripe
              onSelectPaymentMethod={(method) => {
                clearFeedback();
                setForm((prev) => ({
                  ...prev,
                  payment_method: method,
          ...(method === 'stripe' ? { allow_partial: false, paid_amount_input: String(pricing.finalPrice ?? 0) } : {}),
                  reference_id: method === 'mobile_banking' ? prev.reference_id : '',
                  slip_image_name:
                    method === 'mobile_banking' ? prev.slip_image_name : '',
                  slip_image_preview:
                    method === 'mobile_banking' ? prev.slip_image_preview : '',
                }));
              }}
              onSelectWallet={(wallet) => {
                clearFeedback();
                setForm((prev) => ({ ...prev, mobile_wallet: wallet }));
              }}
              billingMode={isRenewalMode ? 'one_time' : (form.billing_mode || 'one_time')}
              showBillingType={!isSettleMode && !isRenewalMode}
              referenceError={paymentReferenceError}
              slipValidationError={paymentSlipError}
              onTextChange={handleTextChange}
              onChangeSlipImage={({ name, dataUrl }) => {
                clearFeedback();
                setPaymentSlipError('');
                setForm((prev) => ({
                  ...prev,
                  slip_image_name: name || '',
                  slip_image_preview: dataUrl || '',
                }));
              }}
              onBack={() => {
                clearFeedback();
                if (isSettleMode) {
                  returnToPayments();
                  return;
                }
                if (isRenewalMode) {
                  clearPendingRenewalFromSession();
                  setRenewalMeta(null);
                  if (typeof onNavigate === 'function') {
                    onNavigate('subscriptions');
                  }
                  if (typeof window !== 'undefined') {
                    window.location.hash = '#/subscriptions';
                  }
                  return;
                }
                setStage('preview');
              }}
              onSubmit={creditOnlyRenewal
                ? (e) => handleConfirmPayment({ preventDefault: () => e.preventDefault(), creditOnly: true })
                : handleConfirmPayment}
            />
          )}
        </>
      )}
    </section>
  );
}
