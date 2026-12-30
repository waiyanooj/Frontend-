import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import PageHeader from '../../../components/common/PageHeader';
import TablePagination from '../../../components/common/TablePagination';
import EmptyState from '../../../components/common/EmptyState';
import Badge from '../../../components/ui/Badge';
import { useAuth } from '../../auth/hooks/useAuth';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';
import formatDateTime from '../../../utils/formatDateTime';
import MemberAvatar from '../components/MemberAvatar';
import MemberEditModal from '../components/MemberEditModal';
import PaymentReceiptModal from '../../../components/common/PaymentReceiptModal';
import { saveDirectoryMember } from '../api/membersApi';
import { finishPhotoChange } from '../api/memberPhoto';
import { attendanceApi } from '../../attendance/api/attendanceApi';
import bookingsApi from '../../classes/api/bookingsApi';
import './MemberProfilePage.css';

const money = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const amount = value => value != null && value !== '' && Number.isFinite(Number(value))
  ? money.format(value) + ' MMK' : '—';
const date = value => value && Number.isFinite(Date.parse(value)) ? formatDateTime(value) : '—';
const dateOnly = value => value ? String(value).match(/^\d{4}-\d{2}-\d{2}/)?.[0] || date(value) : '—';
const timeOnly = value => value && Number.isFinite(Date.parse(value))
  ? new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Rangoon' }).format(new Date(value))
  : '—';

async function loadMember(id, signal) {
  const { member } = await authenticatedApiRequest('get', '/members/' + encodeURIComponent(id), { signal });
  if (String(member?.member_id) !== String(id) || !Array.isArray(member?.subscriptions) || !Array.isArray(member?.payments)) {
    throw new Error('The server returned an incomplete member profile.');
  }
  return member;
}

