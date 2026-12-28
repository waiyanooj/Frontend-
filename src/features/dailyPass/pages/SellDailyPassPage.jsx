import { useEffect, useMemo, useState } from 'react';
import * as dailyPassApi from '../api/dailyPassApi';
import PassPlanStep from '../components/PassPlanStep';
import { isDailyPassPlanAvailable } from '../utils/dailyPassPlans';
import GuestRegisterStep from '../components/GuestRegisterStep';
import CheckoutPreviewStep from '../../../components/common/CheckoutPreviewStep';
import CheckoutPaymentStep from '../../../components/common/CheckoutPaymentStep';
import PaymentReceiptModal from '../../../components/common/PaymentReceiptModal';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';
import './DailyPass.css';

const {
  calculatePassPricing,
  clearPendingSettleTarget,
  createDailyPassSale,
  fetchDailyPassPromotions,
  formatMMK,
  getPendingSettleTarget,
  getTodayISO,
  isValidMyanmarPhone,
  lookupGuest,
  recordSlipPrint,
  settleDailyPassBalance,
} = dailyPassApi;

const PENDING_STRIPE_KEY = 'ironpulse_pending_daily_pass_stripe_v1';
function getPlanId(plan) {
  return plan?.plan_id ?? plan?.id ?? '';
}

function getPreselectedPlanId() {
  try {
    return window.sessionStorage.getItem('selectedDailyPassPlanId') || '';
  } catch {
    return '';
  }
}

function isPromoForDailyPass(promo) {
  const raw = String(
    promo?.applicable_to ?? promo?.applicableTo ?? 'both'
  )
    .trim()
    .toLowerCase();
  return (
    raw === 'daily_pass' ||
    raw === 'dailypass' ||
    raw === 'daily' ||
    raw === 'both' ||
    raw === 'all'
  );
}

function getPromoId(promo) {
  return promo?.promotion_id ?? promo?.id ?? '';
}

function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'DP';
  return parts
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

function normalizeSaleRecord(raw, fallback = {}) {
  if (!raw) return null;
  const source = raw.data || raw.sale || raw;
  const dp = source.dailyPass || source.daily_pass || {};
  const pay = source.payment || {};

  const paidAmount = Number(
    pay.paid_amount_snapshot ??
      source.paid_amount_snapshot ??
      pay.amount ??
      source.paidAmount ??
      source.amount ??
      fallback.paidAmount ??
      0
  );
  const discountAmount = Number(
    pay.discount_amount_snapshot ??
      dp.discount_amount ??
      source.discount_amount_snapshot ??
      source.discountAmount ??
      fallback.discountAmount ??
      0
  );
  const baseAmount = Number(
    pay.base_amount_snapshot ??
      dp.base_price ??
      source.base_amount_snapshot ??
      source.basePrice ??
      fallback.basePrice ??
      paidAmount + discountAmount
  );
  const netPayable = Math.max(0, baseAmount - discountAmount);
  const remainingAmount =
    pay.remaining_amount != null
      ? Number(pay.remaining_amount)
      : dp.remaining_amount != null
        ? Number(dp.remaining_amount)
        : source.remaining_amount != null
          ? Number(source.remaining_amount)
          : Math.max(0, netPayable - paidAmount);

  const status =
    pay.status ||
    source.status ||
    (remainingAmount > 0 ? 'partial' : 'paid');

  return {
    ...fallback,
    ...dp,
    ...pay,
    ...source,
    payment_id: pay.payment_id ?? source.payment_id ?? fallback.payment_id ?? null,
    daily_pass_id:
      dp.daily_pass_id ?? source.daily_pass_id ?? fallback.daily_pass_id ?? null,
    receipt_no:
      pay.receipt_no ||
      source.receipt_no ||
      fallback.receipt_no ||
      `DP-${Date.now()}`,
    fullName:
      dp.guest_name ||
      source.guest_name ||
      source.fullName ||
      fallback.fullName ||
      '',
    phone:
      dp.guest_phone ||
      source.guest_phone ||
      source.phone ||
      fallback.phone ||
      '',
    planName:
      dp.pass_name ||
      pay.item_name_snapshot ||
      source.planName ||
      fallback.planName ||
      'Daily Pass',
    item_name_snapshot:
      pay.item_name_snapshot ||
      dp.pass_name ||
      source.item_name_snapshot ||
      source.planName ||
      fallback.planName ||
      'Daily Pass',
    pass_date:
      dp.visit_date ||
      source.pass_date ||
      source.joinedDate ||
      fallback.joinedDate ||
      '',
    paid_date:
      pay.paid_at ||
      pay.created_at ||
      source.paid_at ||
      source.createdAt ||
      fallback.paidDate ||
      '',
    promo_code:
      pay.promo_code_snapshot ??
      source.promo_code ??
      source.promoCode ??
      fallback.promoCode ??
      null,
    mobile_provider:
      pay.mobile_provider ??
      dp.mobile_provider ??
      source.mobile_provider ??
      fallback.mobile_provider ??
      null,
    base_amount: baseAmount,
    discount_amount: discountAmount,
    paid_amount: paidAmount,
    remaining_amount: remainingAmount,
    receipt_printed: Math.max(
      Number(pay.receipt_printed ?? dp.receipt_printed ?? source.receipt_printed) || 0,
      Number(fallback.receipt_printed) || 0
    ),
    print_count: Math.max(
      Number(pay.print_count ?? dp.print_count ?? source.print_count) || 0,
      Number(fallback.print_count) || 0
    ),
    status,
  };
}

