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

const pub = (o = {}) => ({
  displayName: 'Lights_Out', totalPoints: 0, rank: 999,
  breakdown: { gp: 0, sprint: 0, quali: 0, fl: 0, p22: 0 }, ...o,
});
const picks = { bahrain: { gp: ['d1'], quali: ['d2'] } };

const reads = [
  ['public_users: member reads the leaderboard', 'member', 'get', 'public_users/m2', null, pub(), 'ALLOW'],
  ['public_users: anon cannot read', 'anon', 'get', 'public_users/m2', null, pub(), 'DENY'],
  ['public_users: orphan login cannot read', 'orphan', 'get', 'public_users/m2', null, pub(), 'DENY'],
  ['public_users: owner creates a zeroed entry', 'member', 'create', 'public_users/m1', pub(), null, 'ALLOW'],
  ['public_users: owner creates with points refused', 'member', 'create', 'public_users/m1', pub({ totalPoints: 500 }), null, 'DENY'],
  ['public_users: owner creates ranked first refused', 'member', 'create', 'public_users/m1', pub({ rank: 1 }), null, 'DENY'],
  ['public_users: owner creates with an extra key refused', 'member', 'create', 'public_users/m1', pub({ isAdmin: true }), null, 'DENY'],
  ['public_users: owner renames', 'member', 'update', 'public_users/m1', pub({ displayName: 'New_Name', totalPoints: 120, rank: 3 }), pub({ totalPoints: 120, rank: 3 }), 'ALLOW'],
  ['public_users: owner sets a photo', 'member', 'update', 'public_users/m1', pub({ photoURL: 'https://example.com/a.png' }), pub(), 'ALLOW'],
  ['public_users: owner sets own points refused', 'member', 'update', 'public_users/m1', pub({ totalPoints: 9999 }), pub(), 'DENY'],
  ['public_users: owner adds an unknown key refused', 'member', 'update', 'public_users/m1', pub({ isAdmin: true }), pub(), 'DENY'],
  ['public_users: owner renames to a restricted name refused', 'member', 'update', 'public_users/m1', pub({ displayName: 'Admin' }), pub(), 'DENY'],
  ['public_users: member updates another entry refused', 'member', 'update', 'public_users/m2', pub({ displayName: 'New_Name' }), pub(), 'DENY'],
  ['public_users: admin sets points', 'admin', 'update', 'public_users/m1', pub({ totalPoints: 50 }), pub(), 'ALLOW'],
  ['userPicks: member reads rival picks', 'member', 'get', 'userPicks/m2', null, picks, 'ALLOW'],
  ['userPicks: anon cannot read', 'anon', 'get', 'userPicks/m2', null, picks, 'DENY'],
  ['userPicks: orphan login cannot read', 'orphan', 'get', 'userPicks/m2', null, picks, 'DENY'],
  ['userPicks: owner writes own picks (until B2)', 'member', 'update', 'userPicks/m1', picks, {}, 'ALLOW'],
  ['userPicks: member writes another member picks refused', 'member', 'update', 'userPicks/m2', picks, {}, 'DENY'],
  ['userPicks: admin writes picks on behalf', 'admin', 'update', 'userPicks/m1', picks, {}, 'ALLOW'],
  ['app_state: member reads entities', 'member', 'get', 'app_state/entities', null, {}, 'ALLOW'],
  ['app_state: orphan login cannot read entities', 'orphan', 'get', 'app_state/entities', null, {}, 'DENY'],
  ['app_state: anon reads maintenance', 'anon', 'get', 'app_state/maintenance', null, {}, 'ALLOW'],
  ['app_state: member cannot write results', 'member', 'update', 'app_state/race_results', { x: 1 }, {}, 'DENY'],
  ['app_state: admin writes results', 'admin', 'update', 'app_state/race_results', { x: 1 }, {}, 'ALLOW'],
  ['season_config: member reads', 'member', 'get', 'season_config/current', null, {}, 'ALLOW'],
  ['season_config: orphan login cannot read', 'orphan', 'get', 'season_config/current', null, {}, 'DENY'],
  ['season_config: admin cannot write', 'admin', 'update', 'season_config/current', { a: 1 }, {}, 'DENY'],
  ['season_archives: member reads a nested document', 'member', 'get', 'season_archives/2026/standings/m1', null, {}, 'ALLOW'],
  ['season_archives: orphan login cannot read', 'orphan', 'get', 'season_archives/2026', null, {}, 'DENY'],
  ['season_archives: admin cannot write', 'admin', 'update', 'season_archives/2026', { a: 1 }, {}, 'DENY'],
  ['career_stats: member reads', 'member', 'get', 'career_stats/m2', null, {}, 'ALLOW'],
  ['career_stats: admin cannot write', 'admin', 'update', 'career_stats/m2', { a: 1 }, {}, 'DENY'],
  ['career_stats: admin deletes', 'admin', 'delete', 'career_stats/m2', null, {}, 'ALLOW'],
  ['season_ops: member cannot read', 'member', 'get', 'season_ops/2026', null, {}, 'DENY'],
  ['season_ops: admin reads', 'admin', 'get', 'season_ops/2026', null, {}, 'ALLOW'],
];

export default [...users, ...reads];
