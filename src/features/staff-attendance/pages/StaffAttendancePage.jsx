
import { useMemo, useState } from 'react';
import PageHeader from '../../../components/common/PageHeader';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { useStaffListQuery } from '../../staff/hooks/staffQueries.js';
import {
  useStaffAttendanceQuery,
  STAFF_ATTENDANCE_QUERY_KEY,
} from '../staffAttendanceQueries.js';
import { useStaffAttendanceMutations } from '../staffAttendanceMutations.js';
import './staffAttendance.css';

function getYangonDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Yangon',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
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

function formatDate(value) {
  if (!value) return '—';

  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Yangon',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${value}T00:00:00+06:30`));
}

function statusClass(status) {
  return `staff-attendance-status staff-attendance-status-${status || 'unknown'}`;
}

export default function StaffAttendancePage() {
  const { withAccessToken } = useAuth();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const today = getYangonDate();

  const staffQuery = useStaffListQuery({
    withAccessToken,
    status: 'Active',
    page: 1,
    limit: 100,
  });

  const attendanceQuery = useStaffAttendanceQuery({
    withAccessToken,
    page,
    limit: 10,
  });

  const {
    checkIn,
    checkOut,
    isCheckingIn,
    isCheckingOut,
    checkInError,
    checkOutError,
  } = useStaffAttendanceMutations({ withAccessToken });

  const activeStaff = staffQuery.data?.staff || [];
  const attendances = attendanceQuery.data?.attendances || [];
  const pagination = attendanceQuery.data?.pagination || {
    page: 1,
    total: 0,
    totalPages: 0,
  };

  const todayRecords = useMemo(
    () => attendances.filter((record) => record.date === today),
    [attendances, today],
  );

  const filteredStaff = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return activeStaff.filter((staff) =>
      !keyword
      || staff.fullName?.toLowerCase().includes(keyword)
      || staff.position?.toLowerCase().includes(keyword),
    );
  }, [activeStaff, search]);

  // Present Today includes both present and late staff.
  const presentCount = todayRecords.length;

  const lateCount = todayRecords.filter(
    (record) => record.status === 'late',
  ).length;

  const workingCount = todayRecords.filter(
    (record) => record.actualIn && !record.actualOut,
  ).length;

  async function handleCheckIn(staffId) {
    try {
      await checkIn(staffId);
    } catch {
      // The mutation error is displayed below.
    }
  }

  async function handleCheckOut(staffId) {
    try {
      await checkOut(staffId);
    } catch {
      // The mutation error is displayed below.
    }
  }

  const actionError = checkInError || checkOutError;

  return (
    <>
      <PageHeader
        title="Staff Attendance"
        description="Track your team's daily check-in and check-out records."
      />

      <section className="staff-attendance-summary">
        <article className="staff-attendance-stat">
          <span>Present today</span>
          <strong>{presentCount}</strong>
        </article>

        <article className="staff-attendance-stat">
          <span>Late today</span>
          <strong>{lateCount}</strong>
        </article>

        <article className="staff-attendance-stat">
          <span>Currently working</span>
          <strong>{workingCount}</strong>
        </article>
      </section>

      {actionError && (
        <div className="alert" role="alert">
          {actionError.message || 'Unable to update staff attendance.'}
        </div>
      )}

      <section className="panel staff-attendance-panel">
        <div className="staff-attendance-section-heading">
          <div>
            <h2>Daily Staff Check-in</h2>
            <p>Working hours: 9:00 AM – 5:00 PM</p>
          </div>

          <span className="staff-attendance-date">
            {formatDate(today)}
          </span>
        </div>

        <div className="table-toolbar">
          <div className="search-box">
            <input
              aria-label="Search active staff"
              placeholder="Search staff name or position..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>

        {staffQuery.isError && (
          <div className="alert" role="alert">
            Unable to load active staff.
            {' '}
            <button
              className="text-button"
              type="button"
              onClick={() => staffQuery.refetch()}
            >
              Retry
            </button>
          </div>
        )}

        {staffQuery.isLoading ? (
          <div className="empty-state">Loading active staff...</div>
        ) : (
          <div className="table-scroll">
            <table className="staff-attendance-table">
              <thead>
                <tr>
                  <th>Staff member</th>
                  <th>Position</th>
                  <th>Check-in</th>
                  <th>Check-out</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredStaff.map((staff) => {
                  const record = todayRecords.find(
                    (item) => item.staffId === staff.staffId,
                  );

                  return (
                    <tr key={staff.staffId}>
                      <td>
                        <strong>{staff.fullName}</strong>
                      </td>

                      <td>{staff.position || '—'}</td>

                      <td>{formatTime(record?.actualIn)}</td>

                      <td>{formatTime(record?.actualOut)}</td>

                      <td>
                        {!record ? (
                          <button
                            className="button primary"
                            type="button"
                            disabled={isCheckingIn || isCheckingOut}
                            onClick={() => handleCheckIn(staff.staffId)}
                          >
                            {isCheckingIn ? 'Processing...' : 'Check in'}
                          </button>
                        ) : !record.actualOut ? (
                          <button
                            className="button secondary"
                            type="button"
                            disabled={isCheckingIn || isCheckingOut}
                            onClick={() => handleCheckOut(staff.staffId)}
                          >
                            {isCheckingOut ? 'Processing...' : 'Check out'}
                          </button>
                        ) : (
                          <span className={statusClass(record.status)}>
                            Completed
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {!filteredStaff.length && (
                  <tr>
                    <td colSpan="5" className="empty-state">
                      No active staff found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel staff-attendance-panel">
        <div className="staff-attendance-section-heading">
          <div>
            <h2>Attendance History</h2>
            <p>Recent staff attendance records.</p>
          </div>

          <button
            className="button secondary"
            type="button"
            onClick={() => attendanceQuery.refetch()}
            disabled={attendanceQuery.isFetching}
          >
            Refresh
          </button>
        </div>

        {attendanceQuery.isError && (
          <div className="alert" role="alert">
            Unable to load attendance history.
            {' '}
            <button
              className="text-button"
              type="button"
              onClick={() => attendanceQuery.refetch()}
            >
              Retry
            </button>
          </div>
        )}

        <div className="table-scroll">
          <table className="staff-attendance-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Staff member</th>
                <th>Check-in</th>
                <th>Check-out</th>
                <th>Status</th>
              </tr>
            </thead>

            <tbody>
              {attendances.map((record) => (
                <tr key={record.staffWorkAttendanceId}>
                  <td>{formatDate(record.date)}</td>

                  <td>
                    <strong>{record.staff?.fullName || '—'}</strong>
                  </td>

                  <td>{formatTime(record.actualIn)}</td>

                  <td>{formatTime(record.actualOut)}</td>

                  <td>
                    <span className={statusClass(record.status)}>
                      {record.status}
                    </span>
                  </td>
                </tr>
              ))}

              {!attendanceQuery.isLoading && !attendances.length && (
                <tr>
                  <td colSpan="5" className="empty-state">
                    No attendance records found.
                  </td>
                </tr>
              )}

              {attendanceQuery.isLoading && (
                <tr>
                  <td colSpan="5" className="empty-state">
                    Loading attendance history...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="table-footer">
          <span>
            {pagination.total || 0} total records
          </span>

          <div>
            <button
              type="button"
              className="button secondary"
              disabled={page <= 1 || attendanceQuery.isFetching}
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>

            <span>
              {page} / {Math.max(pagination.totalPages || 1, 1)}
            </span>

            <button
              type="button"
              className="button secondary"
              disabled={
                !pagination.totalPages
                || page >= pagination.totalPages
                || attendanceQuery.isFetching
              }
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </>
  );
}