function toReceiptModalItem(sale) {
  if (!sale) return null;
  const paidAmount = Number(
    sale.paid_amount ??
      sale.paid_amount_snapshot ??
      sale.finalAmount ??
      sale.amount ??
      0
  );
  const discountAmount = Number(
    sale.discount_amount ??
      sale.discount_amount_snapshot ??
      sale.discountAmount ??
      0
  );
  const baseAmount = Number(
    sale.base_amount ??
      sale.base_amount_snapshot ??
      sale.basePrice ??
      paidAmount + discountAmount
  );
  const netPayable = Math.max(0, baseAmount - discountAmount);
  const remainingAmount =
    sale.remaining_amount != null
      ? Number(sale.remaining_amount)
      : Math.max(0, netPayable - paidAmount);

  return {
    ...sale,
    payment_type: 'daily',
    payer_name: sale.fullName || sale.guest_name || '—',
    payer_code: sale.guest_id || sale.phone || sale.guest_phone || '—',
    payer_phone: sale.phone || sale.guest_phone || '—',
    item_name: sale.item_name_snapshot || sale.planName || sale.pass_name || 'Daily Pass',
    pass_date: sale.pass_date || sale.visit_date || sale.joinedDate || '',
    paid_date: sale.paid_date || sale.paid_at || sale.createdAt || sale.joinedDate || '—',
    promo_code: sale.promo_code ?? sale.promo_code_snapshot ?? sale.promoCode ?? null,
    base_amount: baseAmount,
    discount_amount: discountAmount,
    paid_amount: paidAmount,
    remaining_amount: remainingAmount,
    receipt_printed: Number(sale.receipt_printed || 0),
    print_count: Number(sale.print_count || 0),
    status: sale.status || (remainingAmount > 0 ? 'partial' : 'paid'),
  };
}

function buildDailyReceiptShareText(item) {
  const methodLabel = item.mobile_provider
    ? `${item.payment_method} (${item.mobile_provider})`
    : item.payment_method;
  const lines = [
    `Receipt No: ${item.receipt_no}`,
    `Type: daily`,
    `Guest: ${item.payer_name} (${item.payer_code})`,
    `Phone: ${item.payer_phone}`,
    `Pass: ${item.item_name}${item.pass_date ? ` (${item.pass_date})` : ''}`,
    `Method: ${methodLabel}`,
    item.reference_id ? `Ref No: ${item.reference_id}` : null,
    item.stripe_reference ? `Stripe Ref: ${item.stripe_reference}` : null,
    `Base Amount: ${formatMMK(item.base_amount)}`,
  ];
  if (item.discount_amount > 0) {
    lines.push(
      `Discount${item.promo_code ? ` (${item.promo_code})` : ''}: -${formatMMK(item.discount_amount)}`
    );
  }
  lines.push(`Paid Amount: ${formatMMK(item.paid_amount)}`);
  lines.push(`Remaining: ${formatMMK(item.remaining_amount)}`);
  lines.push(`Date: ${item.paid_date}`);
  lines.push(`Status: ${item.status}`);
  return lines.filter(Boolean).join('\n');
}