function ProfileDetails({ member }) {
  const { user, withAccessToken } = useAuth();
  const queryClient = useQueryClient();
  const { subscriptions, payments } = member;
  const active = subscriptions.find(row => row.status === 'active');
  const [tab, setTab] = useState('subscriptions');
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [tablePage, setTablePage] = useState(1);
  const [editing, setEditing] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusError, setStatusError] = useState('');

  function openPaymentReceipt(payment) {
    const relatedSubscription = subscriptions.find((subscription) =>
      String(subscription.subscription_id ?? subscription.id ?? '') ===
      String(payment.subscription_id ?? '')
    ) || null;
    setSelectedPayment({
      ...payment,
      member: {
        ...(payment.member || {}),
        full_name: payment.member?.full_name || payment.payer_name || member.full_name,
        member_code: payment.member?.member_code || payment.payer_code || member.member_code,
        phone: payment.member?.phone || payment.payer_phone || member.phone,
      },
      payer_name: payment.payer_name || payment.member_name || member.full_name,
      member_name: payment.member_name || payment.payer_name || member.full_name,
      payer_code: payment.payer_code || payment.member_code || member.member_code,
      member_code: payment.member_code || payment.payer_code || member.member_code,
      payer_phone: payment.payer_phone || payment.member_phone || member.phone,
      member_phone: payment.member_phone || payment.payer_phone || member.phone,
      subscription: relatedSubscription || payment.subscription || null,
      subscription_code:
        payment.subscription_code || relatedSubscription?.subscription_code || null,
      plan_tier_snapshot:
        payment.plan_tier_snapshot || payment.plan_tier ||
        relatedSubscription?.plan_tier_snapshot || relatedSubscription?.plan_tier || '',
      duration_months_snapshot:
        payment.duration_months_snapshot || payment.duration_months ||
        relatedSubscription?.duration_months_snapshot || relatedSubscription?.duration_months || null,
    });
  }
  const [updatedMember, setUpdatedMember] = useState(member);
  const attendanceQuery = useQuery({
    queryKey: ['member-profile-attendance', member.member_id, member.member_code],
    queryFn: ({ signal }) => attendanceApi.listAttendances({
      withAccessToken,
      page: 1,
      limit: 100,
      memberId: member.member_id,
      signal,
    }),
  });
  const bookingsQuery = useQuery({
    queryKey: ['member-profile-bookings', member.member_id],
    queryFn: ({ signal }) => bookingsApi.getAll({ withAccessToken, memberId: member.member_id, signal }),
  });
  const attendanceRows = (attendanceQuery.data?.data || []).filter(row =>
    String(row.memberId ?? row.member_id ?? row.member?.memberId ?? row.member?.member_id) === String(member.member_id)
  );
  const allBookingRows = Array.isArray(bookingsQuery.data?.data) ? bookingsQuery.data.data : Array.isArray(bookingsQuery.data) ? bookingsQuery.data : [];
  const bookingRows = allBookingRows.filter(row =>
    String(row.memberId ?? row.member_id ?? row.member?.memberId ?? row.member?.member_id) === String(member.member_id)
  );
  const activeRows = tab === 'subscriptions' ? subscriptions : tab === 'payments' ? payments : tab === 'attendance' ? attendanceRows : bookingRows;
  const pageCount = Math.max(1, Math.ceil(activeRows.length / 5));
  const safeTablePage = Math.min(tablePage, pageCount);
  const visibleRows = activeRows.slice((safeTablePage - 1) * 5, safeTablePage * 5);
  async function saveMember(updated, file) {
    const saved = await saveDirectoryMember(updated.member_id, updated, { withAccessToken });
    const { photoWarning, image } = await finishPhotoChange(updated.member_id, file);
    const next = { ...updatedMember, ...saved, ...(image !== undefined ? { image } : {}) };
    setUpdatedMember(next);
    setEditing(false);
    await queryClient.invalidateQueries({ queryKey: ['member-profile'] });
    if (photoWarning) console.warn(photoWarning);
  }
  async function updateStatus(status) {
    if (statusSaving || status === member.status) return;
    setStatusSaving(true);
    setStatusError('');
    try {
      const saved = await saveDirectoryMember(member.member_id, { ...member, status }, { withAccessToken, statusOnly: true });
      setUpdatedMember(current => ({ ...current, ...saved, status }));
      await queryClient.invalidateQueries({ queryKey: ['member-profile'] });
    } catch (error) {
      setStatusError(error.message || 'Could not update member status.');
    } finally {
      setStatusSaving(false);
    }
  }
  member = updatedMember;
  return <>
    <div className="member-profile-cards">
      <section className="panel member-profile-summary">
        <div className="member-profile-person">
          <MemberAvatar member={member} />
          <div><h2>{member.full_name}</h2><span className="reference">{member.member_code}</span></div>
          {['Admin', 'Receptionist'].includes(user?.role) ? <label className="member-status-control">Status
            <select aria-label="Member status" value={member.status || 'active'} disabled={statusSaving} onChange={event => updateStatus(event.target.value)}>
              <option value="active">Active</option><option value="inactive">Inactive</option><option value="blocked">Blocked</option>
            </select>
          </label> : <Badge>{member.status}</Badge>}
        </div>
        <dl>
          <div><dt>Phone</dt><dd>{member.phone || '—'}</dd></div>
          <div><dt>Email</dt><dd>{member.email || '—'}</dd></div>
          <div><dt>Joined on</dt><dd>{dateOnly(member.created_at)}</dd></div>
          <div><dt>Credit balance</dt><dd>{amount(member.credit_balance)}</dd></div>
        </dl>
        {statusError && <p className="member-status-error" role="alert">{statusError}</p>}
        <div className="member-profile-actions">
          {['Admin', 'Receptionist'].includes(user?.role) && <button className="button secondary" type="button" onClick={() => setEditing(true)}>Edit</button>}
        </div>
      </section>
      <section className="panel member-current-card">
        <div className="member-current-heading"><div><h2>Current membership</h2><strong>{active?.plan_name_snapshot || 'No active membership'}</strong></div>{active && <Badge>{active.subscription_code || active.subscription_id}</Badge>}</div>
        {active && <p className="member-current-dates">{dateOnly(active.start_date)} – {dateOnly(active.end_date)}</p>}
        <dl>
          <div><dt>Subscription status</dt><dd><Badge>{active?.status || 'None'}</Badge></dd></div>
          <div><dt>Payment status</dt><dd><Badge>{payments[0]?.status || '—'}</Badge></dd></div>
          <div><dt>Remaining balance</dt><dd>{amount(payments[0]?.remaining_amount ?? 0)}</dd></div>
        </dl>
      </section>
    </div>
    <nav className="member-profile-tabs" aria-label="Member records">
      <button type="button" className={tab === 'subscriptions' ? 'active' : ''} onClick={() => { setTab('subscriptions'); setTablePage(1); }}>Subscriptions ({subscriptions.length})</button>
      <button type="button" className={tab === 'payments' ? 'active' : ''} onClick={() => { setTab('payments'); setTablePage(1); }}>Payments ({payments.length})</button>
      <button type="button" className={tab === 'attendance' ? 'active' : ''} onClick={() => { setTab('attendance'); setTablePage(1); }}>Attendance ({attendanceRows.length})</button>
      <button type="button" className={tab === 'bookings' ? 'active' : ''} onClick={() => { setTab('bookings'); setTablePage(1); }}>Bookings ({bookingRows.length})</button>
    </nav>
    {tab === 'subscriptions' ? (
      <section className="panel member-record-panel">
      <div className="member-record-heading"><h2>Subscription history</h2><span>{subscriptions.length} subscriptions (including cancelled/expired)</span></div>
      {!subscriptions.length ? <EmptyState title="No subscriptions yet" icon="subscriptions" /> :
        <div className="table-scroll"><table aria-label="Subscription history">
          <thead><tr><th>Subscription</th><th>Plan</th><th>Start</th><th>End</th><th>Status</th></tr></thead>
          <tbody>{visibleRows.map(row => <tr key={row.subscription_id}>
            <td>{row.subscription_code ? <a className="text-button" href={'#/subscriptions?q=' + encodeURIComponent(row.subscription_code)}>{row.subscription_code}</a> : '—'}</td>
            <td>{row.plan_name_snapshot || '—'}</td>
            <td>{dateOnly(row.start_date)}</td><td>{dateOnly(row.end_date)}</td>
            <td><Badge>{row.status}</Badge></td>
          </tr>)}</tbody>
        </table></div>}
      <TablePagination page={safeTablePage} total={subscriptions.length} onPageChange={setTablePage} />
      </section>
    ) : tab === 'payments' ? (
      <section className="panel member-record-panel">
      <div className="member-record-heading"><h2>Payment records</h2><span>{payments.length} payments</span></div>
      {!payments.length ? <EmptyState title="No payments yet" icon="payments" /> :
        <div className="table-scroll"><table aria-label="Payment history">
          <thead><tr><th>Reference</th><th>Plan</th><th>Date</th><th>Amount</th><th>Method</th><th>Payment</th></tr></thead>
          <tbody>{visibleRows.map(row => <tr key={row.payment_id}>
            <td><button className="text-button" type="button" onClick={() => openPaymentReceipt(row)}>{row.receipt_no || row.payment_id}</button></td>
            <td>{row.item_name_snapshot || row.payment_type}</td><td>{dateOnly(row.paid_at)}</td>
            <td>{amount(row.amount)}</td><td>{row.payment_method || '—'}</td><td><Badge>{row.status}</Badge></td>
          </tr>)}</tbody>
        </table></div>}
      <TablePagination page={safeTablePage} total={payments.length} onPageChange={setTablePage} />
      </section>
    ) : tab === 'attendance' ? (
      <section className="panel member-record-panel">
        <div className="member-record-heading"><h2>Attendance history</h2><span>{attendanceRows.length} attendance records</span></div>
        {attendanceQuery.isPending ? <p className="member-record-message">Loading attendance...</p> : attendanceQuery.isError ? <p className="member-record-message" role="alert">Unable to load attendance: {attendanceQuery.error.message}</p> : !attendanceRows.length ? <EmptyState title="No attendance records yet" icon="attendance" /> :
          <div className="table-scroll"><table aria-label="Member attendance history"><thead><tr><th>Date</th><th>Check in</th><th>Check out</th><th>Status</th></tr></thead><tbody>{visibleRows.map((row, index) => <tr key={row.attendanceId ?? row.attendance_id ?? index}><td>{dateOnly(row.checkInAt ?? row.check_in_at)}</td><td>{timeOnly(row.checkInAt ?? row.check_in_at)}</td><td>{timeOnly(row.checkOutAt ?? row.check_out_at)}</td><td><Badge>{row.status || (row.checkOutAt || row.check_out_at ? 'completed' : 'checked in')}</Badge></td></tr>)}</tbody></table></div>}
        <TablePagination page={safeTablePage} total={attendanceRows.length} onPageChange={setTablePage} disabled={attendanceQuery.isPending || attendanceQuery.isError} />
      </section>
    ) : (
      <section className="panel member-record-panel">
        <div className="member-record-heading"><h2>Class bookings</h2><span>{bookingRows.length} bookings</span></div>
        {bookingsQuery.isPending ? <p className="member-record-message">Loading bookings...</p> : bookingsQuery.isError ? <p className="member-record-message" role="alert">Unable to load bookings: {bookingsQuery.error.message}</p> : !bookingRows.length ? <EmptyState title="No bookings yet" icon="nav-bookings" /> :
          <div className="table-scroll"><table aria-label="Member class bookings"><thead><tr><th>Class</th><th>Date</th><th>Time</th><th>Status</th></tr></thead><tbody>{visibleRows.map((row, index) => { const gymClass = row.gymClass || row.gym_class || row.class || {}; const startsAt = gymClass.startsAt || gymClass.starts_at || row.startsAt || row.starts_at || row.bookingDate || row.booking_date; return <tr key={row.bookingId ?? row.booking_id ?? row.id ?? index}><td>{gymClass.name || row.className || row.class_name || 'Class'}</td><td>{dateOnly(startsAt)}</td><td>{timeOnly(startsAt)}</td><td><Badge>{row.status || 'unknown'}</Badge></td></tr>; })}</tbody></table></div>}
        <TablePagination page={safeTablePage} total={bookingRows.length} onPageChange={setTablePage} disabled={bookingsQuery.isPending || bookingsQuery.isError} />
      </section>
    )}
    <MemberEditModal key={member.member_id} member={editing ? member : null} onClose={() => setEditing(false)} onSaveMember={saveMember} />
    <PaymentReceiptModal
      key={selectedPayment?.receipt_no || selectedPayment?.payment_id || 'none'}
      item={selectedPayment}
      allPayments={payments}
      onClose={() => setSelectedPayment(null)}
    />
  </>;
}

export default function MemberProfilePage({ memberId }) {
  const { user, sessionVersion } = useAuth();
  const allowed = ['Admin', 'Receptionist', 'Accountant'].includes(user?.role);
  const validId = /^[1-9]\d*$/.test(memberId);
  const query = useQuery({
    queryKey: ['member-profile', sessionVersion, memberId],
    queryFn: ({ signal }) => loadMember(memberId, signal),
    enabled: allowed && validId,
    retry: false,
  });
  return <>
    <PageHeader
      title="Member profile"
      description=""
    >
      <a className="button secondary" href="#/members">← Back</a>
    </PageHeader>
    {!allowed ? <p role="alert">This account cannot view member profiles.</p> :
      !validId || query.error?.status === 404 ? <EmptyState panel title="Member not found" icon="members" /> :
      query.isPending ? <p role="status">Loading member profile…</p> :
      query.isError ? <p role="alert">Unable to load this member. <button className="text-button" onClick={() => query.refetch()}>Retry</button></p> :
      <ProfileDetails member={query.data} />}
  </>;
}
