const { Pool } = require('pg');
const env = require('./env');

if (!env.databaseUrl) {
  console.warn('[DB] Warning: DATABASE_URL is not configured in .env yet.');
}

const isLocalHost =
  env.databaseUrl.includes('localhost') || env.databaseUrl.includes('127.0.0.1');

const pool = new Pool({
  connectionString: env.databaseUrl || undefined,
  ssl: env.dbSsl && !isLocalHost ? { rejectUnauthorized: false } : false,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  console.error('[DB] Unexpected PostgreSQL pool error:', err.message);
});

async function query(text, params) {
  return pool.query(text, params);
}

async function getClient() {
  return pool.connect();
}

async function checkDatabaseHealth() {
  const started = Date.now();
  const result = await pool.query('SELECT NOW() AS server_time, current_database() AS database_name');
  return {
    connected: true,
    database: result.rows[0].database_name,
    serverTime: result.rows[0].server_time,
    latencyMs: Date.now() - started,
  };
}

module.exports = {
  pool,
  query,
  getClient,
  checkDatabaseHealth,
};
