import {useState} from 'react';
import {AuthContext} from './authContext';
import {useData} from '../../../lib/useData';
export default function AuthProvider({children}) {
 const {data,update}=useData();
 const [session,setSession]=useState(()=>{try{return JSON.parse(sessionStorage.getItem('ironpulse-session-v2'))}catch{return null}});
 const account=data.users.find(u=>u.id===session?.user_id&&u.status==='Active');
 const activeSession=data.auth_sessions.find(s=>s.id===session?.id&&!s.revoked_at&&s.expires_at>new Date().toISOString());
 const user=account&&activeSession&&account.role===session.role?{...account,name:account.email,auth_id:account.id}:null;
 function login(role){
  const account=data.users.find(u=>u.role===role&&u.status==='Active');
  if(!account)throw new Error('No active account for this role.');
  const next={id:crypto.randomUUID(),user_id:account.id,role,created_at:new Date().toISOString(),expires_at:new Date(Date.now()+8*60*60*1000).toISOString(),revoked_at:null};
  sessionStorage.setItem('ironpulse-session-v2',JSON.stringify(next));
  update(old=>({...old,auth_sessions:[next,...old.auth_sessions.map(s=>s.id===session?.id?{...s,revoked_at:new Date().toISOString()}:s)]}));
  setSession(next);
 }
 function logout(){update(old=>({...old,auth_sessions:old.auth_sessions.map(s=>s.id===session?.id?{...s,revoked_at:new Date().toISOString()}:s)}));sessionStorage.removeItem('ironpulse-session-v2');setSession(null)}
 return <AuthContext.Provider value={{user,login,logout}}>{children}</AuthContext.Provider>;
}
