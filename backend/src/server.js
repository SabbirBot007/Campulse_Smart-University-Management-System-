const http = require('http');
const { Server } = require('socket.io');
const app = require('./app');
const env = require('./config/env');
const db = require('./config/db');
const { initializeAttendanceSocket } = require('./sockets/attendance.socket');

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((s) => s.trim()),
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    credentials: true,
  },
});

app.set('io', io);
initializeAttendanceSocket(io);

async function startServer() {
  try {
    if (env.databaseUrl) {
      const health = await db.checkDatabaseHealth();
      console.log(
        `[DB] Connected to PostgreSQL database "${health.database}" (${health.latencyMs}ms)`
      );
    } else {
      console.warn('[DB] Starting server without DATABASE_URL configured.');
    }
  } catch (err) {
    console.error('[DB] Initial database connection check failed:', err.message);
  }

  server.listen(env.port, () => {
    console.log(`[SERVER] Campulse Backend API running on http://localhost:${env.port}`);
    console.log(`[SOCKET] Socket.io Real-Time Attendance Engine initialized`);
  });
}

// Graceful shutdown
function shutdown(signal) {
  console.log(`\n[SERVER] Received ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    await db.pool.end();
    console.log('[DB] PostgreSQL connection pool closed.');
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

if (require.main === module) {
  startServer();
}

module.exports = { app, server, io };
