import { useCallback, useEffect, useMemo, useState } from 'react';
import Modal from '../../../components/ui/Modal';
import * as dailyPassApi from '../api/dailyPassApi';
import { getDailyPassStatus } from '../utils/dailyPassStatus';
import './DailyPass.css';

const { getTodayISO } = dailyPassApi;
const API_BASE =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) ||
  '/api';

function normalizePhone(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('959') && digits.length > 9) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

function addDaysISO(dateValue, daysToAdd) {
  const match = String(dateValue || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return '';

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return '';
  }

  date.setDate(date.getDate() + (Number(daysToAdd) || 0));
  const endYear = date.getFullYear();
  const endMonth = String(date.getMonth() + 1).padStart(2, '0');
  const endDay = String(date.getDate()).padStart(2, '0');
  return `${endYear}-${endMonth}-${endDay}`;
}

function getGuestName(row) {
  return String(row?.guest_name ?? row?.fullName ?? '').trim();
}

function getGuestPhone(row) {
  return String(row?.guest_phone ?? row?.phone ?? '').trim();
}

function getReceiptNo(row) {
  const linkedPayment =
    Array.isArray(row?.payments) && row.payments.length > 0
      ? row.payments[0]
      : row?.payment || null;
  return String(
    row?.receipt_no ||
      linkedPayment?.receipt_no ||
      row?.passCode ||
      ''
  ).trim();
}

// Both Name AND Phone must match to be considered the same guest
function normalizeGuestKey(row) {
  const name = getGuestName(row).toLowerCase().replace(/\s+/g, ' ');
  const phone = normalizePhone(getGuestPhone(row));
  if (!name && !phone) return '';
  return `${name}::${phone}`;
}

function getRecordDateISO(row) {
  const raw = String(
    row?.visit_date ||
      row?.joinedDate ||
      row?.pass_date ||
      row?.checked_in_at ||
      row?.paid_at ||
      row?.created_at ||
      ''
  ).trim();
  const match = raw.match(/\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : raw.slice(0, 10);
}

function getPlanLabel(row) {
  return String(
    row?.pass_name ||
      row?.item_name_snapshot ||
      row?.planName ||
      'Daily Pass'
  ).trim();
}

function getPromoLabel(row) {
  const linkedPayment =
    Array.isArray(row?.payments) && row.payments.length > 0
      ? row.payments[0]
      : row?.payment || null;
  const promotion =
    row?.promotion || row?.promo || linkedPayment?.promotion || {};
  return String(
    row?.promo_code_snapshot ||
      row?.promoCodeSnapshot ||
      linkedPayment?.promo_code_snapshot ||
      linkedPayment?.promoCodeSnapshot ||
      linkedPayment?.promo_code ||
      linkedPayment?.promoCode ||
      row?.promoCode ||
      row?.promo_code ||
      promotion?.code ||
      promotion?.promo_code ||
      promotion?.promoCode ||
      ''
  ).trim();
}

function normalizeRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const guestName = getGuestName(raw);
  const guestPhone = getGuestPhone(raw);
  const receiptNo = getReceiptNo(raw);
  const dateISO = getRecordDateISO(raw);
  const linkedPayment =
    Array.isArray(raw.payments) && raw.payments.length > 0
      ? raw.payments[0]
      : raw.payment || null;
  const promotion = raw.promotion || raw.promo || linkedPayment?.promotion || {};
  const bonusDays = Math.max(
    0,
    Number(
      raw.bonus_days ??
        raw.bonusDays ??
        promotion.bonus_days ??
        promotion.bonusDays ??
        linkedPayment?.bonus_days ??
        linkedPayment?.bonusDays ??
        0
    ) || 0
  );
  const explicitEndDate = String(
    raw.valid_until_date ||
      raw.validUntilDate ||
      raw.end_date ||
      raw.endDate ||
      linkedPayment?.valid_until_date ||
      linkedPayment?.end_date ||
      ''
  ).slice(0, 10);
  const validUntilDate =
    explicitEndDate ||
    (bonusDays > 0 && dateISO ? addDaysISO(dateISO, bonusDays) : dateISO);

  return {
    ...raw,
    daily_pass_id: raw.daily_pass_id ?? raw.id ?? null,
    fullName: guestName,
    guest_name: guestName,
    phone: guestPhone,
    guest_phone: guestPhone,
    joinedDate: dateISO,
    visit_date: raw.visit_date || dateISO,
    receipt_no: receiptNo,
    bonus_days: bonusDays,
    valid_until_date: validUntilDate,
    end_date: validUntilDate,
  };
}

