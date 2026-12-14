import {useData} from '../../../lib/useData';
import {useAuth} from '../../auth/hooks/useAuth';
import PageHeader from '../../../components/common/PageHeader';
export default function NotificationListPage(){
 const {data,save}=useData();const {user}=useAuth();const recipients=data.notification_recipients.filter(r=>r.recipient_user_id===user.id);
 return <><PageHeader title="Notifications" description="Announcements and workflow updates for your account."/><section className="panel">{recipients.map(r=>{const n=data.notifications.find(n=>n.id===r.notification_id);if(!n)return null;return <div className={'notification '+(r.status==='Read'?'read':'')} key={r.id}><div><strong>{n.title||n.type}</strong><p>{n.message}</p>{n.related_class_id?<a href="#/classes">Open class schedule</a>:n.report_id&&<a href="#/staff-reports">Open reports</a>}</div><button className="text-button" disabled={r.status==='Read'} onClick={()=>save('notification_recipients',{...r,status:'Read',read_at:new Date().toISOString()})}>{r.status==='Read'?'Read':'Mark read'}</button></div>})}{!recipients.length&&<p className="empty-state">You’re all caught up.</p>}</section></>
}
