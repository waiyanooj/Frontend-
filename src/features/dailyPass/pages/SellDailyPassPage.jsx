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
  createDailyPassSale,
  fetchDailyPassPromotions,
  formatMMK,
  getTodayISO,
  isValidMyanmarPhone,
} = dailyPassApi;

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

export default function SellDailyPassPage({ onNavigate }) {
  const today = useMemo(() => getTodayISO(), []);
  const [initialPlanId] = useState(getPreselectedPlanId);
  const [plans, setPlans] = useState([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [step, setStep] = useState(1);
  const [selectedPlanId, setSelectedPlanId] = useState(initialPlanId);
  const [joinedDate, setJoinedDate] = useState(today);

  const [promotions, setPromotions] = useState([]);
  const [loadingPromos, setLoadingPromos] = useState(true);
  const [selectedPromoId, setSelectedPromoId] = useState('');

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('09');

  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [mobileProvider, setMobileProvider] = useState('KPay');
  const [referenceId, setReferenceId] = useState('');
  const [slipImageName, setSlipImageName] = useState('');
  const [slipImagePreview, setSlipImagePreview] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [error, setError] = useState('');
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
        const requestedId = initialPlanId;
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
  }, [initialPlanId]);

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

  const pricing = useMemo(
    () =>
      calculatePassPricing({
        plan: selectedPlan,
        promo: selectedPromo,
        joinedDate,
        today,
      }),
    [selectedPlan, selectedPromo, joinedDate, today]
  );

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

    setIsSubmitting(true);
    try {
      const sale = await createDailyPassSale({
        fullName: fullName.trim(),
        phone: phone.trim(),
        plan: selectedPlan,
        joinedDate: pricing.effectiveJoinedDate,
        promo: selectedPromo,
        finalAmount: pricing.finalAmount,
        paidAmount: enteredAmt,
        paymentMethod,
        mobileProvider,
        referenceId,
        slipImagePreview,
      });
      setCompletedSale(sale);
      setShowSlip(false);
    } catch (err) {
      setError(err?.message || 'Failed to save daily pass sale.');
    } finally {
      setIsSubmitting(false);
    }
  }

  function handlePrintSlip(item) {
    setCompletedSale((prev) => prev?.receipt_no === item.receipt_no
      ? { ...prev, receipt_printed: 1, print_count: Number(prev.print_count || 0) + 1 }
      : prev);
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
          <h1>Sell Daily Pass</h1>
          <p>Daily pass plan · guest details · preview &amp; payment</p>
        </div>

        <div className="heading-actions">
          {step === 1 && onNavigate && (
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
              {completedSale.guest?.visitCount > 0 && (
                <> · Visits: <strong>{completedSale.guest.visitCount}</strong></>
              )}
              {completedSale.valid_until_date && (
                <> · Valid through <strong>{completedSale.valid_until_date}</strong></>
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
              title="Daily Pass Payment"
              form={checkoutForm}
              pricing={pricing}
              effectivePaidAmount={effectivePaidAmount}
              remainingBalance={remainingBalance}
              isSubmitting={isSubmitting}
              allowPartialPayment={false}
              onSelectPaymentMethod={(method) => {
                setError('');
                setPaymentMethod(method);
                if (method !== 'mobile_banking') {
                  setReferenceId('');
                  setSlipImageName('');
                  setSlipImagePreview('');
                }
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
                setStep(3);
              }}
              onSubmit={handleCompleteSale}
              submitLabel="Complete Daily Pass"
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
