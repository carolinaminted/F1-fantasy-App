const test = require('node:test');
const assert = require('node:assert/strict');
const { TRUSTED_HOPS, resolveClientIp, rateLimitKey } = require('../client-ip');

test('trusts one hop from the end by default', () => {
  assert.equal(TRUSTED_HOPS, 1);
});

test('uses the only entry when the caller sent no header of their own', () => {
  assert.equal(resolveClientIp({ 'x-forwarded-for': '203.0.113.7' }, '10.0.0.1'), '203.0.113.7');
});

test('ignores a forged leading entry', () => {
  const headers = { 'x-forwarded-for': '1.2.3.4, 203.0.113.7' };
  assert.equal(resolveClientIp(headers, '10.0.0.1'), '203.0.113.7');
});

test('ignores several forged entries and stray whitespace', () => {
  const headers = { 'x-forwarded-for': ' 1.1.1.1 ,2.2.2.2,  203.0.113.7 ' };
  assert.equal(resolveClientIp(headers, undefined), '203.0.113.7');
});

test('counts further back when more hops are trusted', () => {
  const headers = { 'x-forwarded-for': '1.2.3.4, 203.0.113.7, 35.191.0.1' };
  assert.equal(resolveClientIp(headers, undefined, 2), '203.0.113.7');
});

test('never reads past the start of a short header', () => {
  assert.equal(resolveClientIp({ 'x-forwarded-for': '203.0.113.7' }, undefined, 3), '203.0.113.7');
});

test('handles IPv6 addresses', () => {
  const headers = { 'x-forwarded-for': '::1, 2001:db8::42' };
  assert.equal(resolveClientIp(headers, undefined), '2001:db8::42');
});

test('joins a header delivered as an array', () => {
  const headers = { 'x-forwarded-for': ['1.2.3.4', '203.0.113.7'] };
  assert.equal(resolveClientIp(headers, undefined), '203.0.113.7');
});

test('falls back to the socket address when the header is missing or empty', () => {
  assert.equal(resolveClientIp({}, '10.0.0.1'), '10.0.0.1');
  assert.equal(resolveClientIp({ 'x-forwarded-for': ' , ' }, '10.0.0.1'), '10.0.0.1');
});

test('reports unknown when nothing identifies the caller', () => {
  assert.equal(resolveClientIp(undefined, undefined), 'unknown');
});

test('rateLimitKey leaves IPv4 and unknown callers as they are', () => {
  assert.equal(rateLimitKey('203.0.113.7'), '203.0.113.7');
  assert.equal(rateLimitKey('unknown'), 'unknown');
});

test('rateLimitKey puts every address in one IPv6 /64 in the same bucket', () => {
  const keys = ['2001:db8:1:2::42', '2001:db8:1:2:aaaa:bbbb:cccc:dddd', '2001:0DB8:0001:0002:0:0:0:1'].map(rateLimitKey);
  assert.deepEqual(new Set(keys), new Set(['2001:db8:1:2::/64']));
});

test('rateLimitKey keeps neighbouring /64s apart', () => {
  assert.notEqual(rateLimitKey('2001:db8:1:2::1'), rateLimitKey('2001:db8:1:3::1'));
});

test('rateLimitKey expands a compressed prefix', () => {
  assert.equal(rateLimitKey('2001:db8::1'), '2001:db8:0:0::/64');
  assert.equal(rateLimitKey('::1'), '0:0:0:0::/64');
});

test('rateLimitKey reads an IPv4-mapped address as the IPv4 caller it is', () => {
  assert.equal(rateLimitKey('::ffff:203.0.113.7'), '203.0.113.7');
  assert.equal(rateLimitKey('::FFFF:cb00:7107'), '203.0.113.7');
});

test('rateLimitKey drops a zone id and brackets', () => {
  assert.equal(rateLimitKey('[2001:db8:1:2::42]'), '2001:db8:1:2::/64');
  assert.equal(rateLimitKey('fe80::1%eth0'), 'fe80:0:0:0::/64');
});

test('rateLimitKey leaves a string that is not an address alone', () => {
  assert.equal(rateLimitKey('not:an:ip'), 'not:an:ip');
});
