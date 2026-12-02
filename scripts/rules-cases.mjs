import { NOW, EARLIER } from './rules-test-lib.mjs';

// Spike cases against the pre-SEC-02 rules: they settle the request shape and timestamp encoding.
export default [
  ['spike: anon reads maintenance', 'anon', 'get', 'app_state/maintenance', null, {}, 'ALLOW'],
  ['spike: anon cannot read a profile', 'anon', 'get', 'users/m1', null, { displayName: 'X' }, 'DENY'],
  ['spike: owner update reaches request.resource', 'member', 'update', 'users/m1',
    { displayName: 'Lights_Out', firstName: 'A' }, { displayName: 'Lights_Out', firstName: 'B' }, 'ALLOW'],
  ['spike: owner dues change is refused', 'member', 'update', 'users/m1',
    { displayName: 'Lights_Out', duesPaidStatus: 'Paid' }, { displayName: 'Lights_Out', duesPaidStatus: 'Unpaid' }, 'DENY'],
  ['spike: donation stamped at request time', 'member', 'create', 'users/m1/donations/d1',
    { userId: 'm1', createdAt: NOW }, null, 'ALLOW'],
  ['spike: donation stamped at another time', 'member', 'create', 'users/m1/donations/d1',
    { userId: 'm1', createdAt: EARLIER }, null, 'DENY'],
];
