const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const jwt = require('jsonwebtoken');
const { io: connect } = require('socket.io-client');
const prisma = require('../src/config/db');
const redis = require('../src/config/redis');
const notifications = require('../src/services/notificationService');
const { initSocket } = require('../src/config/socket');
const { storeImage } = require('../src/services/uploadService');
const cloudinary = require('cloudinary').v2;

process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-tests';
process.env.KAFKA_ENABLED = 'false';
redis.get = async (key) => key.includes('revoked') ? '1' : null;
redis.sadd = redis.srem = async () => 1;
prisma.user.findUnique = async ({ where }) => ({ id: where.id, name: 'Verified name' });
after(async () => { redis.disconnect(); await prisma.$disconnect(); });

test('notification mapping handles all supported events and suppresses self replies', () => {
  assert.equal(notifications.notificationData({ event: 'reply-added', data: { doubtAuthorId: 'a', replyAuthorId: 'a' } }), null);
  for (const [event, type] of [['reply-added', 'REPLY_RECEIVED'], ['reply-upvoted', 'VOTE_RECEIVED'], ['answer-accepted', 'ANSWER_ACCEPTED']]) {
    assert.equal(notifications.notificationData({ event, data: { doubtAuthorId: 'a', replyAuthorId: 'b', voterId: 'c' } }).type, type);
  }
  assert.equal(notifications.notificationData({ event: 'doubt-created', data: {} }), null);
});

test('direct notifications share the domain transaction and propagate persistence failures', async () => {
  const original = prisma.$transaction;
  let wroteDomain = false;
  const tx = { notification: { create: async () => { assert.equal(wroteDomain, true); throw new Error('DB failure'); } } };
  prisma.$transaction = async (fn) => fn(tx);
  try {
    await assert.rejects(notifications.withNotification(async (db) => { assert.equal(db, tx); wroteDomain = true; return {}; },
      () => ({ event: 'answer-accepted', data: { replyAuthorId: 'a', doubtId: 'd' } })), /DB failure/);
  } finally { prisma.$transaction = original; }
});

test('local and cloud uploads return durable URLs; cloud errors propagate', async () => {
  process.env.UPLOAD_PROVIDER = 'local';
  assert.equal(await storeImage({ filename: 'example.png' }), '/uploads/example.png');
  assert.equal(await storeImage(null), null);
  process.env.UPLOAD_PROVIDER = 'cloudinary';
  delete process.env.CLOUDINARY_API_KEY;
  await assert.rejects(storeImage({ buffer: Buffer.from('image') }), /credentials/);
  process.env.CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_SECRET = 'test';
  const original = cloudinary.uploader.upload_stream;
  const { Writable } = require('node:stream');
  try {
    cloudinary.uploader.upload_stream = (_options, cb) => new Writable({ write(_chunk, _encoding, done) { cb(null, { secure_url: 'https://images.example/test.png' }); done(); } });
    assert.equal(await storeImage({ buffer: Buffer.from('image') }), 'https://images.example/test.png');
    cloudinary.uploader.upload_stream = (_options, cb) => new Writable({ write(_chunk, _encoding, done) { cb(new Error('upload failed')); done(); } });
    await assert.rejects(storeImage({ buffer: Buffer.from('image') }), /upload failed/);
  } finally { cloudinary.uploader.upload_stream = original; process.env.UPLOAD_PROVIDER = 'local'; }
});

test('real socket handshake isolates rooms and ignores client-supplied identities', { timeout: 10000 }, async () => {
  const server = http.createServer();
  const io = initSocket(server);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const clients = [];
  const open = (auth) => {
    const client = connect(url, { auth, transports: ['websocket'], reconnection: false });
    clients.push(client);
    return client;
  };
  try {
    const guest = open({}); await once(guest, 'connect');
    guest.emit('mark_online', { userId: 'victim' });
    const user = open({ token: jwt.sign({ userId: 'real-user' }, process.env.JWT_SECRET, { expiresIn: '1h' }) });
    await once(user, 'connect');
    assert(io.sockets.adapter.rooms.get('user:real-user').has(user.id));
    assert.equal(io.sockets.adapter.rooms.has('user:victim'), false);
    const invalid = open({ token: 'invalid' });
    const [error] = await once(invalid, 'connect_error'); assert.equal(error.message, 'Unauthorized');
    const expired = open({ token: jwt.sign({ userId: 'real-user' }, process.env.JWT_SECRET, { expiresIn: -1 }) });
    assert.equal((await once(expired, 'connect_error'))[0].message, 'Unauthorized');
    guest.emit('join_doubt', { doubtId: 'd' }); user.emit('join_doubt', { doubtId: 'd' });
    // Allow the local server to process both preceding room joins.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const typing = once(guest, 'user_typing');
    user.emit('typing_start', { doubtId: 'd', userId: 'victim', userName: 'Spoofed' });
    assert.deepEqual((await typing)[0], { userId: 'real-user', userName: 'Verified name' });
    const delivered = once(user, 'notification');
    notifications.emitNotification({ id: 'n', userId: 'real-user' });
    assert.equal((await delivered)[0].id, 'n');
  } finally {
    clients.forEach((client) => client.disconnect());
    await new Promise((resolve) => io.close(resolve));
  }
});


test('Multer cloud mode accepts image buffers and rejects unsupported files', async () => {
  process.env.UPLOAD_PROVIDER = 'cloudinary';
  const express = require('express');
  const upload = require('../src/middleware/uploadMiddleware');
  const app = express();
  app.post('/upload', upload.single('image'), (req, res) => res.json({ bytes: req.file.buffer.length }));
  app.use((err, _req, res, _next) => res.status(400).json({ message: err.message }));
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/upload`;
  try {
    const form = new FormData(); form.append('image', new Blob(['image'], { type: 'image/png' }), 'image.png');
    const response = await fetch(url, { method: 'POST', body: form });
    assert.equal(response.status, 200); assert.deepEqual(await response.json(), { bytes: 5 });
    const invalid = new FormData(); invalid.append('image', new Blob(['text'], { type: 'text/plain' }), 'text.txt');
    assert.equal((await fetch(url, { method: 'POST', body: invalid })).status, 400);
    const oversized = new FormData(); oversized.append('image', new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: 'image/png' }), 'large.png');
    assert.equal((await fetch(url, { method: 'POST', body: oversized })).status, 400);
  } finally { await new Promise((resolve) => server.close(resolve)); process.env.UPLOAD_PROVIDER = 'local'; }
});
