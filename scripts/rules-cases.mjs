import { NOW, EARLIER } from './rules-test-lib.mjs';

const profile = (o = {}) => ({
  displayName: 'Lights_Out', email: 'member@example.com', firstName: 'Max', lastName: 'Verstappen',
  duesPaidStatus: 'Unpaid', createdAt: NOW, ...o,
});
const stored = (o = {}) => ({
  displayName: 'Lights_Out', email: 'member@example.com', firstName: 'Max', lastName: 'Verstappen',
  duesPaidStatus: 'Unpaid', createdAt: EARLIER, ...o,
});

const users = [
  ['users: owner reads own profile', 'member', 'get', 'users/m1', null, stored(), 'ALLOW'],
  ['users: member cannot read another profile', 'member', 'get', 'users/m2', null, stored({ email: 'other@example.com' }), 'DENY'],
  ['users: admin reads any profile', 'admin', 'get', 'users/m1', null, stored(), 'ALLOW'],
  ['users: anon cannot read a profile', 'anon', 'get', 'users/m1', null, stored(), 'DENY'],
  ['users: owner creates a valid profile', 'member', 'create', 'users/m1', profile(), null, 'ALLOW'],
  ['users: C1 create with isAdmin refused', 'member', 'create', 'users/m1', profile({ isAdmin: true }), null, 'DENY'],
  ['users: create as Paid refused', 'member', 'create', 'users/m1', profile({ duesPaidStatus: 'Paid' }), null, 'DENY'],
  ['users: create with another email refused', 'member', 'create', 'users/m1', profile({ email: 'x@example.com' }), null, 'DENY'],
  ['users: create with a client-chosen createdAt refused', 'member', 'create', 'users/m1', profile({ createdAt: EARLIER }), null, 'DENY'],
  ['users: create with a restricted display name refused', 'member', 'create', 'users/m1', profile({ displayName: 'Team Admin' }), null, 'DENY'],
  ['users: create for another uid refused', 'member', 'create', 'users/m2', profile(), null, 'DENY'],
  ['users: owner renames', 'member', 'update', 'users/m1', stored({ displayName: 'New_Name' }), stored(), 'ALLOW'],
  ['users: owner sets an accented first name', 'member', 'update', 'users/m1', stored({ firstName: 'José' }), stored(), 'ALLOW'],
  ["users: owner sets an apostrophe last name", 'member', 'update', 'users/m1', stored({ lastName: "O'Connor" }), stored(), 'ALLOW'],
  ['users: owner dismisses an announcement', 'member', 'update', 'users/m1', stored({ dismissedAnnouncements: ['a1'] }), stored(), 'ALLOW'],
  ['users: C1 owner adds isAdmin refused', 'member', 'update', 'users/m1', stored({ isAdmin: true }), stored(), 'DENY'],
  ['users: owner marks dues Paid refused', 'member', 'update', 'users/m1', stored({ duesPaidStatus: 'Paid' }), stored(), 'DENY'],
  ['users: owner changes email refused', 'member', 'update', 'users/m1', stored({ email: 'x@example.com' }), stored(), 'DENY'],
  ['users: owner renames to a too-short name refused', 'member', 'update', 'users/m1', stored({ displayName: 'ab' }), stored(), 'DENY'],
  ['users: owner renames to a blocked substring refused', 'member', 'update', 'users/m1', stored({ displayName: 'Shitbox' }), stored(), 'DENY'],
  ['users: owner renames to a blocked whole word refused', 'member', 'update', 'users/m1', stored({ displayName: 'Lol Mod' }), stored(), 'DENY'],
  ['users: whole-word block spares Modena', 'member', 'update', 'users/m1', stored({ displayName: 'Modena' }), stored(), 'ALLOW'],
  ['users: SysAdmin passes the rules (accepted camel-case gap)', 'member', 'update', 'users/m1', stored({ displayName: 'SysAdmin' }), stored(), 'ALLOW'],
  ['users: owner sets a digit in a real name refused', 'member', 'update', 'users/m1', stored({ lastName: 'Smith2' }), stored(), 'DENY'],
  ['users: member updates another profile refused', 'member', 'update', 'users/m2', stored({ displayName: 'New_Name' }), stored(), 'DENY'],
  ['users: admin marks dues Paid', 'admin', 'update', 'users/m1', stored({ duesPaidStatus: 'Paid' }), stored(), 'ALLOW'],
  ['users: admin cannot set isAdmin', 'admin', 'update', 'users/m1', stored({ isAdmin: true }), stored(), 'DENY'],
  ['users: admin cannot change email', 'admin', 'update', 'users/m1', stored({ email: 'x@example.com' }), stored(), 'DENY'],
  ['users: admin cannot change createdAt', 'admin', 'update', 'users/m1', stored({ createdAt: NOW }), stored(), 'DENY'],
  ['users: admin deletes a profile', 'admin', 'delete', 'users/m1', null, stored(), 'ALLOW'],
  ['users: owner cannot delete own profile', 'member', 'delete', 'users/m1', null, stored(), 'DENY'],
  ['donations: owner reads', 'member', 'get', 'users/m1/donations/d1', null, { userId: 'm1' }, 'ALLOW'],
  ['donations: owner cannot create', 'member', 'create', 'users/m1/donations/d1', { userId: 'm1', createdAt: NOW }, null, 'DENY'],
];

export default [...users];
