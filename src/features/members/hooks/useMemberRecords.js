import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../auth/hooks/useAuth';
import { useData } from '../../../lib/useData';

function getMemberId(row) {
  return (
    row?.member_id ??
    row?.memberId ??
    row?.id ??
    row?.member_code ??
    row?.code ??
    ''
  );
}

function getSubId(sub) {
  return (
    sub?.subscription_id ??
    sub?.subscriptionId ??
    sub?.id ??
    sub?.subscription_code ??
    ''
  );
}

export { getMemberId };

function buildInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return '—';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function normalizePhoneSearch(value) {
  return String(value || '').replace(/\D+/g, '');
}

function pickFirstValue(...values) {
  for (const v of values) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      return v;
    }
  }
  return '';
}

function resolveMemberStatus(rawStatus) {
  const s = String(rawStatus || 'active').trim().toLowerCase();
  if (s === 'blocked' || s === 'banned') return 'blocked';
  if (s === 'inactive' || s === 'suspended' || s === 'disabled') return 'inactive';
  if (s === 'cancelled' || s === 'canceled') return 'cancelled';
  if (s === 'expired') return 'expired';
  if (s === 'pending') return 'pending';
  return 'active';
}

function pickArray(...candidates) {
  for (const c of candidates) {
    if (Array.isArray(c)) return c;
  }
  return [];
}

