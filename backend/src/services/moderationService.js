const prisma = require('../config/db');
const redis = require('../config/redis');
const { removeImage } = require('./uploadService');
const { getIO } = require('../config/socket');
const queueImages = (tx, urls) => tx.mediaDeletion.createMany({ data: [...new Set(urls.filter(Boolean))].map(url => ({ url })), skipDuplicates: true });
async function drainMediaQueue() {
  const jobs = await prisma.mediaDeletion.findMany({ take: 50, orderBy: { createdAt: 'asc' } });
  for (const job of jobs) {
    try { await removeImage(job.url); await prisma.mediaDeletion.delete({ where: { id: job.id } }); }
    catch (_) { console.warn('[Media] Cleanup pending; will retry'); }
  }
}
async function afterModeration(ids, userId) {
  try { await redis.del('doubts:popular', ...ids.map(id => `doubt:${id}`)); }
  catch (_) { console.warn('[Moderation] Cache invalidation failed; cached content expires within five minutes'); }
  try {
    const io = getIO();
    if (userId) io.in(`user:${userId}`).disconnectSockets(true);
    for (const id of ids) io.to(`doubt:${id}`).emit('content_moderated');
  } catch (_) { /* Socket server is optional in tests/scripts. */ }
  drainMediaQueue().catch(() => console.warn('[Media] Cleanup queue unavailable'));
}
async function deleteDoubt(id) {
  await prisma.$transaction(async tx => {
    const doubt = await tx.doubt.findUniqueOrThrow({ where: { id } });
    const replies = await tx.reply.findMany({ where: { doubtId: id }, select: { id: true } });
    await tx.notification.deleteMany({ where: { referenceId: { in: [id, ...replies.map(r => r.id)] } } });
    await queueImages(tx, [doubt.imageUrl]);
    await tx.doubt.delete({ where: { id } });
  });
  await afterModeration([id]);
}
async function deleteReply(id) {
  const doubtId = await prisma.$transaction(async tx => {
    const reply = await tx.reply.findUniqueOrThrow({ where: { id } });
    await tx.notification.deleteMany({ where: { referenceId: id } });
    await tx.reply.delete({ where: { id } });
    if (reply.isAccepted) await tx.doubt.update({ where: { id: reply.doubtId }, data: { isSolved: false } });
    return reply.doubtId;
  });
  await afterModeration([doubtId]);
}
async function deleteUser(id) {
  const ids = await prisma.$transaction(async tx => {
    const user = await tx.user.findUniqueOrThrow({ where: { id } });
    const doubts = await tx.doubt.findMany({ where: { authorId: id }, select: { id: true, imageUrl: true } });
    const replies = await tx.reply.findMany({ where: { OR: [{ authorId: id }, { doubtId: { in: doubts.map(d => d.id) } }] }, select: { id: true, doubtId: true, isAccepted: true } });
    const votes = await tx.vote.findMany({ where: { userId: id }, select: { replyId: true, reply: { select: { doubtId: true } } } });
    await queueImages(tx, [user.avatarUrl, ...doubts.map(d => d.imageUrl)]);
    await tx.notification.deleteMany({ where: { referenceId: { in: [...doubts.map(d => d.id), ...replies.map(r => r.id)] } } });
    await tx.user.delete({ where: { id } });
    await tx.reply.updateMany({ where: { id: { in: votes.map(v => v.replyId) } }, data: { voteCount: { decrement: 1 } } });
    await tx.doubt.updateMany({ where: { id: { in: replies.filter(r => r.isAccepted).map(r => r.doubtId) } }, data: { isSolved: false } });
    return [...new Set([...doubts.map(d => d.id), ...replies.map(r => r.doubtId), ...votes.map(v => v.reply.doubtId)])];
  }, { isolationLevel: 'Serializable' });
  await afterModeration(ids, id);
}
async function removeUpload(kind, id) {
  const ids = await prisma.$transaction(async tx => {
    const model = kind === 'avatar' ? tx.user : tx.doubt;
    const field = kind === 'avatar' ? 'avatarUrl' : 'imageUrl';
    const row = await model.findUniqueOrThrow({ where: { id } });
    await queueImages(tx, [row[field]]);
    await model.update({ where: { id }, data: { [field]: null } });
    if (kind !== 'avatar') return [id];
    const doubts = await tx.doubt.findMany({ where: { OR: [{ authorId: id }, { replies: { some: { authorId: id } } }] }, select: { id: true } });
    return doubts.map(d => d.id);
  });
  await afterModeration(ids);
}
module.exports = { deleteDoubt, deleteReply, deleteUser, removeUpload, drainMediaQueue };
