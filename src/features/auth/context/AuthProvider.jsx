import {useEffect, useState} from 'react';
import {AuthContext} from './authContext';
import {clearBackendAccessToken, loginToBackend, logoutFromBackend, restoreBackendSession} from '../api/backendAuth';
export default function AuthProvider({children}) {
 const [user,setUser]=useState(null);
 const [authReady,setAuthReady]=useState(false);
 useEffect(()=>{
  if(!sessionStorage.getItem('ironpulse-user-v1')){
   setAuthReady(true);
   return undefined;
  }
  let active=true;
  restoreBackendSession()
   .then(restoredUser=>{if(active){sessionStorage.setItem('ironpulse-user-v1',JSON.stringify(restoredUser));setUser(restoredUser);}})
   .catch(()=>{clearBackendAccessToken();if(active){sessionStorage.removeItem('ironpulse-user-v1');setUser(null);}})
   .finally(()=>{if(active)setAuthReady(true);});
  return()=>{active=false;};
 },[]);
 async function login(email,password){
  const nextUser=await loginToBackend(email,password);
  sessionStorage.setItem('ironpulse-user-v1',JSON.stringify(nextUser));
  setUser(nextUser);
 }
 async function logout(){try{await logoutFromBackend();}finally{sessionStorage.removeItem('ironpulse-user-v1');setUser(null);}}
 const normalizedUser=user?{...user,id:user.userId,auth_id:user.userId,name:user.email,role:user.role?.name||user.role}:null;
 return <AuthContext.Provider value={{user:normalizedUser,login,logout,authReady}}>{children}</AuthContext.Provider>;
}
