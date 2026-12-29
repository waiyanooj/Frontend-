import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';

export function isPaymentReviewView(role, pendingRegistrations, hash = '') {
  if (pendingRegistrations) return false;
  const view = new URLSearchParams(hash.split('?')[1]).get('view');
  return role === 'accountant' || (role === 'admin' && view === 'verification');
}

export async function fetchVerificationQueue(request = authenticatedApiRequest) {
  const rows = [];
  let page = 1;
  let totalPages;
  do {
    const result = await request('get',
      '/verifications/queue?verification_status=pending,flagged&include_settlements=true&limit=100&page=' + page
    );
    if (!Array.isArray(result?.data)) throw new Error('Invalid payment review queue.');
    rows.push(...result.data);
    totalPages = Number(result.total_pages) || 1;
    page += 1;
  } while (page <= totalPages);
  return rows;
}

export function reviewPayment(paymentId, action, note, request = authenticatedApiRequest) {
  if (!paymentId || !['verify', 'reject', 'flag'].includes(action)) {
    throw new Error('Choose a payment and a review action.');
  }
  const reason = String(note || '').trim();
  if (action !== 'verify' && !reason) throw new Error('Enter a reason for this review.');
  return request('post', '/verifications/payments/' + encodeURIComponent(paymentId) + '/' + action, {
    json: reason ? { verification_note: reason } : {},
    csrf: true,
  });
}

export function verifyPayments(paymentIds, request = authenticatedApiRequest) {
  const ids = [...new Set(paymentIds.map(String))];
  if (!ids.length || ids.length > 100) throw new Error('Select between 1 and 100 payments.');
  return request('post', '/verifications/payments/bulk-verify', {
    json: { payment_ids: ids },
    csrf: true,
  });
}
