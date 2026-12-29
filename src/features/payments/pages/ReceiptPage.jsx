import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import PageHeader from '../../../components/common/PageHeader';
import money from '../../../utils/formatCurrency';
import { fetchReceipt, formatReceiptTimestamp, recordReceiptPrintViaApi } from '../api/paymentsApi';

function ReceiptLink({ row }) {
  const id = row.payment_id ?? row.receipt_no;
  return (
    <a className="text-button" href={'#/receipt?payment=' + encodeURIComponent(id)}>
      {row.receipt_no || id}
    </a>
  );
}

export default function ReceiptPage() {
  const params = new URLSearchParams(location.hash.split('?')[1] || location.search);
  const id = params.get('payment') || params.get('id') || '';
  const [printError, setPrintError] = useState('');
  const [printing, setPrinting] = useState(false);
  const { data, isPending, error } = useQuery({
    queryKey: ['receipt', id],
    queryFn: ({ signal }) => fetchReceipt(id, signal),
    retry: false,
    gcTime: 0,
  });
  if (isPending) return <p role="status">Loading receipt…</p>;
  if (error) return <p role="alert">{error.message || 'Unable to load the receipt.'}</p>;

  const { payment, original, settlements } = data;
  async function handlePrintReceipt() {
    setPrinting(true);
    setPrintError('');
    try {
      window.print();
      await recordReceiptPrintViaApi(payment.receipt_no);
    } catch (err) {
      setPrintError('Could not confirm receipt printing. ' + err.message);
    } finally {
      setPrinting(false);
    }
  }

  return (
    <>
      <PageHeader title="Payment receipt" description={payment.receipt_no} />
      <section className="panel payment-receipt">
        <h2>IRONPULSE FITNESS</h2>
        <p>Receipt {payment.receipt_no} · {payment.status}</p>
        <p>{payment.item_name}</p>
        {payment.promo_code && <p>Promotion {payment.promo_code}</p>}
        <p>{payment.payer_name}</p>
        <p>{formatReceiptTimestamp(payment.paid_at || payment.created_at)}</p>
        <h2>{money(payment.paid_amount)}</h2>
        <p>{payment.payment_method}{payment.mobile_provider && ' · ' + payment.mobile_provider}</p>
        <p>Balance due {money(payment.remaining_amount)}</p>
        {original && <p>Original payment <ReceiptLink row={original} /></p>}
        {settlements.length > 0 && (
          <>
            <h3>Settlement receipts</h3>
            {settlements.map(row => (
              <p key={row.payment_id}>
                <ReceiptLink row={row} /> · {formatReceiptTimestamp(row.paid_at)} · {money(row.amount)}
              </p>
            ))}
          </>
        )}
        {printError && <p role="alert">{printError}</p>}
        <button type="button" className="button primary" disabled={printing} onClick={handlePrintReceipt}>
          Print receipt
        </button>
      </section>
    </>
  );
}
