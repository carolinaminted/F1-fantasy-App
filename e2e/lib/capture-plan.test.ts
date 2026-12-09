import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureGrep, captureKey, capturePaths, parseCaptureKeys, parseSides, parseSurfaceFilter, projectsOfKeys } from './capture-plan.ts';

test('parseSides reads one or two named sides', () => {
  assert.deepEqual(parseSides(undefined), []);
  assert.deepEqual(parseSides('[{"name":"base","baseURL":"http://127.0.0.1:3101"},{"name":"head","baseURL":"http://127.0.0.1:3100"}]'), [
    { name: 'base', baseURL: 'http://127.0.0.1:3101' },
    { name: 'head', baseURL: 'http://127.0.0.1:3100' },
  ]);
});

test('parseSides refuses bad input', () => {
  assert.throws(() => parseSides('nope'), /not JSON/);
  assert.throws(() => parseSides('[]'), /one or two/);
  assert.throws(() => parseSides('[{"name":"Bad Name","baseURL":"x"}]'), /bad side/);
  assert.throws(() => parseSides('[{"name":"a","baseURL":"x"},{"name":"a","baseURL":"y"}]'), /unique/);
});

test('parseSurfaceFilter returns null for all and refuses unknown ids', () => {
  assert.equal(parseSurfaceFilter(undefined, ['home']), null);
  assert.equal(parseSurfaceFilter('', ['home']), null);
  assert.deepEqual(parseSurfaceFilter('home, league', ['home', 'league', 'profile']), ['home', 'league']);
  assert.throws(() => parseSurfaceFilter('home,nope', ['home']), /unknown surface.*nope/);
});

test('keys and paths are stable and per side', () => {
  const key = captureKey('capture-mobile', 'league-hall', 'light');
  assert.equal(key, 'capture-mobile/league-hall--light');
  assert.deepEqual(capturePaths('/r', 'base', key), {
    png: '/r/base/capture-mobile/league-hall--light.png',
    aria: '/r/base/capture-mobile/league-hall--light.aria.yml',
  });
});

test('capture keys parse, refuse junk, and give each project its own title filter', () => {
  assert.equal(parseCaptureKeys(undefined), null);
  assert.equal(parseCaptureKeys(''), null);
  const keys = parseCaptureKeys('capture-mobile/home--light, capture-desktop/admin-home--dark')!;
  assert.deepEqual(projectsOfKeys(keys), ['capture-mobile', 'capture-desktop']);
  assert.throws(() => parseCaptureKeys('capture-mobile/home--sepia'), /bad capture key/);
  assert.throws(() => parseCaptureKeys('home--light'), /bad capture key/);
  const mobile = captureGrep(keys, 'capture-mobile');
  assert.ok(mobile.test('base home light [base]'));
  assert.ok(mobile.test('home light [head]'));
  assert.ok(!mobile.test('base admin-home light [base]'), 'home must not match admin-home');
  assert.ok(!mobile.test('base home dark [base]'));
  assert.ok(captureGrep(keys, 'capture-desktop').test('head admin-home dark [head]'));
  assert.ok(!captureGrep(keys, 'capture-webkit-mobile').test('base home light [base]'));
});
