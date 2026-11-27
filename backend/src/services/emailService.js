const { settings } = require('../config/verification');
async function sendVerificationEmail(email, token) {
  const url = new URL('/verify-email', process.env.FRONTEND_URL);
  url.searchParams.set('token', token);
  try {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: process.env.MAIL_FROM_NAME, email: process.env.MAIL_FROM_EMAIL },
        to: [{ email }], subject: 'Verify your DoubtSolve account',
        htmlContent: `<h2>Welcome to DoubtSolve</h2><p>Confirm your email to activate your account.</p><p><a href="${url.href}">Verify email address</a></p><p>This link expires in ${settings().expiryMinutes} minutes. If you did not register, ignore this email.</p>`,
        textContent: `Verify your DoubtSolve email: ${url.href}. Expires in ${settings().expiryMinutes} minutes. Ignore this if you did not register.`
      }),
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error('Provider rejected email');
  } catch (_) {
    // Never retain provider response bodies, recipient addresses, credentials or raw tokens in errors.
    throw new Error('Verification email could not be sent. Please try again later.');
  }
}
module.exports = { sendVerificationEmail };
