import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serializeRegistrationFee } from '../src/features/plans/utils/registrationFee.js';

test('registration fee is serialized as a decimal string for the API', () => {
  assert.equal(serializeRegistrationFee(40000), '40000');
});

test('registration fee serialization rejects invalid whole-number values', () => {
  assert.throws(() => serializeRegistrationFee(-1));
  assert.throws(() => serializeRegistrationFee(40000.5));
});
