const auth = require('./authMiddleware');
module.exports = (req, res, next) => {
  if (req.headers.authorization) return auth(req, res, () => { req.viewerKey = `user:${req.user.userId}`; next(); });
  const visitor = req.headers['x-visitor-id'];
  if (typeof visitor === 'string' && /^[0-9a-f-]{36}$/i.test(visitor)) req.viewerKey = `guest:${visitor}`;
  next();
};
