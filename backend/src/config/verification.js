const required = () => process.env.EMAIL_VERIFICATION_REQUIRED !== 'false';
const integer = (key, fallback, max) => {
  const value = Number(process.env[key] || fallback);
  if (!Number.isInteger(value) || value < 1 || value > max) throw new Error(`Invalid ${key}`);
  return value;
};
const settings = () => ({
  expiryMinutes: integer('EMAIL_VERIFICATION_EXPIRY_MINUTES', 30, 1440),
  cooldownSeconds: integer('EMAIL_RESEND_COOLDOWN_SECONDS', 60, 3600),
  dailyBudget: integer('EMAIL_DAILY_BUDGET', 280, 100000)
});
const isAdmin = (user) => Boolean(user?.emailVerified && !user.isDemo &&
  user.email?.toLowerCase() === (process.env.ADMIN_EMAIL || 'babhale.rohan6@gmail.com').trim().toLowerCase());
const canAuthenticate = (user) => Boolean(user && !user.isDemo && (!required() || user.emailVerified));
function validateEmailConfig() {
  if (!['true', 'false', undefined].includes(process.env.EMAIL_VERIFICATION_REQUIRED)) throw new Error('Invalid EMAIL_VERIFICATION_REQUIRED');
  settings();
  if (!required()) return;
  if (process.env.MAIL_MODE !== 'brevo' || !process.env.BREVO_API_KEY ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env.MAIL_FROM_EMAIL || '') || !process.env.MAIL_FROM_NAME) {
    throw new Error('Email verification requires MAIL_MODE=brevo, BREVO_API_KEY, MAIL_FROM_NAME and MAIL_FROM_EMAIL');
  }
  const url = new URL(process.env.FRONTEND_URL);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      !(url.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && url.protocol === 'http:'))) {
    throw new Error('FRONTEND_URL must be a valid HTTPS origin (HTTP allowed locally)');
  }
}
module.exports = { required, settings, isAdmin, canAuthenticate, validateEmailConfig };
