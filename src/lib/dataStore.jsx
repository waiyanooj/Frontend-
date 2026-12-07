import {useRef,useState} from 'react';
import {DataContext} from './dataContext';
import {migrateData,applyWorkflow} from './model.js';
export function DataProvider({children}) {
 const [data,setData]=useState(()=>{try{return migrateData(JSON.parse(localStorage.getItem('ironpulse-data-v2')||localStorage.getItem('ironpulse-data-v1')||'null'))}catch{return migrateData(null)}});
 const [storageError,setStorageError]=useState('');
 const current=useRef(data);
 function update(fn){const next=fn(current.current);try{localStorage.setItem('ironpulse-data-v2',JSON.stringify(next))}catch{setStorageError('Browser storage is unavailable. Changes will last only for this session.')}current.current=next;setData(next);return next}
 function save(key,row){const now=new Date().toISOString();return update(old=>({...old,[key]:row.id?old[key].map(r=>r.id===row.id?{...r,...row,updated_at:now}:r):[{...row,id:crypto.randomUUID(),created_at:now,updated_at:now},...old[key]]}))}
 function workflow(action,values,user){return update(old=>applyWorkflow(old,action,values,user))}
 return <DataContext.Provider value={{data,save,update,workflow,storageError}}>{children}</DataContext.Provider>;
}
