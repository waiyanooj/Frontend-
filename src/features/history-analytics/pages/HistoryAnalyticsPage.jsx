// import { useCallback, useEffect, useState } from 'react';
// import { fetchHistoryAnalytics } from '../api/historyAnalytics.api';
// import HistoryTable from '../components/HistoryTable';
// import './HistoryAnalyticsPage.css';

// const EMPTY_SUMMARY = {
//   changeCount: 0,
//   transactionCount: 0,
//   promoRedemptions: 0,
//   grossAmount: 0,
//   totalDiscount: 0,
//   netRevenue: 0,
// };

// export default function HistoryAnalyticsPage() {
//   const [summary, setSummary] = useState(EMPTY_SUMMARY);
//   const [changeLogs, setChangeLogs] = useState([]);
//   const [salesSnapshots, setSalesSnapshots] = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [error, setError] = useState('');
//   const [fromDate, setFromDate] = useState('');
//   const [toDate, setToDate] = useState('');

//   const loadAnalytics = useCallback(async () => {
//     setLoading(true);
//     setError('');

//     try {
//       const payload = await fetchHistoryAnalytics({ fromDate, toDate });
//       setSummary({
//         ...EMPTY_SUMMARY,
//         ...(payload.summary || {}),
//       });
//       setChangeLogs(Array.isArray(payload.changeLogs) ? payload.changeLogs : []);
//       setSalesSnapshots(
//         Array.isArray(payload.salesSnapshots) ? payload.salesSnapshots : []
//       );
//     } catch (err) {
//       setError(err.message || 'Unable to fetch history analytics.');
//     } finally {
//       setLoading(false);
//     }
//   }, [fromDate, toDate]);

//   useEffect(() => {
//     loadAnalytics();
//   }, [loadAnalytics]);

//   const handleResetDates = () => {
//     setFromDate('');
//     setToDate('');
//   };

//   return (
//     <section className="hap-page">
//       <div className="hap-header">
//         <div>
//           <h1 className="hap-title">History &amp; Analytics</h1>
//           <p className="hap-subtitle">
//             Audit trail for plan, pass, and promotion changes alongside immutable sales snapshots.
//           </p>
//         </div>

//         <div className="hap-filters">
//           <input
//             type="date"
//             className="hap-date-input"
//             value={fromDate}
//             onChange={(e) => setFromDate(e.target.value)}
//             aria-label="From date"
//           />
//           <input
//             type="date"
//             className="hap-date-input"
//             value={toDate}
//             onChange={(e) => setToDate(e.target.value)}
//             aria-label="To date"
//           />
//           {(fromDate || toDate) && (
//             <button
//               type="button"
//               className="hap-reset-btn"
//               onClick={handleResetDates}
//             >
//               Reset
//             </button>
//           )}
//           <button
//             type="button"
//             className="hap-refresh-btn"
//             onClick={loadAnalytics}
//             disabled={loading}
//           >
//             {loading ? 'Refreshing...' : 'Refresh'}
//           </button>
//         </div>
//       </div>

//       {error && (
//         <div className="hap-error" role="alert">
//           {error}
//         </div>
//       )}

//       <div className="hap-kpi-grid">
//         <div className="hap-kpi-card">
//           <span className="hap-kpi-label">Audit Log Entries</span>
//           <strong className="hap-kpi-value">
//             {Number(summary.changeCount || 0).toLocaleString()}
//           </strong>
//         </div>

//         <div className="hap-kpi-card">
//           <span className="hap-kpi-label">Transactions</span>
//           <strong className="hap-kpi-value">
//             {Number(summary.transactionCount || 0).toLocaleString()}
//           </strong>
//         </div>

//         <div className="hap-kpi-card">
//           <span className="hap-kpi-label">Promo Redemptions</span>
//           <strong className="hap-kpi-value">
//             {Number(summary.promoRedemptions || 0).toLocaleString()}
//           </strong>
//         </div>

//         <div className="hap-kpi-card">
//           <span className="hap-kpi-label">Total Discounts</span>
//           <strong className="hap-kpi-value">
//             {Number(summary.totalDiscount || 0).toLocaleString()} MMK
//           </strong>
//         </div>

//         <div className="hap-kpi-card">
//           <span className="hap-kpi-label">Net Revenue Snapshot</span>
//           <strong className="hap-kpi-value">
//             {Number(summary.netRevenue || 0).toLocaleString()} MMK
//           </strong>
//         </div>
//       </div>

//       <HistoryTable
//         changeLogs={changeLogs}
//         salesSnapshots={salesSnapshots}
//         loading={loading}
//       />
//     </section>
//   );
// }