export function useMemberRecords() {
  const { user } = useAuth();
  const dataCtx = useData() || {};
  const store = dataCtx.data || dataCtx.state || dataCtx;

  const updateMember = dataCtx.updateMember;
  const reloadFn =
    dataCtx.reloadData || dataCtx.reload || dataCtx.refresh || dataCtx.loadData;

  const role = String(user?.role || '').toLowerCase();
  const isAdmin = role === 'admin';
  const hasAccess = role === 'admin' || role === 'receptionist';

  const [loadingSync, setLoadingSync] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [statusOverrides, setStatusOverrides] = useState({});
  const [memberOverrides, setMemberOverrides] = useState({});
  const initialSyncDoneRef = useRef(false);

  const syncFromBackend = useCallback(async () => {
    if (!hasAccess || typeof reloadFn !== 'function') return;
    setLoadingSync(true);
    setSyncError('');
    try {
      await reloadFn();
    } catch (err) {
      setSyncError(err?.message || 'Failed to sync member records');
    } finally {
      setLoadingSync(false);
    }
  }, [hasAccess, reloadFn]);

  const effectiveMembers = useMemo(
    () => pickArray(dataCtx.members, store?.members, store?.memberList),
    [dataCtx.members, store]
  );

  useEffect(() => {
    if (
      hasAccess &&
      effectiveMembers.length === 0 &&
      typeof reloadFn === 'function' &&
      !initialSyncDoneRef.current
    ) {
      initialSyncDoneRef.current = true;
      syncFromBackend();
    }
  }, [hasAccess, effectiveMembers.length, reloadFn, syncFromBackend]);

  const effectiveSubscriptions = useMemo(
    () => pickArray(dataCtx.subscriptions, store?.subscriptions),
    [dataCtx.subscriptions, store]
  );

  const effectivePayments = useMemo(
    () => pickArray(dataCtx.payments, store?.payments),
    [dataCtx.payments, store]
  );

  const effectivePlans = useMemo(
    () => pickArray(dataCtx.plans, store?.plans),
    [dataCtx.plans, store]
  );

  const effectivePromotions = useMemo(
    () => pickArray(dataCtx.promotions, store?.promotions),
    [dataCtx.promotions, store]
  );

  const planMap = useMemo(() => {
    const map = new Map();
    effectivePlans.forEach((p) => {
      const id = p?.plan_id ?? p?.id;
      if (id != null) map.set(String(id), p);
    });
    return map;
  }, [effectivePlans]);

  const promoMap = useMemo(() => {
    const map = new Map();
    effectivePromotions.forEach((pr) => {
      const id = pr?.promotion_id ?? pr?.id;
      if (id != null) map.set(String(id), pr);
      if (pr?.code) map.set(String(pr.code).toUpperCase(), pr);
    });
    return map;
  }, [effectivePromotions]);

  const { subscriptionByMember, subscriptionsListByMember } = useMemo(() => {
    const bestMap = new Map();
    const listMap = new Map();

    const rankStatus = (status) => {
      const s = String(status || '').toLowerCase();
      if (s === 'active') return 4;
      if (s === 'pending') return 3;
      if (s === 'expired') return 2;
      if (s === 'cancelled' || s === 'canceled') return 1;
      return 0;
    };

    effectiveSubscriptions.forEach((sub) => {
      const plan = planMap.get(String(sub?.plan_id ?? sub?.planId ?? ''));
      const subId = getSubId(sub);
      const normalized = {
        ...sub,
        id: subId,
        subscription_id: subId,
        subscription_code:
          sub?.subscription_code || sub?.subscription_id || sub?.id || '',
        plan_name:
          plan?.name ||
          sub?.plan_name ||
          sub?.planName ||
          sub?.plan_name_snapshot ||
          sub?.planNameSnapshot ||
          '—',
      };

      const keys = Array.from(
        new Set(
          [sub?.member_id, sub?.member_code]
            .filter((v) => v != null && String(v).trim() !== '')
            .map((v) => String(v).trim().toLowerCase())
        )
      );

      keys.forEach((key) => {
        const list = listMap.get(key) || [];
        const exists =
          subId &&
          list.some((item) => String(getSubId(item)) === String(subId));
        if (!exists) {
          list.push(normalized);
          listMap.set(key, list);
        }

        const existing = bestMap.get(key);
        if (
          !existing ||
          rankStatus(normalized.status) >= rankStatus(existing.status)
        ) {
          bestMap.set(key, normalized);
        }
      });
    });

    return { subscriptionByMember: bestMap, subscriptionsListByMember: listMap };
  }, [effectiveSubscriptions, planMap]);

  const paymentStatsByMember = useMemo(() => {
    const map = new Map();
    effectivePayments.forEach((p) => {
      const keys = [p?.member_id, p?.member_code]
        .filter((v) => v != null && String(v).trim() !== '')
        .map((v) => String(v).trim().toLowerCase());
      const phoneKey = normalizePhoneSearch(p?.phone || p?.payer_phone || '');

      const applyKey = (k) => {
        const prev = map.get(k) || { count: 0, promoCode: '' };
        const promo =
          p?.promo_code_snapshot ||
          promoMap.get(String(p?.promotion_id ?? ''))?.code ||
          '';
        map.set(k, {
          count: prev.count + 1,
          promoCode: prev.promoCode || promo,
        });
      };

      keys.forEach(applyKey);
      if (phoneKey) applyKey(`phone:${phoneKey}`);
    });
    return map;
  }, [effectivePayments, promoMap]);

  const enrichedMembers = useMemo(() => {
    return effectiveMembers.map((m) => {
      const memberId = getMemberId(m);
      const memberCode = m?.member_code || m?.code || '';
      const idKey = String(memberId ?? '').trim().toLowerCase();
      const codeKey = String(memberCode ?? '').trim().toLowerCase();
      const phoneKey = `phone:${normalizePhoneSearch(m?.phone || '')}`;

      const overrideRow =
        memberOverrides[String(memberId)] ??
        memberOverrides[String(memberCode)] ??
        null;

      const sub =
        (idKey && subscriptionByMember.get(idKey)) ||
        (codeKey && subscriptionByMember.get(codeKey)) ||
        null;

      const payStats =
        (idKey && paymentStatsByMember.get(idKey)) ||
        (codeKey && paymentStatsByMember.get(codeKey)) ||
        (phoneKey !== 'phone:' && paymentStatsByMember.get(phoneKey)) ||
        { count: 0, promoCode: '' };

      const overrideStatus =
        statusOverrides[String(memberId)] ??
        statusOverrides[String(memberCode)] ??
        '';

      const status = resolveMemberStatus(
        overrideStatus || overrideRow?.status || m?.status || sub?.status
      );
      const plan =
        planMap.get(String(sub?.plan_id ?? m?.plan_id ?? m?.planId ?? '')) ||
        null;

      const fullName =
        pickFirstValue(
          overrideRow?.full_name,
          m?.full_name,
          m?.name,
          m?.member_name,
          sub?.member_name
        ) || '—';

      const phone =
        pickFirstValue(
          overrideRow?.phone,
          m?.phone,
          m?.mobile,
          m?.contact_phone,
          sub?.phone
        ) || '—';

      const email =
        pickFirstValue(
          overrideRow?.email,
          m?.email,
          m?.member_email,
          sub?.email
        ) || '';

      const joinedRaw = pickFirstValue(
        m?.joined_on,
        m?.joined_at,
        m?.created_at,
        sub?.start_date
      );
      const joinedOn = joinedRaw ? String(joinedRaw).slice(0, 10) : '—';

      const expiryDate =
        sub?.end_date ||
        sub?.expiry_date ||
        m?.expiry_date ||
        m?.end_date ||
        '';

      const promoCodeResolved =
        m?.promo_code || sub?.promo_code || payStats.promoCode || '';

      const previousNames = Array.isArray(
        overrideRow?.previous_names ?? m?.previous_names
      )
        ? overrideRow?.previous_names ?? m?.previous_names
        : [];
      const previousPhones = Array.isArray(
        overrideRow?.previous_phones ?? m?.previous_phones
      )
        ? overrideRow?.previous_phones ?? m?.previous_phones
        : [];

      const image =
        overrideRow?.image ??
        overrideRow?.photo_url ??
        m?.image ??
        m?.photo_url ??
        '';

      return {
        ...m,
        ...(overrideRow || {}),
        id: memberId,
        member_id: memberId,
        member_code: memberCode || String(memberId || ''),
        full_name: fullName,
        phone,
        email,
        image,
        photo_url: image,
        joined_on: joinedOn,
        status,
        initials: buildInitials(fullName),
        plan_name: plan?.name || sub?.plan_name || m?.plan_name || '—',
        subscription_id: sub?.subscription_id || sub?.id || '',
        subscription_code: sub?.subscription_code || sub?.subscription_id || '',
        subscription_status: sub?.status || status,
        expiry_date: expiryDate,
        promo_code_resolved: promoCodeResolved,
        payment_count: payStats.count,
        previous_names: previousNames,
        previous_phones: previousPhones,
      };
    });
  }, [
    effectiveMembers,
    memberOverrides,
    subscriptionByMember,
    paymentStatsByMember,
    statusOverrides,
    planMap,
  ]);

  const applyLocalStatusOverride = useCallback((row, nextStatus) => {
    const keys = [getMemberId(row), row?.member_code].filter(Boolean);
    setStatusOverrides((prev) => {
      const next = { ...prev };
      keys.forEach((k) => {
        next[String(k)] = nextStatus;
      });
      return next;
    });
  }, []);

  const clearKeys = useCallback((setter, keys) => {
    setter((prev) => {
      const next = { ...prev };
      keys.forEach((k) => {
        delete next[String(k)];
      });
      return next;
    });
  }, []);

  const toggleActiveInactive = useCallback(
    async (row) => {
      const memberId = getMemberId(row);
      const keys = [memberId, row?.member_code].filter(Boolean);
      const prevStatus = String(row?.status || 'active').toLowerCase();
      if (prevStatus === 'blocked') return;
      const nextStatus = prevStatus === 'active' ? 'inactive' : 'active';

      applyLocalStatusOverride(row, nextStatus);
      setActionNotice(
        `Updating ${row.full_name || row.member_code} to ${nextStatus}…`
      );
      try {
        if (typeof updateMember === 'function' && memberId) {
          await updateMember(memberId, { status: nextStatus });
        }
        await syncFromBackend();
        clearKeys(setStatusOverrides, keys);
        setActionNotice(`Status updated to ${nextStatus}.`);
      } catch (err) {
        clearKeys(setStatusOverrides, keys);
        setActionNotice(err?.message || 'Failed to update status.');
      }
    },
    [applyLocalStatusOverride, updateMember, syncFromBackend, clearKeys]
  );

  const adminBlockToggle = useCallback(
    async (row) => {
      if (!isAdmin) return;
      const memberId = getMemberId(row);
      const keys = [memberId, row?.member_code].filter(Boolean);
      const prevStatus = String(row?.status || 'active').toLowerCase();
      const nextStatus = prevStatus === 'blocked' ? 'active' : 'blocked';

      applyLocalStatusOverride(row, nextStatus);
      setActionNotice(
        `Updating ${row.full_name || row.member_code} to ${nextStatus}…`
      );
      try {
        if (typeof updateMember === 'function' && memberId) {
          await updateMember(memberId, { status: nextStatus });
        }
        await syncFromBackend();
        clearKeys(setStatusOverrides, keys);
        setActionNotice(`Member ${nextStatus}.`);
      } catch (err) {
        clearKeys(setStatusOverrides, keys);
        setActionNotice(err?.message || 'Failed to update block status.');
      }
    },
    [isAdmin, applyLocalStatusOverride, updateMember, syncFromBackend, clearKeys]
  );

  const saveEditedMember = useCallback(
    async (updatedPayload) => {
      const memberId = getMemberId(updatedPayload);
      const memberCode = updatedPayload?.member_code || '';
      const keys = [memberId, memberCode].filter(Boolean);
      const nextStatus = updatedPayload?.status || 'active';

      const cleanPayload = {
        ...updatedPayload,
        photo_url: updatedPayload?.photo_url ?? updatedPayload?.image ?? '',
      };

      if (keys.length) {
        setMemberOverrides((prev) => {
          const next = { ...prev };
          keys.forEach((k) => {
            next[String(k)] = {
              ...(next[String(k)] || {}),
              ...cleanPayload,
            };
          });
          return next;
        });
      }

      applyLocalStatusOverride(cleanPayload, nextStatus);

      if (typeof updateMember === 'function' && memberId) {
        try {
          await updateMember(memberId, cleanPayload);
        } catch (err) {
          clearKeys(setMemberOverrides, keys);
          clearKeys(setStatusOverrides, keys);
          setActionNotice(err?.message || 'Failed to save member to database.');
          return;
        }
      }

      try {
        await syncFromBackend();
      } catch {
        // DataProvider updateMember already updated local store
      }

      clearKeys(setMemberOverrides, keys);
      clearKeys(setStatusOverrides, keys);
      setActionNotice('Member details saved.');
    },
    [updateMember, applyLocalStatusOverride, syncFromBackend, clearKeys]
  );

  return {
    user,
    isAdmin,
    hasAccess,
    loadingSync,
    syncError,
    actionNotice,
    syncFromBackend,
    plans: effectivePlans,
    promotions: effectivePromotions,
    subscriptions: effectiveSubscriptions,
    subscriptionsListByMember,
    payments: effectivePayments,
    planMap,
    promoMap,
    enrichedMembers,
    saveEditedMember,
    toggleActiveInactive,
    adminBlockToggle,
  };
}