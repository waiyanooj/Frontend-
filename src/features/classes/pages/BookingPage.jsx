import EmptyState from '../../../components/common/EmptyState';
import TablePagination from '../../../components/common/TablePagination';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { useAuth } from '../../auth/hooks/useAuth';
import { membersApi } from '../../members/api/membersApi';
import { useClassSchedulesQuery } from '../hooks/classesQueries.js';
import bookingsApi from '../api/bookingsApi';
import { normalizeMember } from '../../members/utils/memberNormalization';

import './booking.css';

const EMPTY_BOOKINGS = [];
const BOOKING_PAGE_SIZE = 5;

function getBookingId(booking) {
  return booking.bookingId ?? booking.id;
}

function getMemberName(booking) {
  return (
    booking.member?.fullName ||
    booking.member?.full_name ||
    `Member #${booking.memberId ?? '—'}`
  );
}

function getClassName(booking) {
  return (
    booking.gymClass?.name ||
    booking.class?.name ||
    `Class #${booking.classId ?? '—'}`
  );
}

function formatDate(value) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleDateString('en-US', {
    timeZone: 'Asia/Yangon',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatTime(value) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Yangon',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusClass(status) {
  const value = String(status || '').toLowerCase();

  if (value === 'booked') return 'booking-status-booked';
  if (value === 'cancelled' || value === 'canceled') {
    return 'booking-status-cancelled';
  }

  return 'booking-status-default';
}

export default function BookingPage() {
  const { withAccessToken, user } = useAuth();

  const role = user?.role?.name || user?.role;

  const canCreateBooking = ['Admin', 'Receptionist'].includes(role);
  const canCancelBooking = ['Admin', 'Receptionist'].includes(role);

  const [selectedClass, setSelectedClass] = useState('');
  const [selectedMember, setSelectedMember] = useState(null);
  const [memberQuery, setMemberQuery] = useState('');

  const [saving, setSaving] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);

  const [actionError, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [bookingPage, setBookingPage] = useState(1);

  const bookingList = useQuery({
    queryKey: ['class-bookings', 'list'],
    queryFn: ({ signal }) => bookingsApi.getAll({ withAccessToken, signal }),
    enabled: typeof withAccessToken === 'function',
    select: result => Array.isArray(result.data) ? result.data : EMPTY_BOOKINGS,
  });
  const schedule = useClassSchedulesQuery({
    withAccessToken: canCreateBooking ? withAccessToken : undefined,
  });
  const search = memberQuery.trim();
  const memberSearch = useQuery({
    queryKey: ['class-bookings', 'member-search', search],
    enabled: canCreateBooking && !selectedMember && search.length >= 2,
    queryFn: ({ signal }) => membersApi.searchMembers(search, {
      withAccessToken, page: 1, limit: 5, signal,
    }),
    select: result => (Array.isArray(result.data) ? result.data : [])
      .map(normalizeMember)
      .filter(member => String(member.status).toLowerCase() === 'active'),
    gcTime: 0,
  });
  const members = selectedMember ? [] : memberSearch.data ?? [];
  const searchingMembers = memberSearch.isFetching;
  const bookings = bookingList.data ?? EMPTY_BOOKINGS;
  const loading = bookingList.isFetching || schedule.isFetching;
  const error = actionError || bookingList.error?.message || schedule.error?.message || memberSearch.error?.message;

  function loadData() {
    setError('');
    return Promise.all([
      bookingList.refetch(),
      ...(canCreateBooking ? [schedule.refetch()] : []),
    ]);
  }

  const availableClasses = (schedule.data ?? []).filter(item =>
    String(item.status).toLowerCase() === 'scheduled' &&
    Date.parse(item.startsAt) > schedule.dataUpdatedAt
  );

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'all') return bookings;

    return bookings.filter(
      (booking) =>
        String(booking.status || '').toLowerCase() === statusFilter
    );
  }, [bookings, statusFilter]);
  const bookingPages = Math.max(1, Math.ceil(filteredBookings.length / BOOKING_PAGE_SIZE));
  const safeBookingPage = Math.min(bookingPage, bookingPages);
  const visibleBookings = filteredBookings.slice((safeBookingPage - 1) * BOOKING_PAGE_SIZE, safeBookingPage * BOOKING_PAGE_SIZE);

  const bookedCount = bookings.filter(
    (item) => String(item.status).toLowerCase() === 'booked'
  ).length;

  const cancelledCount = bookings.filter(
    (item) => String(item.status).toLowerCase() === 'cancelled'
  ).length;

  async function handleCreateBooking(event) {
    event.preventDefault();

    if (!selectedClass || !selectedMember) {
      setError('Please select a class and a member.');
      return;
    }

    const chosenClass = availableClasses.find(item => String(item.classId) === selectedClass);
    if (!chosenClass) {
      setSelectedClass('');
      setError('This class is no longer available. Please choose another class.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');

    try {
      await bookingsApi.create(
        {
          classId: Number(selectedClass),
          memberId: Number(selectedMember.memberId),
        },
        { withAccessToken }
      );

      setNotice('Booking created successfully.');
      setSelectedClass('');
      setSelectedMember(null);
      setMemberQuery('');

      await loadData();
    } catch (err) {
      setError(err.message || 'Unable to create booking.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelBooking(booking) {
    const id = getBookingId(booking);

    if (!id) {
      setError('Booking ID is missing.');
      return;
    }

    const confirmed = window.confirm(
      `Cancel booking for ${getMemberName(booking)}?`
    );

    if (!confirmed) return;

    setCancellingId(id);
    setError('');
    setNotice('');

    try {
      await bookingsApi.cancel(id, { withAccessToken });

      setNotice('Booking cancelled successfully.');
      await loadData();
    } catch (err) {
      setError(err.message || 'Unable to cancel booking.');
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <main className="booking-page">
      <section className="booking-heading">
        <div>
          <h1>
            Class <span>Bookings</span>
          </h1>

          <p>
            Manage member reservations for upcoming gym classes.
          </p>
        </div>

        <button
          type="button"
          className="booking-refresh-button"
          onClick={loadData}
          disabled={loading}
        >
          ↻ Refresh
        </button>
      </section>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="alert booking-success" role="status">
          {notice}
        </div>
      )}

      <section className="booking-stats">
        <article className="booking-stat-card">
          <span>Total Bookings</span>
          <strong>{bookings.length}</strong>
        </article>

        <article className="booking-stat-card">
          <span>Active Bookings</span>
          <strong>{bookedCount}</strong>
        </article>

        <article className="booking-stat-card">
          <span>Cancelled</span>
          <strong>{cancelledCount}</strong>
        </article>

        <article className="booking-stat-card">
          <span>Upcoming Classes</span>
          <strong>{availableClasses.length}</strong>
        </article>
      </section>

      {canCreateBooking && (
        <section className="panel booking-create-panel">
          <div className="panel-header">
            <div>
              <h2>Create New Booking</h2>
              <p className="muted">
                Select a class and find an active gym member.
              </p>
            </div>
          </div>

          <form
            className="booking-form"
            onSubmit={handleCreateBooking}
          >
            <label>
              Select Class

              <select
                value={selectedClass}
                onChange={(event) => setSelectedClass(event.target.value)}
                required
              >
                <option value="">
                  {loading ? 'Loading classes...' : availableClasses.length ? 'Choose a class' : 'No upcoming classes'}
                </option>

                {availableClasses.map((item) => (
                  <option key={item.classId} value={item.classId}>
                    {item.name} — {formatDate(item.startsAt)}{' '}
                    {formatTime(item.startsAt)}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Search Member

              <input
                type="search"
                placeholder="Search by name, code or phone..."
                value={memberQuery}
                onChange={(event) => {
                  setMemberQuery(event.target.value);
                  setSelectedMember(null);
                }}
              />
            </label>

            {searchingMembers && (
              <p className="muted">Searching members...</p>
            )}

            {members.length > 0 && !selectedMember && (
              <div className="booking-member-results">
                {members.map((member) => (
                    <button
                      type="button"
                      key={member.memberId}
                      className="booking-member-option"
                      onClick={() => {
                        setSelectedMember(member);
                        setMemberQuery(member.fullName || '');
                      }}
                    >
                      <span>
                        <strong>{member.fullName}</strong>
                        <small>
                          {member.memberCode || 'No code'} ·{' '}
                          {member.phone || 'No phone'}
                        </small>
                      </span>

                      <span>Select</span>
                    </button>
                  ))}
              </div>
            )}

            {memberQuery.trim().length >= 2 &&
              !searchingMembers &&
              !memberSearch.isError &&
              members.length === 0 &&
              !selectedMember && (
                <p className="muted">
                  No active members found. Try another search.
                </p>
              )}

            {selectedMember && (
              <div className="booking-selected-member">
                <div>
                  <small>SELECTED MEMBER</small>
                  <strong>{selectedMember.fullName}</strong>
                  <span>
                    {selectedMember.memberCode || 'No code'} ·{' '}
                    {selectedMember.phone || 'No phone'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedMember(null);
                    setMemberQuery('');
                  }}
                >
                  Change
                </button>
              </div>
            )}

            <div className="booking-form-actions">
              <button
                type="submit"
                className="button primary"
                disabled={saving || !selectedClass || !selectedMember}
              >
                {saving ? 'Creating...' : 'Create Booking'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="panel">
        <div className="booking-list-heading">
          <div>
            <h2>Booking Records</h2>
            <p className="muted">
              View and manage class reservations.
            </p>
          </div>

          <select
            value={statusFilter}
            onChange={(event) => { setStatusFilter(event.target.value); setBookingPage(1); }}
            aria-label="Filter bookings by status"
          >
            <option value="all">All Bookings</option>
            <option value="booked">Booked</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {loading ? (
          <p className="muted">Loading bookings...</p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Booking ID</th>
                  <th>Member</th>
                  <th>Class</th>
                  <th>Class Date</th>
                  <th>Class Time</th>
                  <th>Booking Status</th>
                  {canCancelBooking && <th>Action</th>}
                </tr>
              </thead>

              <tbody>
                {visibleBookings.map((booking) => {
                  const id = getBookingId(booking);
                  const status = String(
                    booking.status || 'unknown'
                  ).toLowerCase();

                  const startsAt =
                    booking.gymClass?.startsAt ||
                    booking.class?.startsAt;

                  return (
                    <tr key={id}>
                      <td>#{id ?? '—'}</td>
                      <td>{getMemberName(booking)}</td>
                      <td>{getClassName(booking)}</td>
                      <td>{formatDate(startsAt)}</td>
                      <td>{formatTime(startsAt)}</td>
                      <td>
                        <span
                          className={`booking-status ${getStatusClass(status)}`}
                        >
                          {status}
                        </span>
                      </td>

                      {canCancelBooking && (
                        <td>
                          {status === 'booked' && (
                            <button
                              type="button"
                              className="booking-cancel-button"
                              disabled={cancellingId === id}
                              onClick={() => handleCancelBooking(booking)}
                            >
                              {cancellingId === id
                                ? 'Cancelling...'
                                : 'Cancel'}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <TablePagination page={safeBookingPage} pageSize={BOOKING_PAGE_SIZE} total={filteredBookings.length} onPageChange={setBookingPage} disabled={loading} />

            {!filteredBookings.length && !error && (
              <EmptyState
                icon={bookings.length ? 'search' : 'nav-bookings'}
                title={bookings.length ? 'No matching bookings' : 'No bookings yet'}
                description={bookings.length
                  ? 'Select All Bookings to see every reservation.'
                  : 'Class reservations will appear here once booked.'}
              />
            )}
          </div>
        )}
      </section>
    </main>
  );
}
