  
import { useMemo, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth.js';
import { useStaffListQuery } from '../../staff/hooks/staffQueries.js';
import StaffFormModal from '../../staff/components/StaffFormModal.jsx';
import { useStaffAttendanceQuery } from '../staffAttendanceQueries.js';
import { useStaffAttendanceMutations } from '../staffAttendanceMutations.js';
import { canAccess, canCreate } from '../../../config/permissions.js';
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

function getWorkingHours(actualIn, actualOut) {
  if (!actualIn || !actualOut) return actualIn ? 'In progress' : '—';

  const start = new Date(actualIn).getTime();
  const end = new Date(actualOut).getTime();

  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return '—';
  }

  const minutes = Math.floor((end - start) / 60000);
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  return `${hours}h ${remainingMinutes}m`;
}

function statusClass(status) {
  return `staff-attendance-status staff-attendance-status-${String(
    status || 'unknown'
  ).toLowerCase()}`;
}

export default function StaffAttendancePage() {
  const { user, withAccessToken } = useAuth();

  const role = user?.role?.name || user?.role;

  // Admin and Receptionist can manage staff check-in/check-out.
  const canManageAttendance = canAccess(
    role,
    'staff-attendance',
    'create'
  );

  // Only Admin can delete attendance records.
  const canDeleteAttendance = canAccess(
    role,
    'staff-attendance',
    'delete'
  );

  const canAddStaff = canCreate(role, 'staff');

  const [search, setSearch] = useState('');
  const [historySearch, setHistorySearch] = useState('');
  const [selectedDate, setSelectedDate] = useState(getYangonDate());
  const [page, setPage] = useState(1);
  const [addingStaff, setAddingStaff] = useState(false);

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
    deleteAttendance,
    isCheckingIn,
    isCheckingOut,
    isDeleting,
    checkInError,
    checkOutError,
    deleteError,
  } = useStaffAttendanceMutations({ withAccessToken });

  const activeStaff = staffQuery.data?.staff || [];
  const attendances = attendanceQuery.data?.attendances || [];

  const pagination = attendanceQuery.data?.pagination || {
    page: 1,
    total: 0,
    totalPages: 0,
  };

  const selectedDateRecords = useMemo(
    () => attendances.filter((record) => record.date === selectedDate),
    [attendances, selectedDate]
  );

  const todayRecords = useMemo(
    () => attendances.filter((record) => record.date === today),
    [attendances, today]
  );

  const filteredStaff = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return activeStaff.filter(
      (staff) =>
        !keyword ||
        staff.fullName?.toLowerCase().includes(keyword) ||
        staff.position?.toLowerCase().includes(keyword)
    );
  }, [activeStaff, search]);

  const filteredHistory = useMemo(() => {
    const keyword = historySearch.trim().toLowerCase();

    return attendances.filter((record) => {
      const matchesName = !keyword ||
        record.staff?.fullName?.toLowerCase().includes(keyword);

      const matchesDate =
        !selectedDate || record.date === selectedDate;

      return matchesName && matchesDate;
    });
  }, [attendances, historySearch, selectedDate]);

  const presentCount = todayRecords.length;

  const lateCount = todayRecords.filter(
    (record) => record.status === 'late'
  ).length;

  const workingCount = todayRecords.filter(
    (record) => record.actualIn && !record.actualOut
  ).length;

  async function handleCheckIn(staffId) {
    try {
      await checkIn(staffId);
    } catch {
      // Mutation error is displayed below.
    }
  }

  async function handleCheckOut(staffId) {
    try {
      await checkOut(staffId);
    } catch {
      // Mutation error is displayed below.
    }
  }

  async function handleDeleteAttendance(record) {
    const confirmed = window.confirm(
      `Delete attendance record for ${
        record.staff?.fullName || 'this staff member'
      } on ${formatDate(record.date)}?`
    );

    if (!confirmed) return;

    try {
      await deleteAttendance(record.staffWorkAttendanceId);
    } catch {
      // Mutation error is displayed below.
    }
  }

  async function handleStaffModalClose(created) {
    setAddingStaff(false);

    if (created) {
      await staffQuery.refetch();
    }
  }

  const actionError = checkInError || checkOutError || deleteError;

  return (
    <main className="staff-attendance-page">
      <section className="staff-attendance-heading">
        <div>
          <div className="staff-attendance-eyebrow">
            <span />
            IRONPULSE / TEAM MANAGEMENT
          </div>

          <h1>
            Staff <span>Attendance</span>
          </h1>

          <p>
            Monitor your team's daily attendance and working hours.
          </p>
        </div>

        {canAddStaff && (
          <button
            type="button"
            className="staff-add-button"
            onClick={() => setAddingStaff(true)}
          >
            ＋ Add Staff
          </button>
        )}
      </section>

      {addingStaff && (
        <StaffFormModal onClose={handleStaffModalClose} />
      )}

      {actionError && (
        <div className="staff-page-alert" role="alert">
          {actionError.message || 'Unable to update staff attendance.'}
        </div>
      )}

      <section className="staff-attendance-summary">
        <article className="staff-attendance-stat">
          <div className="staff-stat-top">
            <span>Present Today</span>
            <span className="staff-stat-icon">◉</span>
          </div>
          <strong>{presentCount}</strong>
          <small>Staff checked in today</small>
        </article>

        <article className="staff-attendance-stat">
          <div className="staff-stat-top">
            <span>Late Today</span>
            <span className="staff-stat-icon warning">◷</span>
          </div>
          <strong>{lateCount}</strong>
          <small>Late attendance records</small>
        </article>

        <article className="staff-attendance-stat">
          <div className="staff-stat-top">
            <span>Currently Working</span>
            <span className="staff-stat-icon">↗</span>
          </div>
          <strong>{workingCount}</strong>
          <small>Checked in, not checked out</small>
        </article>

        <article className="staff-attendance-stat">
          <div className="staff-stat-top">
            <span>Active Staff</span>
            <span className="staff-stat-icon">♙</span>
          </div>
          <strong>{activeStaff.length}</strong>
          <small>Active staff members</small>
        </article>
      </section>

      <section className="staff-attendance-panel">
        <div className="staff-panel-heading">
          <div>
            <span className="staff-section-label">TEAM OVERVIEW</span>
            <h2>Daily Staff Attendance</h2>
            <p>Working hours: 9:00 AM – 5:00 PM</p>
          </div>

          <span className="staff-today-label">
            {formatDate(today)}
          </span>
        </div>

        <div className="staff-table-toolbar">
          <div className="staff-search-box">
            <span>⌕</span>
            <input
              aria-label="Search active staff"
              placeholder="Search staff name or position..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <button
            type="button"
            className="staff-refresh-button"
            onClick={() => {
              staffQuery.refetch();
              attendanceQuery.refetch();
            }}
            disabled={staffQuery.isFetching || attendanceQuery.isFetching}
          >
            ↻ Refresh
          </button>
        </div>

        {staffQuery.isError && (
          <div className="staff-page-alert">
            Unable to load active staff.
            <button type="button" onClick={() => staffQuery.refetch()}>
              Retry
            </button>
          </div>
        )}

        {staffQuery.isLoading ? (
          <div className="staff-empty-state">Loading active staff...</div>
        ) : (
          <div className="staff-table-scroll">
            <table className="staff-attendance-table">
              <thead>
                <tr>
                  <th>Staff Member</th>
                  <th>Position</th>
                  <th>Check-in</th>
                  <th>Check-out</th>
                  <th>Status</th>
                  {canManageAttendance && <th>Action</th>}
                </tr>
              </thead>

              <tbody>
                {filteredStaff.map((staff) => {
                  const record = todayRecords.find(
                    (item) => Number(item.staffId) === Number(staff.staffId)
                  );

                  return (
                    <tr key={staff.staffId}>
                      <td>
                        <strong>{staff.fullName}</strong>
                        <small className="staff-id-label">
                          Staff #{staff.staffId}
                        </small>
                      </td>

                      <td>{staff.position || '—'}</td>
                      <td>{formatTime(record?.actualIn)}</td>
                      <td>{formatTime(record?.actualOut)}</td>

                      <td>
                        {record ? (
                          <span className={statusClass(record.status)}>
                            {record.actualOut
                              ? 'Completed'
                              : record.status || 'Working'}
                          </span>
                        ) : (
                          <span className="staff-attendance-status staff-attendance-status-unknown">
                            Not checked in
                          </span>
                        )}
                      </td>

                      {canManageAttendance && (
                        <td>
                          {!record ? (
                            <button
                              className="staff-action-button"
                              type="button"
                              disabled={isCheckingIn || isCheckingOut || isDeleting}
                              onClick={() => handleCheckIn(staff.staffId)}
                            >
                              {isCheckingIn ? 'Processing...' : 'Check in'}
                            </button>
                          ) : !record.actualOut ? (
                            <button
                              className="staff-action-button secondary"
                              type="button"
                              disabled={isCheckingIn || isCheckingOut || isDeleting}
                              onClick={() => handleCheckOut(staff.staffId)}
                            >
                              {isCheckingOut ? 'Processing...' : 'Check out'}
                            </button>
                          ) : (
                            <span className="staff-completed-label">
                              Finished
                            </span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}

                {!filteredStaff.length && (
                  <tr>
                    <td colSpan={canManageAttendance ? 6 : 5}>
                      <div className="staff-empty-state">
                        No active staff found.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="staff-attendance-panel">
        <div className="staff-panel-heading">
          <div>
            <span className="staff-section-label">RECORD ARCHIVE</span>
            <h2>Attendance History</h2>
            <p>Review previous staff attendance records.</p>
          </div>
        </div>

        <div className="staff-table-toolbar">
          <div className="staff-search-box">
            <span>⌕</span>
            <input
              aria-label="Search attendance history"
              placeholder="Search staff name..."
              value={historySearch}
              onChange={(event) => setHistorySearch(event.target.value)}
            />
          </div>

          <input
            className="staff-date-filter"
            type="date"
            value={selectedDate}
            onChange={(event) => setSelectedDate(event.target.value)}
            aria-label="Filter attendance date"
          />

          <button
            type="button"
            className="staff-refresh-button"
            onClick={() => attendanceQuery.refetch()}
            disabled={attendanceQuery.isFetching}
          >
            ↻ Refresh
          </button>
        </div>

        {attendanceQuery.isError && (
          <div className="staff-page-alert">
            Unable to load attendance history.
            <button type="button" onClick={() => attendanceQuery.refetch()}>
              Retry
            </button>
          </div>
        )}

        <div className="staff-table-scroll">
          <table className="staff-attendance-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Staff Member</th>
                <th>Check-in</th>
                <th>Check-out</th>
                <th>Working Hours</th>
                <th>Status</th>
                {canDeleteAttendance && <th>Action</th>}
              </tr>
            </thead>

            <tbody>
              {filteredHistory.map((record) => (
                <tr key={record.staffWorkAttendanceId}>
                  <td>{formatDate(record.date)}</td>

                  <td>
                    <strong>{record.staff?.fullName || '—'}</strong>
                  </td>

                  <td>{formatTime(record.actualIn)}</td>
                  <td>{formatTime(record.actualOut)}</td>

                  <td>
                    {getWorkingHours(record.actualIn, record.actualOut)}
                  </td>

                  <td>
                    <span className={statusClass(record.status)}>
                      {record.status || 'Unknown'}
                    </span>
                  </td>

                  {canDeleteAttendance && (
                    <td>
                      <button
                        type="button"
                        className="staff-delete-button"
                        disabled={isDeleting}
                        onClick={() => handleDeleteAttendance(record)}
                      >
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}

              {!attendanceQuery.isLoading && !filteredHistory.length && (
                <tr>
                  <td colSpan={canDeleteAttendance ? 7 : 6}>
                    <div className="staff-empty-state">
                      No attendance records found for this filter.
                    </div>
                  </td>
                </tr>
              )}

              {attendanceQuery.isLoading && (
                <tr>
                  <td colSpan={canDeleteAttendance ? 7 : 6}>
                    <div className="staff-empty-state">
                      Loading attendance history...
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="staff-pagination">
          <span>{pagination.total || 0} total records</span>

          <div>
            <button
              type="button"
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
              disabled={
                !pagination.totalPages ||
                page >= pagination.totalPages ||
                attendanceQuery.isFetching
              }
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      <footer className="staff-attendance-footer">
        <span><i /> IRONPULSE / STAFF MANAGEMENT</span>
        <span>Attendance Records</span>
      </footer>
    </main>
  );
}
