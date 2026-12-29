import {useRef,useState} from 'react';
import {DataContext} from './dataContext';
import {migrateData,applyWorkflow} from './model.js';

export function DataProvider({children}) {
 // Keep intermediate checkout records within this authenticated session.
 // Browser records from earlier backends can reuse the same numeric IDs.
 const [data,setData]=useState(() => migrateData(null, { demoMode: false }));
 const current=useRef(data);
 function update(fn) {
   const next = fn(current.current);
   current.current = next;
   setData(next);
   return next;
 }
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
 return <DataContext.Provider value={{data,save,update,workflow}}>{children}</DataContext.Provider>;
}
