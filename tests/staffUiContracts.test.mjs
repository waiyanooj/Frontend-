import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { STAFF_POSITIONS } from '../src/features/staff/utils/staffConstants.js';
import { resources } from '../src/lib/resourceConfig.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const globalCss = read('../src/styles/global.css');
const staffCss = read('../src/features/staff/styles/staff.css');
const listPage = read('../src/features/staff/pages/StaffListPage.jsx');
const detailsPage = read('../src/features/staff/pages/StaffDetailsPage.jsx');
const staffForm = read('../src/features/staff/components/StaffForm.jsx');
const accountFields = read('../src/features/staff/components/StaffAccountFields.jsx');

test('the shared dialog keeps its 560px default and the generic wide variant stays shared', () => {
  assert.match(globalCss, /\bdialog\s*\{[^}]*width\s*:\s*min\(560px,\s*calc\(100% - 32px\)\)/);
  assert.match(globalCss, /\bdialog\.modal-wide\s*\{[^}]*width\s*:\s*min\(720px,\s*calc\(100% - 32px\)\)[^}]*overflow\s*:\s*auto\s*;/);
  assert.doesNotMatch(globalCss, /\bdialog\s*\{[^}]*width\s*:\s*min\(720px/);
});

test('Staff-specific form rules live only in the feature stylesheet', () => {
  assert.match(staffCss, /\.staff-form\s*\{[^}]*display\s*:\s*grid[^}]*gap\s*:\s*17px[^}]*\}/);
  assert.match(staffCss, /\.staff-form\s*>\s*\*\s*\{[^}]*min-width\s*:\s*0[^}]*max-width\s*:\s*100%[^}]*\}/);
  assert.match(staffCss, /\.staff-form-section\s*\{[^}]*display\s*:\s*grid/);
  assert.match(staffCss, /@media\s*\(min-width\s*:\s*720px\)\s*\{[\s\S]*\.staff-form-section\s*\{[^}]*grid-template-columns\s*:\s*repeat\(2\s*,\s*minmax\(0\s*,\s*1fr\)\)/);
  assert.match(staffCss, /\.staff-avatar-image\s*,\s*\.staff-image-preview\s*\{[^}]*object-fit\s*:\s*cover[^}]*\}/);
  assert.match(staffCss, /\.staff-account-fields\s*>\s*\.alert\s*,[\s\S]*\.staff-account-fields\s*>\s*\.muted\s*\{[^}]*grid-column\s*:\s*1\s*\/\s*-1/);
  assert.equal(globalCss.includes('.staff-form'), false);
  assert.equal(globalCss.includes('.staff-account-fields'), false);
  assert.equal(globalCss.includes('.staff-avatar-image'), false);
  assert.equal(globalCss.includes('.staff-image-preview'), false);
});

