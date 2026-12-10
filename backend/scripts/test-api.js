/**
 * Campulse Automated End-to-End API & WebSocket Test Suite
 * Verifies all functional endpoints, RBAC, error handling, validation, and Socket.io check-ins.
 */
const assert = require('assert');
const { io: ioClient } = require('socket.io-client');
const { server } = require('../src/server');
const db = require('../src/config/db');

let baseUrl = '';
const results = [];

async function api(method, endpoint, { token, body, formData } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: payload,
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, data: json };
}

async function runTest(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    const ms = Date.now() - started;
    results.push({ name, passed: true, ms, detail });
    console.log(`  [PASS] ${name} (${ms}ms)`);
  } catch (err) {
    const ms = Date.now() - started;
    results.push({ name, passed: false, ms, error: err.message });
    console.error(`  [FAIL] ${name} (${ms}ms): ${err.message}`);
  }
}

async function main() {
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;
  console.log(`\nRunning Campulse Backend API Test Suite against ${baseUrl}\n`);

  const uniqueSuffix = Date.now();
  const testEmail = `test.student.${uniqueSuffix}@campulse.edu.bd`;
  let registeredToken = '';
  let studentToken = '';
  let instructorToken = '';
  let adminToken = '';
  let cse4104Id = '';
  let liveSessionId = '';
  let liveSessionToken = '';
  let resumeId = '';
  let createdKbId = '';
  let registeredUserId = '';

  // 1. Health check
  await runTest('GET /api/health — DB connectivity & latency', async () => {
    const r = await api('GET', '/api/health');
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.database.connected, true);
    return r.data;
  });

  // 2. Auth: Validation Error on weak password
  await runTest('POST /api/auth/register — rejects invalid email / weak password (400)', async () => {
    const r = await api('POST', '/api/auth/register', {
      body: { fullName: 'A', email: 'not-an-email', password: '123' },
    });
    assert.strictEqual(r.status, 400);
    assert.strictEqual(r.data.error.code, 'VALIDATION_ERROR');
    return r.data;
  });

  // 3. Auth: Register new student
  await runTest('POST /api/auth/register — registers student with bcrypt + JWT (201)', async () => {
    const r = await api('POST', '/api/auth/register', {
      body: {
        fullName: 'Arpita Test Student',
        email: testEmail,
        password: 'Password123',
        role: 'student',
        universityId: `TEST-${uniqueSuffix}`,
        department: 'CSE',
        section: '7E',
      },
    });
    assert.strictEqual(r.status, 201);
    assert.ok(r.data.token);
    registeredToken = r.data.token;
    registeredUserId = r.data.user.id;
    return { status: r.status, userId: registeredUserId };
  });

  // 4. Auth: Duplicate registration blocked
  await runTest('POST /api/auth/register — rejects duplicate email (409)', async () => {
    const r = await api('POST', '/api/auth/register', {
      body: {
        fullName: 'Duplicate User',
        email: testEmail,
        password: 'Password123',
      },
    });
    assert.strictEqual(r.status, 409);
    return r.data;
  });

  // 5. Auth: Wrong password rejected
  await runTest('POST /api/auth/login — rejects wrong password (401)', async () => {
    const r = await api('POST', '/api/auth/login', {
      body: { email: testEmail, password: 'WrongPassword99' },
    });
    assert.strictEqual(r.status, 401);
    return r.data;
  });

  // 6. Auth: Login seeded student, instructor, admin
  await runTest('POST /api/auth/login — authenticates Student, Instructor, Admin (200)', async () => {
    const s = await api('POST', '/api/auth/login', {
      body: { email: 'sabbir@campulse.edu.bd', password: 'Campulse@2026' },
    });
    const i = await api('POST', '/api/auth/login', {
      body: { email: 'samira.rahman@campulse.edu.bd', password: 'Campulse@2026' },
    });
    const a = await api('POST', '/api/auth/login', {
      body: { email: 'admin@campulse.edu.bd', password: 'Campulse@2026' },
    });
    assert.strictEqual(s.status, 200);
    assert.strictEqual(i.status, 200);
    assert.strictEqual(a.status, 200);
    studentToken = s.data.token;
    instructorToken = i.data.token;
    adminToken = a.data.token;
    return { roles: [s.data.user.role, i.data.user.role, a.data.user.role] };
  });

  // 7. Auth: Google OAuth endpoint
  await runTest('POST /api/auth/google — Google OAuth dev flow creates/retrieves user (200)', async () => {
    const r = await api('POST', '/api/auth/google', {
      body: {
        idToken: `google-oauth-demo-token-${uniqueSuffix}`,
        role: 'student',
        email: `oauth.${uniqueSuffix}@nubtk.edu.bd`,
        fullName: 'Mir Mashrafi OAuth',
      },
    });
    assert.strictEqual(r.status, 200);
    assert.ok(r.data.sessionToken);
    return { user: r.data.user.email, role: r.data.user.role };
  });

  // 8. Auth: GET /api/auth/me
  await runTest('GET /api/auth/me — verifies active session & permissions (200)', async () => {
    const r = await api('GET', '/api/auth/me', { token: studentToken });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.role, 'student');
    return r.data;
  });

  // 9. Auth: Logout revokes token immediately
  await runTest('POST /api/auth/logout — revokes JWT and blocks reuse (200 -> 401)', async () => {
    const out = await api('POST', '/api/auth/logout', { token: registeredToken });
    assert.strictEqual(out.status, 200);
    const reuse = await api('GET', '/api/auth/me', { token: registeredToken });
    assert.strictEqual(reuse.status, 401);
    assert.strictEqual(reuse.data.error.code, 'SESSION_REVOKED');
    return { logout: out.data.message, reuseError: reuse.data.error.code };
  });

  // 10. Users: GET & PUT profile
  await runTest('GET & PUT /api/users/profile — fetches and updates academic profile (200)', async () => {
    const getRes = await api('GET', '/api/users/profile', { token: studentToken });
    assert.strictEqual(getRes.status, 200);
    assert.ok(Array.isArray(getRes.data.courses));

    const putRes = await api('PUT', '/api/users/profile', {
      token: studentToken,
      body: {
        department: 'CSE',
        section: '7E',
        profileMetadata: { skills: ['Node.js', 'Express', 'PostgreSQL', 'Socket.io'] },
      },
    });
    assert.strictEqual(putRes.status, 200);
    assert.strictEqual(putRes.data.message, 'Profile updated');
    return { coursesCount: getRes.data.courses.length };
  });

  // 11. Courses: List & RBAC enforcement
  await runTest('GET /api/courses & RBAC — lists courses, blocks student from creating course (403)', async () => {
    const listRes = await api('GET', '/api/courses?department=CSE', { token: studentToken });
    assert.strictEqual(listRes.status, 200);
    const cse4104 = listRes.data.courses.find((c) => c.courseCode === 'CSE 4104');
    assert.ok(cse4104, 'Seeded CSE 4104 course must exist');
    cse4104Id = cse4104.id;

    const forbidden = await api('POST', '/api/courses', {
      token: studentToken,
      body: { courseCode: 'CSE 9999', courseTitle: 'Unauthorized Course', semester: 'Fall 2026', section: '7E' },
    });
    assert.strictEqual(forbidden.status, 403);
    return { courseId: cse4104Id, rbacStatus: forbidden.status };
  });

  // 12. Real-time Attendance + Socket.io broadcast
  await runTest('Attendance + Socket.io — start session, live check-in broadcast, duplicate block, close & heatmap', async () => {
    // Close any stray active session for CSE 4104 first
    const active = await api('GET', '/api/attendance/sessions/active', { token: instructorToken });
    for (const s of active.data.sessions || []) {
      if (s.courseId === cse4104Id) {
        await api('PATCH', `/api/attendance/sessions/${s.sessionId}/close`, { token: instructorToken });
      }
    }

    // Instructor starts session
    const startRes = await api('POST', '/api/attendance/sessions', {
      token: instructorToken,
      body: { courseId: cse4104Id, durationMinutes: 10 },
    });
    assert.strictEqual(startRes.status, 201);
    liveSessionId = startRes.data.sessionId;
    liveSessionToken = startRes.data.sessionToken;

    // Instructor connects over Socket.io and joins session room
    const socket = ioClient(baseUrl, { auth: { token: instructorToken }, transports: ['websocket'] });
    await new Promise((resolve, reject) => {
      socket.on('connect', resolve);
      socket.on('connect_error', reject);
    });
    socket.emit('attendance:join_session', { sessionId: liveSessionId });

    const broadcastPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Socket broadcast timed out')), 3000);
      socket.once('attendance:checked_in', (evt) => {
        clearTimeout(timer);
        resolve(evt);
      });
    });

    // Student submits check-in via REST
    const checkinRes = await api('POST', '/api/attendance/checkin', {
      token: studentToken,
      body: { sessionId: liveSessionId, sessionToken: liveSessionToken },
    });
    assert.strictEqual(checkinRes.status, 200);
    assert.strictEqual(checkinRes.data.message, 'Attendance recorded');

    const socketEvent = await broadcastPromise;
    assert.strictEqual(socketEvent.sessionId, liveSessionId);

    // Duplicate check-in must fail with 409
    const dupRes = await api('POST', '/api/attendance/checkin', {
      token: studentToken,
      body: { sessionId: liveSessionId, sessionToken: liveSessionToken },
    });
    assert.strictEqual(dupRes.status, 409);

    // Close session
    const closeRes = await api('PATCH', `/api/attendance/sessions/${liveSessionId}/close`, {
      token: instructorToken,
    });
    assert.strictEqual(closeRes.status, 200);
    assert.strictEqual(closeRes.data.status, 'closed');
    assert.strictEqual(closeRes.data.totalPresent, 1);

    socket.disconnect();

    // Heatmap analytics
    const heatmapRes = await api('GET', `/api/attendance/heatmap/${cse4104Id}`, {
      token: studentToken,
    });
    assert.strictEqual(heatmapRes.status, 200);
    assert.ok(heatmapRes.data.heatmapData.length >= 1);

    return {
      sessionId: liveSessionId,
      duplicateBlocked: dupRes.status,
      attendanceRate: heatmapRes.data.attendanceRate,
    };
  });

  // 13. LaTeX CV Builder: Generate, Compile PDF, Syntax Error Handling, List
  await runTest('CV Builder — generate LaTeX, compile PDF, catch syntax error (422), list CVs', async () => {
    const gen = await api('POST', '/api/cv/generate', {
      token: studentToken,
      body: {
        title: 'Backend Engineer Intern CV',
        fullName: 'Md Sabbir Hossain',
        education: [{ degree: 'B.Sc. in CSE', institution: 'NUBTK', year: '2023 - Present', cgpa: '3.82' }],
        skills: ['Node.js', 'Express.js', 'PostgreSQL', 'Socket.io', 'JWT'],
        projects: [{ title: 'Campulse', description: 'Smart University Management System' }],
      },
    });
    assert.strictEqual(gen.status, 200);
    assert.ok(gen.data.latexSource.includes('\\documentclass'));
    resumeId = gen.data.resumeId;

    const comp = await api('POST', '/api/cv/compile', {
      token: studentToken,
      body: { resumeId, latexSource: gen.data.latexSource },
    });
    assert.strictEqual(comp.status, 200);
    assert.ok(comp.data.pdfUrl.endsWith('.pdf'));

    const badLatex = await api('POST', '/api/cv/compile', {
      token: studentToken,
      body: { resumeId, latexSource: '\\section{Broken document without class or end' },
    });
    assert.strictEqual(badLatex.status, 422);

    const list = await api('GET', '/api/cv', { token: studentToken });
    assert.strictEqual(list.status, 200);
    assert.ok(list.data.resumes.length >= 1);

    return { resumeId, pdfUrl: comp.data.pdfUrl };
  });

  // 14. Lecture Summarizer: Upload + History
  await runTest('Summarizer — upload lecture notes, extract definitions & formulas, fetch history', async () => {
    const lectureContent = [
      '# Lecture 04: Database Normalization & Indexing',
      'Normalization: The process of organizing relational tables to minimize data redundancy.',
      'B-Tree Index: A balanced tree data structure supporting logarithmic search time.',
      'Search Complexity = O(log n)',
      'Query Speedup = T_seq / T_idx',
      '- Ensures 3NF compliance across academic schemas',
    ].join('\n');

    const form = new FormData();
    form.append('file', new Blob([lectureContent], { type: 'text/plain' }), 'Lecture_04_Normalization.txt');
    form.append('courseId', cse4104Id);

    const up = await api('POST', '/api/summarizer/upload', { token: studentToken, formData: form });
    assert.strictEqual(up.status, 201);
    assert.ok(up.data.definitions.length >= 1);
    assert.ok(up.data.formulas.length >= 1);

    const hist = await api('GET', `/api/summarizer/history?courseId=${cse4104Id}`, {
      token: studentToken,
    });
    assert.strictEqual(hist.status, 200);
    assert.ok(hist.data.summaries.length >= 1);
    return { summaryId: up.data.summaryId, definitions: up.data.definitions.length, formulas: up.data.formulas.length };
  });

  // 15. Campus Assistant Chat + History
  await runTest('Campus Assistant — grounded Q&A against campus_knowledge_base + chat_history', async () => {
    const chatRes = await api('POST', '/api/assistant/chat', {
      token: studentToken,
      body: { message: 'Where is the Registrar office and what is the course drop deadline?' },
    });
    assert.strictEqual(chatRes.status, 200);
    assert.ok(chatRes.data.reply.length > 20);
    assert.ok(chatRes.data.sources.length >= 1);

    const hist = await api('GET', '/api/assistant/history', { token: studentToken });
    assert.strictEqual(hist.status, 200);
    assert.ok(hist.data.history.length >= 2);
    return { sources: chatRes.data.sources };
  });

  // 16. Admin APIs + RBAC Check
  await runTest('Admin APIs — knowledge base CRUD, role management, dashboard stats & student RBAC denial', async () => {
    const denied = await api('GET', '/api/admin/users', { token: studentToken });
    assert.strictEqual(denied.status, 403);

    const kb = await api('POST', '/api/admin/knowledge', {
      token: adminToken,
      body: {
        category: 'Calendar',
        title: `Test Orientation Notice ${uniqueSuffix}`,
        content: 'New student orientation is held at the NUBTK Main Auditorium at 10:00 AM.',
      },
    });
    assert.strictEqual(kb.status, 201);
    createdKbId = kb.data.id;

    const roleUpdate = await api('PATCH', `/api/admin/users/${registeredUserId}/role`, {
      token: adminToken,
      body: { role: 'instructor' },
    });
    assert.strictEqual(roleUpdate.status, 200);
    assert.strictEqual(roleUpdate.data.updatedRole, 'instructor');

    const stats = await api('GET', '/api/admin/stats', { token: adminToken });
    assert.strictEqual(stats.status, 200);
    assert.ok(stats.data.stats.users.total >= 4);

    // Cleanup test KB entry & test registered user so DB stays clean
    await api('DELETE', `/api/admin/knowledge/${createdKbId}`, { token: adminToken });
    await db.query('DELETE FROM users WHERE id = $1 OR email = $2', [
      registeredUserId,
      `oauth.${uniqueSuffix}@nubtk.edu.bd`,
    ]);

    return { stats: stats.data.stats };
  });

  // 17. Error Handling: Invalid UUID + 404 Route
  await runTest('Error Handling — invalid UUID (400) & unknown route (404) do not crash server', async () => {
    const badUuid = await api('GET', '/api/courses/not-a-uuid', { token: studentToken });
    assert.strictEqual(badUuid.status, 400);
    assert.strictEqual(badUuid.data.error.code, 'INVALID_IDENTIFIER');

    const notFound = await api('GET', '/api/non-existent-endpoint');
    assert.strictEqual(notFound.status, 404);
    assert.strictEqual(notFound.data.error.code, 'ROUTE_NOT_FOUND');
    return { badUuid: badUuid.status, notFound: notFound.status };
  });

  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\n========================================`);
  console.log(`Test Summary: ${passedCount}/${results.length} passed`);
  console.log(`========================================\n`);

  server.close();
  await db.pool.end();
  process.exit(passedCount === results.length ? 0 : 1);
}

main().catch(async (err) => {
  console.error('Fatal test suite error:', err);
  server.close();
  await db.pool.end();
  process.exit(1);
});
