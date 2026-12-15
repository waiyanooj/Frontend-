import { useEffect, useState } from 'react';
import PageHeader from '../../../components/common/PageHeader';
import money from '../../../utils/formatCurrency';
import { authenticatedFetch } from '../../auth/api/backendAuth';
import { recordReceiptPrintViaApi } from '../api/paymentsApi';

const API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL)) ||
  '/api';

function getPaymentIdFromLocation() {
  const hashQuery = window.location.hash.includes('?')
    ? window.location.hash.split('?')[1]
    : '';
  const searchQuery = window.location.search.startsWith('?')
    ? window.location.search.slice(1)
    : '';
  const params = new URLSearchParams(hashQuery || searchQuery);
  return params.get('payment') || params.get('id') || '';
}

export default function ReceiptPage() {
  const paymentId = getPaymentIdFromLocation();
  const [payments, setPayments] = useState([]);
  const [members, setMembers] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [printError, setPrintError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      authenticatedFetch(`${API_BASE}/payments`),
      authenticatedFetch(`${API_BASE}/members`),
      authenticatedFetch(`${API_BASE}/subscriptions`),
    ])
      .then(async ([paymentRes, memberRes, subscriptionRes]) => {
        if (!paymentRes.ok) throw new Error('Failed to load receipt.');
        const readList = async (res, key) => {
          if (!res.ok) return [];
          const json = await res.json();
          return Array.isArray(json) ? json : json?.data || json?.[key] || [];
        };
        const [paymentRows, memberRows, subscriptionRows] = await Promise.all([
          readList(paymentRes, 'payments'),
          readList(memberRes, 'members'),
          readList(subscriptionRes, 'subscriptions'),
        ]);
        if (active) {
          setPayments(paymentRows);
          setMembers(memberRows);
          setSubscriptions(subscriptionRows);
        }
      })
      .catch(() => {
        if (active) {
          setPayments([]);
          setMembers([]);
          setSubscriptions([]);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const payment = payments.find((item) =>
    [item?.id, item?.payment_id, item?.receipt_no]
      .filter((value) => value != null)
      .some((value) => String(value) === String(paymentId))
  );

  if (!payment) {
    return loading ? <p>Loading receipt…</p> : <p role="alert">Receipt not found.</p>;
  }

  const matchedSubscription = payment.subscription_id
    ? subscriptions.find((sub) => String(sub?.id) === String(payment.subscription_id))
    : null;

  const matchedMember = matchedSubscription?.member_id
    ? members.find((mem) => String(mem?.id) === String(matchedSubscription.member_id))
    : null;

  const planOrPassTitle =
    payment.pass_name_snapshot ||
    payment.plan_name_snapshot ||
    matchedSubscription?.plan_name_snapshot ||
    'Daily Pass / Membership payment';

  const customerName =
    payment.guest_name ||
    payment.customer_name ||
    matchedMember?.full_name ||
    'Walk-in Guest';

  const receiptCode = payment.receipt_no || payment.id || payment.payment_id;
  const formattedDate = payment.paid_at
    ? new Date(payment.paid_at).toLocaleString()
    : new Date().toLocaleString();

  async function handlePrintReceipt() {
    window.print();
    if (!payment.receipt_no) return;
    try {
      const result = await recordReceiptPrintViaApi(payment.receipt_no);
      const serverCount = Number(
        result?.print_count ?? result?.receipt?.print_count
      );
      setPayments((current) =>
        current.map((row) =>
          row.receipt_no === payment.receipt_no
            ? {
                ...row,
                receipt_printed: 1,
                print_count: Number.isFinite(serverCount)
                  ? serverCount
                  : Number(row.print_count || 0) + 1,
              }
            : row
        )
      );
      setPrintError('');
    } catch (error) {
      setPrintError(
        `Receipt printed, but the database print count could not be updated: ${
          error?.message || 'Unknown error'
        }`
      );
    }
  }

  return (
    <>
      <PageHeader title="Payment receipt" description={receiptCode} />
      <section className="panel payment-receipt">
        <h2>IRONPULSE FITNESS</h2>
        <p>Receipt: {receiptCode}</p>
        <p>{planOrPassTitle}</p>
        <p>{customerName}</p>
        <p>{formattedDate}</p>
        <h2>{money(payment.amount ?? 0)}</h2>
        <p>
          {payment.payment_method || payment.method || 'Cash'}
          {payment.mobile_provider
            ? ` · ${payment.mobile_provider}`
            : ''}
          {' · '}
          {payment.currency || 'MMK'}
        </p>
        <p>Receipt print requests: {payment.print_count || 0}</p>
        {printError && <p role="alert">{printError}</p>}
        <button type="button" className="button primary" onClick={handlePrintReceipt}>
          Print receipt
        </button>
      </section>
    </>
  );
}
