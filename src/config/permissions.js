import { ROLES } from '../constants/roles.js';

const ALL_ROLES = Object.freeze([...ROLES]);
const ADMIN_ONLY = Object.freeze(['Admin']);
const ADMIN_RECEPTIONIST = Object.freeze(['Admin', 'Receptionist']);
const ADMIN_RECEPTIONIST_ACCOUNTANT = Object.freeze(['Admin', 'Receptionist', 'Accountant']);
const ADMIN_RECEPTIONIST_TRAINER = Object.freeze(['Admin', 'Receptionist', 'Trainer']);
const ADMIN_ACCOUNTANT = Object.freeze(['Admin', 'Accountant']);

export const ACCESS_LEVELS = Object.freeze({ DENIED: 'denied', GRANTED: 'granted', LIMITED: 'limited' });

// Mirrors backend/src/constants/rbac/permissions.js. `limited` marks role-level
// access which still requires record-level scope from the backend.
export const permissions = Object.freeze({
  // --- PLANS & OFFERS ---
  plans: { read: ADMIN_RECEPTIONIST_ACCOUNTANT, create: ADMIN_ONLY, update: ADMIN_ONLY, delete: ADMIN_ONLY },
  'daily-passes': { read: ADMIN_RECEPTIONIST_ACCOUNTANT, create: ADMIN_ONLY, update: ADMIN_ONLY, delete: ADMIN_ONLY },
  promotions: { read: ADMIN_RECEPTIONIST_ACCOUNTANT, create: ADMIN_ONLY, update: ADMIN_ONLY, delete: ADMIN_ONLY },

  // --- MEMBER REGISTRATION ---
  'member-register': { read: ADMIN_RECEPTIONIST, create: ADMIN_RECEPTIONIST, update: ADMIN_RECEPTIONIST, delete: ADMIN_RECEPTIONIST },
  members: { read: ALL_ROLES, create: ADMIN_RECEPTIONIST, update: ADMIN_RECEPTIONIST, delete: ADMIN_RECEPTIONIST, limited: ['Trainer'] },

  // --- SUBSCRIPTIONS & BILLING ---
  subscriptions: { read: ADMIN_RECEPTIONIST_ACCOUNTANT, create: ADMIN_RECEPTIONIST, update: ADMIN_RECEPTIONIST, delete: ADMIN_ONLY },
  payments: { read: ADMIN_RECEPTIONIST_ACCOUNTANT, create: ADMIN_RECEPTIONIST_ACCOUNTANT, update: ADMIN_ACCOUNTANT, delete: ADMIN_ONLY },

  // --- WORKSPACE ---
  dashboard: { read: ALL_ROLES, limited: ['Receptionist', 'Trainer', 'Accountant'] },
  attendance: { read: ADMIN_RECEPTIONIST_TRAINER, create: ADMIN_RECEPTIONIST, update: ADMIN_RECEPTIONIST, delete: ADMIN_ONLY, limited: ['Trainer'] },
  classes: { read: ADMIN_RECEPTIONIST_TRAINER, create: ADMIN_ONLY, update: ADMIN_ONLY, delete: ADMIN_ONLY, limited: ['Receptionist', 'Trainer'] },
  'class-attendance': { read: ADMIN_RECEPTIONIST_TRAINER, create: ADMIN_RECEPTIONIST, update: ADMIN_RECEPTIONIST, delete: ADMIN_ONLY, limited: ['Trainer'] },
  'pass-sales': { read: ADMIN_RECEPTIONIST, create: ADMIN_RECEPTIONIST, update: ADMIN_RECEPTIONIST, delete: ADMIN_ONLY },
  'pass-records': { read: ADMIN_RECEPTIONIST_ACCOUNTANT, create: ADMIN_RECEPTIONIST, update: ADMIN_ONLY, delete: ADMIN_ONLY },

  // --- BUSINESS ---
  expenses: { read: ADMIN_ACCOUNTANT, create: ADMIN_ACCOUNTANT, update: ADMIN_ACCOUNTANT, delete: ADMIN_ACCOUNTANT },
  categories: { read: ADMIN_ACCOUNTANT, create: ADMIN_ACCOUNTANT, update: ADMIN_ACCOUNTANT, delete: ADMIN_ACCOUNTANT },
  reports: { read: ADMIN_ACCOUNTANT },
  'payment-report': { read: ADMIN_ACCOUNTANT },
  'history-analytics': { read: ADMIN_ONLY },

  // --- MANAGEMENT ---
  trainers: { read: ADMIN_RECEPTIONIST_TRAINER, create: ADMIN_ONLY, update: ADMIN_ONLY, delete: ADMIN_ONLY, limited: ['Trainer'] },
  staff: { read: ADMIN_ONLY, create: ADMIN_ONLY, update: ADMIN_ONLY, delete: ADMIN_ONLY },
  'staff-attendance': { read: ADMIN_RECEPTIONIST, create: ADMIN_RECEPTIONIST, update: ADMIN_RECEPTIONIST, delete: ADMIN_ONLY },
  'staff-reports': { read: ALL_ROLES, create: ALL_ROLES, update: ADMIN_ONLY, delete: ADMIN_ONLY },
  announcements: { read: ALL_ROLES, create: ADMIN_ONLY, update: ADMIN_ONLY, delete: ADMIN_ONLY },
  equipment: { read: ADMIN_RECEPTIONIST_TRAINER, create: ADMIN_ONLY, update: ADMIN_ONLY, delete: ADMIN_ONLY },
  users: { read: ADMIN_ONLY, create: ADMIN_ONLY, update: ADMIN_ONLY, delete: ADMIN_ONLY },
  notifications: { read: ALL_ROLES, create: ADMIN_ONLY, update: ADMIN_ONLY, delete: ADMIN_ONLY, limited: ['Receptionist', 'Trainer', 'Accountant'] },

  // --- EXTRA / NON-SIDEBAR FEATURES (if used in routes/actions) ---
  bookings: { read: ADMIN_RECEPTIONIST_TRAINER, create: ADMIN_RECEPTIONIST, update: ADMIN_ONLY, cancel: ADMIN_RECEPTIONIST, limited: ['Receptionist', 'Trainer'] },
});

export function getAccessLevel(role, feature, action = 'read') {
  const policy = permissions[feature];
  if (!ALL_ROLES.includes(role) || !policy || !Array.isArray(policy[action]) || !policy[action].includes(role)) return ACCESS_LEVELS.DENIED;
  return action === 'read' && policy.limited?.includes(role) ? ACCESS_LEVELS.LIMITED : ACCESS_LEVELS.GRANTED;
}

export function canAccess(role, feature, action = 'read') {
  return getAccessLevel(role, feature, action) !== ACCESS_LEVELS.DENIED;
}

export const canCreate = (role, feature) => canAccess(role, feature, 'create');
export const canUpdate = (role, feature) => canAccess(role, feature, 'update');
export const canDelete = (role, feature) => canAccess(role, feature, 'delete');

// Compatibility helper for existing editable resource pages. New controls should
// use an operation-specific helper.
export const canWrite = (role, feature) => canCreate(role, feature) || canUpdate(role, feature);
