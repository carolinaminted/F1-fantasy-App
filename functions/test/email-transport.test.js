const test = require('node:test');
const assert = require('node:assert/strict');
const nodemailer = require('nodemailer');

// sendAuthCode and sendPasswordResetLink build exactly this transport (functions/index.js). A
// nodemailer upgrade must keep `service: "gmail"` resolving to implicit TLS on 465 ([SEC-12]).
// Constructing a transport opens no connection.
test('the gmail service resolves to smtp.gmail.com over implicit TLS', () => {
  const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: 'bot@example.com', pass: 'unused' } });
  const { host, port, secure } = transporter.transporter.options;
  assert.deepEqual({ host, port, secure }, { host: 'smtp.gmail.com', port: 465, secure: true });
  assert.equal(typeof transporter.verify, 'function');
  transporter.close();
});
