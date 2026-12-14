import {useState} from 'react';
import ResourcePage from '../../../components/common/ResourcePage';
import {useData} from '../../../lib/useData';
import {useAuth} from '../../auth/hooks/useAuth';
import Badge from '../../../components/ui/Badge';
import {canAccess,canCreate} from '../../../config/permissions';
export default function ClassSchedulePage(){
 const {data,workflow}=useData();const {user}=useAuth();const [error,setError]=useState('');
 const canBook=canCreate(user.role,'bookings');const canCancelBooking=canAccess(user.role,'bookings','cancel');const canRecordAttendance=canCreate(user.role,'attendance');
 function run(action,values){try{workflow(action,values,user);setError('');return true}catch(e){setError(e.message);return false}}
 function book(e){e.preventDefault();if(run('book',Object.fromEntries(new FormData(e.currentTarget))))e.currentTarget.reset()}
 return <><ResourcePage resource="classes"/><section className="panel booking-panel"><div className="panel-heading"><div><h2>Class bookings</h2><p>Reception records bookings and attendance for confirmed classes.</p></div></div>
 {canBook&&<form className="inline-form" onSubmit={book}><label>Class<select name="class_id" required defaultValue=""><option value="" disabled>Select a class</option>{data.classes.filter(c=>c.status==='Scheduled').map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Member<select name="member_id" required defaultValue=""><option value="" disabled>Select a member</option>{data.members.filter(m=>m.status==='Active').map(m=><option key={m.id} value={m.id}>{m.full_name}</option>)}</select></label><button className="button primary">Book class</button></form>}
 {error&&<p role="alert" className="alert">{error}</p>}<div className="table-scroll"><table><thead><tr><th>Class</th><th>Member</th><th>Status</th><th>Attendance</th><th>Actions</th></tr></thead><tbody>{data.bookings.map(b=>{const attended=data.class_attendance.some(a=>a.booking_id===b.id);return <tr key={b.id}><td>{data.classes.find(c=>c.id===b.class_id)?.name}</td><td>{data.members.find(m=>m.id===b.member_id)?.full_name}</td><td><Badge>{b.status}</Badge></td><td>{attended?'Attended':'Not recorded'}</td><td>{b.status==='Booked'&&<>{canRecordAttendance&&<button className="text-button" disabled={attended} onClick={()=>run('classAttendance',{class_id:b.class_id,booking_id:b.id})}>Mark attended</button>}{canCancelBooking&&<button className="text-button" disabled={attended} onClick={()=>run('cancelBooking',{id:b.id})}>Cancel</button>}</>}</td></tr>})}</tbody></table></div></section></>
}
