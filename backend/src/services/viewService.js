const prisma = require('../config/db');
const recordView = async (doubtId, viewerKey, db) => {
  const run = async (tx) => {
    if (viewerKey) {
      const inserted = await tx.doubtView.createMany({ data: [{ doubtId, viewerKey }], skipDuplicates: true });
      if (inserted.count) return tx.doubt.update({ where: { id: doubtId }, data: { viewCount: { increment: 1 } }, select: { viewCount: true } });
    }
    return tx.doubt.findUniqueOrThrow({ where: { id: doubtId }, select: { viewCount: true } });
  };
  return db ? run(db) : prisma.$transaction(run);
};
module.exports = { recordView };
