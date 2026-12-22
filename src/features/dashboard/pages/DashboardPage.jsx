import { useEffect, useMemo, useState } from 'react';
import PageHeader from '../../../components/common/PageHeader';
import { useData } from '../../../lib/useData';
import { useAuth } from '../../auth/hooks/useAuth';
import money from '../../../utils/formatCurrency';
import { today } from '../../../utils/formatDateTime';
import { fetchDashboardBackendData } from '../api/dashboardApi';
import './DashboardPage.css';
import {
  OperationsSection,
  FinancialSection,
  AnalyticsSection,
  PromotionSection,
  FollowUpSection,
  DetailSheet,
} from '../components/DashboardSections';

const YEARS = ['2026', '2025', '2024'];
const PLAN_NAMES = ['Express', 'Standard', 'Premium', '1-Day Pass', 'Class'];
const PLAN_COLORS = ['#b4f45e', '#a8d981', '#67e8f9', '#fb7185', '#facc15'];

const norm = (v) => String(v || '').trim().toLowerCase();
const num = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
const dateKey = (row) =>
  String(row?.paid_date || row?.paid_at || row?.date || row?.created_at || '').slice(0, 10);

function matchFilter(row, filter) {
  const d = dateKey(row);
  if (!d) return false;
  if (filter.mode === 'day') return d === filter.day;
  if (filter.mode === 'month') return d.startsWith(filter.month);
  return d.startsWith(filter.year);
}

function uniqueSignupCount(rows) {
  return new Set(
    rows.map((payment) =>
      payment?.subscription_id ?? payment?.member_id ?? payment?.guest_id ?? payment?.payment_id ?? payment?.id
    )
  ).size;
}

function buildPromotionPerformance(promotion, verifiedPayments) {
  const code = String(promotion?.code || '').trim().toLowerCase();
  const startDate = String(promotion?.start_date || '').slice(0, 10);
  const endDate = String(promotion?.end_date || '').slice(0, 10);
  const startTime = new Date(`${startDate}T00:00:00`).getTime();
  const endTime = new Date(`${endDate}T23:59:59`).getTime();
  const validPeriod = Number.isFinite(startTime) && Number.isFinite(endTime);
  const duration = validPeriod ? Math.max(86400000, endTime - startTime + 1000) : 0;
  const baselineStart = validPeriod
    ? new Date(startTime - duration).toISOString().slice(0, 10)
    : '';

  const campaignPayments = verifiedPayments.filter(
    (payment) => String(payment?.promo_code_snapshot || '').trim().toLowerCase() === code
  );
  const baselinePayments = validPeriod ? verifiedPayments.filter((payment) => {
    const date = dateKey(payment);
    return date >= baselineStart && date < startDate;
  }) : [];
  const amount = (payment) => num(payment?.paid_amount_snapshot ?? payment?.paid_amount ?? payment?.amount);
  const grossAmount = (payment) =>
    num(payment?.base_amount_snapshot ?? (amount(payment) + num(payment?.discount_amount_snapshot)));
  const net = campaignPayments.reduce((sum, payment) => sum + amount(payment), 0);
  const baseNet = baselinePayments.reduce((sum, payment) => sum + amount(payment), 0);
  const signups = uniqueSignupCount(campaignPayments);
  const baseSignups = uniqueSignupCount(baselinePayments);
  const arpu = signups ? Math.round(net / signups) : 0;
  const baseArpu = baseSignups ? Math.round(baseNet / baseSignups) : 0;
  const discount = campaignPayments.reduce((sum, payment) => sum + num(payment?.discount_amount_snapshot), 0);
  const gross = campaignPayments.reduce((sum, payment) => sum + grossAmount(payment), 0);
  const delta = (current, baseline) =>
    baseline > 0 ? Math.round(((current - baseline) / baseline) * 100) : current > 0 ? 100 : 0;
  const signupsDelta = delta(signups, baseSignups);
  const netDelta = delta(net, baseNet);
  const arpuDelta = delta(arpu, baseArpu);
  const isExpired = endDate && endDate < today();
  const isUpcoming = startDate && startDate > today();
  const badge = isExpired ? 'Expired' : isUpcoming ? 'Upcoming' : net >= baseNet ? 'Win' : 'Below baseline';
  const tone = isExpired || isUpcoming ? 'amber' : net >= baseNet ? 'green' : 'red';
  const formatDate = (value) => value
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Rangoon' })
      .format(new Date(`${value}T00:00:00`))
    : '—';

  return {
    dates: `${formatDate(startDate)} – ${formatDate(endDate)}`,
    badge,
    tone,
    signups,
    baseSignups,
    deltaSignups: `${signupsDelta > 0 ? '+' : ''}${signupsDelta}%`,
    upSignups: signupsDelta >= 0,
    net,
    baseNet,
    deltaNet: `${netDelta > 0 ? '+' : ''}${netDelta}%`,
    upNet: netDelta >= 0,
    arpu,
    baseArpu,
    deltaArpu: `${arpuDelta > 0 ? '+' : ''}${arpuDelta}%`,
    upArpu: arpuDelta >= 0,
    discount,
    pct: `${gross ? ((discount / gross) * 100).toFixed(1) : '0.0'}% of Gross`,
    verdict: `${signups} promotion sign-ups generated ${money(net)} MMK in verified payments.`,
  };
}

