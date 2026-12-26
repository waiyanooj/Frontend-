import EmptyState from '../../../components/common/EmptyState';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { useAuth } from '../../auth/hooks/useAuth';
import { membersApi } from '../../members/api/membersApi';
import classScheduleApi from '../api/classScheduleApi';
import bookingsApi from '../api/bookingsApi';
import { normalizeMember } from '../../members/utils/memberNormalization';

import './booking.css';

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

  const [bookings, setBookings] = useState([]);
  const [classes, setClasses] = useState([]);
  const [members, setMembers] = useState([]);

  const [selectedClass, setSelectedClass] = useState('');
  const [selectedMember, setSelectedMember] = useState(null);
  const [memberQuery, setMemberQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [searchingMembers, setSearchingMembers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [bookingResult, classData] = await Promise.all([
        bookingsApi.getAll({ withAccessToken }),
        classScheduleApi.getAll(),
      ]);

      setBookings(
        Array.isArray(bookingResult.data) ? bookingResult.data : []
      );

      setClasses(Array.isArray(classData) ? classData : []);
    } catch (err) {
      setError(err.message || 'Unable to load bookings.');
    } finally {
      setLoading(false);
    }
  }, [withAccessToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const query = String(memberQuery || '').trim();

    if (query.length < 2) {
      setMembers([]);
      setSearchingMembers(false);
      return undefined;
    }

    const controller = new AbortController();

    async function search() {
      try {
        setSearchingMembers(true);

        const result = await membersApi.searchMembers(query, {
          withAccessToken,
          page: 1,
          limit: 8,
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          const rows = Array.isArray(result?.data) ? result.data : [];
          setMembers(rows.map(normalizeMember));
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setMembers([]);
          setError(err.message || 'Unable to search members.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearchingMembers(false);
        }
      }
    }

    search();

    return () => controller.abort();
  }, [memberQuery, withAccessToken]);

  const availableClasses = useMemo(() => {
    const now = Date.now();

    return classes.filter((item) => {
      return (
        String(item.status || '').toLowerCase() === 'scheduled' &&
        item.startsAt &&
        new Date(item.startsAt).getTime() > now
      );
    });
  }, [classes]);

  const filteredBookings = useMemo(() => {
    if (statusFilter === 'all') return bookings;

    return bookings.filter(
      (booking) =>
        String(booking.status || '').toLowerCase() === statusFilter
    );
  }, [bookings, statusFilter]);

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
      setMembers([]);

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
          <span className="booking-eyebrow">
            IRONPULSE / TRAINING MANAGEMENT
          </span>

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
                {members
                  .filter(
                    (member) =>
                      String(member.status).toLowerCase() === 'active'
                  )
                  .map((member) => (
                    <button
                      type="button"
                      key={member.memberId}
                      className="booking-member-option"
                      onClick={() => {
                        setSelectedMember(member);
                        setMemberQuery(member.fullName || '');
                        setMembers([]);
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
            onChange={(event) => setStatusFilter(event.target.value)}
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
                {filteredBookings.map((booking) => {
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