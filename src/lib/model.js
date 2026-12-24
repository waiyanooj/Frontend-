import {seed} from './demoData.js';

export const roleRows = ['Admin','Receptionist','Trainer','Accountant'].map((name,i)=>({id:`ROLE-${i+1}`,name}));
const identity = value => typeof value === 'number' ? `US-${value}` : value;
export function migrateData(saved) {
  const data = Object.fromEntries(
    Object.entries(seed).map(([key, seededRows]) => {
      const savedRows = Array.isArray(saved?.[key]) ? saved[key] : [];
      const seededIds = new Set(
        seededRows.map((row) => String(row?.id ?? ''))
      );
      const rows = savedRows.filter(
        (row) => !seededIds.has(String(row?.id ?? ''))
      );
      return [
        key,
        key === 'users' && rows.length === 0
          ? structuredClone(seededRows)
          : rows,
      ];
    })
  );
  for(const key of ['auth_sessions','staff_work_attendance','daily_passes','class_attendance','staff_reports','notification_recipients','announcements']) data[key]=Array.isArray(saved?.[key])?saved[key]:[];
  data.roles=roleRows;
  data.schema_version=2;
  data.users=data.users.map(u=>({...u,role_id:u.role_id||roleRows.find(r=>r.name===u.role)?.id}));
  for(const key of ['subscriptions','payments','attendance','bookings']) data[key]=data[key].map(row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,['created_by','received_by','checked_in_by','checked_out_by','exception_authorized_by','booked_by','cancelled_by','attendance_recorded_by'].includes(k)?identity(v):v])));
  data.notifications=data.notifications.map(n=>({...n,recipient_auth_id:identity(n.recipient_auth_id)}));
  for(const n of data.notifications) if(n.recipient_auth_id&&!data.notification_recipients.some(r=>r.notification_id===n.id&&r.recipient_user_id===n.recipient_auth_id)) data.notification_recipients.push({id:`NR-${n.id}`,notification_id:n.id,recipient_user_id:n.recipient_auth_id,status:n.is_read?'Read':'Unread',read_at:n.read_at||null});
  for(const b of data.bookings) if(b.attended_at&&!data.class_attendance.some(a=>a.booking_id===b.id)) data.class_attendance.push({id:`CA-${b.id}`,class_id:b.class_id,member_id:b.member_id,booking_id:b.id,attendance_date:b.attended_at.slice(0,10),checked_in_at:b.attended_at,status:'Present',recorded_by:b.attendance_recorded_by||null});
  return data;
}

export function notify(data,{title,message,type='Announcement',target_role,report_id,related_class_id},actor) {
  const id=crypto.randomUUID();
  const recipients=data.users.filter(u=>u.status==='Active'&&(!target_role||u.role===target_role));
  return {...data,notifications:[{id,title,message,type,target_role,report_id,related_class_id,created_by_user_id:actor.id,created_at:new Date().toISOString()},...data.notifications],notification_recipients:[...recipients.map(u=>({id:crypto.randomUUID(),notification_id:id,recipient_user_id:u.id,status:'Unread',read_at:null})),...data.notification_recipients]};
}

