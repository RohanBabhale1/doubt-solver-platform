const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/db');
const redis = require('../config/redis');

const { required, isAdmin, canAuthenticate, settings } = require('../config/verification');
const verification = require('../services/verificationService');
const emailValue = value => typeof value === 'string' ? value.trim().toLowerCase() : '';
const validEmail = email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !/\.(example|invalid|test)$/.test(email);
const pending = (res, status = 202) => res.status(status).json({
  verificationRequired: true, resendAfter: settings().cooldownSeconds,
  message: 'If this address belongs to a pending account, a verification email has been requested. Check spam or try resending later.'
});
const session = (user) => ({
  token: jwt.sign({ userId: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '7d' }),
  user: { id: user.id, name: user.name, email: user.email, avatarUrl: user.avatarUrl, bio: user.bio, emailVerified: user.emailVerified, isAdmin: isAdmin(user) }
});
exports.register = async (req, res, next) => {
  try {
    const { name, password } = req.body;
    const email = emailValue(req.body.email);
    if (typeof name !== 'string' || !name.trim() || name.length > 100 || !validEmail(email) ||
        typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72) {
      return res.status(400).json({ message: 'Enter a name (up to 100 characters), valid email, and password of at least 8 characters (at most 72 bytes).' });
    }
    const hashed = await bcrypt.hash(password, 10);
    let user;
    try { user = await prisma.user.create({ data: { name: name.trim(), email, password: hashed } }); }
    catch (err) { if (err.code !== 'P2002') throw err; }
    if (!required()) {
      if (!user) return res.status(409).json({ message: 'Unable to register. Try signing in.' });
      return res.status(201).json(session(user));
    }
    // Duplicate registration never changes a password or other account data.
    // Use the resend page for pending accounts, without exposing whether an account exists.
    const result = await verification.requestVerification(email, req.ip);
    if (result.retryAfter) return res.status(429).json({ message: 'Please wait before requesting another email.', retryAfter: result.retryAfter });
    return pending(res);
  } catch (err) { next(err); }
};
exports.resendVerification = async (req, res, next) => {
  try {
    const email = emailValue(req.body.email);
    if (!validEmail(email)) return res.status(400).json({ message: 'Enter a valid email address.' });
    if (!required()) return pending(res);
    const result = await verification.requestVerification(email, req.ip);
    if (result.retryAfter) {
      res.set('Retry-After', String(result.retryAfter));
      return res.status(429).json({ message: 'Please wait before requesting another email.', retryAfter: result.retryAfter });
    }
    pending(res);
  } catch (err) { next(err); }
};
exports.verifyEmail = async (req, res, next) => {
  try {
    if (!await verification.consumeToken(req.body.token)) return res.status(400).json({ code: 'INVALID_OR_EXPIRED_TOKEN', message: 'This link is invalid, expired, or already used. Request a new verification email.' });
    res.json({ message: 'Email verified. You can now sign in.' });
  } catch (err) { next(err); }
};
exports.login = async (req, res, next) => {
  try {
    const email = emailValue(req.body.email);
    const { password } = req.body;
    if (!validEmail(email) || typeof password !== 'string') return res.status(400).json({ message: 'Enter a valid email and password.' });
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !await bcrypt.compare(password, user.password) || user.isDemo) return res.status(401).json({ message: 'Invalid email or password' });
    if (!canAuthenticate(user)) return res.status(403).json({ code: 'EMAIL_NOT_VERIFIED', message: 'Please verify your email before logging in.' });
    res.json(session(user));
  } catch (err) { next(err); }
};

exports.logout = async (req, res, next) => {
  try {
    const token = req.headers.authorization.split(' ')[1];
    const decoded = jwt.decode(token);
    const ttl = decoded.exp - Math.floor(Date.now() / 1000);
    if (ttl > 0) {
      await redis.set(`blacklist:${token}`, '1', 'EX', ttl);
    }
    const { getIO } = require('../config/socket');
    for (const socket of getIO().sockets.sockets.values()) {
      if (socket.data.token === token) socket.disconnect(true);
    }
    res.json({ message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
};

exports.getMe = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true, name: true, email: true,
        bio: true, avatarUrl: true, createdAt: true, emailVerified: true, isDemo: true,
        _count: { select: { doubts: true, replies: true } }
      }
    });
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ ...user, isAdmin: isAdmin(user) });
  } catch (err) {
    next(err);
  }
};

exports.refreshToken = async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.userId } });
    if (!user) return res.status(404).json({ message: 'User not found' });

    const token = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    res.json({ token });
  } catch (err) {
    next(err);
  }
};