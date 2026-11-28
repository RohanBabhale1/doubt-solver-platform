// Bound ancestry reads and UI depth. Root answers have depth zero.
const MAX_REPLY_DEPTH = 8;
async function validateParent(tx, parentReplyId, doubtId) {
  if (parentReplyId === undefined || parentReplyId === null) return null;
  const fail = message => { const error = new Error(message); error.status = 400; throw error; };
  if (typeof parentReplyId !== 'string' || !parentReplyId || parentReplyId.length > 100) fail('Invalid parent reply');
  let currentId = parentReplyId;
  let parent = null;
  const seen = new Set();
  while (currentId) {
    if (seen.has(currentId) || seen.size >= MAX_REPLY_DEPTH) fail('This thread has reached its nesting limit. Reply to an earlier answer.');
    seen.add(currentId);
    const row = await tx.reply.findUnique({ where: { id: currentId }, select: { id: true, doubtId: true, authorId: true, parentReplyId: true } });
    if (!row || row.doubtId !== doubtId) fail('The reply you are responding to is unavailable in this doubt.');
    parent ||= row;
    currentId = row.parentReplyId;
  }
  return parent;
}
module.exports = { validateParent, MAX_REPLY_DEPTH };