function readStripeReturnParams() {
  if (typeof window === 'undefined') {
    return { stripeState: '', sessionId: '' };
  }

  const searchParams = new URLSearchParams(window.location.search || '');
  let stripeState = searchParams.get('stripe') || '';
  let sessionId = searchParams.get('session_id') || '';

  const hash = window.location.hash || '';
  const qIndex = hash.indexOf('?');
  if (qIndex !== -1) {
    const hashParams = new URLSearchParams(hash.slice(qIndex + 1));
    if (!stripeState) stripeState = hashParams.get('stripe') || '';
    if (!sessionId) sessionId = hashParams.get('session_id') || '';
  }

  return { stripeState, sessionId };
}

function clearStripeReturnParams() {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('stripe');
    url.searchParams.delete('session_id');
    if (url.hash.includes('?')) {
      const [baseHash, rawQuery] = url.hash.split('?');
      const hp = new URLSearchParams(rawQuery);
      hp.delete('stripe');
      hp.delete('session_id');
      const nextQuery = hp.toString();
      url.hash = nextQuery ? `${baseHash}?${nextQuery}` : baseHash;
    }
    window.history.replaceState(window.history.state, '', url.toString());
  } catch {
    // ignore URL cleanup errors
  }
}

function readInitialCheckout() {
  const pending = getPendingSettleTarget();
  const remainingAmount = Number(pending?.remainingAmount ?? pending?.remaining_amount ?? 0);
  const settlement = remainingAmount > 0 &&
    (pending?.receiptNo || pending?.dailyPassId || pending?.daily_pass_id)
    ? {
        ...pending,
        dailyPassId: pending.dailyPassId ?? pending.daily_pass_id ?? null,
        remainingAmount,
      }
    : null;
  const { stripeState } = readStripeReturnParams();
  let draft = null;
  if (stripeState) {
    try {
      draft = JSON.parse(sessionStorage.getItem(PENDING_STRIPE_KEY) || 'null');
    } catch {
      // A missing or unreadable draft cannot be restored.
    }
  }
  const incomplete = stripeState && (stripeState !== 'success' || !draft);
  const restored = incomplete ? draft : null;
  const guest = restored || settlement;
  return {
    draft,
    settlement,
    planId: getPlanId(restored?.plan) || getPreselectedPlanId(),
    fullName: guest?.fullName || guest?.guest_name || '',
    phone: guest?.phone || guest?.guest_phone || '09',
    joinedDate: restored?.joinedDate,
    paymentMethod: restored ? 'card' : 'cash',
    step: guest ? 4 : 1,
    error: !incomplete ? '' : stripeState === 'failed'
      ? 'Stripe payment failed (e.g. insufficient funds or card declined). No paid record was saved.'
      : 'Stripe payment was not completed (cancelled or interrupted). No paid record was saved.',
  };
}