export default function DashboardPage() {
  const { data } = useData();
  const { user } = useAuth();
  const [backendData, setBackendData] = useState(null);

  useEffect(() => {
    let active = true;
    fetchDashboardBackendData()
      .then((result) => {
        if (active) setBackendData(result);
      })
      .catch((error) => {
        console.error('Could not load Dashboard data from the backend.', error);
      });

    return () => {
      active = false;
    };
  }, []);

  const dashboardData = backendData ? { ...data, ...backendData } : data;

  const roleLower = norm(user?.role);
  const isAdmin = roleLower === 'admin';
  const isAccountant = roleLower === 'accountant';
  const isFinanceView = isAdmin || isAccountant;

  const todayStr = today() || '2026-12-22';
  const monthStr = todayStr.slice(0, 7);
  const yearStr = todayStr.slice(0, 4);
  const firstName = (user?.name || 'there').trim().split(/\s+/)[0] || 'there';

  const makeFilter = (mode = 'day') => ({
    mode,
    day: todayStr,
    month: monthStr,
    year: YEARS.includes(yearStr) ? yearStr : '2026',
  });

  const [revFilter, setRevFilter] = useState(() => makeFilter('day'));
  const [expFilter, setExpFilter] = useState(() => makeFilter('year'));
  const [netFilter, setNetFilter] = useState(() => makeFilter('day'));
  const [pendingFilter, setPendingFilter] = useState(() => makeFilter('day'));
  const [chartFilter, setChartFilter] = useState(() => makeFilter('day'));
  const [plansFilter, setPlansFilter] = useState(() => makeFilter('day'));
  const [promoCode, setPromoCode] = useState('');
  const [sheetType, setSheetType] = useState(null);

  useEffect(() => {
    if (!sheetType) return;
    const onKey = (e) => e.key === 'Escape' && setSheetType(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheetType]);

  const payments = Array.isArray(dashboardData?.payments) ? dashboardData.payments : [];
  const expenses = Array.isArray(dashboardData?.expenses) ? dashboardData.expenses : [];
  const members = Array.isArray(dashboardData?.members) ? dashboardData.members : [];
  const attendance = Array.isArray(dashboardData?.attendance) ? dashboardData.attendance : [];
  const subscriptions = Array.isArray(dashboardData?.subscriptions) ? dashboardData.subscriptions : [];
  const bookings = Array.isArray(dashboardData?.bookings) ? dashboardData.bookings : [];

  const verifiedPayments = useMemo(
    () =>
      payments.filter(
        (p) =>
          ['verified', 'approved'].includes(norm(p?.verification_status)) &&
          ['paid', 'partial'].includes(norm(p?.status))
      ),
    [payments]
  );

  const pendingPayments = useMemo(
    () => payments.filter((p) => ['pending', 'flagged', ''].includes(norm(p?.verification_status))),
    [payments]
  );

  const unsettledPayments = useMemo(
    () => payments.filter((p) => ['pending', 'partial'].includes(norm(p?.status)) && num(p?.remaining_amount) > 0),
    [payments]
  );

  const activeMembers = useMemo(
    () => members.filter((m) => norm(m?.status) === 'active').length,
    [members]
  );

  const checkedIn = useMemo(() => attendance.filter((a) => !a?.check_out_at).length, [attendance]);

  const expiring7d = useMemo(() => {
    const start = new Date(`${todayStr}T00:00:00`).getTime();
    return subscriptions.filter((s) => {
      const end = String(s?.end_date || '').slice(0, 10);
      if (!end || end < todayStr) return false;
      const diff = (new Date(`${end}T00:00:00`).getTime() - start) / 86400000;
      return diff <= 7;
    });
  }, [subscriptions, todayStr]);

  const calcSlice = (filter) => {
    const revRows = verifiedPayments.filter((p) => matchFilter(p, filter));
    const rev = revRows.reduce((s, p) => s + num(p?.paid_amount ?? p?.amount), 0);
    const exp = expenses.filter((e) => matchFilter(e, filter)).reduce((s, e) => s + num(e?.amount), 0);
    const pending = pendingPayments
      .filter((p) => matchFilter(p, filter))
      .reduce((s, p) => s + num(p?.paid_amount ?? p?.amount), 0);
    const mix = revRows.reduce(
      (acc, p) => {
        const t = norm(p?.payment_type);
        if (t.includes('daily')) acc[1] += num(p?.paid_amount ?? p?.amount);
        else if (t.includes('class')) acc[2] += num(p?.paid_amount ?? p?.amount);
        else acc[0] += num(p?.paid_amount ?? p?.amount);
        return acc;
      },
      [0, 0, 0]
    );
    const label = filter.mode === 'day' ? filter.day : filter.mode === 'month' ? filter.month : `Year ${filter.year}`;
    return { rev, exp, net: rev - exp, pending, mix, label };
  };

  const revSlice = useMemo(() => calcSlice(revFilter), [verifiedPayments, expenses, pendingPayments, revFilter]);
  const expSlice = useMemo(() => calcSlice(expFilter), [verifiedPayments, expenses, pendingPayments, expFilter]);
  const netSlice = useMemo(() => calcSlice(netFilter), [verifiedPayments, expenses, pendingPayments, netFilter]);
  const pendingSlice = useMemo(() => calcSlice(pendingFilter), [verifiedPayments, expenses, pendingPayments, pendingFilter]);
  const chartSlice = useMemo(() => calcSlice(chartFilter), [verifiedPayments, expenses, pendingPayments, chartFilter]);
  const plansSlice = useMemo(() => calcSlice(plansFilter), [verifiedPayments, expenses, pendingPayments, plansFilter]);

  const capacity = 80;
  const occupied = Math.min(capacity, checkedIn || 0);
  const occPct = Math.round((occupied / capacity) * 100);
  const gaugeRadius = 34;
  const gaugeCirc = 2 * Math.PI * gaugeRadius;
  const gaugeDash = (occPct / 100) * gaugeCirc;

  const totalUnsettled = unsettledPayments.reduce((s, p) => s + num(p?.remaining_amount), 0);

  const planRows = useMemo(() => {
    const baseUsers = [
      Math.max(1, Math.round(activeMembers * 0.14)),
      Math.max(1, Math.round(activeMembers * 0.26)),
      Math.max(1, Math.round(activeMembers * 0.22)),
      Math.max(1, Math.round(checkedIn * 0.35)),
      Math.max(1, Math.round(bookings.length * 0.4)),
    ];
    return PLAN_NAMES.map((name, i) => ({
      name,
      color: PLAN_COLORS[i],
      users: baseUsers[i],
      revenue: Math.round((plansSlice.rev / 5) * (i === 2 ? 1.55 : 0.86)),
    }));
  }, [activeMembers, checkedIn, bookings.length, plansSlice.rev]);

  const promotions = Array.isArray(dashboardData?.promotions) ? dashboardData.promotions : [];
  const selectedPromotion = promotions.find((item) => item?.code === promoCode) || promotions[0] || null;
  const selectedPromoCode = selectedPromotion?.code || '';
  const promo = selectedPromotion
    ? buildPromotionPerformance(selectedPromotion, verifiedPayments)
    : null;

  const sheetData = useMemo(() => {
    if (sheetType === 'payments') {
      return {
        title: 'Verified Payments',
        headers: ['Receipt', 'Payer', 'Method', 'Amount'],
        rows: verifiedPayments.slice(0, 12).map((p) => [
          p.receipt_no || p.id,
          p.payer_name || p.member_name || '—',
          p.payment_method || '—',
          money(num(p.paid_amount ?? p.amount)),
        ]),
      };
    }
    if (sheetType === 'expenses') {
      return {
        title: 'Expenses',
        headers: ['Ref', 'Category', 'Date', 'Amount'],
        rows: expenses.slice(0, 12).map((e) => [
          e.reference_no || e.id,
          e.category || 'General',
          dateKey(e) || '—',
          money(num(e.amount)),
        ]),
      };
    }
    if (sheetType === 'pending') {
      return {
        title: 'Pending Verification',
        headers: ['Receipt', 'Payer', 'Status', 'Amount'],
        rows: pendingPayments.slice(0, 12).map((p) => [
          p.receipt_no || p.id,
          p.payer_name || p.member_name || '—',
          p.verification_status || 'pending',
          money(num(p.paid_amount ?? p.amount)),
        ]),
      };
    }
    if (sheetType === 'unsettled') {
      return {
        title: 'Unsettled Balances',
        headers: ['Receipt', 'Member', 'Status', 'Due'],
        rows: unsettledPayments.slice(0, 12).map((p) => [
          p.receipt_no || p.id,
          p.payer_name || p.member_name || '—',
          p.status || 'partial',
          money(num(p.remaining_amount)),
        ]),
      };
    }
    if (sheetType === 'expiring') {
      return {
        title: 'Expiring Subscriptions (≤ 7d)',
        headers: ['Member', 'Plan', 'Expires', 'Status'],
        rows: expiring7d.map((s) => {
          const m = members.find((item) => item?.id === s?.member_id);
          return [m?.full_name || 'Member', s.plan_name_snapshot || 'Membership', s.end_date, 'Expiring'];
        }),
      };
    }
    return null;
  }, [sheetType, verifiedPayments, expenses, pendingPayments, unsettledPayments, expiring7d, members]);

  const finCards = [
    { key: 'rev', title: 'Verified Revenue', tag: 'Verified', tone: 'green', filter: revFilter, setFilter: setRevFilter, slice: revSlice, value: revSlice.rev, sheet: 'payments', action: 'Details →', accent: false },
    { key: 'exp', title: 'Verified Expense', tag: 'Receipted', tone: 'red', filter: expFilter, setFilter: setExpFilter, slice: expSlice, value: expSlice.exp, sheet: 'expenses', action: 'Details →', accent: false },
    { key: 'net', title: 'Net Profit', tag: 'KPI', tone: 'accent', filter: netFilter, setFilter: setNetFilter, slice: netSlice, value: netSlice.net, sheet: null, action: 'Rev − Exp', accent: true },
    { key: 'pending', title: 'Pending Verify', tag: 'Queue', tone: 'amber', filter: pendingFilter, setFilter: setPendingFilter, slice: pendingSlice, value: pendingSlice.pending, sheet: 'pending', action: 'Queue →', accent: false },
  ];

  return (
    <div className="exec-page">
      <PageHeader
        eyebrow={isAccountant ? 'ACCOUNTING & RECONCILIATION' : isAdmin ? 'EXECUTIVE OVERVIEW' : 'YOUR GYM. AT A GLANCE.'}
        title={isAccountant ? 'Accounting Overview' : 'Executive Overview'}
        description={`Welcome back, ${firstName}. Pick Day · Month · Year per section to inspect exact results.`}
      />

      <OperationsSection
        occupied={occupied}
        capacity={capacity}
        occPct={occPct}
        activeMembers={activeMembers}
        members={members}
        gaugeRadius={gaugeRadius}
        gaugeDash={gaugeDash}
        gaugeCirc={gaugeCirc}
        user={user}
        checkedIn={checkedIn}
        totalUnsettled={totalUnsettled}
        unsettledPayments={unsettledPayments}
        expiring7d={expiring7d}
        setSheetType={setSheetType}
      />
      <FinancialSection isFinanceView={isFinanceView} finCards={finCards} setSheetType={setSheetType} />
      <AnalyticsSection
        isFinanceView={isFinanceView}
        chartFilter={chartFilter}
        setChartFilter={setChartFilter}
        chartSlice={chartSlice}
        plansFilter={plansFilter}
        setPlansFilter={setPlansFilter}
        planRows={planRows}
        user={user}
      />
      <PromotionSection isFinanceView={isFinanceView} promoCode={selectedPromoCode} setPromoCode={setPromoCode} promo={promo} promotions={promotions} />
      <FollowUpSection isFinanceView={isFinanceView} user={user} expiring7d={expiring7d} members={members} />
      <DetailSheet sheetData={sheetData} setSheetType={setSheetType} />
    </div>
  );
}
