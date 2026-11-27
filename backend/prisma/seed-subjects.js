require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const subjects = [
    { name: 'Mathematics', iconEmoji: '📐', colorHex: '#f6c90e' },
    { name: 'Chemistry', iconEmoji: '🧪', colorHex: '#1DBF73' },
    { name: 'Physics', iconEmoji: '⚡', colorHex: '#4A90D9' },
    { name: 'Computer Science', iconEmoji: '💻', colorHex: '#7B68EE' },
    { name: 'Biology', iconEmoji: '🧬', colorHex: '#FF6B6B' },
    { name: 'History', iconEmoji: '📜', colorHex: '#FF8C42' },
    { name: 'Literature', iconEmoji: '📖', colorHex: '#E91E8C' },
    { name: 'Economics', iconEmoji: '📊', colorHex: '#00BCD4' }
  ];

  for (const sub of subjects) {
    await prisma.subject.upsert({
      where: { name: sub.name },
      update: {},
      create: sub
    });
  }

}
main().catch((err) => { console.error(err); process.exitCode = 1; }).finally(() => prisma.$disconnect());
