const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  // Prisma errors can contain query arguments; controllers emit sanitized diagnostics.
  log: []
});

module.exports = prisma;