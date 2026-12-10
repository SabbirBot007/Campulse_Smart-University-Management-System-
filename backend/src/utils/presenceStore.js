/**
 * In-memory real-time device presence registry for live attendance sessions.
 * Tracks instructor host sockets, connected student devices, WebRTC P2P link status,
 * and server-verified sustained connection duration (anti-tamper server clock).
 */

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

  if (existing) {
    existing.socketId = socketId;
    existing.connected = true;
    existing.lastTickAt = now;
    existing.status = existing.verified ? 'verified' : 'connecting';
    return { entry, peer: existing };
  }

  const peer = {
    studentId: student.id,
    fullName: student.full_name,
    universityId: student.university_id,
    socketId,
    connected: true,
    p2pEstablished: false,
    linkMode: 'signaling', // 'signaling' | 'webrtc-p2p' | 'socket-relay'
    connectedSeconds: 0,
    requiredSeconds: entry.requiredSeconds,
    startedAt: new Date(now).toISOString(),
    lastTickAt: now,
    verified: false,
    status: 'connecting', // 'connecting' | 'connected' | 'verified' | 'disconnected'
  };
  entry.peers.set(student.id, peer);
  return { entry, peer };
}

function recordHeartbeat(sessionId, studentId, { p2pOpen = false } = {}) {
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  const peer = entry.peers.get(studentId);
  if (!peer || !peer.connected) return null;

  const now = Date.now();
  const elapsedSec = Math.max(0, (now - peer.lastTickAt) / 1000);
  // Anti-cheat cap: at most 4 seconds credited per heartbeat tick
  const credited = Math.min(elapsedSec, 4);

  if (!peer.verified) {
    peer.connectedSeconds = Number(
      Math.min(entry.requiredSeconds, peer.connectedSeconds + credited).toFixed(1)
    );
    peer.status = 'connected';
  }

  peer.lastTickAt = now;
  if (p2pOpen) {
    peer.p2pEstablished = true;
    peer.linkMode = 'webrtc-p2p';
  } else if (peer.linkMode === 'signaling') {
    peer.linkMode = 'socket-relay';
  }

  return { entry, peer, reachedTarget: peer.connectedSeconds >= entry.requiredSeconds };
}

function markPeerP2P(sessionId, studentId) {
  const entry = sessions.get(sessionId);
  const peer = entry?.peers.get(studentId);
  if (!peer) return null;
  peer.p2pEstablished = true;
  peer.linkMode = 'webrtc-p2p';
  if (!peer.verified) peer.status = 'connected';
  return { entry, peer };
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
        if (!peer.verified) {
          peer.status = 'disconnected';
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
  if (!peer.verified) peer.status = 'disconnected';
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
      peers: [],
    };
  }
  return {
    sessionId,
    requiredSeconds: entry.requiredSeconds,
    hostOnline: Boolean(entry.hostSocketId),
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
  markPeerP2P,
  markPeerVerified,
  disconnectPeerBySocket,
  disconnectPeer,
  closeSessionPresence,
  serializePresence,
};
