import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as subject from './lazyOrNothing.ts';

const Real = () => null;

test('a chunk that loads is handed to React.lazy as it is', async () => {
  const loaded = await subject.orNothing(() => Promise.resolve({ default: Real }))();
  assert.equal(loaded.default, Real);
});

test('a chunk that fails to load becomes a component that renders nothing', async () => {
  const load = subject.orNothing<object>(() => Promise.reject(new TypeError('Failed to fetch dynamically imported module')));
  const loaded = await load();
  assert.equal((loaded.default as (props: object) => unknown)({}), null);
});
