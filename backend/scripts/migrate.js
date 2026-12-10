const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const env = require('../src/config/env');

async function runMigration() {
  const connectionString = env.directUrl || env.databaseUrl;
  if (!connectionString) {
    console.error('Error: DIRECT_URL or DATABASE_URL is not set in backend/.env');
    process.exit(1);
  }

  const isLocalHost =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

  const pool = new Pool({
    connectionString,
    ssl: env.dbSsl && !isLocalHost ? { rejectUnauthorized: false } : false,
  });

  const schemaPath = path.resolve(__dirname, '../../database/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  console.log('Applying Campulse PostgreSQL schema from database/schema.sql...');
  await pool.query(sql);

  const tablesRes = await pool.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
     ORDER BY table_name ASC`
  );

  console.log(`\nMigration complete! Verified ${tablesRes.rowCount} tables in public schema:`);
  tablesRes.rows.forEach((row, idx) => {
    console.log(`  ${idx + 1}. ${row.table_name}`);
  });

  await pool.end();
}

runMigration().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
