import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const globalCss = read('../src/styles/global.css');
const staffCss = read('../src/features/staff/styles/staff.css');
const listPage = read('../src/features/staff/pages/StaffListPage.jsx');
const detailsPage = read('../src/features/staff/pages/StaffDetailsPage.jsx');
const staffForm = read('../src/features/staff/components/StaffForm.jsx');
const accountFields = read('../src/features/staff/components/StaffAccountFields.jsx');

test('the shared dialog keeps its 560px default and the generic wide variant stays shared', () => {
  assert.match(globalCss, /dialog\{[^}]*width:min\(560px,calc\(100% - 32px\)\)/);
  assert.match(globalCss, /dialog\.modal-wide \{ width:min\(720px,calc\(100% - 32px\)\); overflow:auto; \}/);
  assert.equal(/\bdialog\s*\{[^}]*width:min\(720px/.test(globalCss), false);
});

test('Staff-specific form rules live only in the feature stylesheet', () => {
  assert.match(staffCss, /\.staff-form \{\s*display: grid;\s*grid-template-columns: minmax\(0, 1fr\);\s*gap: 17px;\s*\}/);
  assert.match(staffCss, /\.staff-form > \* \{\s*min-width: 0;\s*max-width: 100%;\s*\}/);
  assert.match(staffCss, /\.staff-form > \.staff-account-fields \{/);
  assert.match(staffCss, /@media \(min-width: 720px\) \{[\s\S]*\.staff-form \{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.match(staffCss, /\.staff-avatar-image,\s*\.staff-image-preview \{\s*object-fit: cover;\s*\}/);
  assert.equal(globalCss.includes('.staff-form'), false);
  assert.equal(globalCss.includes('.staff-account-fields'), false);
  assert.equal(globalCss.includes('.staff-avatar-image'), false);
  assert.equal(globalCss.includes('.staff-image-preview'), false);
});

test('the Staff stylesheet is imported by both production Staff entry points', () => {
  assert.match(listPage, /import '\.\.\/styles\/staff\.css';/);
  assert.match(detailsPage, /import '\.\.\/styles\/staff\.css';/);
  assert.equal((globalCss.match(/\.staff-form \{/g) || []).length, 0);
  assert.equal((staffCss.match(/\.staff-form \{\s*display: grid;/g) || []).length, 1);
});

test('application-wide styles remain owned by the shared stylesheet', () => {
  for (const selector of ['.record-form', '.button', '.avatar', '.alert', '.panel', '.detail-list']) {
    assert.match(globalCss, new RegExp(`${selector.replace('.', '\\.')}[ {,]`));
  }
});

test('Unicode code-point validation is not contradicted by native UTF-16 truncation', () => {
  assert.doesNotMatch(staffForm, /maxLength=\{STAFF_FULL_NAME_MAX_LENGTH\}/);
  assert.doesNotMatch(staffForm, /maxLength=\{STAFF_POSITION_MAX_LENGTH\}/);
  assert.doesNotMatch(accountFields, /maxLength=\{STAFF_PASSWORD_MAX_LENGTH\}/);
});

test('authorization-denied Staff list state does not expose the creation action', () => {
  const deniedBranch = listPage.match(/if \(denied\) \{([\s\S]*?)\n  \}/)?.[1] || '';
  assert.doesNotMatch(deniedBranch, /\{header\}/);
  assert.doesNotMatch(deniedBranch, /Add staff/);
});

test('employment controls share the authoritative pending state', () => {
  for (const name of ['fullName', 'phone', 'contactEmail', 'position', 'hireDate', 'salaryType', 'baseSalary']) {
    const control = staffForm.match(new RegExp(`name="${name}"[\\s\\S]*?(?:/>|</select>)`))?.[0] || '';
    assert.match(control, /disabled=\{pending\}/);
  }
});

test('cached details with a refresh error suppress Staff mutation controls', () => {
  assert.match(detailsPage, /const canManageDetails = status === 'success' && !refreshError;/);
  assert.match(detailsPage, /\{canManageDetails && activeDialog === 'edit'/);
  assert.match(detailsPage, /\{canManageDetails && <StaffAccountManagement/);
});
