import {useRef,useState} from 'react';
import {DataContext} from './dataContext';
import {migrateData,applyWorkflow} from './model.js';
import { authenticatedFetch } from '../features/auth/api/backendAuth';

const API_BASE =
  (typeof import.meta !== 'undefined' &&
    (import.meta.env?.VITE_API_URL || import.meta.env?.VITE_API_BASE_URL)) ||
  '/api';
export function DataProvider({children}) {
 const [data,setData]=useState(()=>{try{return migrateData(JSON.parse(localStorage.getItem('ironpulse-data-v2')||localStorage.getItem('ironpulse-data-v1')||'null'))}catch{return migrateData(null)}});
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
      (row?.member_id != null &&
        r?.member_id != null &&
        String(r.member_id) === String(row.member_id)) ||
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
async function updateMember(memberId, patch) {
  if (!patch || typeof patch !== 'object') return current.current;
  const targetId = memberId ?? patch?.member_id ?? patch?.id;
  if (!targetId) throw new Error('Missing memberId');

  const isStatusOnly =
    Object.keys(patch).length === 1 &&
    Object.prototype.hasOwnProperty.call(patch, 'status');

  const url = isStatusOnly
    ? `${API_BASE}/members/${encodeURIComponent(targetId)}/status`
    : `${API_BASE}/members/${encodeURIComponent(targetId)}`;

  const res = await authenticatedFetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      json?.message || json?.error || `Failed to update member (${res.status})`
    );
  }

  const savedMember = json?.member || json?.data || patch;
  return save('members', {
    ...patch,
    ...savedMember,
    id: savedMember?.id ?? patch?.id ?? targetId,
    member_id: savedMember?.member_id ?? patch?.member_id ?? targetId,
  });
}
 function workflow(action,values,user){return update(old=>applyWorkflow(old,action,values,user))}
 return <DataContext.Provider value={{data,save,update,updateMember,workflow,storageError}}>{children}</DataContext.Provider>;
}
