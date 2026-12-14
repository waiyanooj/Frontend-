import assert from 'node:assert/strict';
import test from 'node:test';
import { createEquipmentApi } from '../src/features/equipment/api/equipmentApi.js';

const record = { equipmentId: 1, name: 'Treadmill', quantity: 2, conditionStatus: 'Good' };
const pagination = { page: 1, limit: 10, total: 1, totalPages: 1 };

function fakeClient(responses = {}) {
  const calls = [];
  const handler = (method) => async (path, options) => {
    calls.push({ method, path, options });
    return responses[method];
  };
  return {
    calls,
    get: handler('get'), post: handler('post'), put: handler('put'), delete: handler('delete'),
  };
}

test('listEquipment builds the query string and omits blank filters', async () => {
  const client = fakeClient({ get: { data: { equipment: [record], pagination } } });
  const result = await createEquipmentApi(client).listEquipment({
    search: 'tread', condition: '', page: 2, limit: 10, accessToken: 'tok',
  });
  assert.equal(result.equipment.length, 1);
  assert.equal(client.calls[0].path, '/equipment?search=tread&page=2&limit=10');
  assert.equal(client.calls[0].options.accessToken, 'tok');
});

test('create sends the JSON body with POST and returns the record', async () => {
  const client = fakeClient({ post: { data: { equipment: record } } });
  const saved = await createEquipmentApi(client).createEquipment({ name: 'Treadmill' }, { accessToken: 't' });
  assert.equal(saved.equipmentId, 1);
  assert.equal(client.calls[0].method, 'post');
  assert.deepEqual(client.calls[0].options.json, { name: 'Treadmill' });
});

test('update uses PUT on the record path; delete uses DELETE and returns nothing', async () => {
  const client = fakeClient({ put: { data: { equipment: record } }, delete: undefined });
  const api = createEquipmentApi(client);
  await api.updateEquipment(7, { name: 'X' }, {});
  assert.equal(client.calls[0].path, '/equipment/7');
  assert.equal(client.calls[0].method, 'put');
  assert.equal(await api.deleteEquipment(7, {}), undefined);
  assert.equal(client.calls[1].path, '/equipment/7');
  assert.equal(client.calls[1].method, 'delete');
});

test('malformed server responses are rejected', async () => {
  const bad = (response) => createEquipmentApi(fakeClient({ get: response })).listEquipment({});
  await assert.rejects(() => bad(undefined), { code: 'EQUIPMENT_RESPONSE_INVALID' });
  await assert.rejects(() => bad({ data: { equipment: [{ equipmentId: 'one' }], pagination } }), { code: 'EQUIPMENT_RESPONSE_INVALID' });
  await assert.rejects(() => bad({ data: { equipment: [], pagination: { page: 1 } } }), { code: 'EQUIPMENT_RESPONSE_INVALID' });
});