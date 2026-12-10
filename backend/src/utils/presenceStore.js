/**
 * Strict Local-Network WebRTC P2P Presence Store for Campulse Attendance.
 *
 * Anti-proxy security model:
 * 1. When a student requests to join a session, the server generates a cryptographic
 *    `p2pNonce` and delivers it ONLY to the Instructor's Host Device over Socket.io.
 * 2. The Instructor's browser sends `p2pNonce` ONLY across a Zero-STUN, local-LAN
 *    WebRTC RTCDataChannel (`iceServers: []`, `typ host` candidates only).
 * 3. A student at home on another network cannot complete a local-only WebRTC P2P
 *    handshake, never receives `p2pNonce`, and receives 0 credited seconds.
 * 4. Attendance duration increments strictly on the server clock ONLY while the
 *    direct local P2P DataChannel challenge is verified and live.
 */

const crypto = require('crypto');

const sessions = new Map();

function ensureSession(sessionId, { requiredSeconds, hostUserId = null } = {}) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, {
      sessionId,
      requiredSeconds: Number(requiredSeconds) || 30,
      hostUserId,
      hostSocketId: null,
      peers: new Map(), // studentId -> peerState
    });
  } else {
    const entry = sessions.get(sessionId);
    if (requiredSeconds !== undefined && requiredSeconds !== null) {
      entry.requiredSeconds = Number(requiredSeconds);
    }
    if (hostUserId) entry.hostUserId = hostUserId;
  }
  return sessions.get(sessionId);
}

function getSessionConfig(sessionId) {
  return sessions.get(sessionId) || null;
}

function setHostSocket(sessionId, socketId, hostUserId) {
  const entry = ensureSession(sessionId, { hostUserId });
  entry.hostSocketId = socketId;
  return entry;
}

function clearHostSocket(socketId) {
  const affected = [];
  for (const [sessionId, entry] of sessions.entries()) {
    if (entry.hostSocketId === socketId) {
      entry.hostSocketId = null;
      affected.push(sessionId);
    }
  }
  return affected;
}

function upsertPeer(sessionId, student, socketId) {
  const entry = ensureSession(sessionId);
  const existing = entry.peers.get(student.id);
  const now = Date.now();
  const freshNonce = `P2P-${crypto.randomBytes(12).toString('hex')}`;

  if (existing) {
    existing.socketId = socketId;
    existing.connected = true;
    existing.p2pEstablished = false;
    existing.p2pNonce = freshNonce;
    existing.lastP2PPongAt = 0;
    existing.lastTickAt = now;
    existing.linkMode = 'waiting-local-p2p';
    existing.status = existing.verified ? 'verified' : 'pairing';
    return { entry, peer: existing };
  }

  const peer = {
    studentId: student.id,
    fullName: student.full_name,
    universityId: student.university_id,
    socketId,
    connected: true,
    p2pEstablished: false,
    p2pNonce: freshNonce,
    lastP2PPongAt: 0,
    linkMode: 'waiting-local-p2p', // 'waiting-local-p2p' | 'webrtc-p2p-local'
    connectedSeconds: 0,
    requiredSeconds: entry.requiredSeconds,
    startedAt: new Date(now).toISOString(),
    lastTickAt: now,
    verified: false,
    status: 'pairing', // 'pairing' | 'connected' | 'verified' | 'disconnected'
  };
  entry.peers.set(student.id, peer);
  return { entry, peer };
}

function markPeerP2PByHost(sessionId, studentId, nonce) {
  const entry = sessions.get(sessionId);
  const peer = entry?.peers.get(studentId);
  if (!peer || !peer.connected) return null;
  if (nonce && peer.p2pNonce !== nonce) return null;

  const now = Date.now();
  if (!peer.p2pEstablished) {
    peer.lastTickAt = now;
  }
  peer.p2pEstablished = true;
  peer.lastP2PPongAt = now;
  peer.linkMode = 'webrtc-p2p-local';
  if (!peer.verified) peer.status = 'connected';
  return { entry, peer };
}

