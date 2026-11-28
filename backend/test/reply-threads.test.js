const { test, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const prisma = require('../src/config/db');
const redis = require('../src/config/redis');
const { validateParent, MAX_REPLY_DEPTH } = require('../src/services/replyThreadService');
const { notificationData } = require('../src/services/notificationService');
const controller = require('../src/controllers/replyController');
let rows, notifications, created, tx;
beforeEach(() => {
  rows = new Map([['parent', { id: 'parent', doubtId: 'd', authorId: 'parent-author', parentReplyId: null }]]);
  notifications = []; created = [];
  tx = {
    reply: {
      findUnique: async ({ where }) => rows.get(where.id) || null,
      create: async ({ data }) => { const row = { ...data, id: 'new', author: { name: 'Student' } }; created.push(row); return row; }
    },
    doubtView: { createMany: async () => ({ count: 0 }) },
    doubt: { findUniqueOrThrow: async () => ({ viewCount: 1 }) },
    notification: { create: async ({ data }) => { notifications.push(data); return null; } }
  };
  prisma.doubt.findUnique = async () => ({ id: 'd', authorId: 'doubt-author' });
  prisma.$transaction = async fn => fn(tx);
  redis.del = async () => 1;
});
after(async () => { redis.disconnect(); await prisma.$disconnect(); });
async function create(body, userId = 'student') {
  let error, result;
  const response = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(data) { result = data; return this; } };
  await controller.createReply({ params: { id: 'd' }, body, user: { userId } }, response, err => { error = err; });
  return { status: response.statusCode, result, error };
}
test('root answers retain the existing API and notify the doubt author', async () => {
  const response = await create({ body: 'A root answer' });
  assert.equal(response.status, 201); assert.equal(response.error, undefined);
  assert.equal(response.result.parentReplyId, null);
  assert.equal(notifications[0].userId, 'doubt-author');
});
test('nested answer persists its parent and notifies that parent author', async () => {
  const response = await create({ body: 'A clarification', parentReplyId: 'parent' });
  assert.equal(response.status, 201); assert.equal(response.result.parentReplyId, 'parent');
  assert.equal(notifications.length, 1); assert.equal(notifications[0].userId, 'parent-author');
  assert.match(notifications[0].message, /your answer/);
  assert.equal(notifications[0].referenceId, 'd');
});
test('replying to your own answer does not create a self notification', async () => {
  await create({ body: 'Additional detail', parentReplyId: 'parent' }, 'parent-author');
  assert.equal(notifications.length, 0);
});
test('rejects missing, malformed and cross-doubt parents before inserting content', async () => {
  rows.set('foreign', { id: 'foreign', doubtId: 'other-doubt', parentReplyId: null });
  for (const parentReplyId of ['missing', 'foreign', '', {}, ['parent']]) {
    const response = await create({ body: 'Reply', parentReplyId });
    assert.equal(response.error.status, 400);
  }
  assert.equal(created.length, 0); assert.equal(notifications.length, 0);
});
test('bounded nesting accepts depth eight and rejects deeper ancestry or cycles', async () => {
  rows.clear();
  for (let i = 0; i <= MAX_REPLY_DEPTH; i++) rows.set(`r${i}`, { id: `r${i}`, doubtId: 'd', parentReplyId: i ? `r${i - 1}` : null });
  assert.equal((await validateParent(tx, 'r7', 'd')).id, 'r7');
  await assert.rejects(validateParent(tx, 'r8', 'd'), err => err.status === 400);
  rows.get('r0').parentReplyId = 'r1';
  await assert.rejects(validateParent(tx, 'r1', 'd'), err => err.status === 400);
});
test('invalid body is rejected and committed replies still succeed during a cache outage', async () => {
  for (const body of [null, 123, {}, ' ', 'x'.repeat(20001)]) assert.equal((await create({ body })).status, 400);
  assert.equal(created.length, 0);
  redis.del = async () => { throw new Error('cache unavailable'); };
  const response = await create({ body: 'Valid reply', parentReplyId: 'parent' });
  assert.equal(response.status, 201); assert.equal(response.error, undefined); assert.equal(created.length, 1);
});
test('parent notifications use the existing reply notification type', () => {
  assert.deepEqual(notificationData({ event: 'reply-to-reply-added', data: { parentAuthorId: 'p', replyAuthorId: 'c', replyAuthorName: 'Student', doubtId: 'd' } }), {
    userId: 'p', type: 'REPLY_RECEIVED', message: 'Student replied to your answer', referenceId: 'd', referenceType: 'doubt'
  });
});
