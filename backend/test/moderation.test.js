const { test, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const jwt = require('jsonwebtoken');
const prisma = require('../src/config/db');
const redis = require('../src/config/redis');
const moderation = require('../src/services/moderationService');
const cloudinary = require('cloudinary').v2;
const { removeImage } = require('../src/services/uploadService');
process.env.JWT_SECRET = 'moderation-tests-secret';
process.env.EMAIL_VERIFICATION_REQUIRED = 'true';
let actor;
prisma.user.findUnique = async () => actor;
redis.get = async () => null;
redis.del = async () => 1;
prisma.mediaDeletion.findMany = async () => [];
beforeEach(() => { actor = { id: 'actor', email: 'regular@example.com', emailVerified: true, isDemo: false }; });
after(async () => { redis.disconnect(); await prisma.$disconnect(); });
async function api(fn) {
  const app = express(); app.use(express.json()); app.use('/admin', require('../src/routes/adminRoutes'));
  app.delete('/doubts/:id', require('../src/middleware/authMiddleware'), require('../src/controllers/doubtController').deleteDoubt);
  app.delete('/replies/:id', require('../src/middleware/authMiddleware'), require('../src/controllers/replyController').deleteReply);
  app.use(require('../src/middleware/errorMiddleware'));
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const call = async path => fetch(`http://127.0.0.1:${server.address().port}${path}`, { method: 'DELETE', headers: { Authorization: `Bearer ${jwt.sign({ userId: actor.id, isAdmin: true }, process.env.JWT_SECRET)}` } });
  try { await fn(call); } finally { await new Promise(r => server.close(r)); }
}
test('ordinary users cannot delete another user, upload, doubt or reply; owner admin can moderate', async () => {
  const originals = { deleteUser: moderation.deleteUser, deleteDoubt: moderation.deleteDoubt, deleteReply: moderation.deleteReply, removeUpload: moderation.removeUpload };
  const calls = [];
  for (const key of Object.keys(originals)) moderation[key] = async (...args) => calls.push([key, ...args]);
  prisma.doubt.findUnique = prisma.reply.findUnique = async () => ({ authorId: 'someone-else' });
  try {
    await api(async call => {
      for (const path of ['/admin/users/other', '/admin/uploads/avatar/other', '/doubts/d', '/replies/r']) assert.equal((await call(path)).status, 403);
      assert.equal(calls.length, 0);
      actor.email = 'babhale.rohan6@gmail.com';
      for (const path of ['/admin/users/other', '/admin/uploads/avatar/other', '/doubts/d', '/replies/r']) assert.equal((await call(path)).status, 200);
      assert.equal(calls.length, 4);
      assert.equal((await call('/admin/users/actor')).status, 400);
      assert.equal(calls.length, 4);
      actor.emailVerified = false; assert.equal((await call('/admin/users/other')).status, 403);
    });
  } finally { Object.assign(moderation, originals); }
});
test('deleting accepted reply clears solved state inside the same transaction', async () => {
  const actions = [];
  const original = prisma.$transaction;
  prisma.$transaction = async fn => fn({
    reply: { findUniqueOrThrow: async () => ({ id: 'r', doubtId: 'd', isAccepted: true }), delete: async args => actions.push(['reply', args]) },
    notification: { deleteMany: async args => actions.push(['notification', args]) },
    doubt: { update: async args => actions.push(['doubt', args]) }
  });
  try {
    await moderation.deleteReply('r');
    assert.deepEqual(actions.map(a => a[0]), ['notification', 'reply', 'doubt']);
    assert.deepEqual(actions[2][1], { where: { id: 'd' }, data: { isSolved: false } });
  } finally { prisma.$transaction = original; }
});
test('user deletion queues media and repairs surviving votes and solved flags transactionally', async () => {
  const actions = [], original = prisma.$transaction;
  prisma.$transaction = async (fn, options) => {
    assert.equal(options.isolationLevel, 'Serializable');
    return fn({
      user: { findUniqueOrThrow: async () => ({ avatarUrl: '/uploads/avatar.png' }), delete: async args => actions.push(['user', args]) },
      doubt: { findMany: async () => [{ id: 'owned', imageUrl: '/uploads/doubt.png' }], updateMany: async args => actions.push(['solved', args]) },
      reply: { findMany: async () => [{ id: 'reply', doubtId: 'surviving', isAccepted: true }], updateMany: async args => actions.push(['votes', args]) },
      vote: { findMany: async () => [{ replyId: 'voted', reply: { doubtId: 'surviving' } }] },
      mediaDeletion: { createMany: async args => actions.push(['queue', args]) },
      notification: { deleteMany: async args => actions.push(['notifications', args]) }
    });
  };
  try {
    await moderation.deleteUser('user');
    assert.deepEqual(actions.find(a => a[0] === 'queue')[1].data, [{ url: '/uploads/avatar.png' }, { url: '/uploads/doubt.png' }]);
    assert.equal(actions.find(a => a[0] === 'votes')[1].data.voteCount.decrement, 1);
    assert.equal(actions.find(a => a[0] === 'solved')[1].data.isSolved, false);
  } finally { prisma.$transaction = original; }
});
test('Cloudinary cleanup invalidates owned assets and rejects external paths', async () => {
  process.env.CLOUDINARY_CLOUD_NAME = 'test-cloud'; const original = cloudinary.uploader.destroy;
  cloudinary.uploader.destroy = async (id, options) => {
    assert.equal(id, 'doubtsolve/photo'); assert.equal(options.invalidate, true); return { result: 'ok' };
  };
  try {
    await removeImage('https://res.cloudinary.com/test-cloud/image/upload/v123/doubtsolve/photo.png');
    await assert.rejects(removeImage('https://example.com/image.png'), /Unsupported/);
    await assert.rejects(removeImage('/uploads/../../outside.txt'), /Invalid/);
  } finally { cloudinary.uploader.destroy = original; }
});
