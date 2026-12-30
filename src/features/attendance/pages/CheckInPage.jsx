import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { canCreate } from '../../../config/permissions';
import { useAuth } from '../../auth/hooks/useAuth';
import PageHeader from '../../../components/common/PageHeader';
import TablePagination from '../../../components/common/TablePagination';
import Icon from '../../../components/ui/Icon';
import MemberLookup from '../components/MemberLookup';
import { attendanceApi } from '../api/attendanceApi';
import './checkIn.css';

const HISTORY_PAGE_SIZE = 5;

function formatDateTime(value) {
  if (!value) return '—';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Yangon',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function formatTime(value) {
  if (!value) return '—';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Yangon',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function getYangonDate(value) {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Yangon',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function getInitials(name = '') {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'MB'
  );
}

export default function CheckInPage() {
  const { withAccessToken, user, sessionVersion } = useAuth();
  const canManage = canCreate(user.role, 'attendance');

  const [selectedMember, setSelectedMember] = useState(null);
  const [message, setMessage] = useState('');
  const [actionError, setError] = useState('');
  const [processing, setProcessing] = useState(false);

  // History filters
  const [historySearch, setHistorySearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [historyStatus, setHistoryStatus] = useState('all');

  // History pagination
  const [requestedPage, setHistoryPage] = useState(1);

  const { data: attendances = [], isFetching: loading, error: loadError, refetch: loadAttendances } = useQuery({
    queryKey: ['gym-attendance', sessionVersion, user.id],
    queryFn: async ({ signal }) => {
      const response = await attendanceApi.listAttendances({ withAccessToken, page: 1, limit: 100, signal });
      return Array.isArray(response.data) ? response.data : [];
    },
    enabled: typeof withAccessToken === 'function',
  });
  const error = actionError || loadError?.message;

  // Currently inside
  const currentlyInside = useMemo(
    () => attendances.filter((attendance) => !attendance.checkOutAt),
    [attendances]
  );

  // Completed visits
  const completedVisits = useMemo(
    () => attendances.filter((attendance) => Boolean(attendance.checkOutAt)),
    [attendances]
  );

  // Check whether selected member is already inside
  const open = selectedMember
    ? attendances.find(
        (attendance) =>
          Number(attendance.memberId) ===
            Number(selectedMember.memberId) &&
          !attendance.checkOutAt
      )
    : null;

  // Filter history
  const filteredHistory = useMemo(() => {
    const keyword = historySearch.trim().toLowerCase();

    return attendances.filter((attendance) => {
      const member = attendance.member || {};

      const matchesSearch =
        !keyword ||
        [member.fullName, member.memberCode, member.phone].some(
          (value) =>
            String(value || '').toLowerCase().includes(keyword)
        );

      const attendanceDate = getYangonDate(attendance.checkInAt);

      const matchesFrom =
        !dateFrom || attendanceDate >= dateFrom;

      const matchesTo =
        !dateTo || attendanceDate <= dateTo;

      const matchesStatus =
        historyStatus === 'all' ||
        (historyStatus === 'inside' && !attendance.checkOutAt) ||
        (historyStatus === 'completed' &&
          Boolean(attendance.checkOutAt));

      return (
        matchesSearch &&
        matchesFrom &&
        matchesTo &&
        matchesStatus
      );
    });
  }, [
    attendances,
    historySearch,
    dateFrom,
    dateTo,
    historyStatus,
  ]);

  // Pagination calculations
  const totalPages = Math.max(
    1,
    Math.ceil(filteredHistory.length / HISTORY_PAGE_SIZE)
  );

  const historyPage = Math.min(requestedPage, totalPages);
  const paginatedHistory = useMemo(() => {
    const startIndex = (historyPage - 1) * HISTORY_PAGE_SIZE;

    return filteredHistory.slice(
      startIndex,
      startIndex + HISTORY_PAGE_SIZE
    );
  }, [filteredHistory, historyPage]);

  function onFilterChange(setValue) {
    return (event) => {
      setValue(event.target.value);
      setHistoryPage(1);
    };
  }

  // Check in
  async function checkIn() {
    if (!canManage || !selectedMember || open || processing) return;

    try {
      setProcessing(true);
      setError('');
      setMessage('');

      await attendanceApi.checkIn(selectedMember.memberId, {
        withAccessToken,
      });

      setMessage(
        `${selectedMember.fullName} checked in successfully.`
      );

      await loadAttendances();
    } catch (err) {
      await loadAttendances();
      setError(err.message || 'Check-in failed.');
    } finally {
      setProcessing(false);
    }
  }

  // Check out
  async function checkOut(memberId) {
    if (!canManage || !memberId || processing) return;

    try {
      setProcessing(true);
      setError('');
      setMessage('');

      await attendanceApi.checkOut(memberId, {
        withAccessToken,
      });

      setMessage('Member checked out successfully.');

      await loadAttendances();
    } catch (err) {
      await loadAttendances();
      setError(err.message || 'Check-out failed.');
    } finally {
      setProcessing(false);
    }
  }

  // Reset filters
  function resetHistoryFilters() {
    setHistorySearch('');
    setDateFrom('');
    setDateTo('');
    setHistoryStatus('all');
    setHistoryPage(1);
  }

  return (
    <div className="attendance-page">
      <PageHeader
        title="Check-in & Attendance"
        description="Manage member access, check-ins and gym activity."
      />

      {/* GYM OVERVIEW */}
      <section className="attendance-overview">
        <div className="overview-heading">
          <div>
            <span className="attendance-label">
              ACCESS CONTROL
            </span>
            <h2>Gym activity overview</h2>
          </div>

          <div className="overview-live">
            <span className="live-dot" />
            SYSTEM ACTIVE
          </div>
        </div>

        <div className="attendance-stats">
          <article className="attendance-stat-card">
            <div className="stat-icon">
              <Icon name="members" size={21} />
            </div>

            <div className="stat-content">
              <span>Total visits</span>
              <strong>{attendances.length}</strong>
              <small>Loaded records</small>
            </div>
          </article>

          <article className="attendance-stat-card stat-highlight">
            <div className="stat-icon">
              <Icon name="activity" size={21} />
            </div>

            <div className="stat-content">
              <span>Currently inside</span>
              <strong>{currentlyInside.length}</strong>
              <small>Active gym visits</small>
            </div>
          </article>

          <article className="attendance-stat-card">
            <div className="stat-icon">
              <Icon name="circle-check" size={21} />
            </div>

            <div className="stat-content">
              <span>Completed visits</span>
              <strong>{completedVisits.length}</strong>
              <small>Checked-out records</small>
            </div>
          </article>
        </div>
      </section>

      {/* CHECK-IN WORKSPACE */}
      <section className="attendance-main-grid">
        <article className="attendance-card checkin-card">
          <div className="checkin-visual">
            <div className="checkin-visual-content">
              <span className="attendance-label">
                MEMBER ACCESS
              </span>

              <h2>Check-in Station</h2>

              <p>
                Find a member and manage their gym access.
              </p>
            </div>

            <div className="checkin-watermark">
              <Icon name="trainers" size={94} />
            </div>
          </div>

          <div className="member-search-area">
            <MemberLookup
              withAccessToken={withAccessToken}
              onMemberSelect={(member) => {
                setSelectedMember(member);
                setMessage('');
                setError('');
              }}
            />
          </div>

          {/* SELECTED MEMBER */}
          {selectedMember ? (
            <div className="selected-member-card">
              <div className="member-profile">
                <div className="attendance-avatar">
                  {getInitials(selectedMember.fullName)}
                </div>

                <div className="member-profile-info">
                  <span className="attendance-label">
                    SELECTED MEMBER
                  </span>

                  <h3>{selectedMember.fullName}</h3>

                  <p>
                    {selectedMember.memberCode || 'No member code'}
                  </p>
                </div>

                <span
                  className={`attendance-status ${
                    String(selectedMember.status).toLowerCase() === 'active'
                      ? 'status-active'
                      : 'status-inactive'
                  }`}
                >
                  {selectedMember.status || 'Unknown'}
                </span>
              </div>

              <div className="member-details">
                <div>
                  <span>Phone number</span>
                  <strong>
                    {selectedMember.phone || '—'}
                  </strong>
                </div>

                <div>
                  <span>Member ID</span>
                  <strong>{selectedMember.memberId}</strong>
                </div>
              </div>

              {open ? (
                <div className="checkin-action">
                  <div className="action-message already-inside">
                    <span className="live-dot" />
                    This member is currently inside the gym.
                  </div>

                  <button
                    type="button"
                    className="attendance-action-button checkout-action"
                    onClick={() =>
                      checkOut(selectedMember.memberId)
                    }
                    disabled={!canManage || processing}
                  >
                    {processing ? 'Processing...' : 'Check out member'}
                  </button>
                </div>
              ) : (
                <div className="checkin-action">
                  <div className="action-message">
                    Subscription eligibility will be verified by
                    the backend.
                  </div>

                  <button
                    type="button"
                    className="attendance-action-button"
                    onClick={checkIn}
                    disabled={
                      !canManage || processing ||
                      String(selectedMember.status).toLowerCase() !== 'active'
                    }
                  >
                    {processing
                      ? 'Processing...'
                      : 'Confirm check-in'}

                    {!processing && <span>→</span>}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="checkin-empty">
              <div className="empty-icon">
                <Icon name="user-round-search" size={29} />
              </div>

              <h3>Search for a member</h3>

              <p>
                Enter a member's name, ID or phone number to
                continue.
              </p>
            </div>
          )}

          {message && (
            <div className="attendance-feedback success" role="status">
              {message}
            </div>
          )}

          {error && (
            <div className="attendance-feedback error" role="alert">
              {error}
            </div>
          )}
        </article>

        {/* LIVE FLOOR MONITOR */}
        <article className="attendance-card active-card">
          <div className="section-heading">
            <div>
              <span className="attendance-label">
                LIVE FLOOR MONITOR
              </span>

              <h2>Currently Inside</h2>

              <p>
                Members currently checked into the gym.
              </p>
            </div>

            <span className="inside-counter">
              {currentlyInside.length} Members
            </span>
          </div>

          {loading ? (
            <div className="attendance-empty">
              Loading attendance...
            </div>
          ) : currentlyInside.length === 0 ? (
            <div className="attendance-empty">
              <Icon name="members" size={26} />
              <strong>No active visits</strong>
              <span>
                There are no members currently inside.
              </span>
            </div>
          ) : (
            <div className="active-member-list">
              {currentlyInside.map((attendance) => {
                const member = attendance.member || {};
                const name = member.fullName || 'Unknown member';

                return (
                  <div
                    className="active-member-row"
                    key={attendance.attendanceId}
                  >
                    <div className="attendance-avatar small-avatar">
                      {getInitials(name)}
                    </div>

                    <div className="active-member-info">
                      <strong>{name}</strong>

                      <span>
                        {member.memberCode || 'No code'}
                        {' · '}
                        Checked in: {formatTime(attendance.checkInAt)}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="small-checkout-button"
                      onClick={() =>
                        checkOut(attendance.memberId)
                      }
                      disabled={!canManage || processing}
                    >
                      Check out
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </section>

      {/* VISIT HISTORY */}
      <section className="attendance-card history-card">
        <div className="section-heading history-heading">
          <div>
            <span className="attendance-label">
              RECORD MANAGEMENT
            </span>

            <h2>Visit History</h2>

            <p>
              Review and filter member attendance records.
            </p>
          </div>

          <button
            type="button"
            className="refresh-button"
            onClick={() => loadAttendances()}
            disabled={loading}
          >
            <Icon name="refresh-cw" size={15} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {/* HISTORY FILTERS */}
        <div className="history-filters table-filter-bar">
          <div className="history-search-field">
            <Icon name="search" size={17} />

            <input
              type="search"
              value={historySearch}
              onChange={onFilterChange(setHistorySearch)}
              placeholder="Search member name, ID or phone..."
              aria-label="Search attendance history"
            />
          </div>

          <label className="history-filter-field">
            <span>From date</span>

            <input
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={onFilterChange(setDateFrom)}
            />
          </label>

          <label className="history-filter-field">
            <span>To date</span>

            <input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={onFilterChange(setDateTo)}
            />
          </label>

          <label className="history-filter-field">
            <span>Status</span>

            <select
              value={historyStatus}
              onChange={onFilterChange(setHistoryStatus)}
            >
              <option value="all">All visits</option>
              <option value="inside">In gym</option>
              <option value="completed">Completed</option>
            </select>
          </label>

          <button
            type="button"
            className="history-reset-button"
            onClick={resetHistoryFilters}
          >
            Reset
          </button>
        </div>

        <div className="history-results">
          Showing <strong>{filteredHistory.length}</strong> of{' '}
          <strong>{attendances.length}</strong> loaded records
        </div>

        {/* HISTORY TABLE */}
        {loading ? (
          <div className="attendance-empty">
            Loading visit history...
          </div>
        ) : (
          <>
            <div className="attendance-table-wrap">
              <table className="attendance-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Member ID</th>
                    <th>Check-in time</th>
                    <th>Check-out time</th>
                    <th>Status</th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedHistory.map((attendance) => {
                    const member = attendance.member || {};
                    const isInside = !attendance.checkOutAt;

                    return (
                      <tr key={attendance.attendanceId}>
                        <td>
                          <div className="history-member-cell">
                            <div className="attendance-avatar small-avatar">
                              {getInitials(member.fullName)}
                            </div>

                            <strong>
                              {member.fullName || 'Unknown member'}
                            </strong>
                          </div>
                        </td>

                        <td>{member.memberCode || '—'}</td>

                        <td>
                          {formatDateTime(attendance.checkInAt)}
                        </td>

                        <td>
                          {attendance.checkOutAt
                            ? formatDateTime(attendance.checkOutAt)
                            : '—'}
                        </td>

                        <td>
                          <span
                            className={`attendance-status ${
                              isInside
                                ? 'status-inside'
                                : 'status-completed'
                            }`}
                          >
                            {isInside ? 'In gym' : 'Completed'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}

                  {filteredHistory.length === 0 && (
                    <tr>
                      <td colSpan="5">
                        <div className="attendance-empty">
                          No attendance records match your filters.
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination page={historyPage} pageSize={HISTORY_PAGE_SIZE} total={filteredHistory.length} onPageChange={setHistoryPage} />
            {/* PAGINATION */}
            {filteredHistory.length > 0 && (
              <div className="history-pagination">
                <span className="pagination-info">
                  Showing{' '}
                  <strong>
                    {(historyPage - 1) * HISTORY_PAGE_SIZE + 1}
                  </strong>
                  {' – '}
                  <strong>
                    {Math.min(
                      historyPage * HISTORY_PAGE_SIZE,
                      filteredHistory.length
                    )}
                  </strong>
                  {' of '}
                  <strong>{filteredHistory.length}</strong> records
                </span>

                <div className="pagination-controls">
                  <button
                    type="button"
                    onClick={() =>
                      setHistoryPage(historyPage - 1)
                    }
                    disabled={historyPage === 1}
                  >
                    Previous
                  </button>

                  {Array.from(
                    { length: totalPages },
                    (_, index) => index + 1
                  ).map((page) => (
                    <button
                      type="button"
                      key={page}
                      className={
                        historyPage === page ? 'current-page' : ''
                      }
                      aria-current={
                        historyPage === page ? 'page' : undefined
                      }
                      onClick={() => setHistoryPage(page)}
                    >
                      {page}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() =>
                      setHistoryPage(historyPage + 1)
                    }
                    disabled={historyPage === totalPages}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
