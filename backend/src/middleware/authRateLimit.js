const { reserve, hashToken } = require('../services/verificationService');
module.exports = async (req, res, next) => {
  try {
    const retryAfter = await reserve([`auth:ip:${hashToken(req.ip)}`], [[60, 3600]]);
    if (retryAfter) { res.set('Retry-After', String(retryAfter)); return res.status(429).json({ message: 'Too many attempts. Try again later.', retryAfter }); }
    next();
  } catch (err) { next(err); }
};
