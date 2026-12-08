import { useData } from '../../../lib/useData';
import PageHeader from '../../../components/common/PageHeader';
import money from '../../../utils/formatCurrency';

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
  const { data, save } = useData();
  const paymentId = getPaymentIdFromLocation();

  const payments = Array.isArray(data?.payments) ? data.payments : [];
  const subscriptions = Array.isArray(data?.subscriptions) ? data.subscriptions : [];
  const members = Array.isArray(data?.members) ? data.members : [];

  const payment = payments.find(
    (item) => String(item?.id ?? item?.payment_id ?? '') === String(paymentId)
  );

  if (!payment) {
    return <p role="alert">Receipt not found.</p>;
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

  function handlePrintReceipt() {
    const nextPrintCount = Number(payment.print_count || 0) + 1;
    if (typeof save === 'function') {
      save('payments', {
        ...payment,
        receipt_printed: true,
        print_count: nextPrintCount
      });
    }
    window.print();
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
          {payment.method || 'Cash'} · {payment.currency || 'MMK'}
        </p>
        <p>Receipt print requests: {payment.print_count || 0}</p>
        <button type="button" className="button primary" onClick={handlePrintReceipt}>
          Print receipt
        </button>
      </section>
    </>
  );
}