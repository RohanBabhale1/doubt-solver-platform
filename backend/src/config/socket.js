const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const redis = require('./redis');
const prisma = require('./db');
const { canAuthenticate } = require('./verification');
let io;

const initSocket = (server) => {
  io = new Server(server, {
    cors: { origin: process.env.FRONTEND_URL || 'http://localhost:3000', methods: ['GET', 'POST'], credentials: true },
    transports: ['websocket', 'polling']
  });
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    // Guests can watch public doubts but never join personal rooms or send typing events.
    if (!token) return next();
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (await redis.get(`blacklist:${token}`)) throw new Error('Revoked token');
      const user = await prisma.user.findUnique({ where: { id: decoded.userId }, select: { id: true, name: true, emailVerified: true, isDemo: true } });
      if (!canAuthenticate(user)) throw new Error('Unauthorized');
      socket.data.user = user;
      socket.data.token = token;
      socket.data.expiresAt = decoded.exp * 1000;
      next();
    } catch (_) { next(new Error('Unauthorized')); }
  });
  io.on('connection', (socket) => {
    const user = socket.data.user;
    let expiryTimer;
    if (user) {
      socket.join(`user:${user.id}`);
      redis.sadd('online:users', user.id).catch((err) => console.error('[Socket] Presence:', err.message));
      expiryTimer = setTimeout(() => socket.disconnect(true), Math.max(0, socket.data.expiresAt - Date.now()));
      // Check revocation on client events as well as during the handshake.
      socket.use(async (_packet, next) => {
        try {
          const currentUser = await prisma.user.findUnique({ where: { id: user.id } });
          if (!canAuthenticate(currentUser) || Date.now() >= socket.data.expiresAt || await redis.get(`blacklist:${socket.data.token}`)) {
            socket.disconnect(true);
            return next(new Error('Unauthorized'));
          }
          next();
        } catch (_) { socket.disconnect(true); next(new Error('Unauthorized')); }
      });
    }
    const validId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 100;
    socket.on('join_doubt', ({ doubtId } = {}) => { if (validId(doubtId)) socket.join(`doubt:${doubtId}`); });
    socket.on('leave_doubt', ({ doubtId } = {}) => { if (validId(doubtId)) socket.leave(`doubt:${doubtId}`); });
    socket.on('typing_start', ({ doubtId } = {}) => {
      if (user && validId(doubtId) && socket.rooms.has(`doubt:${doubtId}`)) {
        socket.to(`doubt:${doubtId}`).emit('user_typing', { userId: user.id, userName: user.name });
      }
    });
    socket.on('typing_stop', ({ doubtId } = {}) => {
      if (user && validId(doubtId) && socket.rooms.has(`doubt:${doubtId}`)) {
        socket.to(`doubt:${doubtId}`).emit('user_stopped_typing', { userId: user.id });
      }
    });
    socket.on('disconnect', () => {
      clearTimeout(expiryTimer);
      if (user && !io.sockets.adapter.rooms.has(`user:${user.id}`)) {
        redis.srem('online:users', user.id).catch((err) => console.error('[Socket] Presence cleanup:', err.message));
      }
    });
  });
  return io;
};
const getIO = () => { if (!io) throw new Error('Socket.io not initialized'); return io; };
module.exports = { initSocket, getIO };