export default function DailyPassRecordsPage({ onNavigate }) {
  const [today, setToday] = useState(() => getTodayISO());
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [selectedDate, setSelectedDate] = useState('');
  const [query, setQuery] = useState('');
  const [planFilter, setPlanFilter] = useState('ALL');
  const [promoFilter, setPromoFilter] = useState('ALL');
  const [selectedGuestRow, setSelectedGuestRow] = useState(null);

  const isPromoMode = promoFilter !== 'ALL';

  useEffect(() => {
    let timer;
    function scheduleNextDayRefresh() {
      const now = new Date();
      const nextDay = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1
      );
      timer = setTimeout(() => {
        setToday(getTodayISO());
        scheduleNextDayRefresh();
      }, nextDay.getTime() - now.getTime());
    }

    scheduleNextDayRefresh();
    return () => clearTimeout(timer);
  }, []);

  const hasActiveFilters =
    Boolean(query.trim()) ||
    selectedDate !== '' ||
    planFilter !== 'ALL' ||
    promoFilter !== 'ALL';

  const loadRecordsFromApi = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      let list = null;
      if (typeof dailyPassApi.fetchDailyPasses === 'function') {
        const res = await dailyPassApi.fetchDailyPasses();
        list = Array.isArray(res) ? res : res?.data || res?.passes || null;
      } else {
        const res = await fetch(`${API_BASE}/daily-passes`);
        if (!res.ok) {
          throw new Error('Failed to load daily pass records.');
        }
        const json = await res.json();
        list = Array.isArray(json) ? json : json?.data || json?.passes || null;
      }

      if (Array.isArray(list)) {
        const normalized = list.map(normalizeRecord).filter(Boolean);
        setRecords(normalized);
      }
    } catch (err) {
      setError(err?.message || '');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRecordsFromApi();
  }, [loadRecordsFromApi]);

  const { enrichedRecords, guestHistoryMap, planOptions, promoOptions } =
    useMemo(() => {
      const historyMap = new Map();
      const plansSet = new Set();
      const promosSet = new Set();

      const indexed = records.map((row, idx) => ({
        row,
        idx,
        dateISO: getRecordDateISO(row),
        planName: getPlanLabel(row),
        promoCode: getPromoLabel(row),
        guestKey: normalizeGuestKey(row),
      }));

      // Sort chronologically ascending so visit #1, #2, #3... match actual order
      const ascending = [...indexed].sort((a, b) => {
        if (a.dateISO !== b.dateISO) return a.dateISO.localeCompare(b.dateISO);
        return a.idx - b.idx;
      });

      ascending.forEach((item) => {
        if (item.planName) plansSet.add(item.planName);
        if (item.promoCode) promosSet.add(item.promoCode);
        if (!item.guestKey) return;

        const list = historyMap.get(item.guestKey) || [];
        list.push(item);
        historyMap.set(item.guestKey, list);
      });

      const visitNumberByIdx = new Map();
      historyMap.forEach((list) => {
        list.forEach((item, pos) => {
          visitNumberByIdx.set(item.idx, {
            visitNumber: pos + 1,
            totalVisits: list.length,
          });
        });
      });

      const enriched = indexed.map((item) => {
        const stats = visitNumberByIdx.get(item.idx) || {
          visitNumber: 1,
          totalVisits: 1,
        };
        const rc = getReceiptNo(item.row);
        return {
          ...item.row,
          _rowKey:
            rc ||
            item.row.daily_pass_id ||
            item.row.id ||
            `record-${item.idx}`,
          _guestKey: item.guestKey,
          _recordDate: item.dateISO,
          _planName: item.planName,
          _promoCode: item.promoCode,
          _status: getDailyPassStatus(item.row, today),
          _visitNumber: stats.visitNumber,
          _totalVisits: stats.totalVisits,
        };
      });

      return {
        enrichedRecords: enriched,
        guestHistoryMap: historyMap,
        planOptions: Array.from(plansSet),
        promoOptions: Array.from(promosSet),
      };
    }, [records, today]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();

    return enrichedRecords.filter((row) => {
      if (!isPromoMode) {
        if (selectedDate && row._recordDate !== selectedDate) return false;
        if (planFilter !== 'ALL' && row._planName !== planFilter) return false;
      } else {
        if (row._promoCode !== promoFilter) return false;
      }

      if (!q) return true;
      const rc = getReceiptNo(row).toLowerCase();
      const name = getGuestName(row).toLowerCase();
      const phone = getGuestPhone(row).toLowerCase();

      return (
        rc.includes(q) ||
        name.includes(q) ||
        phone.includes(q) ||
        row._planName.toLowerCase().includes(q) ||
        row._promoCode.toLowerCase().includes(q)
      );
    });
  }, [enrichedRecords, isPromoMode, selectedDate, planFilter, promoFilter, query]);

  const promoSummary = useMemo(() => {
    if (!isPromoMode) return null;
    const dates = Array.from(
      new Set(filtered.map((r) => r._recordDate).filter(Boolean))
    ).sort();
    const plans = Array.from(
      new Set(filtered.map((r) => r._planName).filter(Boolean))
    );
    return {
      datesLabel: dates.length ? dates.join(', ') : '—',
      plansLabel: plans.length ? plans.join(', ') : '—',
    };
  }, [isPromoMode, filtered]);

  const guestDetailData = useMemo(() => {
    if (!selectedGuestRow) return null;

    const rawList = selectedGuestRow._guestKey
      ? guestHistoryMap.get(selectedGuestRow._guestKey) || []
      : [];

    const list =
      rawList.length > 0
        ? rawList
        : [
            {
              row: selectedGuestRow,
              dateISO: selectedGuestRow._recordDate || '',
              planName:
                selectedGuestRow._planName || getPlanLabel(selectedGuestRow),
              promoCode:
                selectedGuestRow._promoCode || getPromoLabel(selectedGuestRow),
            },
          ];

    const planCountMap = new Map();
    const uniquePromos = [];
    const promoSet = new Set();

    list.forEach((entry) => {
      planCountMap.set(
        entry.planName,
        (planCountMap.get(entry.planName) || 0) + 1
      );
      if (entry.promoCode && !promoSet.has(entry.promoCode)) {
        promoSet.add(entry.promoCode);
        uniquePromos.push(entry.promoCode);
      }
    });

    const planCounts = Array.from(planCountMap.entries()).map(
      ([planName, count]) => ({
        planName,
        count,
      })
    );

    const chronological = list.map((item, index) => ({
      ...item,
      visitNumber: index + 1,
    }));

    return {
      totalVisits: list.length,
      planCounts,
      uniquePromos,
      timeline: [...chronological].reverse(),
    };
  }, [selectedGuestRow, guestHistoryMap]);

  function handleGoToPayment(receiptNo) {
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('payments_preset_tab', 'daily');
        if (receiptNo) {
          sessionStorage.setItem('payments_preset_query', receiptNo);
        }
      }
    } catch {
      // Ignore storage errors
    }

    if (typeof onNavigate === 'function') {
      onNavigate('payments');
    } else if (typeof window !== 'undefined') {
      window.location.hash = '#/payments';
    }
  }

  function handleGoToPromo(e, promoCode) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!promoCode) return;
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(
          'promotions_preset_code',
          String(promoCode).trim()
        );
      }
    } catch {
      // Ignore storage errors
    }

    if (typeof onNavigate === 'function') {
      onNavigate('promotions');
    }
    if (typeof window !== 'undefined') {
      window.location.hash = '#/promotions';
    }
  }

  function handleResetFilters() {
    setQuery('');
    setPromoFilter('ALL');
    setPlanFilter('ALL');
    setSelectedDate('');
    loadRecordsFromApi();
  }

  function handlePromoChange(value) {
    setPromoFilter(value);
    if (value !== 'ALL') {
      setSelectedDate('');
      setPlanFilter('ALL');
    } else {
      setSelectedDate('');
    }
  }

  function handleDateChange(value) {
    if (promoFilter !== 'ALL') {
      setPromoFilter('ALL');
    }
    setSelectedDate(value);
  }

  function handlePlanChange(value) {
    if (promoFilter !== 'ALL') {
      setPromoFilter('ALL');
      setSelectedDate('');
    }
    setPlanFilter(value);
  }

  const modalGuestName = selectedGuestRow ? getGuestName(selectedGuestRow) : '';
  const modalGuestPhone = selectedGuestRow ? getGuestPhone(selectedGuestRow) : '';

  return (
    <section className="dp-page">
      <div className="page-heading">
        <div>
          <div className="eyebrow">DAILY PASS</div>
          <h1>Daily Pass Records</h1>
          {isPromoMode ? (
            <p>
              Promo <strong>{promoFilter}</strong> ·{' '}
              <strong>{filtered.length}</strong> records · Dates:{' '}
              <strong>{promoSummary?.datesLabel}</strong> · Plans:{' '}
              <strong>{promoSummary?.plansLabel}</strong>
            </p>
          ) : (
            <p>
              {selectedDate === today
                ? `Today (${today})`
                : selectedDate
                  ? `Date: ${selectedDate}`
                  : 'All Dates'}{' '}
              · <strong>{filtered.length}</strong> records
              {loading ? ' · Syncing…' : ''}
            </p>
          )}
        </div>
      </div>

      {error && (
        <div className="mrf-alert" role="alert">
          {error}
        </div>
      )}

      <div className="panel">
        <div className="table-toolbar" style={{ flexWrap: 'wrap', gap: '8px' }}>
          <div className="search-box">
            <input
              type="text"
              placeholder="Search name, phone, receipt, plan, promo…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <input
            type="date"
            aria-label="Filter by joined date"
            disabled={isPromoMode}
            value={selectedDate}
            onChange={(e) => handleDateChange(e.target.value)}
          />

          {!isPromoMode && selectedDate !== today && (
            <button
              type="button"
              className="button secondary"
              onClick={() => setSelectedDate(today)}
            >
              Today
            </button>
          )}

          {!isPromoMode && selectedDate !== '' && (
            <button
              type="button"
              className="button secondary"
              onClick={() => setSelectedDate('')}
            >
              All Dates
            </button>
          )}

          <select
            aria-label="Filter by plan"
            disabled={isPromoMode}
            value={planFilter}
            onChange={(e) => handlePlanChange(e.target.value)}
          >
            <option value="ALL">All Plans</option>
            {planOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by promotion code"
            value={promoFilter}
            onChange={(e) => handlePromoChange(e.target.value)}
          >
            <option value="ALL">All Promotions</option>
            {promoOptions.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>

          <button
            type="button"
            className={`dp-filter-reset-btn ${hasActiveFilters ? 'is-dirty' : ''}`}
            onClick={handleResetFilters}
            disabled={loading}
            title="Reset filters and refresh records"
            aria-label="Reset filters and refresh records"
          >
            <span className="dp-reset-icon" aria-hidden="true">
              ↻
            </span>
            <span>Reset</span>
          </button>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Joined Date</th>
                <th>Guest</th>
                <th>Status</th>
                <th>Plan</th>
                <th>Promotion</th>
                <th>Receipt No</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan="6" className="muted">
                    {loading
                      ? 'Loading daily pass records…'
                      : `No daily pass records found for ${selectedDate || 'this filter'}.`}
                  </td>
                </tr>
              ) : (
                filtered.map((row) => {
                  const receipt = getReceiptNo(row);
                  const guestName = getGuestName(row);
                  const guestPhone = getGuestPhone(row);
                  const displayDate =
                    row._recordDate || row.joinedDate || row.visit_date || '—';

                  return (
                    <tr key={row._rowKey}>
                      <td>{displayDate}</td>
                      <td>
                        <div className="dp-guest-stack">
                          <button
                            type="button"
                            className="dp-guest-name-link"
                            onClick={() => setSelectedGuestRow(row)}
                            title="View guest visit history"
                          >
                            {guestName || '—'}
                          </button>
                          <span className="dp-guest-phone-line">
                            {guestPhone || '—'}
                          </span>
                          <button
                            type="button"
                            className="dp-guest-history-link"
                            onClick={() => setSelectedGuestRow(row)}
                          >
                            History ({row._totalVisits}x) →
                          </button>
                        </div>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            row._status === 'Active' ? 'green' : 'red'
                          }`}
                        >
                          {row._status}
                        </span>
                      </td>
                      <td>{row._planName}</td>
                      <td>
                        {row._promoCode ? (
                          <button
                            type="button"
                            className="badge green payp-promo-link"
                            style={{ border: 'none', cursor: 'pointer' }}
                            onClick={(e) => handleGoToPromo(e, row._promoCode)}
                            title="Open promotion card"
                          >
                            {row._promoCode} ↗
                          </button>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td>
                        {receipt ? (
                          <button
                            type="button"
                            className="dp-receipt-anchor"
                            title="Open in Payments"
                            onClick={() => handleGoToPayment(receipt)}
                          >
                            <span>{receipt}</span>
                            <span className="dp-anchor-icon" aria-hidden="true">
                              ↗
                            </span>
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Guest Visit History Overlay */}
      {selectedGuestRow && guestDetailData && (
        <Modal
          title="Guest Visit History"
          onClose={() => setSelectedGuestRow(null)}
        >
          <div className="dp-overlay-body">
            <div className="dp-profile-card">
              <div className="dp-profile-avatar">
                {(modalGuestName || 'G').trim().slice(0, 2).toUpperCase()}
              </div>
              <div className="dp-profile-meta">
                <div className="dp-profile-name">{modalGuestName || '—'}</div>
                <div className="dp-profile-phone">
                  {modalGuestPhone || '—'}
                </div>
                <small>
                  {selectedGuestRow.guest?.guestType || selectedGuestRow.guest?.guest_type || 'daily_pass'}
                  {' · Last visited: '}
                  {String(selectedGuestRow.guest?.lastVisitedAt || selectedGuestRow.guest?.last_visited_at || '—').slice(0, 10)}
                </small>
              </div>
              <div className="dp-profile-visits-chip">
                <span className="dp-visits-num">
                  {selectedGuestRow.guest?.visitCount ?? selectedGuestRow.guest?.visit_count ?? guestDetailData.totalVisits}
                </span>
                <span className="dp-visits-label">Total Visits</span>
              </div>
            </div>

            <div className="dp-overlay-tags-grid">
              <div className="dp-tag-box">
                <span className="dp-tag-box-title">
                  Plans Purchased (Count by Plan)
                </span>
                <div className="dp-tag-list">
                  {guestDetailData.planCounts.map(({ planName, count }) => (
                    <span key={planName} className="dp-soft-pill">
                      {planName} · <strong>{count}x</strong>
                    </span>
                  ))}
                </div>
              </div>

              <div className="dp-tag-box">
                <span className="dp-tag-box-title">Promotions Used</span>
                <div className="dp-tag-list">
                  {guestDetailData.uniquePromos.length > 0 ? (
                    guestDetailData.uniquePromos.map((code) => (
                      <button
                        key={code}
                        type="button"
                        className="badge green payp-promo-link"
                        style={{ border: 'none', cursor: 'pointer' }}
                        onClick={(e) => {
                          setSelectedGuestRow(null);
                          handleGoToPromo(e, code);
                        }}
                        title="Open promotion card"
                      >
                        {code} ↗
                      </button>
                    ))
                  ) : (
                    <span className="muted">No promotion used</span>
                  )}
                </div>
              </div>
            </div>

            <div className="dp-timeline-section">
              <div className="dp-timeline-heading">
                Visit Timeline ({guestDetailData.timeline.length})
              </div>

              <div className="dp-timeline-list">
                {guestDetailData.timeline.map((entry, idx) => {
                  const rc = getReceiptNo(entry.row);
                  return (
                    <div
                      key={`${rc || 'visit'}-${entry.visitNumber}-${idx}`}
                      className="dp-timeline-card"
                    >
                      <div className="dp-timeline-index">
                        #{entry.visitNumber}
                      </div>

                      <div className="dp-timeline-content">
                        <div className="dp-timeline-top">
                          <strong className="dp-timeline-plan">
                            {entry.planName}
                          </strong>
                          <span className="dp-timeline-date">
                            {entry.dateISO || '—'}
                          </span>
                        </div>

                        <div className="dp-timeline-bottom">
                          {entry.promoCode ? (
                            <button
                              type="button"
                              className="badge green payp-promo-link"
                              style={{ border: 'none', cursor: 'pointer' }}
                              onClick={(e) => {
                                setSelectedGuestRow(null);
                                handleGoToPromo(e, entry.promoCode);
                              }}
                              title="Open promotion card"
                            >
                              Promo: {entry.promoCode} ↗
                            </button>
                          ) : (
                            <span className="dp-timeline-no-promo">
                              Standard price
                            </span>
                          )}

                          {rc ? (
                            <button
                              type="button"
                              className="dp-receipt-anchor dp-receipt-anchor--sm"
                              onClick={() => {
                                setSelectedGuestRow(null);
                                handleGoToPayment(rc);
                              }}
                            >
                              <span>{rc}</span>
                              <span aria-hidden="true">↗</span>
                            </button>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

          </div>
        </Modal>
      )}
    </section>
  );
}