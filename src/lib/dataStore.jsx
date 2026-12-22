import {useRef,useState} from 'react';
import {DataContext} from './dataContext';
import {migrateData,applyWorkflow} from './model.js';
import { API_BASE_URL } from '../config/env.js';

function loadData() {
  const demoMode = import.meta.env.DEV && !API_BASE_URL && !import.meta.env.VITE_API_URL;
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem('ironpulse-data-v2') || localStorage.getItem('ironpulse-data-v1') || 'null');
  } catch {
    // Start with a fresh store if the saved data cannot be read.
  }
  return migrateData(saved, { demoMode });
}

export function DataProvider({children}) {
 const [data,setData]=useState(loadData);
 const [storageError,setStorageError]=useState('');
 const current=useRef(data);
 function update(fn){const next=fn(current.current);try{localStorage.setItem('ironpulse-data-v2',JSON.stringify(next))}catch{setStorageError('Browser storage is unavailable. Changes will last only for this session.')}current.current=next;setData(next);return next}
 function save(key, row) {
  if (!row || typeof row !== 'object') return current.current;
  const now = new Date().toISOString();
  return update((old) => {
    const list = Array.isArray(old?.[key]) ? old[key] : [];
    const matchesRow = (r) =>
      (row?.id != null && r?.id != null && String(r.id) === String(row.id)) ||
      (row?.payment_id != null &&
        r?.payment_id != null &&
        String(r.payment_id) === String(row.payment_id));
    const exists = list.some(matchesRow);
    return {
      ...old,
      [key]: exists
        ? list.map((r) =>
            matchesRow(r) ? { ...r, ...row, updated_at: now } : r
          )
        : [
            {
              ...row,
              id: row?.id || row?.payment_id || crypto.randomUUID(),
              created_at: now,
              updated_at: now,
            },
            ...list,
          ],
    };
  });
}
 function workflow(action,values,user){return update(old=>applyWorkflow(old,action,values,user))}
 return <DataContext.Provider value={{data,save,update,workflow,storageError}}>{children}</DataContext.Provider>;
}
