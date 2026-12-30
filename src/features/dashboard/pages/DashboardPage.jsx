import { useState } from 'react';
import PopularClasses from '../components/PopularClasses';
import TablePagination from '../../../components/common/TablePagination';
import PageHeader from '../../../components/common/PageHeader';
import SummaryCard from '../components/SummaryCard';
import { FinancialSection } from '../components/DashboardSections';
import IncomeChart from '../components/IncomeChart';
import Icon from '../../../components/ui/Icon';
import Badge from '../../../components/ui/Badge';
import { useAuth } from '../../auth/hooks/useAuth';
import { canAccess } from '../../../config/permissions';
import formatDateTime from '../../../utils/formatDateTime';
import { useDashboardQuery } from '../hooks/dashboardQueries';
import './DashboardPage.css';

export default function DashboardPage() {
  const [followupPage, setFollowupPage] = useState(1);
  const { user, withAccessToken, sessionVersion } = useAuth();
  const query = useDashboardQuery({ withAccessToken, sessionVersion });
  const data = query.data;
  const followUps = data?.subscriptions?.followUps || [];
  const followupPages = Math.max(1, Math.ceil(followUps.length / 5));
  const safeFollowupPage = Math.min(followupPage, followupPages);
  const visibleFollowUps = followUps.slice((safeFollowupPage - 1) * 5, safeFollowupPage * 5);
  const shortcuts = [
    ['attendance', 'Member check-in', 'Record arrivals and departures.'],
    ['classes', 'Class schedule', 'View upcoming sessions.'],
    ['members', 'Members', 'View member profiles.'],
    ['bookings', 'Bookings', 'Review class reservations.'],
    ['class-attendance', 'Class attendance', 'Review attendance for your classes.'],
    ['payments', 'Payments', 'Review payments and receipts.'],
    ['reports', 'Financial reports', 'Review income and expenses.'],
  ].filter(([feature]) => canAccess(user.role, feature)).slice(0, 3);
  return <>
    <PageHeader title="Let’s make today stronger." description={'Welcome back, ' + (user.name || user.fullName || 'team').split(' ')[0] + '. Here’s what’s happening at your gym.'}><span className="date-chip"><Icon name="subscriptions" size={17}/>{new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Rangoon'}).format(new Date())}</span>{canAccess(user.role,'members')&&<a href="#/members" className="button primary"><Icon name="plus" size={17}/>{canAccess(user.role, 'members', 'create') ? 'Manage members' : 'View members'}</a>}</PageHeader>
    <section className="welcome-banner"><div><div className="eyebrow">CONSISTENCY CREATES GREATNESS</div><h2>More than a gym.<br/>A place to <em>become more.</em></h2><p>Keep your community moving, one strong day at a time.</p><a className="button primary" href={'#/' + shortcuts[0][0]}>{shortcuts[0][1]}</a></div><div className="weight-art" aria-hidden="true"><div className="weight-ring ring-one"/><div className="weight-ring ring-two"/><div className="weight-bar"/><div className="weight-plate plate-one"/><div className="weight-plate plate-two"/><div className="weight-plate plate-three"/><div className="weight-plate plate-four"/><span>STRONGER<br/>EVERY DAY.</span></div><span className="banner-edition">THE IRONPULSE STANDARD</span></section>
    {typeof withAccessToken !== 'function' ? <section className="panel"><p>Dashboard data requires a backend session.</p></section> : query.isPending ? <section className="panel" role="status">Loading dashboard…</section> : query.isError ? <section className="panel" role="alert"><p>Dashboard data could not be loaded.</p><button type="button" className="button" onClick={() => query.refetch()}>Retry</button></section> : data && <>
      <div className="stats-grid dashboard-stats">
        {data.members && <SummaryCard title="Active members" value={data.members.active} detail={`${data.members.registered} total community members`} icon="members"/>}
        {data.classes?.scheduled !== undefined && <SummaryCard title="Classes scheduled" value={data.classes.scheduled} detail="Upcoming scheduled classes" icon="classes" accent/>}
        {data.attendance && <SummaryCard title="Currently in the gym" value={data.attendance.currentlyCheckedIn} detail="Members checked in now" icon="attendance"/>}
        {user.role === 'Trainer' && data.classes && <SummaryCard title="Active bookings" value={data.classes.activeBookings} detail="Your upcoming scheduled classes" icon="attendance"/>}
        {data.subscriptions && <SummaryCard title="Expiring soon" value={data.subscriptions.expiringMembers} detail="Members with memberships ending in the next 7 days" icon="subscriptions"/>}
      </div>
      <div className="dashboard-grid">
        {data.finance && canAccess(user.role, 'reports') ? <FinancialSection withAccessToken={withAccessToken} /> : <section className="panel"><div className="panel-heading"><div><h2>Keep the momentum going</h2><p>A good day starts with a clear plan.</p></div><Icon name="trainers"/></div><div className="workflow-links">{shortcuts.map(([id,title,desc])=><a key={id} href={'#/'+id}><span className="stat-icon"><Icon name={id}/></span><div><strong>{title}</strong><p>{desc}</p></div><Icon name="chevron"/></a>)}</div></section>}
        {data.finance?.status === 'available' && canAccess(user.role, 'reports') && <IncomeChart finance={data.finance} />}
        {data.classes && <PopularClasses classes={data.classes}/>}
      </div>
      {data.subscriptions && <section className="panel"><div className="panel-heading"><div><h2>Memberships to follow up</h2><p>A timely reminder keeps progress on track.</p></div><a className="text-button" href="#/subscriptions">All subscriptions</a></div><div className="table-scroll"><table><thead><tr><th>Member</th><th>Membership plan</th><th>Expires on</th><th>Status</th><th>Subscription</th></tr></thead><tbody>{visibleFollowUps.map(s=><tr key={s.subscriptionId}><td><span className="person"><span className="avatar">{s.memberName?.slice(0,2)}</span><strong>{s.memberName}</strong></span></td><td>{s.planName || '—'}</td><td>{formatDateTime(s.endDate)}</td><td><Badge>Expiring soon</Badge></td><td className="reference">{s.subscriptionCode || s.subscriptionId}</td></tr>)}</tbody></table><TablePagination page={safeFollowupPage} total={followUps.length} onPageChange={setFollowupPage} />{!data.subscriptions.followUps.length&&<div className="empty-state">No memberships expire in the next 7 days.</div>}{data.subscriptions.hasMore&&<p>Showing the first 10 memberships. View all subscriptions for more.</p>}</div></section>}
    </>}
  </>;
}
