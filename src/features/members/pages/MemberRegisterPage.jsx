import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../../../lib/useData';
import money from '../../../utils/formatCurrency';
import PaymentReceiptModal from '../../../components/common/PaymentReceiptModal';
import PaymentSuccessBanner from '../../../components/common/PaymentSuccessBanner';
import CheckoutPreviewStep from '../../../components/common/CheckoutPreviewStep';
import CheckoutPaymentStep from '../../../components/common/CheckoutPaymentStep';
import * as memberRegisterApi from '../api/memberRegisterApi';
import { authenticatedFetch } from '../../auth/api/backendAuth';
import { settlePaymentViaApi } from '../../payments/api/paymentsApi';
import MemberPlanStep from '../components/MemberPlanStep';
import MemberFormStep from '../components/MemberFormStep';
import './MemberRegisterPage.css';

const EM_DASH = '\u2014';

const {
  DEFAULT_REGISTER_FEE,
  calculateMemberPricing,
  clearPendingRenewalFromSession,
  clearPlanSwitchFromSession,
  ensureStartsWith09,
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

const API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL)) ||
  '/api';

const INITIAL_FORM = {
  full_name: '',
  phone: '09',
  email: '',
  image: '',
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

const PAYMENT_LABELS = {
  cash: 'cash',
  mobile_banking: 'mobile_banking',
  stripe_onetime: 'stripe',
  card: 'card',
  visa: 'card',
};

function parsePendingRegistration(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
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

async function fetchJsonSafe(path) {
  try {
    const res = await authenticatedFetch(`${API_BASE}${path}`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function postJson(path, body) {
  const res = await authenticatedFetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = new Error(
      data?.message || data?.error || `Request failed (${res.status})`
    );
    err.statusCode = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export default function MemberRegisterPage({ onNavigate }) {
  const { data, save } = useData();

  const [apiCatalog, setApiCatalog] = useState({
    plans: null,
    promotions: null,
    subscriptions: null,
    members: null,
    payments: null,
  });

  const syncRegisterCatalog = useCallback(async () => {
    const [plansRes, promosRes, subsRes, memsRes, paysRes] = await Promise.all([
      fetchJsonSafe('/membership-plans'),
      fetchJsonSafe('/promotions'),
      fetchJsonSafe('/subscriptions'),
      fetchJsonSafe('/members'),
      fetchJsonSafe('/payments'),
    ]);

    setApiCatalog((prev) => ({
      plans: Array.isArray(plansRes?.data || plansRes)
        ? plansRes?.data || plansRes
        : prev.plans,
      promotions: Array.isArray(promosRes?.data || promosRes)
        ? promosRes?.data || promosRes
        : prev.promotions,
      subscriptions: Array.isArray(subsRes?.data || subsRes)
        ? subsRes?.data || subsRes
        : prev.subscriptions,
      members: Array.isArray(memsRes?.data || memsRes)
        ? memsRes?.data || memsRes
        : prev.members,
      payments: Array.isArray(paysRes?.data || paysRes)
        ? paysRes?.data || paysRes
        : prev.payments,
    }));
  }, []);

  useEffect(() => {
    syncRegisterCatalog();
  }, [syncRegisterCatalog]);

  const plans = (apiCatalog.plans ?? data?.plans ?? []).filter(
    (plan) =>
      String(plan?.status || '').toLowerCase() === 'active' &&
      (plan?.announced === true || plan?.announced === 1)
  );
  const promotions = apiCatalog.promotions ?? data?.promotions ?? [];
  const subscriptions = apiCatalog.subscriptions ?? data?.subscriptions ?? [];
  const members = apiCatalog.members ?? data?.members ?? [];
  const rawPayments = useMemo(() => {
    const rows = [
      ...(Array.isArray(data?.payments) ? data.payments : []),
      ...(Array.isArray(apiCatalog.payments) ? apiCatalog.payments : []),
    ];
    const byKey = new Map();
    const unkeyed = [];
    rows.forEach((row) => {
      if (!row || typeof row !== 'object') return;
      const receiptNo = String(row.receipt_no || row.receiptNo || '').trim();
      const key =
        receiptNo && receiptNo !== EM_DASH
          ? receiptNo
          : String(row.payment_id || row.id || '').trim();
      if (!key) {
        unkeyed.push(row);
        return;
      }
      byKey.set(key, { ...(byKey.get(key) || {}), ...row });
    });
    return [...byKey.values(), ...unkeyed];
  }, [apiCatalog.payments, data?.payments]);

  const fileInputRef = useRef(null);
  const submitLockRef = useRef(false);

  const [settleMeta, setSettleMeta] = useState(() =>
    readPendingSettleFromSession()
  );
  const [renewalMeta, setRenewalMeta] = useState(() =>
    readPendingRenewalFromSession()
  );
  const [planSwitchMeta, setPlanSwitchMeta] = useState(() =>
    readPlanSwitchFromSession()
  );
  const [stage, setStage] = useState(() => readInitialStepFromSession());
  const [selectedPlanId, setSelectedPlanId] = useState(() => {
    const pending = readPendingRenewalFromSession();
    if (pending?.plan_id) return String(pending.plan_id);
    const saved = getPreselectedPlan();
    if (saved) return saved;
    const firstId = plans[0]?.plan_id ?? plans[0]?.id;
    return firstId ? String(firstId) : '';
  });

  const [form, setForm] = useState(() => {
    const st = readPendingSettleFromSession();
    if (st) {
      const pendingReg = parsePendingRegistration(
        st.pending_registration ||
          st.pendingRegistration ||
          st.pending_registration_data
      );
      const due = Number(st.remaining_amount || 0);
      return {
        ...INITIAL_FORM,
        full_name:
          st.payer_name ||
          st.full_name ||
          pendingReg?.full_name ||
          '',
        phone: ensureStartsWith09(
          st.payer_phone || st.phone || pendingReg?.phone || '09'
        ),
        email: pendingReg?.email || '',
        billing_mode: 'one_time',
        payment_method: 'cash',
        allow_partial: false,
        paid_amount_input: due > 0 ? String(due) : '',
      };
    }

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
  const [result, setResult] = useState(null);
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!selectedPlanId && plans.length > 0) {
      const firstId = plans[0]?.plan_id ?? plans[0]?.id;
      if (firstId) setSelectedPlanId(String(firstId));
    }
  }, [plans, selectedPlanId]);

  useEffect(() => {
    if (
      stage === 'receipt' ||
      result?.type === 'success' ||
      result?.type === 'warning'
    ) {
      return;
    }

    try {
      if (typeof window === 'undefined' || !window.sessionStorage) return;
      const step = window.sessionStorage.getItem('member_register_step');

      const st = readPendingSettleFromSession();
      if (step === 'payment' && st) {
        const matchedPay =
          rawPayments.find(
            (p) =>
              (st.payment_id &&
                (String(p.id ?? '') === String(st.payment_id) ||
                  String(p.payment_id ?? '') === String(st.payment_id))) ||
              (st.receipt_no && String(p.receipt_no) === String(st.receipt_no))
          ) || null;

        const pendingReg =
          parsePendingRegistration(
            st.pending_registration ||
              st.pendingRegistration ||
              st.pending_registration_data
          ) ||
          parsePendingRegistration(
            matchedPay?.pending_registration ||
              matchedPay?.pendingRegistration ||
              matchedPay?.pending_registration_data
          );

        const liveDue =
          matchedPay && matchedPay.remaining_amount != null
            ? Number(matchedPay.remaining_amount)
            : Number(st.remaining_amount || 0);
        const livePaid =
          matchedPay &&
          (matchedPay.paid_amount_snapshot != null ||
            matchedPay.paid_amount != null ||
            matchedPay.amount != null)
            ? Number(
                matchedPay.paid_amount_snapshot ??
                  matchedPay.paid_amount ??
                  matchedPay.amount ??
                  0
              )
            : Number(st.paid_amount || 0);

        const resolvedName =
          pendingReg?.full_name ||
          st.payer_name ||
          st.full_name ||
          matchedPay?.member_name ||
          matchedPay?.payer_name ||
          '';
        const resolvedPhone =
          pendingReg?.phone ||
          st.payer_phone ||
          st.phone ||
          matchedPay?.phone ||
          matchedPay?.member_phone ||
          '09';

        const resolvedSettle = {
          ...st,
          paid_amount: livePaid,
          remaining_amount: liveDue,
          payer_name: resolvedName || st.payer_name,
          payer_phone: resolvedPhone || st.payer_phone,
          pending_registration: pendingReg || st.pending_registration || null,
        };

        setSettleMeta(resolvedSettle);
        setStage('payment');
        setForm((prev) => ({
          ...prev,
          full_name: resolvedName || prev.full_name,
          phone: ensureStartsWith09(resolvedPhone || prev.phone),
          email: pendingReg?.email || prev.email,
          billing_mode: 'one_time',
          payment_method: 'cash',
          allow_partial: false,
          paid_amount_input: String(liveDue),
        }));
        return;
      }

      const pending = readPendingRenewalFromSession();
      if (step === 'payment' && pending) {
        setRenewalMeta(pending);
        setStage('payment');
        if (pending.plan_id) {
          setSelectedPlanId(String(pending.plan_id));
        }
        setForm((prev) => ({
          ...prev,
          full_name:
            pending.member_name || pending.full_name || prev.full_name,
          phone: ensureStartsWith09(
            pending.member_phone || pending.phone || prev.phone
          ),
          start_date: pending.next_start_date || prev.start_date,
          billing_mode: 'one_time',
          payment_method: 'cash',
        }));
        return;
      }

      const sw = readPlanSwitchFromSession();
      if (sw) {
        setPlanSwitchMeta(sw);
        const existingMember =
          members.find(
            (m) =>
              (sw.member_id != null &&
                String(m.member_id ?? m.id ?? '') === String(sw.member_id)) ||
              (sw.member_code &&
                String(m.member_code) === String(sw.member_code))
          ) || null;
        setForm((prev) => ({
          ...prev,
          full_name:
            existingMember?.full_name || sw.full_name || prev.full_name,
          phone: ensureStartsWith09(
            existingMember?.phone || sw.phone || prev.phone
          ),
          email: existingMember?.email || prev.email,
          image: existingMember?.image || prev.image,
          start_date: getTodayIso(),
        }));
      }
    } catch {
      // ignore storage error
    }
  }, [members, rawPayments, stage, result]);

  const selectedPlan = useMemo(
    () =>
      plans.find(
        (p) => String(p.plan_id ?? p.id) === String(selectedPlanId)
      ) || null,
    [plans, selectedPlanId]
  );

  const isSettleMode = Boolean(
    settleMeta && Number(settleMeta.remaining_amount || 0) > 0
  );
  const isAutoMode = isSettleMode
    ? false
    : form.billing_mode === 'auto_recurring';
  const isRenewalMode = Boolean(
    !isSettleMode && renewalMeta && renewalMeta.mode === 'subscription_update'
  );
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
        const isActive =
          String(pr.status || 'active').toLowerCase() === 'active';
        if (!isActive) return false;
        if (isPlanSwitchMode && (pr.new_member_only || pr.first_time_only)) {
          return false;
        }
        return true;
      }),
    [promotions, isPlanSwitchMode]
  );

  const selectedPromo = useMemo(
    () =>
      activePromos.find(
        (pr) => String(pr.promotion_id ?? pr.id) === String(form.promotion_id)
      ) || null,
    [activePromos, form.promotion_id]
  );

  const waiveRegisterFee = Boolean(isRenewalMode || isPlanSwitchMode);

  const basePricing = useMemo(
    () =>
      calculateMemberPricing({
        selectedPlan,
        selectedPromo,
        startDate: form.start_date,
        defaultRegisterFee: data?.registerFee ?? DEFAULT_REGISTER_FEE,
        waiveRegisterFee,
      }),
    [
      selectedPlan,
      selectedPromo,
      form.start_date,
      data?.registerFee,
      waiveRegisterFee,
    ]
  );

  const pricing = useMemo(() => {
    if (!isSettleMode) return basePricing;
    const dueAmt = Number(settleMeta.remaining_amount || 0);
    return {
      ...basePricing,
      planPrice: dueAmt,
      registerFee: 0,
      planDiscount: 0,
      feeDiscount: 0,
      finalPrice: dueAmt,
    };
  }, [isSettleMode, settleMeta, basePricing]);

  useEffect(() => {
    if (stage === 'payment') {
      const nextPaidStr = isSettleMode
        ? String(Number(settleMeta?.remaining_amount || 0))
        : String(pricing.finalPrice ?? 0);
      setForm((prev) => ({
        ...prev,
        allow_partial: isSettleMode || isAutoMode ? false : prev.allow_partial,
        paid_amount_input: nextPaidStr,
      }));
    }
  }, [stage, pricing.finalPrice, isAutoMode, isSettleMode, settleMeta]);

  const effectivePaidAmount = useMemo(() => {
    if (isSettleMode || isAutoMode || !form.allow_partial) {
      return pricing.finalPrice;
    }
    const raw = Number(form.paid_amount_input);
    if (Number.isNaN(raw)) return 0;
    return Math.min(pricing.finalPrice, Math.max(0, raw));
  }, [
    isSettleMode,
    isAutoMode,
    form.allow_partial,
    form.paid_amount_input,
    pricing.finalPrice,
  ]);

  const remainingBalance = useMemo(() => {
    if (isSettleMode || isAutoMode || !form.allow_partial) return 0;
    return Math.max(0, pricing.finalPrice - effectivePaidAmount);
  }, [
    isSettleMode,
    isAutoMode,
    form.allow_partial,
    pricing.finalPrice,
    effectivePaidAmount,
  ]);

  const receiptItem = useMemo(() => {
    if (!result || (result.type !== 'success' && result.type !== 'warning')) {
      return null;
    }

    const dueNow = Number(result.remainingAmount ?? 0);
    const paidNow = Number(result.paidAmount ?? 0);
    const baseAmt = result.isSettleComplete
      ? paidNow
      : Number(pricing?.planPrice || 0) + Number(pricing?.registerFee || 0);
    const discAmt = result.isSettleComplete
      ? 0
      : Number(pricing?.planDiscount || 0) + Number(pricing?.feeDiscount || 0);
    const methodKey =
      PAYMENT_LABELS[form.payment_method] || form.payment_method || 'cash';

    return {
      payment_type: 'membership',
      receipt_no: result.paymentId,
      subscription_id: result.subscriptionId || EM_DASH,
      paid_date: result.paidDate,
      paid_at: result.paidAtLabel,
      status: result.statusBadge,
      payer_name: result.memberName,
      payer_code: result.memberCode || EM_DASH,
      payer_phone: result.phone,
      item_name: result.planName,
      duration_months_snapshot: selectedPlan?.duration_months,
      payment_method: methodKey,
      is_stripe: methodKey === 'stripe' || methodKey === 'card',
      reference_id:
        form.payment_method === 'mobile_banking'
          ? `${form.mobile_wallet} · ${form.reference_id.trim()}`
          : form.reference_id.trim() || null,
      base_amount: baseAmt,
      discount_amount: discAmt,
      promo_code: selectedPromo?.code || null,
      paid_amount: paidNow,
      paid_amount_snapshot: paidNow,
      amount: paidNow,
      remaining_amount: dueNow,
      balance_due: dueNow,
      print_count: activeReceipt?.print_count ?? 0,
    };
  }, [result, pricing, selectedPlan, selectedPromo, form, activeReceipt]);

  function clearFeedback() {
    setError('');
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

  function handleBillingModeChange(modeId) {
    clearFeedback();
    setForm((prev) => ({
      ...prev,
      billing_mode: modeId,
      payment_method: modeId === 'auto_recurring' ? 'card' : 'cash',
      allow_partial: modeId === 'auto_recurring' ? false : prev.allow_partial,
      paid_amount_input: String(pricing.finalPrice ?? 0),
      slip_image_name: modeId === 'auto_recurring' ? '' : prev.slip_image_name,
      slip_image_preview:
        modeId === 'auto_recurring' ? '' : prev.slip_image_preview,
    }));
  }

  function handleTextChange(e) {
    const { name, value, type, checked } = e.target;
    clearFeedback();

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
      setForm((prev) => ({ ...prev, full_name: value.slice(0, 120) }));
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
      if (Number.isNaN(parsed)) return;
      const clamped = Math.min(pricing.finalPrice, Math.max(0, parsed));
      setForm((prev) => ({ ...prev, paid_amount_input: String(clamped) }));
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

    if (!file.type.startsWith('image/')) {
      setError('Please choose a valid image file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({ ...prev, image: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  }

  function handleRemoveImage() {
    clearFeedback();
    setForm((prev) => ({ ...prev, image: '' }));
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

    if (isPlanSwitchMode) {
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
      setError(check.error);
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
        const res = await authenticatedFetch(
          `${API_BASE}/receipts/${encodeURIComponent(idKey)}`
        );
        if (res.ok) {
          const dataJson = await res.json();
          const rec = dataJson?.receipt || dataJson?.payment;
          if (rec) {
            setActiveReceipt({
              ...receiptItem,
              ...rec,
              receipt_no: rec.receipt_no || receiptItem.receipt_no,
            });
            return;
          }
        }
      } catch {
        // Fallback to local receiptItem
      }
    }
    setActiveReceipt(receiptItem);
  }

  async function handleConfirmPayment(e) {
    e.preventDefault();
    if (isSubmitting || submitLockRef.current) return;

    clearFeedback();

    if (!isSettleMode && !selectedPlan) {
      setError('Selected plan is missing.');
      return;
    }

    if (!isSettleMode && !isAutoMode && form.allow_partial) {
      if (effectivePaidAmount <= 0 || effectivePaidAmount >= pricing.finalPrice) {
        setError(
          `Partial amount must be between 1 MMK and ${Math.max(
            0,
            pricing.finalPrice - 1
          ).toLocaleString()} MMK.`
        );
        return;
      }
    }

    if (!isAutoMode && form.payment_method === 'mobile_banking') {
      if (!form.reference_id.trim()) {
        setError('Please enter a mobile banking transaction reference no.');
        return;
      }
      if (!form.slip_image_preview && !form.slip_image_name) {
        setError('Please attach a payment slip screenshot.');
        return;
      }
    }

    submitLockRef.current = true;
    setIsSubmitting(true);

    try {
      const settleNow = readPendingSettleFromSession() || settleMeta;
      if (settleNow && Number(settleNow.remaining_amount || 0) > 0) {
        const dueAmt = Number(settleNow.remaining_amount || 0);
        const settledNow = Math.min(
          dueAmt,
          Math.max(0, Number(form.paid_amount_input || dueAmt))
        );
        const remainingAfterThis = Math.max(0, dueAmt - settledNow);
        const isFullySettledNow = remainingAfterThis <= 0;
        const paidAtIso = new Date().toISOString();
        const paidDateIso = getTodayIso();

        const paymentMethodLabel =
          form.payment_method === 'mobile_banking'
            ? `Mobile Banking (${form.mobile_wallet})`
            : form.payment_method === 'stripe_onetime'
              ? 'Card (Stripe)'
              : 'Cash';

        const matchedPayment =
          rawPayments.find(
            (p) =>
              settleNow.receipt_no &&
              String(p.receipt_no || p.receiptNo || '') ===
                String(settleNow.receipt_no)
          ) ||
          rawPayments.find(
            (p) =>
              settleNow.payment_id &&
              String(p.payment_id ?? '') === String(settleNow.payment_id)
          ) ||
          rawPayments.find(
            (p) =>
              settleNow.id && String(p.id ?? '') === String(settleNow.id)
          ) ||
          null;

        const targetPayId = String(
          matchedPayment?.payment_id ??
            settleNow.payment_id ??
            matchedPayment?.id ??
            settleNow.id ??
            ''
        ).trim();
        const targetRecordId =
          matchedPayment?.id ?? settleNow.id ?? targetPayId;
        const targetRcptNo = String(
          matchedPayment?.receipt_no || settleNow.receipt_no || ''
        ).trim();
        if (!targetPayId && !targetRcptNo) {
          throw new Error('The original payment record could not be identified.');
        }

        const pendingRegistration =
          parsePendingRegistration(
            settleNow.pending_registration ||
              settleNow.pendingRegistration ||
              settleNow.pending_registration_data
          ) ||
          parsePendingRegistration(
            matchedPayment?.pending_registration ||
              matchedPayment?.pendingRegistration ||
              matchedPayment?.pending_registration_data
          ) ||
          null;

        const cleanPhone = ensureStartsWith09(
          form.phone ||
            pendingRegistration?.phone ||
            matchedPayment?.phone ||
            matchedPayment?.member_phone ||
            settleNow.payer_phone ||
            '09'
        );
        const cleanName =
          (form.full_name || '').trim() ||
          pendingRegistration?.full_name ||
          matchedPayment?.member_name ||
          matchedPayment?.payer_name ||
          settleNow.payer_name ||
          'Member';

        const finalizeRegistration = Boolean(
          isFullySettledNow &&
            !matchedPayment?.subscription_id &&
            !settleNow.subscription_id &&
            (pendingRegistration || cleanName)
        );

        const existingMember =
          members.find(
            (m) =>
              (matchedPayment?.member_id &&
                String(m.member_id ?? m.id ?? '') ===
                  String(matchedPayment.member_id)) ||
              (settleNow.member_id &&
                String(m.member_id ?? m.id ?? '') ===
                  String(settleNow.member_id)) ||
              (matchedPayment?.member_code &&
                String(m.member_code || '').toLowerCase() ===
                  String(matchedPayment.member_code).toLowerCase()) ||
              (settleNow.member_code &&
                settleNow.member_code !== EM_DASH &&
                String(m.member_code || '').toLowerCase() ===
                  String(settleNow.member_code).toLowerCase()) ||
              (cleanPhone &&
                cleanPhone !== '09' &&
                String(m.phone || '').replace(/\D/g, '') ===
                  cleanPhone.replace(/\D/g, ''))
          ) || null;

        let resolvedMemberId =
          existingMember?.member_id ??
          existingMember?.id ??
          matchedPayment?.member_id ??
          settleNow.member_id ??
          null;
        let resolvedMemberCode =
          existingMember?.member_code ||
          matchedPayment?.member_code ||
          (settleNow.member_code && settleNow.member_code !== EM_DASH
            ? settleNow.member_code
            : null);

        const targetSubId =
          matchedPayment?.subscription_id ||
          settleNow.subscription_id ||
          existingMember?.subscription_id ||
          null;

        const existingSub =
          subscriptions.find(
            (s) =>
              (targetSubId &&
                targetSubId !== EM_DASH &&
                String(s.subscription_id ?? s.id ?? '') ===
                  String(targetSubId)) ||
              (resolvedMemberId &&
                String(s.member_id ?? '') === String(resolvedMemberId)) ||
              (resolvedMemberCode &&
                s.member_code &&
                String(s.member_code).toLowerCase() ===
                  String(resolvedMemberCode).toLowerCase())
          ) || null;

        let resolvedSubId =
          existingSub?.subscription_id ??
          existingSub?.id ??
          (targetSubId && targetSubId !== EM_DASH ? targetSubId : null);

        const apiRes = await settlePaymentViaApi(
          targetRecordId || targetPayId || targetRcptNo,
          {
            id: targetRecordId || null,
            payment_id: targetPayId || targetRecordId || null,
            receipt_no: targetRcptNo || null,
            member_id: resolvedMemberId,
            subscription_id: resolvedSubId,
            full_name: cleanName,
            phone: cleanPhone,
            email: form.email || pendingRegistration?.email || null,
            plan_id:
              pendingRegistration?.plan_id ??
              matchedPayment?.plan_id ??
              selectedPlan?.plan_id ??
              selectedPlan?.id ??
              null,
            settle_amount: settledNow,
            amount: settledNow,
            payment_method:
              PAYMENT_LABELS[form.payment_method] || form.payment_method,
            mobile_provider:
              form.payment_method === 'mobile_banking'
                ? form.mobile_wallet
                : null,
            reference_id: form.reference_id.trim() || null,
            payment_proof_url: form.slip_image_preview || null,
            finalize_registration: finalizeRegistration,
            pending_registration: pendingRegistration,
            pending_registration_data: pendingRegistration,
          }
        );

        const apiSettlementPayment =
          apiRes?.settlement_payment || apiRes?.payment || null;
        if (!apiSettlementPayment || typeof apiSettlementPayment !== 'object') {
          throw new Error(
            'The backend did not return the new settlement payment record.'
          );
        }

        const settleReceiptNo =
          apiSettlementPayment.receipt_no ||
          apiSettlementPayment.receiptNo ||
          apiSettlementPayment.payment_id ||
          apiSettlementPayment.id ||
          '';
        if (!settleReceiptNo) {
          throw new Error(
            'The backend returned a settlement without a payment ID or receipt number.'
          );
        }

        const apiMember =
          apiRes?.member || apiRes?.registration?.member || null;
        const apiSubscription =
          apiRes?.subscription || apiRes?.registration?.subscription || null;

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
            apiRes?.source_payment ||
            apiRes?.original_payment ||
            matchedPayment ||
            settleNow;
          const originalPaidAmount = Number(
            sourcePayment.original_paid_amount_snapshot ??
              sourcePayment.paid_amount_snapshot ??
              sourcePayment.paid_amount ??
              sourcePayment.amount ??
              settleNow.paid_amount ??
              0
          );
          save('payments', {
            ...sourcePayment,
            id: sourcePayment.id ?? targetRecordId,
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
            remaining_amount: remainingAfterThis,
            balance_due: remainingAfterThis,
            status: isFullySettledNow ? 'paid' : 'partial',
            is_settled: isFullySettledNow,
            settled_at: isFullySettledNow ? paidAtIso : null,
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
          existingSub?.plan_name ||
          matchedPayment?.plan_name ||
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
            matchedPayment?.payment_type ||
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
            PAYMENT_LABELS[form.payment_method] || form.payment_method,
          provider:
            form.payment_method === 'stripe_onetime'
              ? 'Stripe'
              : paymentMethodLabel,
          reference_id: form.reference_id.trim() || null,
          amount: settledNow,
          paid_amount: settledNow,
          paid_amount_snapshot: settledNow,
          remaining_amount: 0,
          balance_due: 0,
          status: 'paid',
          paid_date: paidDateIso,
          paid_at: paidAtIso,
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
          title: isFullySettledNow
            ? 'Balance Settled & Paid'
            : 'Partial Settlement Saved',
          detail: isFullySettledNow
            ? `ယခုပေးချေငွေ ${money(settledNow)} (Remaining: 0 MMK) ကို သီးခြား transaction အဖြစ် မှတ်တမ်းတင်ပြီးပါပြီ။`
            : `ယခုပေးချေငွေ ${money(settledNow)} ကို မှတ်တမ်းတင်ပြီးပါပြီ · ကျန်ရှိငွေ: ${money(remainingAfterThis)}။`,
          paymentId: settleReceiptNo,
          memberCode: resolvedMemberCode,
          subscriptionId:
            subscriptionRecordToSave?.subscription_code || resolvedSubId,
          memberName: cleanName,
          phone: cleanPhone,
          planName: settledPlanName,
          paidAmount: settledNow,
          remainingAmount: remainingAfterThis,
          paidDate: paidDateIso,
          paidAtLabel: paidAtIso,
          statusBadge: isFullySettledNow ? 'paid' : 'partial',
        });
        return;
      }

      const pendingBeforeSubmit = readPendingRenewalFromSession() || renewalMeta;
      const switchBeforeSubmit = readPlanSwitchFromSession() || planSwitchMeta;
      const wasRenewalUpdate = Boolean(
        !isAutoMode &&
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
            ...form,
            full_name:
              form.full_name.trim() || pendingBeforeSubmit.member_name || '',
            phone:
              ensureStartsWith09(form.phone) !== '09'
                ? form.phone
                : ensureStartsWith09(pendingBeforeSubmit.member_phone || '09'),
            start_date:
              pendingBeforeSubmit.next_start_date ||
              form.start_date ||
              getTodayIso(),
          }
        : wasPlanSwitch
          ? {
              ...form,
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
              start_date: getTodayIso(),
              switched_from_subscription_id:
                switchBeforeSubmit.switch_from_subscription_id,
            }
          : { ...form, start_date: getTodayIso() };

      const runner =
        typeof processMemberRegistration === 'function'
          ? processMemberRegistration
          : submitMemberRegistration;

      const summary = await Promise.resolve(
        runner({
          form: effectiveForm,
          selectedPlan,
          selectedPromo,
          pricing,
          effectivePaidAmount,
          remainingBalance,
          existingSubscriptions: subscriptions,
          existingMember: preservedMember,
          save,
        })
      );

      const planIdVal = selectedPlan?.plan_id ?? selectedPlan?.id ?? null;
      const promoIdVal =
        selectedPromo?.promotion_id ?? selectedPromo?.id ?? null;
      const paidNow = isAutoMode ? pricing.finalPrice : effectivePaidAmount;
      const dueNow = isAutoMode
        ? 0
        : Math.max(0, pricing.finalPrice - paidNow);
      const startIso = wasRenewalUpdate ? effectiveForm.start_date : getTodayIso();

      let apiReceiptNo = summary?.paymentId || null;
      let apiMemberCode = summary?.memberCode || null;
      let apiSubId = summary?.subscriptionId || null;

      if (wasRenewalUpdate) {
        const renewMemberId =
          preservedMember?.member_id ??
          preservedMember?.id ??
          pendingBeforeSubmit?.member_id;
        if (renewMemberId) {
          const renewRes = await postJson(
            `/members/${encodeURIComponent(renewMemberId)}/renew`,
            {
              subscription_id: pendingBeforeSubmit.subscription_id,
              plan_id: planIdVal,
              promotion_id: promoIdVal,
              start_date: startIso,
              paid_amount: paidNow,
              remaining_amount: dueNow,
              payment_method:
                PAYMENT_LABELS[effectiveForm.payment_method] ||
                effectiveForm.payment_method,
              mobile_provider:
                effectiveForm.payment_method === 'mobile_banking'
                  ? effectiveForm.mobile_wallet
                  : null,
              reference_id: effectiveForm.reference_id.trim() || null,
              payment_proof_url: effectiveForm.slip_image_preview || null,
            }
          );
          apiReceiptNo = renewRes?.payment?.receipt_no || apiReceiptNo;
          apiSubId =
            renewRes?.subscription?.subscription_code ||
            renewRes?.subscription?.subscription_id ||
            apiSubId;
        }
      } else if (wasPlanSwitch) {
        const swMemberId =
          preservedMember?.member_id ??
          preservedMember?.id ??
          switchBeforeSubmit?.member_id;
        if (swMemberId) {
          const swRes = await postJson(
            `/members/${encodeURIComponent(swMemberId)}/switch-plan`,
            {
              from_subscription_id:
                switchBeforeSubmit.switch_from_subscription_id || null,
              plan_id: planIdVal,
              promotion_id: promoIdVal,
              start_date: startIso,
              paid_amount: paidNow,
              remaining_amount: dueNow,
              payment_method:
                PAYMENT_LABELS[effectiveForm.payment_method] ||
                effectiveForm.payment_method,
              mobile_provider:
                effectiveForm.payment_method === 'mobile_banking'
                  ? effectiveForm.mobile_wallet
                  : null,
              reference_id: effectiveForm.reference_id.trim() || null,
              payment_proof_url: effectiveForm.slip_image_preview || null,
            }
          );
          apiReceiptNo = swRes?.payment?.receipt_no || apiReceiptNo;
          apiSubId =
            swRes?.subscription?.subscription_code ||
            swRes?.subscription?.subscription_id ||
            apiSubId;
        }
      }

      await syncRegisterCatalog();

      if (
        wasPlanSwitch &&
        summary?.type !== 'error' &&
        switchBeforeSubmit?.switch_from_subscription_id &&
        typeof save === 'function'
      ) {
        const oldSub = subscriptions.find(
          (s) =>
            String(s.subscription_id ?? s.id ?? '') ===
            String(switchBeforeSubmit.switch_from_subscription_id)
        );
        if (oldSub) {
          save('subscriptions', {
            ...oldSub,
            status: 'cancel',
            switched_to_subscription_id:
              apiSubId || summary?.subscriptionId || null,
            switched_at: new Date().toISOString(),
          });
        }
      }

      if (wasRenewalUpdate && summary?.type === 'success') {
        setRenewalMeta(null);
      }
      if (wasPlanSwitch && summary?.type === 'success') {
        setPlanSwitchMeta(null);
      }

      setActiveReceipt(null);
      setStage('receipt');
      setResult({
        ...summary,
        paymentId: apiReceiptNo || summary?.paymentId,
        subscriptionId: apiSubId || summary?.subscriptionId,
        isRenewalUpdate: wasRenewalUpdate,
        isPlanSwitch: wasPlanSwitch,
        memberCode:
          apiMemberCode ||
          summary?.memberCode ||
          preservedMember?.member_code ||
          switchBeforeSubmit?.member_code ||
          null,
        memberName:
          effectiveForm.full_name.trim() ||
          preservedMember?.full_name ||
          pendingBeforeSubmit?.member_name ||
          switchBeforeSubmit?.full_name ||
          'Member',
        phone:
          effectiveForm.phone.trim() ||
          preservedMember?.phone ||
          pendingBeforeSubmit?.member_phone ||
          switchBeforeSubmit?.phone ||
          EM_DASH,
        planName: selectedPlan?.name || 'Membership Plan',
        paidAmount: paidNow,
        remainingAmount: dueNow,
        paidDate: startIso,
        paidAtLabel: new Date().toISOString(),
        statusBadge:
          dueNow > 0
            ? 'partial'
            : summary?.type === 'success'
              ? 'paid'
              : summary?.type === 'warning'
                ? 'partial'
                : 'failed',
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
    const returnToPayments = Boolean(result?.isSettleComplete);
    const returnToSubs = Boolean(
      result?.isPlanSwitch || result?.isRenewalUpdate
    );
    clearPendingSettleFromSession();
    clearPendingRenewalFromSession();
    clearPlanSwitchFromSession();
    setSettleMeta(null);
    setRenewalMeta(null);
    setPlanSwitchMeta(null);
    setActiveReceipt(null);
    clearFeedback();
    setForm({ ...INITIAL_FORM, start_date: getTodayIso() });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setStage('select_plan');

    if (returnToPayments) {
      if (typeof onNavigate === 'function') {
        onNavigate('payments');
      }
      if (typeof window !== 'undefined') {
        window.location.hash = '#/payments';
      }
      return;
    }

    if (returnToSubs) {
      if (typeof onNavigate === 'function') {
        onNavigate('subscriptions');
      }
      if (typeof window !== 'undefined') {
        window.location.hash = '#/subscriptions';
      }
    }
  }

  const isReceiptReady =
    result?.type === 'success' || result?.type === 'warning';

  return (
    <section className="mrf-page">
      <div className="page-heading">
        <div>
          <h2>
            {isReceiptReady
              ? result.title || 'Payment Completed'
              : isSettleMode
                ? `Settle Remaining Balance · ${settleMeta.receipt_no || settleMeta.payment_id || ''}`
                : isPlanSwitchMode
                  ? 'Change Member Plan'
                  : isRenewalMode
                    ? 'Subscription Renewal Payment'
                    : 'New Member Registration'}
          </h2>
          <p className="muted">
            {isReceiptReady
              ? result.detail || ''
              : isSettleMode
                ? `${settleMeta.payer_name || settleMeta.full_name} (${settleMeta.payer_phone || settleMeta.phone || EM_DASH}) · Due: ${money(settleMeta.remaining_amount)}`
                : isPlanSwitchMode && planSwitchMeta
                  ? `Existing Member: ${planSwitchMeta.full_name} (${planSwitchMeta.member_code}) · Register Fee: 0 MMK (Already Registered)`
                  : isRenewalMode && renewalMeta
                    ? `Sub #${renewalMeta.subscription_id} · Paid Date: ${getTodayIso()} · Next Period: ${renewalMeta.next_start_date} → ${pricing.endDate}`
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

      {error && (
        <div className="mrf-alert" role="alert">
          {error}
        </div>
      )}

      {isReceiptReady ? (
        <>
          <PaymentSuccessBanner
            badgeText={`${(result.statusBadge || result.type).toUpperCase()} · ${result.paymentId}`}
            codeLabel={
              result.memberCode ? `Member Code: ${result.memberCode}` : ''
            }
            summaryText={`${result.memberName} (${result.planName})`}
            paidAmount={result.paidAmount}
            onViewSlip={handleOpenReceiptModal}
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
              selectedPlanId={selectedPlanId}
              onSelectPlan={handleSelectPlan}
              onNext={handleProceedFromPlan}
            />
          )}

          {stage === 'form' && (
            <MemberFormStep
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

          {stage === 'preview' && (
            <>
              {isPlanSwitchMode && activePromos.length > 0 && (
                <div className="panel" style={{ padding: '12px 16px' }}>
                  <label
                    htmlFor="plan-switch-promo"
                    style={{
                      display: 'block',
                      fontSize: '13px',
                      fontWeight: 600,
                      marginBottom: '6px',
                    }}
                  >
                    Promotion Code (Optional)
                  </label>
                  <select
                    id="plan-switch-promo"
                    className="payp-select"
                    value={form.promotion_id}
                    onChange={handlePromoChange}
                  >
                    <option value="">No Promotion</option>
                    {activePromos.map((pr) => {
                      const prId = pr.promotion_id ?? pr.id;
                      return (
                        <option key={prId} value={String(prId)}>
                          {pr.code} \u2014 {pr.name || pr.title || ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <CheckoutPreviewStep
                title={
                  isPlanSwitchMode
                    ? 'Plan Change Preview'
                    : 'Member Registration Preview'
                }
                customerTitle="Member Details"
                summaryTitle="Membership Summary"
                avatarText={
                  form.full_name?.trim().slice(0, 2).toUpperCase() || 'MB'
                }
                avatarImage={form.image}
                customerRows={[
                  ...(isPlanSwitchMode && planSwitchMeta?.member_code
                    ? [
                        {
                          label: 'Member Code',
                          value: planSwitchMeta.member_code,
                        },
                      ]
                    : []),
                  { label: 'Full Name', value: form.full_name },
                  { label: 'Phone', value: form.phone },
                  { label: 'Email', value: form.email || EM_DASH },
                ]}
                summaryRows={[
                  { label: 'Plan', value: selectedPlan?.name },
                  { label: 'Start Date', value: form.start_date },
                  { label: 'End Date', value: pricing.endDate },
                  {
                    label: 'Register Fee',
                    value: isPlanSwitchMode
                      ? '0 MMK (Existing Member)'
                      : money(pricing.registerFee),
                  },
                  {
                    label: 'Promotion',
                    value: selectedPromo ? selectedPromo.code : 'None',
                  },
                  { label: 'Total Payable', value: money(pricing.finalPrice) },
                ]}
                onBack={() => {
                  clearFeedback();
                  setStage(isPlanSwitchMode ? 'select_plan' : 'form');
                }}
                onNext={() => {
                  clearFeedback();
                  setStage('payment');
                }}
              />
            </>
          )}

          {stage === 'payment' && (
            <CheckoutPaymentStep
              title={
                isSettleMode
                  ? `Settle Balance · ${settleMeta.receipt_no || settleMeta.payment_id || ''}`
                  : isPlanSwitchMode
                    ? `Plan Change Payment (${planSwitchMeta?.member_code || ''})`
                    : isRenewalMode
                      ? `Subscription Renewal Payment (Sub #${renewalMeta.subscription_id})`
                      : 'Membership Payment'
              }
              form={form}
              pricing={pricing}
              effectivePaidAmount={effectivePaidAmount}
              remainingBalance={remainingBalance}
              isSubmitting={isSubmitting}
              supportsAutoRecurring={!isRenewalMode && !isSettleMode}
              allowPartialPayment={!isRenewalMode && !isSettleMode}
              onBillingModeChange={handleBillingModeChange}
              onSelectPaymentMethod={(method) => {
                clearFeedback();
                setForm((prev) => ({
                  ...prev,
                  payment_method: method,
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
              onTextChange={handleTextChange}
              onChangeSlipImage={({ name, dataUrl }) => {
                clearFeedback();
                setForm((prev) => ({
                  ...prev,
                  slip_image_name: name || '',
                  slip_image_preview: dataUrl || '',
                }));
              }}
              onBack={() => {
                clearFeedback();
                if (isSettleMode) {
                  clearPendingSettleFromSession();
                  setSettleMeta(null);
                  if (typeof onNavigate === 'function') {
                    onNavigate('payments');
                  }
                  if (typeof window !== 'undefined') {
                    window.location.hash = '#/payments';
                  }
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
              onSubmit={handleConfirmPayment}
            />
          )}
        </>
      )}
    </section>
  );
}