export function applyWorkflow(data,action,values,actor) {
  const account=data.users.find(u=>u.id===actor?.id&&u.status==='Active');
  if(!account||account.role!==actor.role) throw new Error('An active account is required.');
  const permitted={submitReport:['Admin','Trainer','Receptionist','Accountant'],reviewReport:['Admin'],replyReport:['Admin','Trainer','Receptionist','Accountant'],ackAnnouncement:['Trainer','Receptionist','Accountant'],announce:['Admin'],sellPass:['Admin','Receptionist','Accountant'],staffAttendance:['Admin','Receptionist'],classAttendance:['Admin','Receptionist'],book:['Admin','Receptionist'],cancelBooking:['Admin','Receptionist']};
  if(!permitted[action]?.includes(actor.role)) throw new Error('Your role cannot perform this action.');
  const now=new Date().toISOString(); const id=crypto.randomUUID();
  if(action==='submitReport') {
    if(!values.title?.trim()||!values.content?.trim()) throw new Error('Enter a title and report details.');
    if(values.report_type==='ClassTimetable'&&!data.classes.some(c=>c.id===values.related_class_id)) throw new Error('Select a class timetable.');
    const report={...values,id,status:'Pending',submitted_by_user_id:actor.id,submitted_role:actor.role,created_at:now,replies:[],attachments:Array.isArray(values.attachments)?values.attachments:[],class_revision_snapshot:data.classes.find(c=>c.id===values.related_class_id)?.updated_at||null};
    return {...data,staff_reports:[report,...data.staff_reports]};
  }
  if(action==='reviewReport') {
    const report=data.staff_reports.find(r=>r.id===values.id);
    if(!report||report.status!=='Pending') throw new Error('This report is no longer pending.');
    if(!['Approved','Rejected','Needs Info'].includes(values.status)) throw new Error('Invalid review decision.');
    let next={...data,staff_reports:data.staff_reports.map(r=>r.id===report.id?{...r,status:values.status,reviewed_by_user_id:actor.id,reviewed_at:now}:r)};
    if(values.status==='Approved'&&report.report_type==='ClassTimetable') {
      const cls=data.classes.find(c=>c.id===report.related_class_id);
      if(!cls||cls.status==='Cancelled') throw new Error('The linked class is missing or cancelled.');
      if((cls.updated_at||null)!==report.class_revision_snapshot) throw new Error('This timetable changed after submission. Reject this report and submit the updated timetable.');
      next={...next,classes:next.classes.map(c=>c.id===cls.id?{...c,status:'Scheduled'}:c)};
    }
    return next;
  }
  if(action==='replyReport') {
    const report=data.staff_reports.find(r=>r.id===values.id);
    if(!report||!values.message?.trim()) throw new Error('Enter a reply for this report.');
    if(actor.role!=='Admin'&&report.submitted_by_user_id!==actor.id) throw new Error('You can only reply to your own report.');
    const reply={sender:actor.full_name||actor.name||actor.role,role:actor.role,message:values.message.trim(),at:now};
    return {...data,staff_reports:data.staff_reports.map(r=>r.id===report.id?{...r,replies:[...(r.replies||[]),reply],status:actor.role==='Admin'&&r.status==='Needs Info'?'Pending':r.status}:r)};
  }
  if(action==='ackAnnouncement') {
    const announcement=(data.announcements||[]).find(item=>item.id===values.id);
    if(!announcement||!((announcement.audiences||[]).includes('All Staff')||(announcement.audiences||[]).includes(actor.role))) throw new Error('This announcement is not assigned to your role.');
    const acks={...(announcement.acks||{}),[actor.id]:{at:now,note:values.note||''}};
    return {...data,announcements:data.announcements.map(item=>item.id===announcement.id?{...item,acks}:item)};
  }
  if(action==='announce') {
    if(!values.title?.trim()||!values.message?.trim()) throw new Error('Enter announcement title and message.');
    const previous=(data.announcements||[]).find(item=>item.id===values.id);
    const audiences=Array.isArray(values.audiences)?values.audiences:[values.target_role].filter(Boolean);
    if(!audiences.length) throw new Error('Choose at least one audience role.');
    const announcement=previous?{...previous,title:values.title.trim(),category:values.category||previous.category,audiences,effective_from:values.effective_from||previous.effective_from,versions:[...(previous.versions||[{version:1,body:previous.message,createdAt:previous.created_at,effectiveFrom:previous.effective_from}]),{version:(previous.versions?.at(-1)?.version||1)+1,body:values.message.trim(),effectiveFrom:values.effective_from||null,createdAt:now,createdBy:actor.id}],message:values.message.trim(),acks:{}}:{id,title:values.title.trim(),category:values.category||'Notice',audiences,effective_from:values.effective_from||null,versions:[{version:1,body:values.message.trim(),effectiveFrom:values.effective_from||null,createdAt:now,createdBy:actor.id}],message:values.message.trim(),acks:{},created_by_user_id:actor.id,created_at:now};
    return {...data,announcements:previous?data.announcements.map(item=>item.id===previous.id?announcement:item):[announcement,...(data.announcements||[])]};
  }
  if(action==='sellPass') {
    const pass=data.daily_passes.find(p=>p.id===values.daily_pass_id&&p.status==='Active');
    if(!pass||!(Number(pass.price)>0)) throw new Error('Select an active pass with a valid price.');
    if(!['Cash','BankTransfer','MobilePay'].includes(values.method)) throw new Error('Select a payment method.');
    if(!values.guest_name?.trim()) throw new Error('Enter the visitor name.');
    if(!values.idempotency_key) throw new Error('Payment reference is required.');
    if(data.payments.some(p=>p.idempotency_key===values.idempotency_key)) throw new Error('This payment was already recorded.');
    const payment={id,payment_type:'DailyPass',daily_pass_id:pass.id,pass_name_snapshot:pass.name,subscription_id:null,member_id:null,guest_name:values.guest_name,amount:Number(pass.price),currency:'MMK',provider:'Manual',method:values.method,paid_at:now,status:'Paid',received_by:actor.id,idempotency_key:values.idempotency_key,receipt_no:`RC-${id}`,print_count:0,receipt_printed:false};
    return {...data,payments:[payment,...data.payments]};
  }
  if(action==='staffAttendance') {
    if(!data.staff.some(s=>s.id===values.staff_id&&s.status==='Active')) throw new Error('Select an active staff member.');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(values.date)||!values.scheduled_in||!values.scheduled_out||values.scheduled_out<=values.scheduled_in) throw new Error('Enter a valid date and shift end after shift start.');
    if(data.staff_work_attendance.some(r=>r.staff_id===values.staff_id&&r.date===values.date)) throw new Error('Attendance already exists for this staff member and date.');
    if(values.actual_in&&values.actual_out&&values.actual_out<=values.actual_in) throw new Error('Clock-out must follow clock-in.');
    if(values.status!=='Absent'&&!values.actual_in) throw new Error('Clock-in is required for present or late staff.');
    if(!['Present','Late','Absent'].includes(values.status)) throw new Error('Invalid attendance status.');
    if(values.status==='Absent'&&(values.actual_in||values.actual_out)) throw new Error('Absent staff cannot have clock-in or clock-out times.');
    return {...data,staff_work_attendance:[{...values,id,recorded_by:actor.id},...data.staff_work_attendance]};
  }
  const cls=data.classes.find(c=>c.id===values.class_id);
  if(action==='book') {
    if(!cls||cls.status!=='Scheduled') throw new Error('Only confirmed classes can be booked.');
    if(!data.members.some(m=>m.id===values.member_id&&m.status==='Active')) throw new Error('Select an active member.');
    const bookings=data.bookings.filter(b=>b.class_id===cls.id&&b.status==='Booked');
    if(bookings.some(b=>b.member_id===values.member_id)) throw new Error('Member already booked.');
    if(bookings.length>=Number(cls.capacity)) throw new Error('This class is full.');
    return {...data,bookings:[{id,class_id:cls.id,member_id:values.member_id,status:'Booked',booked_at:now,booked_by:actor.id},...data.bookings]};
  }
  if(action==='cancelBooking') {
    const b=data.bookings.find(b=>b.id===values.id);
    if(!b||b.status!=='Booked'||data.class_attendance.some(a=>a.booking_id===b.id)) throw new Error('This booking cannot be cancelled.');
    return {...data,bookings:data.bookings.map(b=>b.id===values.id?{...b,status:'Cancelled',cancelled_at:now,cancelled_by:actor.id}:b)};
  }
  if(action==='classAttendance') {
    if(!cls||cls.status!=='Scheduled') throw new Error('Select a confirmed class.');
    const booking=values.booking_id?data.bookings.find(b=>b.id===values.booking_id&&b.class_id===cls.id&&b.status==='Booked'):null;
    if(values.booking_id&&!booking) throw new Error('Select a valid booking.');
    const member_id=booking?.member_id||values.member_id||null;
    if(member_id&&!data.members.some(m=>m.id===member_id&&m.status==='Active')) throw new Error('Select an active member.');
    if(member_id&&!booking&&data.bookings.some(b=>b.class_id===cls.id&&b.member_id===member_id&&b.status==='Booked')) throw new Error('This member has a booking. Mark attended from Class schedule.');
    if(!member_id&&!values.guest_name?.trim()) throw new Error('Enter the guest name.');
    if(data.class_attendance.some(a=>(booking&&a.booking_id===booking.id)||(member_id&&a.class_id===cls.id&&a.member_id===member_id))) throw new Error('Attendance already recorded.');
    const attendance=data.class_attendance.filter(a=>a.class_id===cls.id);
    const reserved=data.bookings.filter(b=>b.class_id===cls.id&&b.status==='Booked'&&!attendance.some(a=>a.booking_id===b.id));
    if(!booking&&attendance.length+reserved.length>=Number(cls.capacity)) throw new Error('No unreserved places remain.');
    return {...data,class_attendance:[{id,class_id:cls.id,member_id,booking_id:booking?.id||null,guest_name:member_id?null:values.guest_name,guest_phone:member_id?null:values.guest_phone,attendance_date:cls.starts_at.slice(0,10),checked_in_at:now,status:'Present',recorded_by:actor.id},...attendance,...data.class_attendance.filter(a=>a.class_id!==cls.id)]};
  }
  throw new Error('Unknown action.');
}
