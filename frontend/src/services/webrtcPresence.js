/**
 * Lightweight WebRTC P2P DataChannel manager for Campulse Device-Link Attendance.
 * Uses public STUN + local LAN/Hotspot ICE candidates (zero extra dependencies)
 * signaled over the authenticated Socket.io connection.
 */

const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

/**
 * Instructor-side host manager: creates an RTCPeerConnection + RTCDataChannel
 * for each student device that requests a presence link.
 */
export function createInstructorP2PHost(socket, sessionId) {
  const peers = new Map(); // studentSocketId -> { pc, dc, pingTimer, studentId }

  const cleanupPeer = (studentSocketId) => {
    const entry = peers.get(studentSocketId);
    if (!entry) return;
    if (entry.pingTimer) clearInterval(entry.pingTimer);
    try {
      entry.dc?.close();
      entry.pc?.close();
    } catch {}
    peers.delete(studentSocketId);
  };

  const onPeerRequest = async ({
    sessionId: reqSessionId,
    studentSocketId,
    studentId,
  }) => {
    if (reqSessionId !== sessionId || !studentSocketId) return;
    cleanupPeer(studentSocketId);

    if (typeof RTCPeerConnection === 'undefined') return;

    try {
      const pc = new RTCPeerConnection(ICE_CONFIG);
      const dc = pc.createDataChannel('campulse-presence', { ordered: true });
      const entry = { pc, dc, pingTimer: null, studentId };
      peers.set(studentSocketId, entry);

      pc.onicecandidate = (evt) => {
        if (evt.candidate) {
          socket.emit('attendance:webrtc_ice', {
            targetSocketId: studentSocketId,
            sessionId,
            candidate: evt.candidate,
          });
        }
      };

      dc.onopen = () => {
        socket.emit('attendance:p2p_verified', { sessionId, studentId });
        entry.pingTimer = setInterval(() => {
          if (dc.readyState === 'open') {
            dc.send(JSON.stringify({ type: 'ping', ts: Date.now() }));
          }
        }, 2000);
      };

      dc.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'pong') {
            socket.emit('attendance:p2p_verified', { sessionId, studentId });
          }
        } catch {}
      };

      dc.onclose = () => cleanupPeer(studentSocketId);
      pc.onconnectionstatechange = () => {
        if (['failed', 'closed', 'disconnected'].includes(pc.connectionState)) {
          cleanupPeer(studentSocketId);
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('attendance:webrtc_offer', {
        targetSocketId: studentSocketId,
        sessionId,
        sdp: offer,
      });
    } catch {
      cleanupPeer(studentSocketId);
    }
  };

  const onAnswer = async ({ fromSocketId, sessionId: ansSessionId, sdp }) => {
    if (ansSessionId !== sessionId) return;
    const entry = peers.get(fromSocketId);
    if (!entry || !sdp) return;
    try {
      await entry.pc.setRemoteDescription(new RTCSessionDescription(sdp));
    } catch {}
  };

  const onIce = async ({ fromSocketId, sessionId: iceSessionId, candidate }) => {
    if (iceSessionId !== sessionId) return;
    const entry = peers.get(fromSocketId);
    if (!entry || !candidate) return;
    try {
      await entry.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {}
  };

  socket.on('attendance:peer_request', onPeerRequest);
  socket.on('attendance:webrtc_answer', onAnswer);
  socket.on('attendance:webrtc_ice', onIce);

  return {
    destroy() {
      socket.off('attendance:peer_request', onPeerRequest);
      socket.off('attendance:webrtc_answer', onAnswer);
      socket.off('attendance:webrtc_ice', onIce);
      for (const sid of Array.from(peers.keys())) {
        cleanupPeer(sid);
      }
    },
  };
}

/**
 * Student-side peer manager: answers the instructor's WebRTC offer, opens the
 * P2P DataChannel, responds to instructor pings, and notifies callback when P2P opens.
 */
export function createStudentP2PClient(socket, sessionId, { onP2PChange } = {}) {
  let pc = null;
  let dc = null;
  let hostSocketId = null;

  const cleanup = () => {
    try {
      dc?.close();
      pc?.close();
    } catch {}
    dc = null;
    pc = null;
    onP2PChange?.(false);
  };

  const onOffer = async ({ fromSocketId, sessionId: offerSessionId, sdp }) => {
    if (offerSessionId !== sessionId || !sdp) return;
    cleanup();
    hostSocketId = fromSocketId;

    if (typeof RTCPeerConnection === 'undefined') return;

    try {
      pc = new RTCPeerConnection(ICE_CONFIG);

      pc.onicecandidate = (evt) => {
        if (evt.candidate && hostSocketId) {
          socket.emit('attendance:webrtc_ice', {
            targetSocketId: hostSocketId,
            sessionId,
            candidate: evt.candidate,
          });
        }
      };

      pc.ondatachannel = (evt) => {
        dc = evt.channel;
        dc.onopen = () => onP2PChange?.(true);
        dc.onclose = () => onP2PChange?.(false);
        dc.onmessage = (msgEvt) => {
          try {
            const payload = JSON.parse(msgEvt.data);
            if (payload.type === 'ping' && dc?.readyState === 'open') {
              dc.send(JSON.stringify({ type: 'pong', ts: payload.ts }));
              onP2PChange?.(true);
            }
          } catch {}
        };
      };

      pc.onconnectionstatechange = () => {
        if (['failed', 'closed', 'disconnected'].includes(pc?.connectionState)) {
          onP2PChange?.(false);
        }
      };

      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      socket.emit('attendance:webrtc_answer', {
        targetSocketId: fromSocketId,
        sessionId,
        sdp: answer,
      });
    } catch {
      cleanup();
    }
  };

  const onIce = async ({ sessionId: iceSessionId, candidate }) => {
    if (iceSessionId !== sessionId || !pc || !candidate) return;
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {}
  };

  socket.on('attendance:webrtc_offer', onOffer);
  socket.on('attendance:webrtc_ice', onIce);

  return {
    destroy() {
      socket.off('attendance:webrtc_offer', onOffer);
      socket.off('attendance:webrtc_ice', onIce);
      cleanup();
    },
  };
}
