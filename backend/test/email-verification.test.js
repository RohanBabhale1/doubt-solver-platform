const { test, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { once } = require('node:events');
const http = require('node:http');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { io: connect } = require('socket.io-client');
const prisma = require('../src/config/db');
const redis = require('../src/config/redis');
const emailService = require('../src/services/emailService');
const verification = require('../src/services/verificationService');
const config = require('../src/config/verification');
process.env.JWT_SECRET = 'isolated-verification-tests-secret';
process.env.EMAIL_VERIFICATION_REQUIRED = 'true';
process.env.FRONTEND_URL = 'https://frontend.example';
process.env.MAIL_MODE = 'brevo';
process.env.BREVO_API_KEY = 'test-key';
process.env.MAIL_FROM_NAME = 'DoubtSolve';
process.env.MAIL_FROM_EMAIL = 'sender@example.com';
let users, sent, limits, failDelivery;
const originalFetch = global.fetch;
const password = 'correct-password';
const passwordHash = bcrypt.hashSync(password, 4);
prisma.user.findUnique = async ({ where }) => [...users.values()].find(u => where.id ? u.id === where.id : u.email === where.email) || null;
prisma.user.create = async ({ data }) => {
  if (users.has(data.email)) throw Object.assign(new Error('Duplicate'), { code: 'P2002' });
  const user = { ...data, id: `user-${users.size}`, emailVerified: false, isDemo: false };
  users.set(data.email, user); return user;
};
prisma.user.updateMany = async ({ where, data }) => {
  const user = [...users.values()].find(u =>
    (!where.id || u.id === where.id) && u.emailVerified === where.emailVerified && !u.isDemo &&
    (!where.verificationTokenHash || u.verificationTokenHash === where.verificationTokenHash) &&
    (!where.verificationExpiresAt || u.verificationExpiresAt > where.verificationExpiresAt.gt));
  if (!user) return { count: 0 };
  Object.assign(user, data); return { count: 1 };
};
redis.get = async () => null;
redis.sadd = redis.srem = async () => 1;
redis.eval = async (_script, count, ...args) => {
  const keys = args.slice(0, count), pairs = args.slice(count);
  let retry = 0;
  for (let i = 0; i < count; i++) {
    const existing = limits.get(keys[i]);
    if (existing?.until > Date.now() && existing.count >= Number(pairs[i * 2])) retry = Math.max(retry, Math.ceil((existing.until - Date.now()) / 1000));
  }
  if (retry) return retry;
  keys.forEach((key, i) => {
    let v = limits.get(key);
    if (!v || v.until <= Date.now()) v = { count: 0, until: Date.now() + Number(pairs[i * 2 + 1]) * 1000 };
    v.count++; limits.set(key, v);
  }); return 0;
};
beforeEach(() => {
  users = new Map(); sent = []; limits = new Map(); failDelivery = false;
  global.fetch = async (url, options) => {
    if (url !== 'https://api.brevo.com/v3/smtp/email') return originalFetch(url, options);
    const body = JSON.parse(options.body);
    assert.equal(options.headers['api-key'], 'test-key');
    assert(options.signal instanceof AbortSignal);
    sent.push(body);
    return { ok: !failDelivery, status: failDelivery ? 500 : 201 };
  };
});
after(async () => { global.fetch = originalFetch; redis.disconnect(); await prisma.$disconnect(); });
const addUser = (email = 'student@example.com', fields = {}) => {
  const user = { id: `u-${users.size}`, email, name: 'Student', password: passwordHash, emailVerified: false, isDemo: false, ...fields };
  users.set(email, user); return user;
};
const rawToken = () => new URL(sent.at(-1).textContent.match(/https:\/\/\S+/)[0].replace(/\.$/, '')).searchParams.get('token');
const expireCooldown = (email = 'student@example.com') => limits.delete(`verification:cooldown:${verification.hashToken(email)}`);
async function withAPI(fn) {
  const app = express(); app.use(express.json()); app.use('/auth', require('../src/routes/authRoutes'));
  app.get('/protected', require('../src/middleware/authMiddleware'), (_req, res) => res.json({ ok: true }));
  app.get('/admin', require('../src/middleware/authMiddleware'), require('../src/middleware/adminMiddleware'), (_req, res) => res.json({ ok: true }));
  app.use((_req, res) => res.status(404).json({ message: 'Not found' }));
  app.use(require('../src/middleware/errorMiddleware'));
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const call = async (route, body, token) => {
    const res = await originalFetch(`http://127.0.0.1:${server.address().port}${route}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, ...(body && { body: JSON.stringify(body) }) });
    return { status: res.status, body: await res.json() };
  };
  try { await fn(call); } finally { await new Promise(r => server.close(r)); }
}
test('registration sends Brevo HTTPS email, stores only a hash, and returns no session or token', async () => {
  await withAPI(async call => {
    const response = await call('/auth/register', { name: 'Student', email: ' Student@Example.com ', password });
    assert.equal(response.status, 202); assert.equal(response.body.verificationRequired, true);
    assert.equal(response.body.token, undefined); assert.equal(response.body.user, undefined);
    const user = users.get('student@example.com');
    assert(await bcrypt.compare(password, user.password));
    assert.equal(user.verificationTokenHash, verification.hashToken(rawToken()));
    assert(Math.abs(user.verificationExpiresAt - Date.now() - 1800000) < 5000);
    assert(!JSON.stringify(response).includes(rawToken()));
  });
});
test('duplicates preserve original password and generic response, including verified accounts', async () => {
  const user = addUser();
  await withAPI(async call => {
    const response = await call('/auth/register', { name: 'Attacker', email: user.email, password: 'different-password' });
    assert.equal(response.status, 202); assert.equal(user.password, passwordHash); assert.equal(user.name, 'Student');
    const verified = addUser('verified@example.com', { emailVerified: true });
    const second = await call('/auth/register', { name: 'Other', email: verified.email, password });
    assert.deepEqual(second.body, response.body); assert.equal(sent.length, 1);
  });
});
test('failed delivery retains pending account and supports resend recovery without leaking provider errors', async () => {
  failDelivery = true;
  await withAPI(async call => {
    const failed = await call('/auth/register', { name: 'Student', email: 'student@example.com', password });
    assert.equal(failed.status, 202); assert.equal(users.size, 1);
    const firstToken = rawToken();
    expireCooldown(); failDelivery = false;
    assert.equal((await call('/auth/resend-verification', { email: 'student@example.com' })).status, 202);
    assert.equal(await verification.consumeToken(firstToken), false);
    assert.equal(await verification.consumeToken(rawToken()), true);
  });
});
test('verification is single-use under simultaneous requests; expired and invalid tokens fail', async () => {
  const user = addUser(); await verification.requestVerification(user.email, 'ip');
  const token = rawToken();
  const results = await Promise.all(Array.from({ length: 12 }, () => verification.consumeToken(token)));
  assert.equal(results.filter(Boolean).length, 1); assert.equal(user.verificationTokenHash, null);
  assert.equal(await verification.consumeToken(token), false);
  assert.equal(await verification.consumeToken({ token }), false);
  assert.equal(await verification.consumeToken('invalid'), false);
  user.emailVerified = false; expireCooldown(); await verification.requestVerification(user.email, 'ip');
  user.verificationExpiresAt = new Date(Date.now() - 1);
  assert.equal(await verification.consumeToken(rawToken()), false);
});
test('POST confirmation required; invalid and expired links share a safe error', async () => {
  await withAPI(async call => {
    assert.equal((await call('/auth/verify-email')).status, 404);
    assert.equal((await call('/auth/verify-email', { token: 'bad' })).status, 400);
  });
});
test('resend limits enforce cooldown, five per email per hour, IP limit and global budget', async () => {
  const user = addUser();
  await verification.requestVerification(user.email, 'ip');
  assert((await verification.requestVerification(user.email, 'ip')).retryAfter > 0);
  for (let i = 1; i < 5; i++) { expireCooldown(); assert.equal((await verification.requestVerification(user.email, 'ip')).retryAfter, undefined); }
  expireCooldown(); assert((await verification.requestVerification(user.email, 'different-ip')).retryAfter > 60);
  limits.clear();
  for (let i = 0; i < 20; i++) await verification.requestVerification(`unknown${i}@example.com`, 'ip');
  assert((await verification.requestVerification('next@example.com', 'ip')).retryAfter > 0);
  limits.clear(); process.env.EMAIL_DAILY_BUDGET = '1';
  try {
    await verification.requestVerification('one@example.com', 'one');
    assert((await verification.requestVerification('two@example.com', 'two')).retryAfter > 0);
  } finally { delete process.env.EMAIL_DAILY_BUDGET; }
});
test('nonexistent, verified and fictional users receive identical responses and no email', async () => {
  addUser('verified@example.com', { emailVerified: true }); addUser('demo@example.com', { isDemo: true });
  await withAPI(async call => {
    const responses = [];
    for (const email of ['unknown@example.com', 'verified@example.com', 'demo@example.com']) responses.push(await call('/auth/resend-verification', { email }));
    assert.deepEqual(responses[0], responses[1]); assert.deepEqual(responses[1], responses[2]); assert.equal(sent.length, 0);
  });
});
test('login checks password first; old JWT cannot bypass verification; verified login works', async () => {
  const user = addUser(); const oldToken = jwt.sign({ userId: user.id, isAdmin: true }, process.env.JWT_SECRET);
  await withAPI(async call => {
    assert.equal((await call('/auth/login', { email: user.email, password: 'wrong' })).status, 401);
    const blocked = await call('/auth/login', { email: user.email, password }); assert.equal(blocked.status, 403); assert.equal(blocked.body.code, 'EMAIL_NOT_VERIFIED');
    assert.equal((await call('/protected', null, oldToken)).status, 403);
    user.emailVerified = true;
    const login = await call('/auth/login', { email: user.email, password }); assert.equal(login.status, 200); assert(login.body.token);
    assert.equal((await call('/protected', null, login.body.token)).status, 200);
    assert.equal((await call('/admin', null, oldToken)).status, 403);
    users.clear(); assert.equal((await call('/protected', null, oldToken)).status, 401);
  });
});
test('only verified owner is admin, even when verification is disabled locally', async () => {
  const user = addUser('babhale.rohan6@gmail.com'); const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET);
  assert.equal(config.isAdmin(user), false);
  process.env.EMAIL_VERIFICATION_REQUIRED = 'false';
  try { assert.equal(config.isAdmin(user), false); } finally { process.env.EMAIL_VERIFICATION_REQUIRED = 'true'; }
  user.emailVerified = true;
  await withAPI(async call => { assert.equal((await call('/admin', null, token)).status, 200); });
  user.isDemo = true; assert.equal(config.isAdmin(user), false);
});
test('socket rejects unverified/deleted users and accepts verified users', { timeout: 10000 }, async () => {
  const user = addUser(); const server = http.createServer(); const io = require('../src/config/socket').initSocket(server);
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const clients = [];
  const open = () => { const client = connect(`http://127.0.0.1:${server.address().port}`, { auth: { token: jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '1h' }) }, transports: ['websocket'], reconnection: false }); clients.push(client); return client; };
  try {
    assert.equal((await once(open(), 'connect_error'))[0].message, 'Unauthorized');
    user.emailVerified = true; const client = open(); await once(client, 'connect');
    users.clear(); const disconnected = once(client, 'disconnect'); client.emit('join_doubt', { doubtId: 'd' }); await disconnected;
    assert.equal((await once(open(), 'connect_error'))[0].message, 'Unauthorized');
  } finally { clients.forEach(c => c.disconnect()); await new Promise(r => io.close(r)); }
});
test('email configuration and transport errors are sanitized; Redis outage fails closed', async () => {
  config.validateEmailConfig(); process.env.MAIL_MODE = 'smtp';
  assert.throws(config.validateEmailConfig, /MAIL_MODE/); process.env.MAIL_MODE = 'brevo';
  failDelivery = true;
  await assert.rejects(emailService.sendVerificationEmail('a@example.com', 'secret-token'), err => !err.message.includes('secret-token') && !err.message.includes('test-key'));
  const original = redis.eval; redis.eval = async () => { throw new Error('secret connection'); };
  try { await assert.rejects(verification.requestVerification('a@example.com', 'ip'), err => err.status === 503 && !err.message.includes('secret')); }
  finally { redis.eval = original; }
});