test('the Staff stylesheet is imported by both production Staff entry points', () => {
  assert.match(listPage, /import '\.\.\/styles\/staff\.css';/);
  assert.match(detailsPage, /import '\.\.\/styles\/staff\.css';/);
  assert.equal((globalCss.match(/\.staff-form \{/g) || []).length, 0);
  assert.equal((staffCss.match(/\.staff-form\s*\{/g) || []).length, 1);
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

test('Add staff offers the same required position choices in both modes and retains existing titles', () => {
  const position = staffForm.match(/<select\s+name="position"[\s\S]*?<\/select>/)?.[0] || '';
  assert.match(position, /<option value="" disabled>Select position<\/option>/);
  assert.match(position, /STAFF_POSITIONS\.map/);
  assert.match(position, /value=\{initialValues\.position\}/);
  assert.deepEqual(resources.staff.fields.find((field) => field.key === 'position').options, STAFF_POSITIONS);
  assert.ok(STAFF_POSITIONS.includes('Trainer'));
  assert.equal(new Set(STAFF_POSITIONS).size, STAFF_POSITIONS.length);
});

test('employment controls share the authoritative pending state', () => {
  for (const name of ['fullName', 'phone', 'contactEmail', 'position', 'hireDate', 'salaryType', 'baseSalary']) {
    const control = staffForm.match(new RegExp(`name="${name}"[\\s\\S]*?(?:/>|</select>)`))?.[0] || '';
    assert.match(control, /disabled=\{pending\}/);
  }
});

test('Staff form marks mandatory employment controls required without changing optional contact or account fields', () => {
  for (const name of ['fullName', 'phone', 'position', 'hireDate', 'salaryType', 'baseSalary']) {
    const control = staffForm.match(new RegExp(`name="${name}"[\\s\\S]*?(?:/>|</select>)`))?.[0] || '';
    assert.match(control, /required/);
  }
  assert.match(staffForm, /Contact email <small>optional/);
  assert.match(accountFields, /No account/);
  assert.doesNotMatch(staffForm, /Phone <small>optional/);
  assert.doesNotMatch(staffForm, /Position <small>optional/);
  assert.doesNotMatch(staffForm, /Hire date <small>optional/);
  assert.doesNotMatch(staffForm, /Salary type <small>optional/);
  assert.doesNotMatch(staffForm, /Base salary <small>optional/);
});

test('cached details with a refresh error suppress Staff mutation controls', () => {
  assert.match(detailsPage, /const canManageDetails = status === 'success' && !refreshError;/);
  assert.match(detailsPage, /\{canManageDetails && activeDialog === 'edit'/);
  assert.match(detailsPage, /\{canManageDetails &&\s*\(\s*<StaffAccountManagement/);
});

test('staff forms organize fields into labelled sections and explain account choices', () => {
  assert.match(staffForm, /<fieldset className="staff-form-section">[\s\S]*?<legend>Personal information<\/legend>/);
  assert.match(staffForm, /<legend>Employment information<\/legend>/);
  assert.match(staffForm, /<legend>Compensation<\/legend>/);
  assert.match(accountFields, /Create an employment record without system login access\./);
  assert.match(accountFields, /Create a new login account for this staff member\./);
  assert.match(accountFields, /Connect an existing eligible user account\./);
});

test('staff details use a compact identity header, account empty state, and responsive feature styles', () => {
  assert.match(detailsPage, /className="staff-details-identity"/);
  assert.match(detailsPage, /No linked account/);
  assert.match(detailsPage, /This staff member does not have a system login account\./);
  assert.match(detailsPage, /formatStaffSalary\(staff\.baseSalary\)/);
  assert.match(detailsPage, /staffSalaryTypeLabel\(staff\.salaryType\)/);
  assert.match(staffCss, /\.staff-details-grid/);
  assert.match(staffCss, /@media\s*\(max-width\s*:\s*699px\)/);
});

test('Staff list uses a feature-scoped wrapping table with compact salary display and scrolling in narrow workspaces', () => {
  assert.match(listPage, /className="table-scroll staff-table-scroll"/);
  assert.match(listPage, /className="staff-table"/);
  assert.match(listPage, /className="staff-salary-amount"/);
  assert.match(listPage, /className="staff-salary-type"/);
  assert.match(staffCss, /\.staff-table\s*\{[^}]*table-layout\s*:\s*fixed[^}]*white-space\s*:\s*normal/);
  assert.match(staffCss, /\.staff-table\s+th\s*,\s*\.staff-table\s+td\s*\{[^}]*padding\s*:\s*11px\s+12px/);
  assert.match(staffCss, /\.staff-table\s*\{[^}]*width\s*:\s*100%\s*;[^}]*min-width\s*:\s*820px/);
});

test('Staff table keeps role names intact and reserves a compact accessible action', () => {
  assert.match(listPage, /<span className="staff-salary-amount">\{formatStaffSalary\(staff\.baseSalary\)\.replace\('\sMMK', ''\)\}<\/span>/);
  assert.match(listPage, /MMK · \{staffSalaryTypeLabel\(staff\.salaryType\)\}/);
  assert.match(listPage, /aria-label=\{`View details for \$\{display\(record\.fullName\)\}`\}/);
  assert.match(listPage, />\s*View\s*<\/a>/);
  assert.match(staffCss, /\.staff-table-role\s*\{[^}]*width\s*:\s*12%/);
  assert.match(staffCss, /\.staff-table td:nth-child\(6\)\s*\{[^}]*white-space\s*:\s*nowrap/);
  assert.match(staffCss, /\.staff-table \.text-button\s*\{[^}]*padding\s*:\s*6px\s+4px/);
});
