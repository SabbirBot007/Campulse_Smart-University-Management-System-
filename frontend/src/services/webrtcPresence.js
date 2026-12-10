/**
 * Strict Local-Network-Only WebRTC P2P DataChannel Manager (SHAREit-style LAN Lock).
 *
 * Security design:
 * - `iceServers: []` (ZERO STUN / ZERO TURN servers) prevents NAT traversal across the internet.
 * - Only `typ host` (local Wi-Fi / Instructor Hotspot / LAN) ICE candidates are exchanged.
 * - A remote student at home cannot establish this DataChannel and therefore NEVER receives
 *   the instructor's secret `p2pNonce`, keeping their attendance timer strictly at 0s.
 */

const LOCAL_ONLY_ICE_CONFIG = {
  iceServers: [],
};

function isLocalHostCandidate(candidate) {
  const str = candidate?.candidate || '';
  if (!str) return false;
  // Strictly allow only local LAN / Hotspot `typ host` candidates; block `srflx` & `relay`
  return /\btyp\s+host\b/i.test(str);
}

/**
 * Instructor-side Local P2P Host: opens a local-only WebRTC DataChannel to each
 * connecting student and transmits the server-issued `p2pNonce` strictly over LAN P2P.
 */
export function createInstructorP2PHost(socket, sessionId) {
  const peers = new Map(); // studentSocketId -> { pc, dc, pingTimer, studentId, p2pNonce }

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
    p2pNonce,
  }) => {
    if (reqSessionId !== sessionId || !studentSocketId || !p2pNonce) return;
    cleanupPeer(studentSocketId);

    if (typeof RTCPeerConnection === 'undefined') return;

    try {
      const pc = new RTCPeerConnection(LOCAL_ONLY_ICE_CONFIG);
      const dc = pc.createDataChannel('campulse-local-presence', { ordered: true });
      const entry = { pc, dc, pingTimer: null, studentId, p2pNonce };
      peers.set(studentSocketId, entry);

      pc.onicecandidate = (evt) => {
        if (evt.candidate && isLocalHostCandidate(evt.candidate)) {
          socket.emit('attendance:webrtc_ice', {
            targetSocketId: studentSocketId,
            sessionId,
            candidate: evt.candidate,
          });
        }
      };

      dc.onopen = () => {
        // Send the secret P2P challenge nonce strictly over the local-LAN DataChannel
        dc.send(JSON.stringify({ type: 'challenge', nonce: p2pNonce, ts: Date.now() }));
        entry.pingTimer = setInterval(() => {
          if (dc.readyState === 'open') {
            dc.send(JSON.stringify({ type: 'challenge', nonce: p2pNonce, ts: Date.now() }));
          }
        }, 2000);
      };

      dc.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === 'pong' && msg.nonce === p2pNonce) {
            socket.emit('attendance:p2p_verified', {
              sessionId,
              studentId,
              nonce: p2pNonce,
            });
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
    if (iceSessionId !== sessionId || !isLocalHostCandidate(candidate)) return;
    const entry = peers.get(fromSocketId);
    if (!entry) return;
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
 * Student-side Local P2P Client: answers the instructor's local-only WebRTC offer,
 * receives the secret `p2pNonce` over the LAN DataChannel, and proves local proximity.
 */
export function createStudentP2PClient(socket, sessionId, { onP2PState } = {}) {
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
    onP2PState?.({ open: false, nonce: '' });
  };

  const onOffer = async ({ fromSocketId, sessionId: offerSessionId, sdp }) => {
    if (offerSessionId !== sessionId || !sdp) return;
    cleanup();
    hostSocketId = fromSocketId;

    if (typeof RTCPeerConnection === 'undefined') return;

    try {
      pc = new RTCPeerConnection(LOCAL_ONLY_ICE_CONFIG);

      pc.onicecandidate = (evt) => {
        if (evt.candidate && hostSocketId && isLocalHostCandidate(evt.candidate)) {
          socket.emit('attendance:webrtc_ice', {
            targetSocketId: hostSocketId,
            sessionId,
            candidate: evt.candidate,
          });
        }
      };

      pc.ondatachannel = (evt) => {
        dc = evt.channel;
        dc.onclose = () => onP2PState?.({ open: false, nonce: '' });
        dc.onmessage = (msgEvt) => {
          try {
            const payload = JSON.parse(msgEvt.data);
            if (payload.type === 'challenge' && payload.nonce && dc?.readyState === 'open') {
              dc.send(JSON.stringify({ type: 'pong', nonce: payload.nonce, ts: payload.ts }));
              onP2PState?.({ open: true, nonce: payload.nonce });
            }
          } catch {}
        };
      };

      pc.onconnectionstatechange = () => {
        if (['failed', 'closed', 'disconnected'].includes(pc?.connectionState)) {
          onP2PState?.({ open: false, nonce: '', failed: pc?.connectionState === 'failed' });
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
    if (iceSessionId !== sessionId || !pc || !isLocalHostCandidate(candidate)) return;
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
