const { verifyToken } = require('../utils/jwt');
const db = require('../config/db');
const presenceStore = require('../utils/presenceStore');

async function persistVerifiedAttendance(io, sessionId, user) {
  const sessionRes = await db.query(
    'SELECT id, started_at, expires_at FROM attendance_sessions WHERE id = $1',
    [sessionId]
  );
  if (sessionRes.rowCount === 0) return null;
  const session = sessionRes.rows[0];
  const totalDurationMs = new Date(session.expires_at) - new Date(session.started_at);
  const elapsedMs = Date.now() - new Date(session.started_at);
  const attendanceStatus =
    totalDurationMs > 300000 && elapsedMs > totalDurationMs * 0.8 ? 'late' : 'present';

  try {
    const logRes = await db.query(
      `INSERT INTO attendance_logs (session_id, student_id, status)
       VALUES ($1, $2, $3)
       RETURNING id, status, checked_in_at`,
      [sessionId, user.id, attendanceStatus]
    );
    const eventPayload = {
      sessionId,
      studentId: user.id,
      universityId: user.university_id,
      fullName: user.full_name,
      status: logRes.rows[0].status,
      checkedInAt: logRes.rows[0].checked_in_at,
    };
    presenceStore.markPeerVerified(sessionId, user.id);
    io.to(`session:${sessionId}`).emit('attendance:checked_in', eventPayload);
    io.to(`user:${user.id}`).emit('attendance:presence_verified', eventPayload);
    io.to(`session:${sessionId}`).emit(
      'attendance:presence_update',
      presenceStore.serializePresence(sessionId)
    );
    return eventPayload;
  } catch (err) {
    if (err.code === '23505') {
      presenceStore.markPeerVerified(sessionId, user.id);
      return { alreadyCheckedIn: true, sessionId, studentId: user.id };
    }
    throw err;
  }
}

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
          presence: presenceStore.serializePresence(sessionId),
          timestamp: new Date().toISOString(),
        });
      }
    });

    socket.on('attendance:leave_session', ({ sessionId }) => {
      if (sessionId) {
        socket.leave(`session:${sessionId}`);
      }
    });

    // Instructor registers their device as the live WebRTC P2P host for a session
    socket.on('attendance:host_device', async ({ sessionId }, ack) => {
      const respond = (p) => typeof ack === 'function' && ack(p);
      try {
        if (!['instructor', 'admin'].includes(user.role)) {
          return respond({ success: false, error: 'Only instructors can host a device room' });
        }
        const sessRes = await db.query(
          'SELECT id, instructor_id, status FROM attendance_sessions WHERE id = $1',
          [sessionId]
        );
        if (sessRes.rowCount === 0 || sessRes.rows[0].status !== 'active') {
          return respond({ success: false, error: 'Active session not found' });
        }
        socket.join(`session:${sessionId}`);
        presenceStore.setHostSocket(sessionId, socket.id, user.id);
        const snapshot = presenceStore.serializePresence(sessionId);
        io.to(`session:${sessionId}`).emit('attendance:presence_update', snapshot);
        return respond({ success: true, presence: snapshot });
      } catch (_err) {
        return respond({ success: false, error: 'Could not register instructor host device' });
      }
    });

    // Student initiates a device-to-device presence link with the instructor's host device
    socket.on('attendance:connect_device', async ({ sessionId, sessionToken }, ack) => {
      const respond = (p) => typeof ack === 'function' && ack(p);
      try {
        if (user.role !== 'student') {
          return respond({ success: false, error: 'Only students can connect for attendance' });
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
        if (session.session_token !== String(sessionToken || '').trim()) {
          return respond({ success: false, error: 'Invalid session verification token' });
        }

        const enrollRes = await db.query(
          'SELECT id FROM enrollments WHERE student_id = $1 AND course_id = $2',
          [user.id, session.course_id]
        );
        if (enrollRes.rowCount === 0) {
          return respond({ success: false, error: 'You are not enrolled in this course' });
        }

        const alreadyRes = await db.query(
          'SELECT id, status, checked_in_at FROM attendance_logs WHERE session_id = $1 AND student_id = $2',
          [sessionId, user.id]
        );
        if (alreadyRes.rowCount > 0) {
          return respond({
            success: true,
            alreadyCheckedIn: true,
            status: alreadyRes.rows[0].status,
          });
        }

        socket.join(`session:${sessionId}`);
        const { entry, peer } = presenceStore.upsertPeer(sessionId, user, socket.id);

        if (!entry.hostSocketId) {
          return respond({
            success: false,
            error:
              'Instructor host device is offline. Ask your instructor to keep the Live Sessions screen open.',
          });
        }

        // Deliver the secret P2P challenge nonce ONLY to the instructor host device.
        // The instructor transmits it solely over the local-LAN WebRTC DataChannel.
        io.to(entry.hostSocketId).emit('attendance:peer_request', {
          sessionId,
          studentSocketId: socket.id,
          studentId: user.id,
          fullName: user.full_name,
          universityId: user.university_id,
          p2pNonce: peer.p2pNonce,
        });

        const snapshot = presenceStore.serializePresence(sessionId);
        io.to(`session:${sessionId}`).emit('attendance:presence_update', snapshot);
        return respond({
          success: true,
          requiredSeconds: entry.requiredSeconds,
          connectedSeconds: Math.floor(peer.connectedSeconds),
          hostOnline: true,
          localOnlyP2P: true,
        });
      } catch (_err) {
        return respond({ success: false, error: 'Failed to connect device to session' });
      }
    });

    // WebRTC P2P Signaling Relay (Offer / Answer / ICE Candidates between Instructor & Student devices)
    socket.on('attendance:webrtc_offer', ({ targetSocketId, sessionId, sdp }) => {
      if (targetSocketId && sdp) {
        io.to(targetSocketId).emit('attendance:webrtc_offer', {
          fromSocketId: socket.id,
          sessionId,
          sdp,
        });
      }
    });

    socket.on('attendance:webrtc_answer', ({ targetSocketId, sessionId, sdp }) => {
      if (targetSocketId && sdp) {
        io.to(targetSocketId).emit('attendance:webrtc_answer', {
          fromSocketId: socket.id,
          sessionId,
          sdp,
        });
      }
    });

    socket.on('attendance:webrtc_ice', ({ targetSocketId, sessionId, candidate }) => {
      if (targetSocketId && candidate) {
        io.to(targetSocketId).emit('attendance:webrtc_ice', {
          fromSocketId: socket.id,
          sessionId,
          candidate,
        });
      }
    });

    // Instructor confirms direct local WebRTC P2P DataChannel ping/pong succeeded with student device
    socket.on('attendance:p2p_verified', ({ sessionId, studentId, nonce }) => {
      if (!['instructor', 'admin'].includes(user.role)) return;
      if (presenceStore.markPeerP2PByHost(sessionId, studentId, nonce)) {
        io.to(`session:${sessionId}`).emit(
          'attendance:presence_update',
          presenceStore.serializePresence(sessionId)
        );
      }
    });

    // Server-authoritative sustained connection heartbeat (strictly requires local WebRTC P2P nonce)
    socket.on('attendance:presence_heartbeat', async ({ sessionId, p2pNonce = '' }, ack) => {
      const respond = (p) => typeof ack === 'function' && ack(p);
      try {
        if (user.role !== 'student') return respond({ success: false });

        const sessionRes = await db.query(
          'SELECT status, expires_at FROM attendance_sessions WHERE id = $1',
          [sessionId]
        );
        if (
          sessionRes.rowCount === 0 ||
          sessionRes.rows[0].status !== 'active' ||
          new Date(sessionRes.rows[0].expires_at) < new Date()
        ) {
          return respond({ success: false, error: 'Session closed or expired' });
        }

        const tick = presenceStore.recordHeartbeat(sessionId, user.id, { p2pNonce });
        if (!tick) {
          return respond({ success: false, error: 'Device link not registered' });
        }

        if (tick.reachedTarget && !tick.peer.verified) {
          const verified = await persistVerifiedAttendance(io, sessionId, user);
          return respond({
            success: true,
            verified: true,
            localP2PActive: true,
            connectedSeconds: tick.entry.requiredSeconds,
            requiredSeconds: tick.entry.requiredSeconds,
            linkMode: tick.peer.linkMode,
            data: verified,
          });
        }

        io.to(`session:${sessionId}`).emit(
          'attendance:presence_update',
          presenceStore.serializePresence(sessionId)
        );

        return respond({
          success: true,
          verified: tick.peer.verified,
          localP2PActive: tick.localP2PActive,
          connectedSeconds: Math.floor(tick.peer.connectedSeconds),
          requiredSeconds: tick.entry.requiredSeconds,
          linkMode: tick.peer.linkMode,
        });
      } catch (_err) {
        return respond({ success: false, error: 'Heartbeat error' });
      }
    });

    socket.on('attendance:disconnect_device', ({ sessionId }) => {
      if (sessionId && presenceStore.disconnectPeer(sessionId, user.id)) {
        io.to(`session:${sessionId}`).emit(
          'attendance:presence_update',
          presenceStore.serializePresence(sessionId)
        );
      }
    });

    // Legacy direct WebSocket check-in handler (kept for backward API compatibility)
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

        const result = await persistVerifiedAttendance(io, sessionId, user);
        if (result?.alreadyCheckedIn) {
          return respond({ success: false, error: 'Duplicate check-in detected for this session' });
        }
        return respond({ success: true, data: result });
      } catch (_err) {
        return respond({ success: false, error: 'Failed to process real-time check-in' });
      }
    });

    socket.on('disconnect', () => {
      const hostSessions = presenceStore.clearHostSocket(socket.id);
      const peerSessions = presenceStore.disconnectPeerBySocket(socket.id);
      const allAffected = new Set([...hostSessions, ...peerSessions]);
      for (const sid of allAffected) {
        io.to(`session:${sid}`).emit(
          'attendance:presence_update',
          presenceStore.serializePresence(sid)
        );
      }
    });
  });
}

module.exports = { initializeAttendanceSocket };
