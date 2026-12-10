/**
 * Logs in to Gmail SMTP with the transport sendAuthCode and sendPasswordResetLink build, and
 * sends nothing. It opens a connection only when SMTP_VERIFY=1, so an accidental run is inert.
 *
 *   SMTP_VERIFY=1 EMAIL_USER=... EMAIL_PASS=... node functions/scripts/smtp-verify.js
 */
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
});
const { host, port, secure } = transporter.transporter.options;
console.log(`nodemailer ${require('nodemailer/package.json').version}: ${host}:${port} secure=${secure}`);

if (process.env.SMTP_VERIFY !== '1') {
  console.log('SMTP_VERIFY is not 1: no connection opened.');
  process.exit(0);
}
if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
  console.error('EMAIL_USER and EMAIL_PASS must both be set.');
  process.exit(1);
}
transporter.verify().then(
  () => { console.log('verify(): Gmail accepted the login. No mail was sent.'); transporter.close(); },
  (err) => { console.error(`verify() failed: ${err.code || ''} ${err.message}`); process.exit(1); },
);
