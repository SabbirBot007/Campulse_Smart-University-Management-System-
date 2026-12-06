const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const db = require('../src/config/db');
const env = require('../src/config/env');

async function seedDatabase() {
  if (!env.databaseUrl) {
    console.error('Error: DATABASE_URL is not set in backend/.env');
    process.exit(1);
  }

  console.log('Seeding Campulse PostgreSQL database...\n');

  // 1. Seed campus knowledge base from database/seed.sql
  const seedSqlPath = path.resolve(__dirname, '../../database/seed.sql');
  const seedSql = fs.readFileSync(seedSqlPath, 'utf8');
  await db.query(seedSql);

  // 2. Seed core role-based accounts with real bcrypt hashes
  const passwordHash = await bcrypt.hash('Campulse@2026', env.bcryptSaltRounds);

  const demoUsers = [
    {
      universityId: 'ADMIN-001',
      fullName: 'Nadia Alam',
      email: 'admin@campulse.edu.bd',
      role: 'admin',
      department: 'Administration',
      section: 'HQ',
      semester: 'Fall 2026',
    },
    {
      universityId: 'FAC-CSE-101',
      fullName: 'Dr. Samira Rahman',
      email: 'samira.rahman@campulse.edu.bd',
      role: 'instructor',
      department: 'CSE',
      section: '7E',
      semester: 'Fall 2026',
    },
    {
      universityId: '11230321374',
      fullName: 'Md Sabbir Hossain',
      email: 'sabbir@campulse.edu.bd',
      role: 'student',
      department: 'CSE',
      section: '7E',
      semester: 'Fall 2026',
    },
    {
      universityId: '11230321380',
      fullName: 'Sajib Das',
      email: 'sajib@campulse.edu.bd',
      role: 'student',
      department: 'CSE',
      section: '7E',
      semester: 'Fall 2026',
    },
  ];

  const userIds = {};
  for (const u of demoUsers) {
    const res = await db.query(
      `INSERT INTO users (university_id, full_name, email, password_hash, role, department, section, semester)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
       RETURNING id, email, role`,
      [u.universityId, u.fullName, u.email, passwordHash, u.role, u.department, u.section, u.semester]
    );
    userIds[u.email] = res.rows[0].id;
  }

  // Link seeded knowledge entries to admin
  await db.query(
    'UPDATE campus_knowledge_base SET updated_by = $1 WHERE updated_by IS NULL',
    [userIds['admin@campulse.edu.bd']]
  );

  // 3. Seed courses
  const courses = [
    {
      code: 'CSE 4104',
      title: 'Software Development III',
      semester: 'Fall 2026',
      section: '7E',
      department: 'CSE',
    },
    {
      code: 'CSE 3202',
      title: 'Database Management Systems',
      semester: 'Fall 2026',
      section: '7E',
      department: 'CSE',
    },
    {
      code: 'CSE 4108',
      title: 'Artificial Intelligence & Machine Learning',
      semester: 'Fall 2026',
      section: '7E',
      department: 'CSE',
    },
  ];

  const courseIds = {};
  for (const c of courses) {
    const res = await db.query(
      `INSERT INTO courses (course_code, course_title, instructor_id, semester, section, department)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (course_code) DO UPDATE SET course_title = EXCLUDED.course_title
       RETURNING id, course_code`,
      [c.code, c.title, userIds['samira.rahman@campulse.edu.bd'], c.semester, c.section, c.department]
    );
    courseIds[c.code] = res.rows[0].id;
  }

  // 4. Enroll students in courses
  const studentEmails = ['sabbir@campulse.edu.bd', 'sajib@campulse.edu.bd'];
  for (const sEmail of studentEmails) {
    for (const cCode of Object.keys(courseIds)) {
      await db.query(
        `INSERT INTO enrollments (student_id, course_id)
         VALUES ($1, $2)
         ON CONFLICT (student_id, course_id) DO NOTHING`,
        [userIds[sEmail], courseIds[cCode]]
      );
    }
  }

  // 5. Seed historical closed attendance sessions & logs for CSE 4104 heatmap demo
  const historicalDates = [14, 10, 7, 3];
  for (let i = 0; i < historicalDates.length; i += 1) {
    const daysAgo = historicalDates[i];
    const token = `SEED-CSE4104-W${i + 1}`;
    const sessRes = await db.query(
      `INSERT INTO attendance_sessions (course_id, instructor_id, session_token, status, started_at, expires_at, closed_at)
       VALUES ($1, $2, $3, 'closed', NOW() - ($4 || ' days')::interval, NOW() - ($4 || ' days')::interval + interval '15 minutes', NOW() - ($4 || ' days')::interval + interval '15 minutes')
       ON CONFLICT (session_token) DO NOTHING
       RETURNING id`,
      [courseIds['CSE 4104'], userIds['samira.rahman@campulse.edu.bd'], token, String(daysAgo)]
    );

    if (sessRes.rowCount > 0) {
      const sessionId = sessRes.rows[0].id;
      await db.query(
        `INSERT INTO attendance_logs (session_id, student_id, status, checked_in_at)
         VALUES ($1, $2, 'present', NOW() - ($3 || ' days')::interval + interval '2 minutes')
         ON CONFLICT (session_id, student_id) DO NOTHING`,
        [sessionId, userIds['sabbir@campulse.edu.bd'], String(daysAgo)]
      );
      if (i !== 1) {
        await db.query(
          `INSERT INTO attendance_logs (session_id, student_id, status, checked_in_at)
           VALUES ($1, $2, 'present', NOW() - ($3 || ' days')::interval + interval '4 minutes')
           ON CONFLICT (session_id, student_id) DO NOTHING`,
          [sessionId, userIds['sajib@campulse.edu.bd'], String(daysAgo)]
        );
      }
    }
  }

  // Print summary table counts
  const tables = [
    'users',
    'courses',
    'enrollments',
    'attendance_sessions',
    'attendance_logs',
    'resumes',
    'lecture_summaries',
    'chat_history',
    'campus_knowledge_base',
  ];

  console.log('Seed complete! Current row counts across all 9 tables:');
  for (const t of tables) {
    const r = await db.query(`SELECT COUNT(*)::int AS cnt FROM ${t}`);
    console.log(`  - ${t.padEnd(24)} : ${r.rows[0].cnt}`);
  }

  console.log('\nDemo credentials (Password for all: Campulse@2026):');
  console.log('  - Admin      : admin@campulse.edu.bd');
  console.log('  - Instructor : samira.rahman@campulse.edu.bd');
  console.log('  - Student    : sabbir@campulse.edu.bd');
  console.log('  - Student 2  : sajib@campulse.edu.bd');

  await db.pool.end();
}

seedDatabase().catch((err) => {
  console.error('Seeding failed:', err.message);
  process.exit(1);
});
