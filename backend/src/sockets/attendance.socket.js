const { verifyToken } = require('../utils/jwt');
const db = require('../config/db');

function initializeAttendanceSocket(io) {
  // Socket.io JWT authentication middleware
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();

      if (!token) {
        return next(new Error('Authentication token required for WebSocket connection'));
      }

      const decoded = verifyToken(token);
      const result = await db.query(
        'SELECT id, full_name, email, role, university_id, token_version FROM users WHERE id = $1',
        [decoded.sub]
      );

      if (result.rowCount === 0 || result.rows[0].token_version !== decoded.tokenVersion) {
        return next(new Error('Invalid or revoked WebSocket session token'));
      }

      socket.user = result.rows[0];
      return next();
    } catch (_err) {
      return next(new Error('Invalid or expired JWT token'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.user;
    socket.join(`user:${user.id}`);

    socket.on('attendance:join_session', ({ sessionId }) => {
      if (sessionId) {
        socket.join(`session:${sessionId}`);
        socket.emit('attendance:joined', {
          sessionId,
          userId: user.id,
          role: user.role,
          timestamp: new Date().toISOString(),
        });
      }
    });

    socket.on('attendance:leave_session', ({ sessionId }) => {
      if (sessionId) {
        socket.leave(`session:${sessionId}`);
      }
    });

    // Real-time WebSocket check-in handler (mirrors REST POST /api/attendance/checkin)
    socket.on('attendance:checkin', async ({ sessionId, sessionToken }, ack) => {
      const respond = (payload) => {
        if (typeof ack === 'function') ack(payload);
        else socket.emit('attendance:checkin_result', payload);
      };

      try {
        if (user.role !== 'student') {
          return respond({ success: false, error: 'Only students can submit attendance check-ins' });
        }

        const sessionRes = await db.query(
          'SELECT id, course_id, session_token, status, expires_at FROM attendance_sessions WHERE id = $1',
          [sessionId]
        );
        if (sessionRes.rowCount === 0) {
          return respond({ success: false, error: 'Attendance session not found' });
        }

        const session = sessionRes.rows[0];
        if (session.status !== 'active' || new Date(session.expires_at) < new Date()) {
          return respond({ success: false, error: 'Attendance session is closed or expired' });
        }
        if (session.session_token !== sessionToken) {
          return respond({ success: false, error: 'Invalid session token' });
        }

        const enrollRes = await db.query(
          'SELECT id FROM enrollments WHERE student_id = $1 AND course_id = $2',
          [user.id, session.course_id]
        );
        if (enrollRes.rowCount === 0) {
          return respond({ success: false, error: 'Student is not enrolled in this course' });
        }

        const logRes = await db.query(
          `INSERT INTO attendance_logs (session_id, student_id, status)
           VALUES ($1, $2, 'present')
           RETURNING id, status, checked_in_at`,
          [sessionId, user.id]
        );

        const eventPayload = {
          sessionId,
          studentId: user.id,
          universityId: user.university_id,
          fullName: user.full_name,
          status: logRes.rows[0].status,
          checkedInAt: logRes.rows[0].checked_in_at,
        };

        io.to(`session:${sessionId}`).emit('attendance:checked_in', eventPayload);
        return respond({ success: true, data: eventPayload });
      } catch (err) {
        if (err.code === '23505') {
          return respond({ success: false, error: 'Duplicate check-in detected for this session' });
        }
        return respond({ success: false, error: 'Failed to process real-time check-in' });
      }
    });
  });
}

module.exports = { initializeAttendanceSocket };
