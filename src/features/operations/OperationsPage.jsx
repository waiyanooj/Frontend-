import {useState} from 'react';
import {useData} from '../../lib/useData';
import {useAuth} from '../auth/hooks/useAuth';
import PageHeader from '../../components/common/PageHeader';
import ResourcePage from '../../components/common/ResourcePage';
import {canWrite} from '../../config/permissions';
import {today} from '../../utils/formatDateTime';
import AnnouncementsPage from './AnnouncementsPage';
import StaffReportsPage from './StaffReportsPage';
import './roleWorkflow.css';

const titles={'staff-attendance':'Staff work attendance','staff-reports':'Staff reports & approvals','class-attendance':'Class attendance','pass-sales':'Daily pass sales','announcements':'Announcements'};
export default function OperationsPage({feature}) {
 if(feature==='announcements') return <AnnouncementsPage/>;
 if(feature==='staff-reports') return <StaffReportsPage/>;
 const {data,workflow}=useData();const {user}=useAuth();const [error,setError]=useState('');const [message,setMessage]=useState('');
 const [paymentKey,setPaymentKey]=useState(()=>crypto.randomUUID());
 if(feature==='daily-passes')return <ResourcePage resource="daily_passes"/>;
 const writable=canWrite(user.role,feature);
 const select=(name,label,rows,optional=false)=><label>{label}<select name={name} required={!optional} defaultValue=""><option value="">{optional?'None':'Select'}</option>{rows.map(r=><option key={r.id} value={r.id}>{r.full_name||r.name||r.title||r.id}</option>)}</select></label>;
 const input=(name,label,type='text',required=true,value)=><label>{label}<input name={name} type={type} required={required} defaultValue={value}/></label>;
 function run(action,values){try{workflow(action,values,user);setError('');setMessage('Saved successfully.');return true}catch(e){setError(e.message);setMessage('');return false}}
 function submit(e){e.preventDefault();const v=Object.fromEntries(new FormData(e.currentTarget));const action={'staff-attendance':'staffAttendance','staff-reports':'submitReport','class-attendance':'classAttendance','pass-sales':'sellPass',announcements:'announce'}[feature];if(run(action,{...v,idempotency_key:paymentKey})){e.currentTarget.reset();setPaymentKey(crypto.randomUUID())}}
 const rows=feature==='staff-attendance'?data.staff_work_attendance:feature==='staff-reports'?data.staff_reports.filter(r=>user.role==='Admin'||r.submitted_by_user_id===user.id):feature==='class-attendance'?data.class_attendance:feature==='pass-sales'?data.payments.filter(p=>p.payment_type==='DailyPass'):data.notifications.filter(n=>n.type==='Announcement');
 const columns=feature==='staff-attendance'?['staff_id','date','scheduled_in','scheduled_out','actual_in','actual_out','status']:feature==='staff-reports'?['title','report_type','content','related_class_id','status']:feature==='class-attendance'?['class_id','member_id','guest_name','attendance_date','status']:feature==='pass-sales'?['receipt_no','pass_name_snapshot','guest_name','amount','method','paid_at']:['title','message','target_role','created_at'];
 function display(r,k){const key={staff_id:'staff',class_id:'classes',member_id:'members',related_class_id:'classes'}[k];const item=key&&data[key].find(x=>x.id===r[k]);return item?(item.full_name||item.name):String(r[k]??'—')}
 return <><PageHeader title={titles[feature]} description={feature==='staff-reports'?'Submit a report or timetable for administrator review.':feature==='pass-sales'?'Record a manual payment and issue a receipt for a daily or trial pass.':'Manage your gym’s daily operations.'}/>
 {error&&<p className="alert" role="alert">{error}</p>}{message&&<p className="success-message" role="status">{message}</p>}
 {writable&&<section className="panel operations-form"><form className="record-form" onSubmit={submit}>
 {feature==='staff-attendance'&&<>{select('staff_id','Staff',data.staff.filter(s=>s.status==='Active'))}{input('date','Date','date',true,today())}{input('scheduled_in','Shift starts','time')}{input('scheduled_out','Shift ends','time')}{input('actual_in','Clock-in','datetime-local',false)}{input('actual_out','Clock-out','datetime-local',false)}<label>Status<select name="status"><option>Present</option><option>Late</option><option>Absent</option></select></label>{input('notes','Notes','text',false)}</>}
 {feature==='staff-reports'&&<>{input('title','Title')}<label>Report type<select name="report_type"><option>General</option><option>ClassTimetable</option><option>Incident</option></select></label>{select('related_class_id','Related class',data.classes,true)}<label>Details<textarea name="content" required rows={4}/></label></>}
 {feature==='class-attendance'&&<>{select('class_id','Class',data.classes.filter(c=>c.status==='Scheduled'))}{select('member_id','Member (leave blank for guest)',data.members.filter(m=>m.status==='Active'),true)}{input('guest_name','Guest name','text',false)}{input('guest_phone','Guest phone','tel',false)}<p>For a booked member, use “Mark attended” on Class schedule. This form records unbooked members and guests.</p></>}
 {feature==='pass-sales'&&<>{select('daily_pass_id','Pass',data.daily_passes.filter(p=>p.status==='Active'))}{input('guest_name','Visitor name')}<label>Payment method<select name="method"><option>Cash</option><option>BankTransfer</option><option>MobilePay</option></select></label></>}
 {feature==='announcements'&&<>{input('title','Title')}<label>Message<textarea name="message" required rows={4}/></label><label>Audience<select name="target_role"><option value="">All active accounts</option>{data.roles.map(r=><option key={r.id}>{r.name}</option>)}</select></label></>}
 <button className="button primary">{feature==='pass-sales'?'Record payment':feature==='staff-reports'?'Submit for review':'Save'}</button></form></section>}
 <section className="panel"><div className="table-scroll"><table><thead><tr>{columns.map(k=><th key={k}>{k.replaceAll('_',' ')}</th>)}{['staff-reports','pass-sales'].includes(feature)&&<th>Action</th>}</tr></thead><tbody>{rows.map(r=><tr key={r.id}>{columns.map(k=><td key={k}>{display(r,k)}</td>)}{feature==='staff-reports'&&<td>{user.role==='Admin'&&r.status==='Pending'?<><button className="text-button" onClick={()=>run('reviewReport',{id:r.id,status:'Approved'})}>Approve</button><button className="text-button" onClick={()=>run('reviewReport',{id:r.id,status:'Rejected'})}>Reject</button></>:r.reviewed_at||'Pending review'}</td>}{feature==='pass-sales'&&<td><a className="text-button" href={'#/receipt?payment='+encodeURIComponent(r.id)}>View receipt</a></td>}</tr>)}</tbody></table>{!rows.length&&<p className="empty-state">No records yet.</p>}</div></section></>;
}
