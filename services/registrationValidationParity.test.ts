import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { validateDisplayName, validateRealName } from './validation.ts';

// The server keeps its own copy of these rules (functions/ is CommonJS); this holds them equal.
const require = createRequire(import.meta.url);
const server = require('../functions/registration-validation.js');

const DISPLAY_NAMES = [
  'Max', 'ab', 'a'.repeat(20), 'a'.repeat(21), 'Lewis_44', 'Team.Red-Bull', '  Padded  ', '',
  'Big Dick Racing', 'BigDickRacing', 'Modena', 'Hancock', 'Dickinson', 'admin', 'Team Admin',
  'SysAdmin', 'Fuckers', 'Emoji😀', 'Café',
];
const REAL_NAMES = ["O'Connor", 'José', 'Jean-Luc', 'Zoë', 'Smith2', '', '   ', 'x'.repeat(50), 'x'.repeat(51), 'St. John'];

for (const name of DISPLAY_NAMES) {
  test(`display name parity: ${JSON.stringify(name)}`, () => {
    assert.equal(server.displayNameError(name) === null, validateDisplayName(name).valid);
  });
}

for (const name of REAL_NAMES) {
  test(`real name parity: ${JSON.stringify(name)}`, () => {
    assert.equal(server.realNameError(name, 'First Name') === null, validateRealName(name, 'First Name').valid);
  });
}
