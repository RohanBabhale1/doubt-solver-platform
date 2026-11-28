const prisma = require('../config/db');

const notificationData = ({ event, data }) => {
  if (event === 'reply-to-reply-added' && data.parentAuthorId !== data.replyAuthorId) {
    return { userId: data.parentAuthorId, type: 'REPLY_RECEIVED',
      message: `${data.replyAuthorName} replied to your answer`, referenceId: data.doubtId, referenceType: 'doubt' };
  }
  if (event === 'reply-added' && data.doubtAuthorId !== data.replyAuthorId) {
    return { userId: data.doubtAuthorId, type: 'REPLY_RECEIVED',
      message: `${data.replyAuthorName} replied to your doubt`, referenceId: data.doubtId, referenceType: 'doubt' };
  }
  if (event === 'reply-upvoted' && data.replyAuthorId !== data.voterId) {
    return { userId: data.replyAuthorId, type: 'VOTE_RECEIVED',
      message: `${data.voterName} upvoted your reply`, referenceId: data.replyId, referenceType: 'reply' };
  }
  if (event === 'answer-accepted') {
    return { userId: data.replyAuthorId, type: 'ANSWER_ACCEPTED',
      message: 'Your answer was accepted as the best solution!', referenceId: data.doubtId, referenceType: 'doubt' };
  }
  return null;
};

const emitNotification = (notification) => {
  if (!notification) return;
  // Persistence must succeed even when no socket server/client is connected.
  try {
    require('../config/socket').getIO().to(`user:${notification.userId}`).emit('notification', notification);
  } catch (err) {
    console.error('[Notification] Live delivery unavailable:', err.message);
  }
};

const createNotification = async (payload, db = prisma) => {
  const data = notificationData(payload);
  return data ? db.notification.create({ data }) : null;
};

// Commit the change and notification together, then emit after commit.
const withNotification = async (operation, payloadFor) => {
  const { result, notification } = await prisma.$transaction(async (tx) => {
    const result = await operation(tx);
    const payload = payloadFor(result);
    const notification = await createNotification(payload, tx);
    return { result, notification };
  });
  emitNotification(notification);
  return { result };
};
module.exports = { withNotification, notificationData, createNotification, emitNotification };
