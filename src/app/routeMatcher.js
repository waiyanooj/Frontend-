export function resolveAppRoute(route) {
  if (route === 'staff/new' || /^staff\/[^/]+\/edit$/.test(route)) return { feature: route, page: route };
  const staffDetail = /^staff\/([^/]+)$/.exec(route);
  if (staffDetail) return { feature: 'staff', page: 'staff-detail', staffId: staffDetail[1] };
  return { feature: route, page: route };
}
