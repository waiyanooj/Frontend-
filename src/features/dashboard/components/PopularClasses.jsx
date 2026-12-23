import {useState} from 'react';
import {useAuth} from '../../auth/hooks/useAuth';
import {canAccess} from '../../../config/permissions';
import './PopularClasses.css';

const colors = ['var(--accent)', '#d8e9ad', '#88ad55', '#b5bcae'];
export default function PopularClasses({classes}){
 const {user}=useAuth();const [selected,setSelected]=useState(null);
 const total=classes.activeBookings;
 const slices=classes.popular.map(c=>({id:c.classId,name:c.name,count:c.bookings}));
 if(classes.otherBookings>0)slices.push({id:'other',name:'Other classes',count:classes.otherBookings});
 const active=slices.find(c=>c.id===selected)||slices[0];
 const percent=count=>new Intl.NumberFormat('en',{maximumFractionDigits:1}).format(count/total*100);
 const segments=slices.map((c,i)=>({...c,color:colors[i],share:c.count/total*100,offset:slices.slice(0,i).reduce((sum,r)=>sum+r.count/total*100,0)}));
 return <section className="panel popular-classes"><div className="panel-heading"><div><h2>Popular classes</h2><p>Share of active class bookings</p></div>{canAccess(user.role,'classes')&&<a href="#/classes" className="text-button">View classes</a>}</div>
 {total?<><div className="popular-chart"><svg viewBox="0 0 220 220" role="img" aria-label={segments.map(c=>`${c.name}: ${percent(c.count)}%, ${c.count} bookings`).join('; ')}><circle className="popular-track" cx="110" cy="110" r="86"/>{segments.map(c=><circle key={c.id} cx="110" cy="110" r="86" pathLength="100" fill="none" stroke={c.color} strokeWidth={active.id===c.id?20:15} strokeDasharray={`${c.share} ${100-c.share}`} strokeDashoffset={-c.offset} transform="rotate(-90 110 110)" opacity={active.id===c.id?1:0.55}><title>{c.name}: {percent(c.count)}%</title></circle>)}</svg><div className="popular-center"><span>BOOKING SHARE</span><strong>{percent(active.count)}<small>%</small></strong><p>{active.name}</p></div></div>
 <div className="popular-legend" aria-label="Class booking shares">{segments.map(c=><button key={c.id} type="button" aria-pressed={active.id===c.id} className={active.id===c.id?'selected':''} onClick={()=>setSelected(c.id)}><i style={{background:c.color}}/><span><strong>{c.name}</strong><small>{c.count} booking{c.count===1?'':'s'}</small></span><b>{percent(c.count)}%</b></button>)}</div><p className="popular-note">{total} active booking{total===1?'':'s'} · Scheduled classes only</p></>:<div className="popular-empty"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="37" fill="none" stroke="var(--border)" strokeWidth="9"/></svg><h3>No bookings yet</h3><p>Class popularity will appear when members book a scheduled class.</p></div>}
 </section>;
}
