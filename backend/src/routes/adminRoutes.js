const router = require('express').Router();
const prisma = require('../config/db');
const moderation = require('../services/moderationService');
router.use(require('../middleware/authMiddleware'), require('../middleware/adminMiddleware'));
router.get('/users', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : '';
    const where = { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] };
    const [users, total] = await Promise.all([
      prisma.user.findMany({ where, skip: (page - 1) * 20, take: 20, orderBy: { createdAt: 'desc' }, select: { id: true, name: true, email: true, avatarUrl: true, emailVerified: true, isDemo: true, _count: { select: { doubts: true, replies: true } } } }),
      prisma.user.count({ where })
    ]);
    res.json({ users, total, page, pages: Math.ceil(total / 20) });
  } catch (err) { next(err); }
});
router.delete('/users/:id', async (req, res, next) => {
  try {
    if (req.params.id === req.user.userId) return res.status(400).json({ message: 'You cannot delete your own administrator account.' });
    await moderation.deleteUser(req.params.id);
    res.json({ message: 'User and their posts deleted. Uploaded media cleanup queued.' });
  } catch (err) { next(err); }
});
router.delete('/uploads/:kind/:id', async (req, res, next) => {
  try {
    if (!['avatar', 'doubt'].includes(req.params.kind)) return res.status(400).json({ message: 'Invalid upload type' });
    await moderation.removeUpload(req.params.kind, req.params.id);
    res.json({ message: 'Upload removed. Storage cleanup queued.' });
  } catch (err) { next(err); }
});
module.exports = router;
