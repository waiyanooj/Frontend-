import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrainerPayload, loadStaffChoices } from '../src/features/trainers/components/trainerFormUtils.js';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('trainer creation requires an existing staff selection and never submits staff identity', () => {
  const values = { staffId:'7', fullName:'Example', phone:'123', email:'x', specialty:' Strength ', sessionRate:'1000.50', bio:'', status:'Active' };
  assert.deepEqual(buildTrainerPayload(values, false), { staffId:7, specialty:'Strength', sessionRate:1000.5, bio:null, status:'Active' });
  assert.throws(() => buildTrainerPayload({ ...values, staffId:'' }, false), /staff/i);
  assert.deepEqual(buildTrainerPayload(values, true), { specialty:'Strength', sessionRate:1000.5, bio:null, status:'Active' });
});

test('staff choices load all pages through the existing staff API', async () => {
  const calls=[];
  const staff = await loadStaffChoices(async fn => fn('token'), { listStaff: async args => {
    calls.push(args.page);
    return { staff:[{ staffId:args.page, fullName:`Staff ${args.page}` }], pagination:{ totalPages:2 } };
  }});
  assert.deepEqual(calls,[1,2]);
  assert.deepEqual(staff.map(item=>item.staffId),[1,2]);
});

test('trainer form selects existing staff and keeps identity read-only on edit', async () => {
  const vite = await createServer({ configFile:false, server:{ middlewareMode:true, ws:false }, appType:'custom' });
  try {
    const { default: TrainerForm } = await vite.ssrLoadModule('/src/features/trainers/components/TrainerForm.jsx');
    const create = renderToStaticMarkup(React.createElement(TrainerForm, {}));
    assert.match(create, /Staff member/);
    assert.match(create, /name="staffId"/);
    const edit = renderToStaticMarkup(React.createElement(TrainerForm, { trainer:{staffId:7,fullName:'Test Staff',phone:'09123456789',email:'test@example.test',status:'Active',sessionRate:100} }));
    assert.match(edit, /Test Staff/);
    assert.match(edit, /Staff Management/);
    assert.doesNotMatch(edit, /name="(?:fullName|phone|email|staffId)"/);
  } finally { await vite.close(); }
});
