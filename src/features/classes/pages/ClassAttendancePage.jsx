import EmptyState from '../../../components/common/EmptyState';
import { useMemo, useState } from 'react';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import PageHeader from '../../../components/common/PageHeader';
import { useAuth } from '../../auth/hooks/useAuth';
import { normalizeMember } from '../../members/utils/memberNormalization';
import classAttendanceApi from '../api/classAttendanceApi';
import bookingsApi from '../api/bookingsApi';
import { useClassSchedulesQuery } from '../hooks/classesQueries.js';

import './classAttendance.css';

const GYM_TIME_ZONE = 'Asia/Yangon';
const PAGE_SIZE = 5;
const ATTENDANCE_STATUSES = ['attended', 'missed', 'cancelled'];

function getYangonDate(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);

  if (Number.isNaN(date.getTime())) return '';

  return new Intl.DateTimeFormat('en-CA', {
    timeZone: GYM_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function formatDateOnly(value) {
  if (!value) return '—';

  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(value))
    ? new Date(`${value}T00:00:00+06:30`)
    : new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-US', {
    timeZone: GYM_TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function formatTime(value) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-US', {
    timeZone: GYM_TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function formatDateTime(value) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-US', {
    timeZone: GYM_TIME_ZONE,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function formatClassSchedule(gymClass) {
  if (!gymClass) return '';

  const start = gymClass.startsAt ? formatTime(gymClass.startsAt) : '';
  const end = gymClass.endsAt ? formatTime(gymClass.endsAt) : '';
  const date = gymClass.startsAt ? formatDateOnly(gymClass.startsAt) : '';
  const time = start && end ? `${start} – ${end}` : start;

  return [date, time, gymClass.location].filter(Boolean).join(' · ');
}

function formatClassOption(item) {
  const date = item?.startsAt ? formatDateOnly(item.startsAt) : '';
  const time = item?.startsAt ? formatTime(item.startsAt) : '';

  return [date, time].filter(Boolean).join(' · ');
}

function normalizeBooking(booking) {
  if (!booking || typeof booking !== 'object') return booking;

  return {
    ...booking,
    bookingId: booking.bookingId ?? booking.booking_id ?? booking.id,
    classId: booking.classId ?? booking.class_id,
    memberId: booking.memberId ?? booking.member_id,
    status: booking.status ?? '',
    member: normalizeMember(booking.member),
  };
}

function getAttendeeIdentity(record) {
  const member = record.member;
  const memberId = record.memberId ?? member?.memberId;

  if (memberId != null || member?.fullName) {
    return {
      type: 'Member',
      name: member?.fullName || `Member #${memberId ?? '—'}`,
      detail: [
        member?.memberCode ? `Code ${member.memberCode}` : '',
        member?.status || '',
      ]
        .filter(Boolean)
        .join(' · '),
    };
  }

  return {
    type: 'Guest',
    name: record.guestName || 'Guest',
    detail: record.guestPhone || '',
  };
}

export default function ClassAttendancePage() {
  const { withAccessToken, user } = useAuth();
  const queryClient = useQueryClient();

  const role = user?.role?.name || user?.role;
  const canManage = ['Admin', 'Receptionist'].includes(role);

  const [page, setPage] = useState(1);
  const [classFilter, setClassFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');

  const [memberForm, setMemberForm] = useState(() => ({
    classId: '',
    memberId: '',
    attendanceDate: getYangonDate(),
  }));

  const [guestForm, setGuestForm] = useState(() => ({
    classId: '',
    guestName: '',
    guestPhone: '',
    attendanceDate: getYangonDate(),
  }));

  const classesQuery = useClassSchedulesQuery({
    withAccessToken: canManage ? withAccessToken : undefined,
  });
  const classes = useMemo(
    () => (Array.isArray(classesQuery.data) ? classesQuery.data : []),
    [classesQuery.data]
  );

  const attendanceQuery = useQuery({
    queryKey: [
      'class-attendance',
      'list',
      {
        page,
        limit: PAGE_SIZE,
        classId: classFilter,
        attendanceDate: dateFilter,
        status: statusFilter,
      },
    ],
    queryFn: ({ signal }) =>
      classAttendanceApi.listAttendances({
        withAccessToken,
        page,
        limit: PAGE_SIZE,
        classId: classFilter === 'all' ? undefined : classFilter,
        attendanceDate: dateFilter || undefined,
        status: statusFilter === 'all' ? undefined : statusFilter,
        signal,
      }),
    enabled: typeof withAccessToken === 'function',
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  });

  const bookingsQuery = useQuery({
    queryKey: ['class-attendance', 'bookings'],
    queryFn: ({ signal }) =>
      bookingsApi.getAll({ withAccessToken, signal }),
    enabled: canManage && typeof withAccessToken === 'function',
    staleTime: 15_000,
  });

  const records = useMemo(
    () =>
      Array.isArray(attendanceQuery.data?.data)
        ? attendanceQuery.data.data
        : [],
    [attendanceQuery.data]
  );

  const pagination = attendanceQuery.data?.pagination || {
    page,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  };

  const bookings = useMemo(() => {
    const rows = Array.isArray(bookingsQuery.data?.data)
      ? bookingsQuery.data.data
      : [];

    return rows.map(normalizeBooking).filter(Boolean);
  }, [bookingsQuery.data]);

  const recordableClasses = useMemo(() => {
    return classes
      .filter((item) =>
        ['scheduled', 'active'].includes(
          String(item.status || '').toLowerCase()
        )
      )
      .sort(
        (first, second) =>
          (new Date(first.startsAt).getTime() || 0) -
          (new Date(second.startsAt).getTime() || 0)
      );
  }, [classes]);

  const filterClassOptions = useMemo(() => {
    const options = new Map();

    classes.forEach((item) => {
      const id = item.classId ?? item.class_id;

      if (id != null) {
        options.set(String(id), {
          classId: id,
          name: item.name || `Class #${id}`,
        });
      }
    });

    records.forEach((record) => {
      const gymClass = record.gymClass;
      const id = gymClass?.classId ?? record.classId;

      if (id != null && !options.has(String(id))) {
        options.set(String(id), {
          classId: id,
          name: gymClass?.name || `Class #${id}`,
        });
      }
    });

    return [...options.values()].sort((first, second) =>
      String(first.name).localeCompare(String(second.name))
    );
  }, [classes, records]);

  const bookedMembers = useMemo(() => {
    if (!memberForm.classId) return [];

    const selectedClassId = Number(memberForm.classId);
    const members = new Map();

    bookings.forEach((booking) => {
      if (String(booking.status || '').toLowerCase() !== 'booked') return;
      if (Number(booking.classId) !== selectedClassId) return;

      const member = booking.member;
      const memberId = booking.memberId ?? member?.memberId;

      if (memberId == null || members.has(String(memberId))) return;

      members.set(String(memberId), {
        memberId,
        fullName: member?.fullName || `Member #${memberId}`,
        memberCode: member?.memberCode || '',
        status: member?.status || '',
      });
    });

    return [...members.values()].sort((first, second) =>
      first.fullName.localeCompare(second.fullName)
    );
  }, [bookings, memberForm.classId]);

  const invalidateAttendance = () =>
    queryClient.invalidateQueries({
      queryKey: ['class-attendance', 'list'],
    });

  const recordMemberMutation = useMutation({
    mutationFn: (payload) =>
      classAttendanceApi.recordMemberAttendance(payload, {
        withAccessToken,
      }),
    onSuccess: () => invalidateAttendance(),
  });

  const recordGuestMutation = useMutation({
    mutationFn: (payload) =>
      classAttendanceApi.recordGuestAttendance(payload, {
        withAccessToken,
      }),
    onSuccess: () => invalidateAttendance(),
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }) =>
      classAttendanceApi.updateStatus(id, status, {
        withAccessToken,
      }),
    onSuccess: () => invalidateAttendance(),
  });

  function handleMemberClassChange(event) {
    const classId = event.target.value;
    const selectedClass = recordableClasses.find(
      (item) => String(item.classId) === String(classId)
    );

    setMemberForm((previous) => ({
      ...previous,
      classId,
      memberId: '',
      attendanceDate: selectedClass?.startsAt
        ? getYangonDate(selectedClass.startsAt)
        : previous.attendanceDate,
    }));
  }

  function handleGuestClassChange(event) {
    const classId = event.target.value;
    const selectedClass = recordableClasses.find(
      (item) => String(item.classId) === String(classId)
    );

    setGuestForm((previous) => ({
      ...previous,
      classId,
      attendanceDate: selectedClass?.startsAt
        ? getYangonDate(selectedClass.startsAt)
        : previous.attendanceDate,
    }));
  }

  async function handleRecordMember(event) {
    event.preventDefault();
    if (!canManage) return;

    setActionError('');
    setNotice('');

    if (!memberForm.classId || !memberForm.memberId) {
      setActionError('Select a class and a booked member.');
      return;
    }

    try {
      const response = await recordMemberMutation.mutateAsync({
        classId: Number(memberForm.classId),
        memberId: Number(memberForm.memberId),
        attendanceDate: memberForm.attendanceDate,
      });

      setNotice(
        response?.message || 'Member attendance recorded successfully.'
      );
      setMemberForm((previous) => ({
        ...previous,
        memberId: '',
      }));
    } catch (error) {
      setActionError(
        error?.message || 'Unable to record member attendance.'
      );
    }
  }

  async function handleRecordGuest(event) {
    event.preventDefault();
    if (!canManage) return;

    setActionError('');
    setNotice('');

    if (!guestForm.classId) {
      setActionError('Select a class for the guest.');
      return;
    }

    try {
      const response = await recordGuestMutation.mutateAsync({
        classId: Number(guestForm.classId),
        guestName: guestForm.guestName,
        guestPhone: guestForm.guestPhone,
        attendanceDate: guestForm.attendanceDate,
      });

      setNotice(
        response?.message || 'Guest attendance recorded successfully.'
      );
      setGuestForm((previous) => ({
        ...previous,
        guestName: '',
        guestPhone: '',
      }));
    } catch (error) {
      setActionError(
        error?.message || 'Unable to record guest attendance.'
      );
    }
  }

  async function handleStatusChange(record, nextStatus) {
    if (!canManage || !record?.classAttendanceId) return;
    if (nextStatus === record.status) return;

    setActionError('');
    setNotice('');

    try {
      await updateStatusMutation.mutateAsync({
        id: record.classAttendanceId,
        status: nextStatus,
      });

      setNotice('Attendance status updated successfully.');
    } catch (error) {
      setActionError(
        error?.message || 'Unable to update attendance status.'
      );
    }
  }

  function handleResetFilters() {
    setClassFilter('all');
    setDateFilter('');
    setStatusFilter('all');
    setPage(1);
  }

  return (
    <main className="class-attendance-page">
      <PageHeader
        title={<>Class <span>Attendance</span></>}
        description="Record class check-ins and review member and guest attendance."
      >
        <button
          type="button"
          className="button secondary"
          onClick={() => attendanceQuery.refetch()}
          disabled={attendanceQuery.isFetching}
        >
          {attendanceQuery.isFetching ? 'Refreshing...' : 'Refresh'}
        </button>
      </PageHeader>

      {actionError && (
        <div className="alert" role="alert">
          {actionError}
        </div>
      )}

      {notice && (
        <div
          className="alert class-attendance-success"
          role="status"
        >
          {notice}
        </div>
      )}

      {!canManage && (
        <div className="class-attendance-readonly" role="status">
          Read-only access. Attendance records are limited to your assigned
          classes.
        </div>
      )}

      {canManage && (
        <section className="panel class-attendance-recording-panel">
          <div className="panel-heading">
            <div>
              <h2>Record Attendance</h2>
              <p>
                Check in booked members or guests during class time.
              </p>
            </div>
          </div>

          <div className="class-attendance-forms">
            <form
              className="class-attendance-form"
              onSubmit={handleRecordMember}
            >
              <div className="class-attendance-form-intro">
                <span className="class-attendance-kicker">
                  BOOKED MEMBER
                </span>
                <h3>Member Check-in</h3>
                <p>
                  Only members with an active booking for the selected
                  class are listed.
                </p>
              </div>

              {classesQuery.isError && (
                <div className="alert" role="alert">
                  {classesQuery.error?.message ||
                    'Unable to load classes.'}{' '}
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => classesQuery.refetch()}
                  >
                    Retry
                  </button>
                </div>
              )}

              {bookingsQuery.isError && (
                <div className="alert" role="alert">
                  {bookingsQuery.error?.message ||
                    'Unable to load class bookings.'}{' '}
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => bookingsQuery.refetch()}
                  >
                    Retry
                  </button>
                </div>
              )}

              <label>
                Class
                <select
                  value={memberForm.classId}
                  onChange={handleMemberClassChange}
                  required
                  disabled={
                    classesQuery.isLoading ||
                    recordMemberMutation.isPending
                  }
                >
                  <option value="">Select class</option>
                  {recordableClasses.map((item) => (
                    <option key={item.classId} value={item.classId}>
                      {item.name} — {formatClassOption(item)}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Booked member
                <select
                  value={memberForm.memberId}
                  onChange={(event) =>
                    setMemberForm((previous) => ({
                      ...previous,
                      memberId: event.target.value,
                    }))
                  }
                  required
                  disabled={
                    !memberForm.classId ||
                    bookingsQuery.isLoading ||
                    recordMemberMutation.isPending
                  }
                >
                  <option value="">
                    {!memberForm.classId
                      ? 'Select a class first'
                      : bookingsQuery.isLoading
                        ? 'Loading booked members...'
                        : bookedMembers.length === 0
                          ? 'No booked members for this class'
                          : 'Select booked member'}
                  </option>
                  {bookedMembers.map((member) => (
                    <option
                      key={member.memberId}
                      value={member.memberId}
                    >
                      {member.fullName}
                      {member.memberCode
                        ? ` — ${member.memberCode}`
                        : ''}
                      {member.status &&
                      String(member.status).toLowerCase() !== 'active'
                        ? ` (${member.status})`
                        : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Attendance date
                <input
                  type="date"
                  value={memberForm.attendanceDate}
                  onChange={(event) =>
                    setMemberForm((previous) => ({
                      ...previous,
                      attendanceDate: event.target.value,
                    }))
                  }
                  required
                  disabled={recordMemberMutation.isPending}
                />
              </label>

              <p className="class-attendance-hint">
                Attendance is accepted only while the class is in session
                and the date matches the class schedule.
              </p>

              <div className="class-attendance-form-actions">
                <button
                  type="submit"
                  className="button primary"
                  disabled={
                    recordMemberMutation.isPending ||
                    !memberForm.classId ||
                    !memberForm.memberId ||
                    !memberForm.attendanceDate
                  }
                >
                  {recordMemberMutation.isPending
                    ? 'Recording...'
                    : 'Record Member Attendance'}
                </button>
              </div>
            </form>

            <form
              className="class-attendance-form"
              onSubmit={handleRecordGuest}
            >
              <div className="class-attendance-form-intro">
                <span className="class-attendance-kicker">GUEST</span>
                <h3>Guest Check-in</h3>
                <p>
                  Record a visitor with their name and phone number.
                </p>
              </div>

              <label>
                Class
                <select
                  value={guestForm.classId}
                  onChange={handleGuestClassChange}
                  required
                  disabled={
                    classesQuery.isLoading ||
                    recordGuestMutation.isPending
                  }
                >
                  <option value="">Select class</option>
                  {recordableClasses.map((item) => (
                    <option key={item.classId} value={item.classId}>
                      {item.name} — {formatClassOption(item)}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Guest name
                <input
                  type="text"
                  value={guestForm.guestName}
                  onChange={(event) =>
                    setGuestForm((previous) => ({
                      ...previous,
                      guestName: event.target.value,
                    }))
                  }
                  placeholder="Enter guest name"
                  maxLength={120}
                  required
                  disabled={recordGuestMutation.isPending}
                />
              </label>

              <label>
                Guest phone
                <input
                  type="tel"
                  value={guestForm.guestPhone}
                  onChange={(event) =>
                    setGuestForm((previous) => ({
                      ...previous,
                      guestPhone: event.target.value,
                    }))
                  }
                  placeholder="e.g. 09 1234 5678"
                  maxLength={30}
                  required
                  disabled={recordGuestMutation.isPending}
                />
              </label>

              <label>
                Attendance date
                <input
                  type="date"
                  value={guestForm.attendanceDate}
                  onChange={(event) =>
                    setGuestForm((previous) => ({
                      ...previous,
                      attendanceDate: event.target.value,
                    }))
                  }
                  required
                  disabled={recordGuestMutation.isPending}
                />
              </label>

              <p className="class-attendance-hint">
                Guest check-ins share class capacity with booked members
                and follow class time restrictions.
              </p>

              <div className="class-attendance-form-actions">
                <button
                  type="submit"
                  className="button primary"
                  disabled={
                    recordGuestMutation.isPending ||
                    !guestForm.classId ||
                    !guestForm.guestName.trim() ||
                    !guestForm.guestPhone.trim() ||
                    !guestForm.attendanceDate
                  }
                >
                  {recordGuestMutation.isPending
                    ? 'Recording...'
                    : 'Record Guest Attendance'}
                </button>
              </div>
            </form>
          </div>
        </section>
      )}

      <section className="panel class-attendance-records-panel">
        <div className="panel-heading">
          <div>
            <h2>Attendance Records</h2>
            <p>Class check-ins for booked members and guests.</p>
          </div>

          {attendanceQuery.isFetching && !attendanceQuery.isLoading && (
            <span className="class-attendance-loading">
              Refreshing...
            </span>
          )}
        </div>

        <div className="table-toolbar class-attendance-filters table-filter-bar">
          <label className="class-attendance-filter">
            Class
            <select
              value={classFilter}
              onChange={(event) => {
                setClassFilter(event.target.value);
                setPage(1);
              }}
              aria-label="Filter attendance by class"
            >
              <option value="all">All classes</option>
              {filterClassOptions.map((item) => (
                <option key={item.classId} value={item.classId}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>

          <label className="class-attendance-filter">
            Attendance date
            <input
              type="date"
              value={dateFilter}
              onChange={(event) => {
                setDateFilter(event.target.value);
                setPage(1);
              }}
              aria-label="Filter attendance by date"
            />
          </label>

          <label className="class-attendance-filter">
            Status
            <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value);
                setPage(1);
              }}
              aria-label="Filter attendance by status"
            >
              <option value="all">All statuses</option>
              {ATTENDANCE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </option>
              ))}
            </select>
          </label>

          {(classFilter !== 'all' ||
            dateFilter ||
            statusFilter !== 'all') && (
            <button
              type="button"
              className="button secondary class-attendance-clear"
              onClick={handleResetFilters}
            >
              Clear filters
            </button>
          )}
        </div>

        {attendanceQuery.isError && (
          <div
            className="alert class-attendance-inline-alert"
            role="alert"
          >
            {attendanceQuery.error?.message ||
              'Unable to load class attendance.'}{' '}
            <button
              type="button"
              className="text-button"
              onClick={() => attendanceQuery.refetch()}
            >
              Retry
            </button>
          </div>
        )}

        {attendanceQuery.isLoading ? (
          <div className="empty-state">
            Loading class attendance...
          </div>
        ) : (
          <>
            <div className="table-scroll">
              <table className="class-attendance-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Class</th>
                    <th>Attendee</th>
                    <th>Check-in</th>
                    <th>Status</th>
                    {canManage && <th>Update status</th>}
                  </tr>
                </thead>

                <tbody>
                  {records.map((record) => {
                    const id = record.classAttendanceId;
                    const identity = getAttendeeIdentity(record);
                    const classDetail = formatClassSchedule(
                      record.gymClass
                    );
                    const isCancelled =
                      String(record.status || '').toLowerCase() ===
                      'cancelled';
                    const isUpdating =
                      updateStatusMutation.isPending &&
                      String(updateStatusMutation.variables?.id) ===
                        String(id);

                    return (
                      <tr key={id}>
                        <td>{formatDateOnly(record.attendanceDate)}</td>

                        <td>
                          <div className="class-attendance-cell">
                            <strong>
                              {record.gymClass?.name ||
                                `Class #${record.classId ?? '—'}`}
                            </strong>
                            {classDetail && (
                              <small>{classDetail}</small>
                            )}
                          </div>
                        </td>

                        <td>
                          <div className="class-attendance-cell">
                            <strong>{identity.name}</strong>
                            <small>
                              {identity.type}
                              {identity.detail
                                ? ` · ${identity.detail}`
                                : ''}
                            </small>
                          </div>
                        </td>

                        <td>{formatDateTime(record.checkedInAt)}</td>

                        <td>
                          <span
                            className={`class-attendance-status class-attendance-status-${String(
                              record.status || 'unknown'
                            ).toLowerCase()}`}
                          >
                            {record.status || 'unknown'}
                          </span>
                        </td>

                        {canManage && (
                          <td>
                            {isCancelled ? (
                              <span className="class-attendance-final">
                                Cancelled (final)
                              </span>
                            ) : (
                              <select
                                className="class-attendance-status-select"
                                value={record.status || ''}
                                onChange={(event) =>
                                  handleStatusChange(
                                    record,
                                    event.target.value
                                  )
                                }
                                disabled={isUpdating}
                                aria-label={`Update attendance status for ${identity.name}`}
                              >
                                {ATTENDANCE_STATUSES.map((status) => (
                                  <option
                                    key={status}
                                    value={status}
                                  >
                                    {status.charAt(0).toUpperCase() +
                                      status.slice(1)}
                                  </option>
                                ))}
                              </select>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {!records.length && !attendanceQuery.isError && (
                <EmptyState
                  icon="nav-class-attendance"
                  title="No attendance records found"
                  description="Try different filters or check in a member or guest."
                />
              )}
            </div>

            <div className="table-footer">
              <span>{pagination.total ?? 0} total records</span>

              <div>
                <button
                  type="button"
                  className="button secondary"
                  disabled={page <= 1 || attendanceQuery.isFetching}
                  onClick={() =>
                    setPage((current) => Math.max(current - 1, 1))
                  }
                >
                  Previous
                </button>

                <span>
                  Page {page} of {Math.max(pagination.totalPages || 1, 1)}
                </span>

                <button
                  type="button"
                  className="button secondary"
                  disabled={
                    !pagination.hasNextPage ||
                    attendanceQuery.isFetching
                  }
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
