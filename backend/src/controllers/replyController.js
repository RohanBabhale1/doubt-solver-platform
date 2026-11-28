const { validateParent } = require('../services/replyThreadService');
const { recordView } = require('../services/viewService');
const { withNotification } = require('../services/notificationService');
const prisma = require('../config/db');
const redis = require('../config/redis');
const { getIO } = require('../config/socket');

const REPLY_INCLUDE = {
  author: { select: { id: true, name: true, avatarUrl: true } },
  votes: { select: { userId: true } }
};

exports.getReplies = async (req, res, next) => {
  try {
    const { id: doubtId } = req.params;
    const replies = await prisma.reply.findMany({
      where: { doubtId },
      include: REPLY_INCLUDE,
      orderBy: [{ isAccepted: 'desc' }, { voteCount: 'desc' }, { createdAt: 'asc' }]
    });
    res.json(replies);
  } catch (err) {
    next(err);
  }
};

exports.createReply = async (req, res, next) => {
  try {
    const { id: doubtId } = req.params;
    const { body, parentReplyId } = req.body;

    if (typeof body !== 'string' || !body.trim() || body.length > 20000) {
      return res.status(400).json({ message: 'Reply must contain 1 to 20,000 characters' });
    }

    const doubt = await prisma.doubt.findUnique({
      where: { id: doubtId },
      include: { author: { select: { id: true, name: true } } }
    });
    if (!doubt) return res.status(404).json({ message: 'Doubt not found' });

    let parent = null;
    const { result: reply } = await withNotification(
      async (tx) => {
        parent = await validateParent(tx, parentReplyId, doubtId);
        await recordView(doubtId, `user:${req.user.userId}`, tx);
        return tx.reply.create({ data: { body: body.trim(), doubtId, parentReplyId: parent?.id || null, authorId: req.user.userId }, include: REPLY_INCLUDE });
      },
      (created) => ({ event: parent ? 'reply-to-reply-added' : 'reply-added', timestamp: new Date().toISOString(), data: {
        replyId: created.id, doubtId, parentAuthorId: parent?.authorId, doubtAuthorId: doubt.authorId,
        replyAuthorId: req.user.userId, replyAuthorName: created.author.name
      } })
    );

    // A committed reply must not appear to fail if the cache is unavailable.
    await redis.del(`doubt:${doubtId}`, 'doubts:popular').catch(() => console.warn('[Reply] Cache invalidation pending TTL'));

    try {
      const io = getIO();
      io.to(`doubt:${doubtId}`).emit('new_reply', reply);
    } catch (_) {}

    res.status(201).json(reply);
  } catch (err) {
    next(err);
  }
};

exports.updateReply = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { body } = req.body;

    if (!body) return res.status(400).json({ message: 'Body is required' });

    const reply = await prisma.reply.findUnique({ where: { id } });
    if (!reply) return res.status(404).json({ message: 'Reply not found' });
    if (reply.authorId !== req.user.userId) return res.status(403).json({ message: 'Forbidden' });

    const updated = await prisma.reply.update({
      where: { id },
      data: { body: body.trim() },
      include: REPLY_INCLUDE
    });

    await redis.del(`doubt:${reply.doubtId}`);
    res.json(updated);
  } catch (err) {
    next(err);
  }
};

exports.deleteReply = async (req, res, next) => {
  try {
    const { id } = req.params;
    const row = await prisma.reply.findUnique({ where: { id } });
    if (!row) return res.status(404).json({ message: 'Not found' });
    if (row.authorId !== req.user.userId && !req.user.isAdmin) return res.status(403).json({ message: 'Forbidden' });
    await require('../services/moderationService').deleteReply(id);
    res.json({ message: 'Reply deleted' });
  } catch (err) { next(err); }
};

exports.acceptReply = async (req, res, next) => {
  try {
    const { id: replyId } = req.params;

    const reply = await prisma.reply.findUnique({
      where: { id: replyId },
      include: { doubt: true, author: { select: { id: true, name: true } } }
    });
    if (!reply) return res.status(404).json({ message: 'Reply not found' });
    if (reply.doubt.authorId !== req.user.userId) {
      return res.status(403).json({ message: 'Only the doubt author can accept an answer' });
    }

    const { result: updated } = await withNotification(async (tx) => {
      await tx.reply.updateMany({ where: { doubtId: reply.doubtId, isAccepted: true }, data: { isAccepted: false } });
      const updated = await tx.reply.update({ where: { id: replyId }, data: { isAccepted: true }, include: REPLY_INCLUDE });
      await tx.doubt.update({ where: { id: reply.doubtId }, data: { isSolved: true } });
      return updated;
    }, () => ({ event: 'answer-accepted', timestamp: new Date().toISOString(), data: {
      replyId, doubtId: reply.doubtId, replyAuthorId: reply.authorId, replyAuthorName: reply.author.name
    } }));

    await redis.del(`doubt:${reply.doubtId}`);

    try {
      const io = getIO();
      io.to(`doubt:${reply.doubtId}`).emit('answer_accepted', { replyId, doubtId: reply.doubtId });
      io.to(`doubt:${reply.doubtId}`).emit('doubt_solved', { doubtId: reply.doubtId });
    } catch (_) {}

    res.json(updated);
  } catch (err) {
    next(err);
  }
};

exports.getReplyById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const reply = await prisma.reply.findUnique({ where: { id }, include: REPLY_INCLUDE });
    if (!reply) return res.status(404).json({ message: 'Reply not found' });
    res.json(reply);
  } catch (err) {
    next(err);
  }
};