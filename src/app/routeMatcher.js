export function resolveAppRoute(route) {
  const normalizedRoute = route.replace(/\/+$/, '') || 'dashboard';
  if (normalizedRoute === 'daily-passes') {
    return { feature: 'daily-passes', page: 'daily-passes' };
  }
  if (['daily-package', 'daily-packages'].includes(normalizedRoute)) {
    return { feature: 'daily-package', page: 'daily-package' };
  }
  if (normalizedRoute === 'staff/new' || /^staff\/[^/]+\/edit$/.test(normalizedRoute)) {
    return { feature: normalizedRoute, page: normalizedRoute };
  }
  const staffDetail = /^staff\/([^/]+)$/.exec(normalizedRoute);
  if (staffDetail) return { feature: 'staff', page: 'staff-detail', staffId: staffDetail[1] };
  const memberDetail = /^members\/([^/]+)$/.exec(normalizedRoute);
  if (memberDetail) {
    return {
      feature: 'members',
      page: 'member-detail',
      memberId: decodeURIComponent(memberDetail[1]),
    };
  }
  return { feature: normalizedRoute, page: normalizedRoute };
}
