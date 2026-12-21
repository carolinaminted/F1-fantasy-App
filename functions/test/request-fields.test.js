const test = require('node:test');
const assert = require('node:assert/strict');
const { requestFields } = require('../request-fields');

test('requestFields passes a plain object through', () => {
  const data = { email: 'a@example.com' };
  assert.equal(requestFields(data), data);
});

test('requestFields turns anything that is not a plain object into an empty one', () => {
  for (const data of [null, undefined, 42, 'a@example.com', true, ['a@example.com']]) {
    assert.deepEqual(requestFields(data), {}, `for ${JSON.stringify(data)}`);
  }
});
