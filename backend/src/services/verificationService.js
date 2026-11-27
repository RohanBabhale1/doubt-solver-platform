const crypto = require('node:crypto');
const prisma = require('../config/db');
const redis = require('../config/redis');
const emailService = require('./emailService');
const { settings } = require('../config/verification');
const hashToken = token => crypto.createHash('sha256').update(token).digest('hex');
// Check every quota before changing any counters; Redis executes this atomically.
const LIMIT_SCRIPT = `
local retry = 0
for i, key in ipairs(KEYS) do
  if tonumber(redis.call('GET', key) or '0') >= tonumber(ARGV[(i-1)*2+1]) then
    retry = math.max(retry, redis.call('TTL', key), 1)
  end
end
if retry > 0 then return retry end
for i, key in ipairs(KEYS) do
  if redis.call('INCR', key) == 1 then redis.call('EXPIRE', key, ARGV[(i-1)*2+2]) end
end
return 0`;
async function reserve(keys, limits) {
  try { return Number(await redis.eval(LIMIT_SCRIPT, keys.length, ...keys, ...limits.flat())); }
  catch (_) { const err = new Error('Verification service temporarily unavailable'); err.status = 503; throw err; }
}
async function reserveEmail(email, ip) {
  const config = settings();
  return reserve([
    `verification:cooldown:${hashToken(email)}`, `verification:email:${hashToken(email)}`,
    `verification:ip:${hashToken(ip)}`, 'verification:daily'
  ], [[1, config.cooldownSeconds], [5, 3600], [20, 3600], [config.dailyBudget, 86400]]);
}
async function requestVerification(email, ip) {
  // Reserve even for nonexistent/verified accounts so status and cooldown do not reveal existence.
  const retryAfter = await reserveEmail(email, ip);
  if (retryAfter) return { retryAfter };
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.emailVerified || user.isDemo) return {};
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const updated = await prisma.user.updateMany({
    where: { id: user.id, emailVerified: false, isDemo: false },
    data: { verificationTokenHash: tokenHash, verificationExpiresAt: new Date(Date.now() + settings().expiryMinutes * 60000) }
  });
  if (!updated.count) return {};
  try { await emailService.sendVerificationEmail(email, token); }
  catch (_) {
    // Pending accounts and token remain recoverable. Do not expose account-specific delivery status.
    console.warn('[Email] Verification delivery failed; pending account retained');
  }
  return {};
}
async function consumeToken(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return false;
  const result = await prisma.user.updateMany({
    where: { verificationTokenHash: hashToken(token), verificationExpiresAt: { gt: new Date() }, emailVerified: false, isDemo: false },
    data: { emailVerified: true, emailVerifiedAt: new Date(), verificationTokenHash: null, verificationExpiresAt: null }
  });
  return result.count === 1;
}
module.exports = { hashToken, requestVerification, consumeToken, reserve, LIMIT_SCRIPT };
