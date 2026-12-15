// export async function fetchHistoryAnalytics({
//   category = 'all',
//   search = '',
//   fromDate = '',
//   toDate = '',
// } = {}) {
//   const params = new URLSearchParams();

//   if (category && category !== 'all') params.set('category', category);
//   if (search && search.trim()) params.set('search', search.trim());
//   if (fromDate) params.set('fromDate', fromDate);
//   if (toDate) params.set('toDate', toDate);

//   const queryString = params.toString();
//   const url = queryString
//     ? `/api/history-analytics?${queryString}`
//     : '/api/history-analytics';

//   const res = await fetch(url);
//   if (!res.ok) {
//     throw new Error(`Failed to fetch history analytics (${res.status})`);
//   }

//   const json = await res.json();
//   return json?.data ?? json ?? {};
// }