require('dotenv').config();
const { spawnSync } = require('node:child_process');
const result = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: process.env.DIRECT_URL || process.env.DATABASE_URL }
});
if (result.error) console.error(result.error);
process.exit(result.status ?? 1);
