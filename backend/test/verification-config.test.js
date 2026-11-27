const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateEmailConfig } = require('../src/config/verification');
function withConfig(changes, fn) {
  const values = { EMAIL_VERIFICATION_REQUIRED: 'true', MAIL_MODE: 'brevo', BREVO_API_KEY: 'private-test-api-key', MAIL_FROM_NAME: 'DoubtSolve', MAIL_FROM_EMAIL: 'sender@example.com', FRONTEND_URL: 'https://frontend.example', ...changes };
  const saved = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  try { for (const [key, value] of Object.entries(values)) process.env[key] = value; fn(); }
  finally { for (const [key, value] of Object.entries(saved)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
}
test('startup identifies each invalid email setting without exposing configured values', () => {
  for (const [key, value] of Object.entries({ MAIL_MODE: 'wrong-provider', BREVO_API_KEY: '  ', MAIL_FROM_NAME: '', MAIL_FROM_EMAIL: 'private-invalid-address' })) {
    withConfig({ [key]: value }, () => assert.throws(validateEmailConfig, err => {
      assert(err.message.includes(key));
      assert(!err.message.includes('private-test-api-key'));
      assert(!err.message.includes('private-invalid-address'));
      assert(!err.message.includes('wrong-provider'));
      return true;
    }));
  }
});
test('startup reports all missing email settings in one safe diagnostic', () => {
  withConfig({ MAIL_MODE: '', BREVO_API_KEY: '', MAIL_FROM_NAME: '', MAIL_FROM_EMAIL: '' }, () => {
    assert.throws(validateEmailConfig, err => ['MAIL_MODE', 'BREVO_API_KEY', 'MAIL_FROM_NAME', 'MAIL_FROM_EMAIL'].every(key => err.message.includes(key)));
  });
});
test('valid configuration passes; invalid frontend URL never appears in errors', () => {
  withConfig({}, () => assert.doesNotThrow(validateEmailConfig));
  withConfig({ FRONTEND_URL: 'private-invalid-url' }, () => assert.throws(validateEmailConfig, err => err.message.includes('FRONTEND_URL') && !err.message.includes('private-invalid-url')));
});
