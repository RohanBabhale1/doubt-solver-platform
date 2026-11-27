require('dotenv').config();
const http = require('http');
const app = require('./src/app');
const { initSocket } = require('./src/config/socket');
const server = http.createServer(app);
initSocket(server);
server.listen(process.env.PORT || 5000, () => {
  console.log(`[Server] Running on port ${process.env.PORT || 5000}`);
});
server.on('error', (err) => { console.error('[Server]', err.message); process.exit(1); });
