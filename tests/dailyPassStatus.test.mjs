import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getDailyPassStatus } from '../src/features/dailyPass/utils/dailyPassStatus.js';

test('a standard pass is active only on its visit date', () => {
  const pass = { visit_date: '2026-12-14' };

  assert.equal(getDailyPassStatus(pass, '2026-12-14'), 'Active');
  assert.equal(getDailyPassStatus(pass, '2026-12-15'), 'Inactive');
});

test('bonus days keep the pass active through the last bonus date', () => {
  const pass = {
    visit_date: '2026-12-14',
    bonus_days: 3,
    promo_code: 'BONUS3',
  };

  assert.equal(getDailyPassStatus(pass, '2026-12-17'), 'Active');
  assert.equal(getDailyPassStatus(pass, '2026-12-18'), 'Inactive');
});

test('explicit validity dates take precedence and future passes remain inactive', () => {
  assert.equal(
    getDailyPassStatus(
      { visit_date: '2026-12-14', valid_until_date: '2026-12-20' },
      '2026-12-18'
    ),
    'Active'
  );
  assert.equal(
    getDailyPassStatus({ visit_date: '2026-12-20' }, '2026-12-18'),
    'Inactive'
  );
});
