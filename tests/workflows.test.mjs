import {test} from 'node:test';
import assert from 'node:assert/strict';
import {migrateData,applyWorkflow} from '../src/lib/model.js';
import {canWrite} from '../src/config/permissions.js';
const actor=(d,role)=>d.users.find(u=>u.role===role);
test('migration preserves legacy data and resolves numeric identities without duplicate recipients',()=>{
 let d=migrateData(null);d.members[0].full_name='Preserve me';d.bookings[0].attended_at='2026-12-03T09:00:00Z';d.bookings[0].attendance_recorded_by=2;
 d=migrateData(d);assert.equal(d.members[0].full_name,'Preserve me');assert.equal(d.payments[0].received_by,'US-1');assert.equal(d.class_attendance[0].recorded_by,'US-2');assert.equal(d.class_attendance.length,1);
 const n=d.notification_recipients.length;d=migrateData(d);assert.equal(d.notification_recipients.length,n);assert.equal(d.class_attendance.length,1);
});
test('timetable review schedules class and fans out notification to receptionist only',()=>{
 let d=migrateData(null);d.classes[0].status='Draft';d=applyWorkflow(d,'submitReport',{title:'New timetable',content:'Please review',report_type:'ClassTimetable',related_class_id:'CL-1'},actor(d,'Trainer'));
 assert.equal(d.classes[0].status,'Draft');const report=d.staff_reports[0];assert.throws(()=>applyWorkflow(d,'reviewReport',{id:report.id,status:'Approved'},actor(d,'Trainer')));
 d=applyWorkflow(d,'reviewReport',{id:report.id,status:'Approved'},actor(d,'Admin'));assert.equal(d.classes[0].status,'Scheduled');assert.equal(d.staff_reports[0].status,'Approved');
 const n=d.notifications[0];assert.deepEqual(d.notification_recipients.filter(r=>r.notification_id===n.id).map(r=>r.recipient_user_id),['US-2']);assert.throws(()=>applyWorkflow(d,'reviewReport',{id:report.id,status:'Approved'},actor(d,'Admin')));
});
test('stale timetable approvals are rejected',()=>{
 let d=migrateData(null);d=applyWorkflow(d,'submitReport',{title:'Timetable',content:'Review',report_type:'ClassTimetable',related_class_id:'CL-1'},actor(d,'Trainer'));d.classes[0].updated_at='later';assert.throws(()=>applyWorkflow(d,'reviewReport',{id:d.staff_reports[0].id,status:'Approved'},actor(d,'Admin')),/changed/);
});
test('bookings enforce capacity and role; attendance is separate and blocks cancellation',()=>{
 let d=migrateData(null);const reception=actor(d,'Receptionist');d.classes[0].capacity=2;
 assert.throws(()=>applyWorkflow(d,'book',{class_id:'CL-1',member_id:'MB-1003'},reception),/full/);
 assert.throws(()=>applyWorkflow(d,'book',{class_id:'CL-2',member_id:'MB-1003'},actor(d,'Trainer')),/role/);
 d=applyWorkflow(d,'classAttendance',{class_id:'CL-1',booking_id:'BK-1'},reception);assert.equal(d.class_attendance.length,1);assert.equal(d.bookings[0].attended_at,undefined);
 assert.throws(()=>applyWorkflow(d,'classAttendance',{class_id:'CL-1',booking_id:'BK-1'},reception),/already/);
 assert.throws(()=>applyWorkflow(d,'cancelBooking',{id:'BK-1'},reception),/cannot/);
 assert.throws(()=>applyWorkflow(d,'classAttendance',{class_id:'CL-1',guest_name:'Guest'},reception),/places/);
 d=applyWorkflow(d,'classAttendance',{class_id:'CL-2',guest_name:'Guest'},reception);assert.equal(d.class_attendance[0].member_id,null);
});
test('pass payments use catalog price and reject repeat submission',()=>{
 let d=migrateData(null);d.daily_passes=[{id:'D1',name:'Trial',price:5000,status:'Active'}];const values={daily_pass_id:'D1',guest_name:'Visitor',method:'Cash',idempotency_key:'same',amount:1};
 d=applyWorkflow(d,'sellPass',values,actor(d,'Receptionist'));assert.equal(d.payments[0].amount,5000);assert.equal(d.payments[0].subscription_id,null);assert.ok(d.payments[0].receipt_no);assert.throws(()=>applyWorkflow(d,'sellPass',values,actor(d,'Receptionist')),/already/);
});
test('staff attendance disallows duplicate days and invalid times',()=>{
 let d=migrateData(null);const v={staff_id:'ST-1',date:'2026-12-07',scheduled_in:'09:00',scheduled_out:'17:00',actual_in:'2026-12-07T09:00',status:'Present'};
 d=applyWorkflow(d,'staffAttendance',v,actor(d,'Receptionist'));assert.throws(()=>applyWorkflow(d,'staffAttendance',v,actor(d,'Receptionist')),/already/);assert.throws(()=>applyWorkflow(d,'staffAttendance',{...v,date:'2026-12-08',actual_out:'2026-12-07T08:00'},actor(d,'Receptionist')),/follow/);
});
test('announcements have independent recipient state and operations fail closed',()=>{
 let d=migrateData(null);d=applyWorkflow(d,'announce',{title:'Notice',message:'New hours'},actor(d,'Admin'));const n=d.notifications[0];const recipients=d.notification_recipients.filter(r=>r.notification_id===n.id);assert.equal(recipients.length,4);recipients[0].status='Read';assert.equal(recipients[1].status,'Unread');
 assert.throws(()=>applyWorkflow(d,'announce',{title:'X',message:'Y'},actor(d,'Receptionist')));assert.throws(()=>applyWorkflow(d,'announce',{title:'X',message:'Y'},{id:'missing',role:'Admin'}));
 assert.equal(canWrite('Receptionist','classes'),false);assert.equal(canWrite('Trainer','class-attendance'),false);
});

test('backend mode keeps saved records without loading the demo catalog', () => {
  const demo = migrateData(null);
  const savedMember = { id: 'member-from-api', full_name: 'Saved' };
  const saved = { members: [demo.members[0], savedMember] };
  const data = migrateData(saved, { demoMode: false });
  assert.deepEqual(data.members, [savedMember]);
  assert.deepEqual(data.classes, []);
  assert.deepEqual(data.payments, []);
});