function recordHeartbeat(sessionId, studentId, { p2pNonce = '' } = {}) {
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  const peer = entry.peers.get(studentId);
  if (!peer || !peer.connected) return null;

  const now = Date.now();

  // Strict Zero-STUN Local P2P Proof:
  // Student MUST prove receipt of the instructor's local-DataChannel nonce
  // AND the instructor host must be online (with recent P2P pong if host confirmed).
  const nonceMatches = Boolean(p2pNonce && peer.p2pNonce && p2pNonce === peer.p2pNonce);
  if (nonceMatches) {
    if (!peer.p2pEstablished) {
      peer.lastTickAt = now;
    }
    peer.p2pEstablished = true;
    peer.linkMode = 'webrtc-p2p-local';
    if (!peer.verified) peer.status = 'connected';
  }

  const hostPongFresh = peer.lastP2PPongAt === 0 || now - peer.lastP2PPongAt <= 8000;
  const localP2PActive = Boolean(entry.hostSocketId && peer.p2pEstablished && nonceMatches && hostPongFresh);

  if (!localP2PActive) {
    // Do NOT credit any seconds without verified local-network WebRTC DataChannel
    peer.lastTickAt = now;
    if (!peer.verified) {
      peer.linkMode = 'waiting-local-p2p';
      peer.status = 'pairing';
    }
    return {
      entry,
      peer,
      localP2PActive: false,
      reachedTarget: false,
    };
  }

  const elapsedSec = Math.max(0, (now - peer.lastTickAt) / 1000);
  // Anti-cheat cap: max 4s per heartbeat tick
  const credited = Math.min(elapsedSec, 4);

  if (!peer.verified) {
    peer.connectedSeconds = Number(
      Math.min(entry.requiredSeconds, peer.connectedSeconds + credited).toFixed(1)
    );
    peer.status = 'connected';
  }

  peer.lastTickAt = now;

  return {
    entry,
    peer,
    localP2PActive: true,
    reachedTarget: peer.connectedSeconds >= entry.requiredSeconds,
  };
}

function markPeerVerified(sessionId, studentId) {
  const entry = sessions.get(sessionId);
  const peer = entry?.peers.get(studentId);
  if (!peer) return null;
  peer.verified = true;
  peer.connectedSeconds = entry.requiredSeconds;
  peer.status = 'verified';
  return { entry, peer };
}

function disconnectPeerBySocket(socketId) {
  const affected = [];
  for (const [sessionId, entry] of sessions.entries()) {
    for (const peer of entry.peers.values()) {
      if (peer.socketId === socketId && peer.connected) {
        peer.connected = false;
        peer.p2pEstablished = false;
        if (!peer.verified) {
          peer.status = 'disconnected';
          peer.linkMode = 'waiting-local-p2p';
        }
        affected.push(sessionId);
      }
    }
  }
  return affected;
}

function disconnectPeer(sessionId, studentId) {
  const entry = sessions.get(sessionId);
  const peer = entry?.peers.get(studentId);
  if (!peer) return null;
  peer.connected = false;
  peer.p2pEstablished = false;
  if (!peer.verified) {
    peer.status = 'disconnected';
    peer.linkMode = 'waiting-local-p2p';
  }
  return entry;
}

function closeSessionPresence(sessionId) {
  sessions.delete(sessionId);
}

function serializePresence(sessionId) {
  const entry = sessions.get(sessionId);
  if (!entry) {
    return {
      sessionId,
      requiredSeconds: 30,
      hostOnline: false,
      localOnlyP2P: true,
      peers: [],
    };
  }
  return {
    sessionId,
    requiredSeconds: entry.requiredSeconds,
    hostOnline: Boolean(entry.hostSocketId),
    localOnlyP2P: true,
    peers: Array.from(entry.peers.values()).map((p) => ({
      studentId: p.studentId,
      fullName: p.fullName,
      universityId: p.universityId,
      connected: p.connected,
      p2pEstablished: p.p2pEstablished,
      linkMode: p.linkMode,
      connectedSeconds: Math.floor(p.connectedSeconds),
      requiredSeconds: entry.requiredSeconds,
      verified: p.verified,
      status: p.status,
    })),
  };
}

module.exports = {
  ensureSession,
  getSessionConfig,
  setHostSocket,
  clearHostSocket,
  upsertPeer,
  recordHeartbeat,
  markPeerP2PByHost,
  markPeerVerified,
  disconnectPeerBySocket,
  disconnectPeer,
  closeSessionPresence,
  serializePresence,
};
