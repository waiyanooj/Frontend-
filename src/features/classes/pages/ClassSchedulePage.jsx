
import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useClassSchedulesQuery } from '../hooks/classesQueries.js';
import { authenticatedApiRequest } from '../../../lib/authenticatedApi.js';

import ClassForm from '../components/ClassForm';
import classScheduleApi from '../api/classScheduleApi';

import { useAuth } from '../../auth/hooks/useAuth';
import {
  canCreate,
  canUpdate,
  canAccess,
} from '../../../config/permissions';

import Modal from '../../../components/ui/Modal';
import Badge from '../../../components/ui/Badge';

import './classSchedule.css';

const EMPTY_LIST = [];

const DAY_NAMES = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

function startOfWeek(date) {
  const result = new Date(date);
  const day = result.getDay();
  const difference = day === 0 ? -6 : 1 - day;

  result.setDate(result.getDate() + difference);
  result.setHours(0, 0, 0, 0);

  return result;
}

function addDays(date, amount) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function formatDay(date) {
  return date.toLocaleDateString('en-US', {
    day: '2-digit',
  });
}

function formatMonth(date) {
  return date.toLocaleDateString('en-US', {
    month: 'short',
  });
}

function formatTime(value) {
  if (!value) return '--:--';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '--:--';

  return date.toLocaleTimeString('en-US', {
    timeZone: 'Asia/Yangon',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatWeekRange(start) {
  const end = addDays(start, 6);

  const startLabel = start.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });

  const endLabel = end.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return `${startLabel} — ${endLabel}`;
}

function getStatusClass(status) {
  const value = String(status || '').toLowerCase();

  if (value === 'scheduled' || value === 'active') {
    return 'status-active';
  }

  if (value === 'cancelled' || value === 'canceled') {
    return 'status-cancelled';
  }

  if (value === 'completed') {
    return 'status-completed';
  }

  return 'status-default';
}

export default function ClassSchedulePage() {
  const { user, withAccessToken } = useAuth();

  const role = user?.role?.name || user?.role;

  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState(null);
  const [actionError, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [weekStart, setWeekStart] = useState(() =>
    startOfWeek(new Date())
  );

  const canCreateClass = canCreate(role, 'classes');
  const canUpdateClass = canUpdate(role, 'classes');
  const canDeleteClass = canAccess(role, 'classes', 'delete');

  const schedule = useClassSchedulesQuery({ withAccessToken });
  const activeTrainers = useQuery({
    queryKey: ['trainers', 'class-schedules'],
    enabled: typeof withAccessToken === 'function',
    queryFn: ({ signal }) => authenticatedApiRequest('get', '/class-schedules/trainers', { signal }),
    select: result => Array.isArray(result.data) ? result.data : EMPTY_LIST,
  });
  const classes = schedule.data ?? EMPTY_LIST;
  const trainers = activeTrainers.data ?? EMPTY_LIST;
  const loading = schedule.isFetching || activeTrainers.isFetching;
  const error = actionError || schedule.error?.message || activeTrainers.error?.message;

  function loadData() {
    setError('');
    return Promise.all([schedule.refetch(), activeTrainers.refetch()]);
  }

  const getTrainerName = useCallback(
    (trainerId) => {
      const trainer = trainers.find(
        (item) => Number(item.trainerId) === Number(trainerId)
      );

      return (
        trainer?.staff?.fullName ||
        `Trainer #${trainerId || '—'}`
      );
    },
    [trainers]
  );

  const filteredClasses = useMemo(() => {
    const query = search.trim().toLowerCase();

    return classes.filter((item) => {
      const matchesSearch =
        !query ||
        String(item.name || '').toLowerCase().includes(query) ||
        getTrainerName(item.trainerId).toLowerCase().includes(query) ||
        String(item.location || '').toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'all' ||
        String(item.status || '').toLowerCase() === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [classes, search, statusFilter, getTrainerName]);

  const weekDays = useMemo(() => {
    return DAY_NAMES.map((name, index) => {
      const date = addDays(weekStart, index);

      const dayClasses = filteredClasses
        .filter((item) => {
          if (!item.startsAt) return false;

          const start = new Date(item.startsAt);

          return (
            !Number.isNaN(start.getTime()) &&
            dateKey(start) === dateKey(date)
          );
        })
        .sort(
          (a, b) =>
            new Date(a.startsAt).getTime() -
            new Date(b.startsAt).getTime()
        );

      return {
        name,
        date,
        classes: dayClasses,
      };
    });
  }, [filteredClasses, weekStart]);

  const weekClassCount = weekDays.reduce(
    (total, day) => total + day.classes.length,
    0
  );

  const activeCount = classes.filter((item) =>
    ['scheduled', 'active'].includes(
      String(item.status || '').toLowerCase()
    )
  ).length;

  const completedCount = classes.filter(
    (item) =>
      String(item.status || '').toLowerCase() === 'completed'
  ).length;

  const handleSubmit = async (values) => {
    setSaving(true);
    setError('');
    setNotice('');

    try {
      if (editing?.classId) {
        await classScheduleApi.update(editing.classId, values);
        setNotice('Class schedule updated successfully.');
      } else {
        await classScheduleApi.create(values);
        setNotice('Class schedule created successfully.');
      }

      setEditing(null);
      await loadData();
    } catch (err) {
      setError(err.message || 'Unable to save class schedule.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (classId) => {
    const confirmed = window.confirm(
      'Are you sure you want to delete this class schedule?'
    );

    if (!confirmed) return;

    setError('');
    setNotice('');

    try {
      await classScheduleApi.delete(classId);
      setNotice('Class schedule deleted successfully.');
      await loadData();
    } catch (err) {
      setError(err.message || 'Unable to delete class schedule.');
    }
  };

  const changeWeek = (amount) => {
    setWeekStart((current) => addDays(current, amount * 7));
  };

  const goToToday = () => {
    setWeekStart(startOfWeek(new Date()));
  };

  return (
    <main className="class-schedule-page">
      <section className="schedule-heading">
        <div className="schedule-heading-copy">
          <div className="schedule-eyebrow">
            <span className="schedule-eyebrow-dot" />
            IRONPULSE / TRAINING MANAGEMENT
          </div>

          <h1>
            Class <span>Schedule</span>
          </h1>

          <p>
            Organize training sessions, trainers and weekly classes.
          </p>
        </div>

        {canCreateClass && (
          <button
            type="button"
            className="schedule-add-button"
            onClick={() => {
              setError('');
              setNotice('');
              setEditing({});
            }}
          >
            <span>＋</span>
            Add New Class
          </button>
        )}
      </section>

      {error && (
        <div className="schedule-alert schedule-alert-error" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="schedule-alert schedule-alert-success" role="status">
          {notice}
        </div>
      )}

      <section className="schedule-stats">
        <div className="schedule-stat-card">
          <div className="schedule-stat-top">
            <span>Total Classes</span>
            <span className="schedule-stat-icon">▦</span>
          </div>
          <strong>{classes.length}</strong>
          <small>All scheduled classes</small>
        </div>

        <div className="schedule-stat-card">
          <div className="schedule-stat-top">
            <span>Active Classes</span>
            <span className="schedule-stat-icon green">◉</span>
          </div>
          <strong>{activeCount}</strong>
          <small>Scheduled and active</small>
        </div>

        <div className="schedule-stat-card">
          <div className="schedule-stat-top">
            <span>Completed</span>
            <span className="schedule-stat-icon">✓</span>
          </div>
          <strong>{completedCount}</strong>
          <small>Completed sessions</small>
        </div>

        <div className="schedule-stat-card schedule-stat-highlight">
          <div className="schedule-stat-top">
            <span>This Week</span>
            <span className="schedule-stat-icon green">↗</span>
          </div>
          <strong>{weekClassCount}</strong>
          <small>Classes in current view</small>
        </div>
      </section>

      <section className="schedule-toolbar">
        <div className="schedule-toolbar-title">
          <div>
            <span className="schedule-section-label">CALENDAR OVERVIEW</span>
            <h2>Weekly Schedule</h2>
          </div>
        </div>

        <div className="schedule-toolbar-actions">
          <div className="schedule-search">
            <span>⌕</span>
            <input
              type="search"
              placeholder="Search class, trainer..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            className="schedule-filter"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter by class status"
          >
            <option value="all">All Status</option>
            <option value="scheduled">Scheduled</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <button
            type="button"
            className="schedule-refresh-button"
            onClick={loadData}
            disabled={loading}
            title="Refresh schedules"
          >
            ↻
          </button>
        </div>
      </section>

      <section className="schedule-calendar">
        <div className="schedule-calendar-header">
          <div className="schedule-week-label">
            <span className="schedule-section-label">WEEKLY VIEW</span>
            <h3>{formatWeekRange(weekStart)}</h3>
          </div>

          <div className="schedule-week-controls">
            <button type="button" onClick={() => changeWeek(-1)}>
              ←
            </button>
            <button
              type="button"
              className="schedule-today-button"
              onClick={goToToday}
            >
              Today
            </button>
            <button type="button" onClick={() => changeWeek(1)}>
              →
            </button>
          </div>
        </div>

        {loading ? (
          <div className="schedule-loading">
            <div className="schedule-loader" />
            <p>Loading class schedule...</p>
          </div>
        ) : (
          <div className="schedule-week-grid">
            {weekDays.map((day) => {
              const isToday = dateKey(day.date) === dateKey(new Date());

              return (
                <div className="schedule-day-column" key={day.name}>
                  <div
                    className={`schedule-day-header ${
                      isToday ? 'is-today' : ''
                    }`}
                  >
                    <span>{day.name}</span>
                    <strong>{formatDay(day.date)}</strong>
                    <small>{formatMonth(day.date)}</small>
                  </div>

                  <div className="schedule-day-content">
                    {day.classes.length === 0 ? (
                      <div className="schedule-empty-day">
                        <span>＋</span>
                        <small>No classes</small>
                      </div>
                    ) : (
                      day.classes.map((item) => (
                        <article
                          className="schedule-class-card"
                          key={item.classId}
                        >
                          <div className="schedule-card-accent" />

                          <div className="schedule-card-content">
                            <div className="schedule-card-top">
                              <span className="schedule-card-time">
                                {formatTime(item.startsAt)}
                              </span>

                              <span
                                className={`schedule-status-dot ${getStatusClass(
                                  item.status
                                )}`}
                                title={item.status || 'Unknown status'}
                              />
                            </div>

                            <h4>{item.name || 'Untitled Class'}</h4>

                            <div className="schedule-card-detail">
                              <span>◷</span>
                              {formatTime(item.endsAt)}
                            </div>

                            <div className="schedule-card-detail">
                              <span>♙</span>
                              {getTrainerName(item.trainerId)}
                            </div>

                            <div className="schedule-card-detail">
                              <span>♧</span>
                              {item.capacity ?? '—'} spots
                            </div>

                            {item.location && (
                              <div className="schedule-card-detail">
                                <span>⌖</span>
                                {item.location}
                              </div>
                            )}

                            <div className="schedule-card-footer">
                              <Badge>{item.status || 'Unknown'}</Badge>

                              <div className="schedule-card-actions">
                                {canUpdateClass && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setError('');
                                      setNotice('');
                                      setEditing(item);
                                    }}
                                  >
                                    Edit
                                  </button>
                                )}

                                {canDeleteClass && (
                                  <button
                                    type="button"
                                    className="schedule-delete-action"
                                    onClick={() =>
                                      handleDelete(item.classId)
                                    }
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <footer className="schedule-footer">
        <div>
          <span className="schedule-footer-dot" />
          IRONPULSE CLASS MANAGEMENT
        </div>
        <span>
          Showing {weekClassCount} of {filteredClasses.length} matching classes
        </span>
      </footer>

      {editing !== null && (
        <Modal
          title={editing.classId ? 'Edit Class' : 'Create Class'}
          onClose={() => {
            if (!saving) setEditing(null);
          }}
        >
          <ClassForm
            key={editing.classId ?? 'new'}
            initialValues={editing}
            trainers={trainers}
            onSubmit={handleSubmit}
            onCancel={() => setEditing(null)}
            saving={saving}
            error={error}
          />
        </Modal>
      )}
    </main>
  );
}
