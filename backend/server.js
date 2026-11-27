require('dotenv').config();
require('./src/config/verification').validateEmailConfig();
const http = require('http');
const app = require('./src/app');
const { initSocket } = require('./src/config/socket');
const server = http.createServer(app);
initSocket(server);
server.listen(process.env.PORT || 5000, () => {
  console.log(`[Server] Running on port ${process.env.PORT || 5000}`);
});
server.on('error', (err) => { console.error('[Server]', err.message); process.exit(1); });

let cleaning = false;
const cleanMedia = async () => {
  if (cleaning) return;
  cleaning = true;
  try { await require('./src/services/moderationService').drainMediaQueue(); }
  catch (_) { console.warn('[Media] Cleanup will retry'); }
  finally { cleaning = false; }
};
cleanMedia();
setInterval(cleanMedia, 60000).unref();
