import assert from 'node:assert/strict';
import test from 'node:test';
import { staffErrorMessage, staffFieldErrors } from '../src/features/staff/utils/staffErrors.js';
import { ApiHttpError } from '../src/lib/httpClient.js';

test('staff errors classify obsolete sessions and uncertain network outcomes safely', () => {
  assert.equal(staffErrorMessage({ code: 'SESSION_OBSOLETE' }), 'Your session changed. The result was not applied.');
  assert.equal(staffErrorMessage(new Error('network'), 'save'), 'Unable to save staff. Please try again.');
  assert.equal(staffErrorMessage({ code: 'STAFF_RESPONSE_INVALID' }), 'The server response could not confirm the result. Refresh before trying again.');
  assert.equal(staffErrorMessage({ code: 'RESPONSE_PARSE_FAILED' }), 'The server response could not confirm the result. Refresh before trying again.');
});

test('staff errors retain safe operation-specific authorization feedback', () => {
  assert.equal(staffErrorMessage(new ApiHttpError({ status: 403 }), 'change employment status'), 'You do not have permission to perform this action.');
});

test('staff field errors map only supported API fields for inline feedback', () => {
  const error = new ApiHttpError({
    status: 400,
    data: { error: { fields: { phone: 'Phone already exists.', password: 'Too short.', internal: 'Do not expose.' } } },
  });
  assert.deepEqual(staffFieldErrors(error), { phone: 'Phone already exists.', password: 'Too short.' });
});