export default function SellDailyPassPage({ onNavigate }) {
  const today = useMemo(() => getTodayISO(), []);
  const [initial] = useState(readInitialCheckout);
  const [plans, setPlans] = useState([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [step, setStep] = useState(initial.step);
  const [selectedPlanId, setSelectedPlanId] = useState(initial.planId);
  const [joinedDate, setJoinedDate] = useState(initial.joinedDate || today);

  const [promotions, setPromotions] = useState([]);
  const [loadingPromos, setLoadingPromos] = useState(true);
  const [selectedPromoId, setSelectedPromoId] = useState('');

  const [fullName, setFullName] = useState(initial.fullName);
  const [phone, setPhone] = useState(initial.phone);

  const [settleTarget, setSettleTarget] = useState(initial.settlement);

  const [paymentMethod, setPaymentMethod] = useState(initial.paymentMethod);
  const [mobileProvider, setMobileProvider] = useState('KPay');
  const [referenceId, setReferenceId] = useState('');
  const [slipImageName, setSlipImageName] = useState('');
  const [slipImagePreview, setSlipImagePreview] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [error, setError] = useState(initial.error);
  const [notice, setNotice] = useState('');
  const [completedSale, setCompletedSale] = useState(null);
  const [showSlip, setShowSlip] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadDbPlans() {
      try {
        const res = await dailyPassApi.fetchDailyPassPlans();
        const list = Array.isArray(res) ? res : res?.data || res?.plans || [];
        const filtered = list.filter(isDailyPassPlanAvailable);
        const requestedId = initial.planId;
        const preselected = filtered.find(plan => String(getPlanId(plan)) === String(requestedId));
        if (active) {
          setPlans(filtered);
          setSelectedPlanId(getPlanId(preselected || filtered[0]));
          if (preselected) setStep(currentStep => currentStep === 1 ? 2 : currentStep);
          try {
            window.sessionStorage.removeItem('selectedDailyPassPlanId');
          } catch {
            // Ignore unavailable session storage.
          }
        }
      } catch (loadError) {
        if (active) {
          setPlans([]);
          setSelectedPlanId('');
          setError(loadError?.message || 'Failed to load daily pass plans.');
        }
      } finally {
        if (active) setPlansLoading(false);
      }
    }
    loadDbPlans();
    return () => {
      active = false;
    };
  }, [initial.planId]);

  useEffect(() => {
    let active = true;
    async function loadPromos() {
      try {
        const res = await fetchDailyPassPromotions();
        const list = Array.isArray(res) ? res : res?.data || res?.promotions || [];
        if (active) setPromotions(list.filter(isPromoForDailyPass));
      } catch (loadError) {
        if (active) {
          setPromotions([]);
          setError(loadError?.message || 'Could not load promotions.');
        }
      } finally {
        if (active) setLoadingPromos(false);
      }
    }
    loadPromos();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const { stripeState, sessionId } = readStripeReturnParams();
    if (!stripeState) return;

    const draft = initial.draft;
    clearStripeReturnParams();

    if (stripeState === 'success' && draft) {
      createDailyPassSale({
        ...draft,
        paymentMethod: 'card',
        paymentStatus: 'paid',
        stripeReference: sessionId || draft.stripeReference || '',
      }).then((created) => {
        try {
          sessionStorage.removeItem(PENDING_STRIPE_KEY);
        } catch {
          // Ignore unavailable storage.
        }
        setError('');
        setCompletedSale(normalizeSaleRecord(created, draft));
        setShowSlip(false);
      }).catch((saleError) => {
        setError(saleError?.message || 'Could not save this daily pass. Check Payments before retrying.');
      });
      return;
    }

    try {
      sessionStorage.removeItem(PENDING_STRIPE_KEY);
    } catch {
      // Ignore unavailable storage.
    }
  }, [initial.draft]);

  const selectedPlan = useMemo(
    () =>
      plans.find((p) => String(getPlanId(p)) === String(selectedPlanId)) ||
      plans[0] ||
      null,
    [plans, selectedPlanId]
  );

  const selectedPromo = useMemo(
    () =>
      promotions.find(
        (p) => String(getPromoId(p)) === String(selectedPromoId)
      ) || null,
    [promotions, selectedPromoId]
  );

  const basePricing = useMemo(
    () =>
      calculatePassPricing({
        plan: selectedPlan,
        promo: selectedPromo,
        joinedDate,
        today,
      }),
    [selectedPlan, selectedPromo, joinedDate, today]
  );

  const pricing = useMemo(() => {
    if (!settleTarget) {
      return {
        ...basePricing,
        finalPrice: basePricing.finalAmount,
      };
    }
    const dueAmt = Math.max(0, Number(settleTarget.remainingAmount || 0));
    return {
      ...basePricing,
      basePrice: dueAmt,
      discountAmount: 0,
      finalAmount: dueAmt,
      finalPrice: dueAmt,
      effectiveJoinedDate: today,
    };
  }, [settleTarget, basePricing, today]);

  const effectivePaidAmount = Number(pricing.finalAmount ?? 0);
  const remainingBalance = 0;

  const checkoutForm = useMemo(
    () => ({
      billing_mode: 'one_time',
      payment_method: paymentMethod,
      mobile_provider: mobileProvider,
      reference_id: referenceId,
      slip_image_name: slipImageName,
      slip_image_preview: slipImagePreview,
    }),
    [
      paymentMethod,
      mobileProvider,
      referenceId,
      slipImageName,
      slipImagePreview,
    ]
  );

  const lookup = useMemo(
    () =>
      lookupGuest({
        fullName,
        phone,
      }),
    [fullName, phone]
  );

  const previousVisits = Number(lookup?.visitCount || 0);

  const modalItem = useMemo(
    () => (showSlip && completedSale ? toReceiptModalItem(completedSale) : null),
    [showSlip, completedSale]
  );

  function handleCheckoutTextChange(e) {
    const { name, value } = e.target;
    setError('');

    if (name === 'reference_id') {
      setReferenceId(value);
    } else if (name === 'mobile_provider') {
      setMobileProvider(value);
    }
  }

  function handleCancelSettleMode() {
    clearPendingSettleTarget();
    setSettleTarget(null);
    setError('');
    setNotice('');
    setFullName('');
    setPhone('09');
    setReferenceId('');
    setStep(1);
  }

  function handleStep1Next(e) {
    e.preventDefault();
    setError('');
    if (!selectedPlan) {
      setError('Please select a plan.');
      return;
    }
    setStep(2);
  }

  function handleStep2Next(e) {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) {
      setError('Name is required.');
      return;
    }
    if (!isValidMyanmarPhone(phone)) {
      setError(
        'Phone no must start with 09 and have 9 digits after it (11 English digits).'
      );
      return;
    }
    if (!joinedDate) {
      setJoinedDate(today);
    }
    setStep(3);
  }

  async function handleOpenReceiptSlip() {
    if (!completedSale) return;
    setNotice('');
    const lookupKey = completedSale.receipt_no || completedSale.payment_id;
    if (lookupKey) {
      try {
        const data = await authenticatedApiRequest(
          'get',
          `/receipts/${encodeURIComponent(lookupKey)}`,
        );
        const rec = data?.receipt || data?.payment || data;
        setCompletedSale((prev) => ({
          ...prev,
          ...rec,
          receipt_no: rec.receipt_no || prev.receipt_no,
        }));
      } catch {
        // Use current completedSale if receipt endpoint is offline
      }
    }
    setShowSlip(true);
  }

  async function handleCompleteSale(e) {
    e.preventDefault();
    if (isSubmitting) return;
    setError('');
    setNotice('');

    if (settleTarget) {
      const maxDue = Math.max(0, Number(settleTarget.remainingAmount || 0));
      const enteredTopUp = maxDue;

      if (Number.isNaN(enteredTopUp) || enteredTopUp <= 0) {
        setError('Please enter a valid payment amount greater than 0.');
        return;
      }
      if (enteredTopUp > maxDue) {
        setError(
          `Payment amount cannot exceed remaining balance (${formatMMK(maxDue)}).`
        );
        return;
      }
      if (paymentMethod === 'mobile_banking') {
        if (!mobileProvider) {
          setError('Please select a mobile banking provider.');
          return;
        }
        if (!referenceId.trim() && !slipImageName) {
          setError(
            'Please enter a slip/transaction reference no or attach a payment slip image.'
          );
          return;
        }
      }

      setIsSubmitting(true);
      try {
        const updatedRaw = await settleDailyPassBalance({
          receiptNo: settleTarget.receiptNo,
          dailyPassId: settleTarget.dailyPassId,
          daily_pass_id: settleTarget.dailyPassId,
          topUpAmount: enteredTopUp,
          settle_amount: enteredTopUp,
          paymentMethod,
          payment_method: paymentMethod,
          mobileProvider,
          mobile_provider: mobileProvider,
          referenceId,
          reference_id: referenceId,
          slipImageName,
          slipImagePreview,
          paidDate: today,
        });

        clearPendingSettleTarget();
        setSettleTarget(null);

        const updated = normalizeSaleRecord(updatedRaw, {
          fullName: settleTarget.fullName,
          phone: settleTarget.phone,
          planName: settleTarget.planName || 'Daily Pass',
          paidAmount: enteredTopUp,
          remaining_amount: Math.max(0, maxDue - enteredTopUp),
          paidDate: today,
        });

        if (updated) {
          setCompletedSale(updated);
          setShowSlip(false);
          setNotice(
            `Updated ${updated.receipt_no}: Paid ${formatMMK(
              updated.paid_amount ?? updated.paid_amount_snapshot ?? updated.amount
            )}, Remaining ${formatMMK(updated.remaining_amount)}.`
          );
        } else {
          setError('Could not update existing record. Please try again.');
        }
      } catch (err) {
        setError(err?.message || 'Could not settle remaining balance.');
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const finalAmt = Number(pricing.finalAmount || 0);
    const enteredAmt = finalAmt;

    if (Number.isNaN(enteredAmt) || enteredAmt <= 0) {
      setError('Please enter a valid paid amount greater than 0.');
      return;
    }
    if (enteredAmt > finalAmt) {
      setError(
        `Paid amount cannot exceed Final Price (${formatMMK(finalAmt)}).`
      );
      return;
    }

    if (paymentMethod === 'mobile_banking') {
      if (!mobileProvider) {
        setError('Please select a mobile banking provider.');
        return;
      }
      const hasRef = Boolean(referenceId.trim());
      const hasSlip = Boolean(slipImageName);
      if (!hasRef && !hasSlip) {
        setError(
          'Please enter a slip/transaction reference no or attach a payment slip image.'
        );
        return;
      }
    }

    const paymentStatus = 'paid';
    const nextRemaining = 0;
    const planIdValue = getPlanId(selectedPlan);
    const promoIdValue = getPromoId(selectedPromo);

    const draftPayload = {
      fullName: fullName.trim(),
      guest_name: fullName.trim(),
      phone: phone.trim(),
      guest_phone: phone.trim(),
      plan: selectedPlan,
      plan_id: planIdValue || null,
      planName: selectedPlan?.name || 'Daily Pass',
      pass_name: selectedPlan?.name || 'Daily Pass',
      joinedDate: pricing.effectiveJoinedDate,
      visit_date: pricing.effectiveJoinedDate,
      validUntilDate: pricing.validUntilDate,
      bonusDays: pricing.bonusDays,
      promo: selectedPromo,
      promotion_id: promoIdValue || null,
      promoCode: selectedPromo?.code || null,
      basePrice: pricing.basePrice,
      base_price: pricing.basePrice,
      discountAmount: pricing.discountAmount,
      discount_amount: pricing.discountAmount,
      finalAmount: pricing.finalAmount,
      final_price: pricing.finalAmount,
      paidAmount: enteredAmt,
      paid_amount: enteredAmt,
      remaining_amount: nextRemaining,
      paymentMethod,
      payment_method: paymentMethod,
      mobileProvider: paymentMethod === 'mobile_banking' ? mobileProvider : null,
      mobile_provider: paymentMethod === 'mobile_banking' ? mobileProvider : null,
      referenceId: referenceId.trim() || null,
      reference_id: referenceId.trim() || null,
      slipImageName,
      slipImagePreview,
    };

    if (paymentMethod === 'card') {
      setIsSubmitting(true);
      try {
        try {
          sessionStorage.setItem(
            PENDING_STRIPE_KEY,
            JSON.stringify({ ...draftPayload, paymentMethod: 'card' })
          );
        } catch {
          // ignore storage errors
        }

        const data = await authenticatedApiRequest('post', '/payments/stripe-checkout', {
          json: {
            amount: enteredAmt,
            currency: 'mmk',
            payment_type: 'daily',
            guest_name: fullName.trim(),
            phone: phone.trim(),
            plan_name: selectedPlan?.name || 'Daily Pass',
          },
        });

        if (data?.url) {
          window.location.href = data.url;
          return;
        }

        if (data?.paid === true || data?.status === 'paid') {
          const createdRaw = await createDailyPassSale({
            ...draftPayload,
            paymentMethod: 'card',
            paymentStatus: 'paid',
            status: 'paid',
            stripeReference: data.stripeReference || data.sessionId || '',
          });
          try {
            sessionStorage.removeItem(PENDING_STRIPE_KEY);
          } catch {
            // ignore
          }
          setCompletedSale(normalizeSaleRecord(createdRaw, draftPayload));
          setShowSlip(false);
        } else {
          setError(
            `Stripe payment status: ${data?.status || 'failed'}. Payment was not completed, so data was not saved.`
          );
        }
      } catch (error) {
        setError(
          error?.status
            ? 'Stripe checkout failed or connection was interrupted. Data was NOT saved.'
            : 'Internet/network error while connecting to Stripe. Data was NOT saved.'
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      const createdRaw = await createDailyPassSale({
        ...draftPayload,
        paymentStatus,
        status: paymentStatus,
      });
      setCompletedSale(normalizeSaleRecord(createdRaw, draftPayload));
      setShowSlip(false);
    } catch (err) {
      setError(err?.message || 'Failed to save daily pass sale.');
    } finally {
      setIsSubmitting(false);
    }
  }

  function handlePrintSlip(item) {
    const receiptNo = item?.receipt_no || completedSale?.receipt_no;
    if (!receiptNo) return;

    const updated = recordSlipPrint(receiptNo);
    const nextCount = updated
      ? Number(updated.print_count || 0)
      : Number(completedSale?.print_count || 0) + 1;

    setCompletedSale((prev) =>
      prev
        ? {
            ...(updated || prev),
            receipt_printed: 1,
            print_count: nextCount,
          }
        : prev
    );
    setNotice(`Receipt ${receiptNo} print count: ${nextCount}`);
  }

  async function handleShareSlip(item) {
    const receiptText = buildDailyReceiptShareText(item);
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: `Receipt ${item.receipt_no}`,
          text: receiptText,
        });
        setNotice(`Receipt ${item.receipt_no} shared.`);
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(receiptText);
        setNotice(`Receipt ${item.receipt_no} copied for sharing.`);
        return;
      }
    } catch {
      // Fallback below
    }

    setNotice(
      `Receipt ready: ${item.receipt_no} · ${formatMMK(item.paid_amount)}`
    );
  }

  function handleResetAfterSuccess() {
    clearPendingSettleTarget();
    setSettleTarget(null);
    setCompletedSale(null);
    setShowSlip(false);
    setNotice('');
    setStep(1);
    setFullName('');
    setPhone('09');
    setSelectedPromoId('');
    setJoinedDate(today);
    setPaymentMethod('cash');
    setMobileProvider('KPay');
    setReferenceId('');
    setSlipImageName('');
    setSlipImagePreview('');
    setIsSubmitting(false);
    setError('');
  }

  const completedStatus = completedSale?.status || 'paid';
  const completedRemaining = Number(completedSale?.remaining_amount || 0);

  return (
    <section className="dp-page">
      <div className="dp-page-top">
        <div>
          <h1>
            {settleTarget
              ? `Settle Remaining · ${settleTarget.receiptNo}`
              : 'Sell Daily Pass'}
          </h1>
          <p>
            {settleTarget
              ? `${settleTarget.fullName} (${settleTarget.phone}) · Due: ${formatMMK(settleTarget.remainingAmount)}`
              : 'Daily pass plan · guest details · preview & payment'}
          </p>
        </div>

        <div className="heading-actions">
          {settleTarget && (
            <button
              type="button"
              className="button secondary"
              onClick={handleCancelSettleMode}
              disabled={isSubmitting}
            >
              Cancel Settle
            </button>
          )}
          {!settleTarget && step === 1 && onNavigate && (
            <button
              type="button"
              className="button primary"
              onClick={() => onNavigate('pass-records')}
            >
              View Records
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mrf-alert" role="alert">
          {error}
        </div>
      )}

      {completedSale && (
        <div className="dp-success-box" role="status">
          <div className="dp-success-copy">
            <span
              className={`badge ${
                completedStatus === 'paid' ? 'green' : 'amber'
              }`}
            >
              {String(completedStatus).toUpperCase()} · {completedSale.receipt_no}
            </span>
            <h2>
              {completedStatus === 'paid'
                ? 'ငွေပေးချေမှု အောင်မြင်ပါသည်'
                : 'ငွေတစ်စိတ်တစ်ပိုင်း မှတ်တမ်းတင်ပြီးပါပြီ'}
            </h2>
            <p>
              <strong>{completedSale.fullName}</strong> (
              {completedSale.item_name_snapshot || completedSale.planName}) ·
              Paid:{' '}
              <strong>
                {formatMMK(
                  completedSale.paid_amount ??
                    completedSale.paid_amount_snapshot ??
                    completedSale.amount
                )}
              </strong>
              {completedRemaining > 0 && (
                <>
                  {' '}
                  · Due: <strong>{formatMMK(completedRemaining)}</strong>
                </>
              )}
              {completedSale.mobile_provider && (
                <>
                  {' '}
                  · Provider: <strong>{completedSale.mobile_provider}</strong>
                </>
              )}
              {completedSale.reference_id && (
                <>
                  {' '}
                  · Ref: <strong>{completedSale.reference_id}</strong>
                </>
              )}
              {completedSale.stripe_reference && (
                <>
                  {' '}
                  · Stripe: <strong>{completedSale.stripe_reference}</strong>
                </>
              )}
              {Number(completedSale.print_count || 0) > 0
                ? ` · Printed (${completedSale.print_count}x)`
                : ''}
            </p>
          </div>
          <div className="heading-actions">
            <button
              type="button"
              className="button primary"
              onClick={handleOpenReceiptSlip}
            >
              View Slip
            </button>
            <button
              type="button"
              className="button secondary"
              onClick={handleResetAfterSuccess}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {!completedSale && (
        <>
          {step === 1 && (
            <div className="panel dp-shell">
              <PassPlanStep
                plans={plans}
                loading={plansLoading}
                selectedPlanId={getPlanId(selectedPlan) || ''}
                onSelectPlan={setSelectedPlanId}
                error={error}
                onNext={handleStep1Next}
              />
            </div>
          )}

          {step === 2 && (
            <div className="panel dp-shell">
              <GuestRegisterStep
                fullName={fullName}
                onChangeFullName={setFullName}
                phone={phone}
                onChangePhone={setPhone}
                joinedDate={joinedDate}
                onChangeJoinedDate={setJoinedDate}
                lookup={lookup}
                promotions={promotions}
                loadingPromos={loadingPromos}
                selectedPromoId={selectedPromoId}
                onSelectPromo={setSelectedPromoId}
                pricing={pricing}
                error={error}
                onBack={() => {
                  setError('');
                  setStep(1);
                }}
                onNext={handleStep2Next}
              />
            </div>
          )}

          {step === 3 && (
            <CheckoutPreviewStep
              title="Pass Preview"
              customerTitle="Guest Information"
              summaryTitle="Plan Detail"
              avatarText={getInitials(fullName)}
              customerRows={[
                { label: 'Name', value: fullName.trim() },
                { label: 'Phone No', value: phone },
                {
                  label: 'Visit Status',
                  value:
                    previousVisits > 0
                      ? `Returning Guest (${previousVisits} previous visit${previousVisits > 1 ? 's' : ''})`
                      : 'New Guest',
                },
              ]}
              summaryRows={[
                { label: 'Plan', value: selectedPlan?.name || selectedPlan?.plan_name },
                { label: 'Plan Price', value: formatMMK(pricing.basePrice) },
                { label: 'Joined Date', value: pricing.effectiveJoinedDate },
                ...(selectedPromo
                  ? [{ label: 'Promotion', value: selectedPromo.code }]
                  : []),
                ...(pricing.bonusDays > 0
                  ? [{ label: 'Valid Until', value: pricing.validUntilDate }]
                  : []),
                ...(pricing.discountAmount > 0
                  ? [
                      {
                        label: 'Discount',
                        value: `-${formatMMK(pricing.discountAmount)}`,
                      },
                    ]
                  : []),
                { label: 'Final Price', value: formatMMK(pricing.finalAmount) },
              ]}
              onBack={() => {
                setError('');
                setStep(2);
              }}
              onNext={() => {
                setError('');
                setStep(4);
              }}
              nextLabel="Next to Payment"
            />
          )}

          {step === 4 && (
            <CheckoutPaymentStep
              title={
                settleTarget
                  ? `Settle Balance · ${settleTarget.receiptNo}`
                  : 'Daily Pass Payment'
              }
              form={checkoutForm}
              pricing={pricing}
              effectivePaidAmount={effectivePaidAmount}
              remainingBalance={remainingBalance}
              isSubmitting={isSubmitting}
              supportsAutoRecurring={false}
              allowPartialPayment={false}
              onSelectPaymentMethod={(method) => {
                setError('');
                setPaymentMethod(method);
              }}
              onSelectWallet={(wallet) => {
                setError('');
                setMobileProvider(wallet);
              }}
              onTextChange={handleCheckoutTextChange}
              onChangeSlipImage={({ name, dataUrl }) => {
                setError('');
                setSlipImageName(name || '');
                setSlipImagePreview(dataUrl || '');
              }}
              onBack={() => {
                setError('');
                if (settleTarget) {
                  handleCancelSettleMode();
                } else {
                  setStep(3);
                }
              }}
              onSubmit={handleCompleteSale}
              submitLabel={
                isSubmitting
                  ? 'Saving…'
                  : settleTarget
                    ? 'Confirm Settlement'
                    : 'Complete Daily Pass'
              }
            />
          )}
        </>
      )}

      {notice && <p className="dp-slip-notice">{notice}</p>}

      <PaymentReceiptModal
        item={modalItem}
        onClose={() => setShowSlip(false)}
        onPrint={handlePrintSlip}
        onShare={handleShareSlip}
      />
    </section>
  );
}
