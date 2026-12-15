// import { useMemo, useState } from 'react';
// import './HistoryTable.css';

// const CATEGORIES = [
//   { key: 'all', label: 'All' },
//   { key: 'plans', label: 'Membership Plans' },
//   { key: 'daily_passes', label: 'Daily Passes' },
//   { key: 'promotions', label: 'Promotions' },
//   { key: 'classes', label: 'Classes' },
// ];

// export default function HistoryTable({
//   changeLogs = [],
//   salesSnapshots = [],
//   loading = false,
// }) {
//   const [category, setCategory] = useState('all');
//   const [view, setView] = useState('history'); // 'history' | 'sales'
//   const [search, setSearch] = useState('');

//   const filteredLogs = useMemo(() => {
//     const q = search.trim().toLowerCase();
//     return changeLogs.filter((log) => {
//       if (category !== 'all' && log.category !== category) return false;
//       if (!q) return true;
//       return (
//         String(log.itemCodeOrId || '').toLowerCase().includes(q) ||
//         String(log.itemName || '').toLowerCase().includes(q) ||
//         String(log.action || '').toLowerCase().includes(q) ||
//         String(log.detail || '').toLowerCase().includes(q)
//       );
//     });
//   }, [changeLogs, category, search]);

//   const filteredSales = useMemo(() => {
//     const q = search.trim().toLowerCase();
//     return salesSnapshots.filter((row) => {
//       if (category !== 'all') {
//         if (category === 'promotions' && !row.promo_code_snapshot) return false;
//         if (category !== 'promotions' && row.category !== category) return false;
//       }
//       if (!q) return true;
//       return (
//         String(row.receipt_no || '').toLowerCase().includes(q) ||
//         String(row.member_name || '').toLowerCase().includes(q) ||
//         String(row.plan_name_snapshot || '').toLowerCase().includes(q) ||
//         String(row.promo_code_snapshot || '').toLowerCase().includes(q)
//       );
//     });
//   }, [salesSnapshots, category, search]);

//   return (
//     <div className="ht-wrapper">
//       <div className="ht-toolbar">
//         <div className="ht-view-tabs">
//           <button
//             type="button"
//             className={`ht-btn ${view === 'history' ? 'is-active' : ''}`}
//             onClick={() => setView('history')}
//           >
//             Change History ({filteredLogs.length})
//           </button>
//           <button
//             type="button"
//             className={`ht-btn ${view === 'sales' ? 'is-active' : ''}`}
//             onClick={() => setView('sales')}
//           >
//             Sales Snapshots ({filteredSales.length})
//           </button>
//         </div>

//         <input
//           type="text"
//           className="ht-search"
//           placeholder="Search plan, tier, promo, member..."
//           value={search}
//           onChange={(e) => setSearch(e.target.value)}
//         />
//       </div>

//       <div className="ht-categories">
//         {CATEGORIES.map((tab) => (
//           <button
//             key={tab.key}
//             type="button"
//             className={`ht-chip ${category === tab.key ? 'is-active' : ''}`}
//             onClick={() => setCategory(tab.key)}
//           >
//             {tab.label}
//           </button>
//         ))}
//       </div>

//       {loading ? (
//         <div className="ht-card">
//           <p className="ht-empty">Loading history records...</p>
//         </div>
//       ) : view === 'history' ? (
//         <div className="ht-card">
//           <div className="ht-table-scroll">
//             <table className="ht-table">
//               <thead>
//                 <tr>
//                   <th>Date / Time</th>
//                   <th>Category</th>
//                   <th>Item</th>
//                   <th>Action</th>
//                   <th>Changes</th>
//                   <th>Effective Period</th>
//                 </tr>
//               </thead>
//               <tbody>
//                 {filteredLogs.length === 0 ? (
//                   <tr>
//                     <td colSpan="6" className="ht-empty">
//                       No history logs found.
//                     </td>
//                   </tr>
//                 ) : (
//                   filteredLogs.map((item) => (
//                     <tr key={item.id}>
//                       <td>{item.at || '—'}</td>
//                       <td>
//                         <span className="ht-badge">{item.category}</span>
//                       </td>
//                       <td>
//                         <strong>{item.itemName}</strong>{' '}
//                         <span className="ht-muted">({item.itemCodeOrId})</span>
//                       </td>
//                       <td>{item.action}</td>
//                       <td>{item.detail}</td>
//                       <td>{item.effectiveRange || '—'}</td>
//                     </tr>
//                   ))
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </div>
//       ) : (
//         <div className="ht-card">
//           <div className="ht-table-scroll">
//             <table className="ht-table">
//               <thead>
//                 <tr>
//                   <th>Paid At</th>
//                   <th>Receipt</th>
//                   <th>Member / Guest</th>
//                   <th>Item Snapshot</th>
//                   <th>Base Price</th>
//                   <th>Promo</th>
//                   <th>Discount</th>
//                   <th>Final Paid</th>
//                 </tr>
//               </thead>
//               <tbody>
//                 {filteredSales.length === 0 ? (
//                   <tr>
//                     <td colSpan="8" className="ht-empty">
//                       No sales snapshots found.
//                     </td>
//                   </tr>
//                 ) : (
//                   filteredSales.map((row) => (
//                     <tr key={row.id}>
//                       <td>{row.paid_at || '—'}</td>
//                       <td>{row.receipt_no || '—'}</td>
//                       <td>{row.member_name}</td>
//                       <td>
//                         <strong>{row.plan_name_snapshot}</strong>
//                       </td>
//                       <td>
//                         {Number(row.base_price_snapshot || 0).toLocaleString()}{' '}
//                         {row.currency || 'MMK'}
//                       </td>
//                       <td>
//                         {row.promo_code_snapshot ? (
//                           <span className="ht-badge">
//                             {row.promo_code_snapshot}
//                           </span>
//                         ) : (
//                           '—'
//                         )}
//                       </td>
//                       <td>
//                         {Number(row.discount_amount_snapshot || 0) > 0
//                           ? `-${Number(
//                               row.discount_amount_snapshot
//                             ).toLocaleString()} ${row.currency || 'MMK'}`
//                           : '0'}
//                       </td>
//                       <td>
//                         <strong>
//                           {Number(
//                             row.final_amount_snapshot || 0
//                           ).toLocaleString()}{' '}
//                           {row.currency || 'MMK'}
//                         </strong>
//                       </td>
//                     </tr>
//                   ))
//                 )}
//               </tbody>
//             </table>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }