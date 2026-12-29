import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';

const backend = resolve(process.env.OTM_BACKEND_PATH || '../otm-gym-backend');
test('backend status-only update persists no date changes', { skip: !existsSync(`${backend}/node_modules/sequelize`) }, async () => {
  // Sequelize validates configuration on import. This test stubs both database operations.
  Object.assign(process.env, {
    NODE_ENV: 'test', DB_NAME: 'otm_stub', TEST_DB_NAME: 'otm_stub_test',
    DB_HOST: '127.0.0.1', DB_PORT: '3306', DB_USER: 'stub', DB_PASSWORD: '',
  });
  const requireBackend = createRequire(`${backend}/package.json`);
  const db = requireBackend('./src/models');
  const { updateSubscriptionStatusService } = requireBackend('./src/services/subscription.service');
  const oldTransaction = db.sequelize.transaction;
  const oldFind = db.Subscription.findByPk;
  const subscription = { status: 'active', start_date: '2026-12-23', end_date: '2027-02-22', async update(values) { Object.assign(this, values); } };
  let committed = false;
  db.sequelize.transaction = async () => ({ LOCK: { UPDATE: 'UPDATE' }, async commit() { committed = true; }, async rollback() {} });
  db.Subscription.findByPk = async () => subscription;
  try {
    const result = await updateSubscriptionStatusService(1, { status: 'cancel' });
    assert.equal(committed, true);
    assert.equal(result.status, 'cancel');
    assert.equal(result.start_date, '2026-12-23');
    assert.equal(result.end_date, '2027-02-22');
  } finally {
    db.sequelize.transaction = oldTransaction;
    db.Subscription.findByPk = oldFind;
    await db.sequelize.close();
  }
});
