import test from 'node:test';
import assert from 'node:assert/strict';
import { trainersApi } from '../src/features/trainers/api/trainersApi.js';
import { httpClient } from '../src/lib/httpClient.js';

test('trainer client uses the backend list and mutation contracts', async () => {
  const original = { ...httpClient };
  const calls = [];
  const trainer = { trainerId:1, staffId:2, fullName:'Test Staff', status:'Active' };
  const auth = { withAccessToken: fn => fn('test-token') };
  try {
    httpClient.get = async (path, options) => { calls.push(['get', path, options]); return { data:path.startsWith('/trainers?') ? { trainers:[trainer], pagination:{page:1,limit:8,total:1,totalPages:1} } : { trainer } }; };
    httpClient.post = async (path, options) => { calls.push(['post', path, options]); return { data:{trainer} }; };
    httpClient.put = async (path, options) => { calls.push(['put', path, options]); return { data:{trainer} }; };
    httpClient.delete = async (path, options) => { calls.push(['delete', path, options]); };
    assert.equal((await trainersApi.getAll({page:1,limit:8},auth)).trainers[0].fullName,'Test Staff');
    assert.equal((await trainersApi.getById(1,auth)).staffId,2);
    await trainersApi.create({staffId:2,sessionRate:100,status:'Active'},auth);
    await trainersApi.update(1,{sessionRate:200,status:'Inactive'},auth);
    await trainersApi.delete(1,auth);
    assert.deepEqual(calls.map(([method,path])=>[method,path]),[['get','/trainers?page=1&limit=8'],['get','/trainers/1'],['post','/trainers'],['put','/trainers/1'],['delete','/trainers/1']]);
    assert.equal(calls[2][2].json.staffId,2);
    assert.equal(calls[3][2].json.staffId,undefined);
  } finally { Object.assign(httpClient, original); }
});
