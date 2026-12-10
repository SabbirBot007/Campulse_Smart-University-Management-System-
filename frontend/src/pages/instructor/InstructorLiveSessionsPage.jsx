import { useCallback, useEffect, useState } from 'react';
import {
  Radio,
  Play,
  Square,
  Copy,
  Check,
  Clock,
  Users,
  CheckCircle2,
  Wifi,
  Smartphone,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { attendanceApi, userApi, parseApiError } from '../../services/api';
import { connectSocket, getSocket } from '../../services/socket';
import { createInstructorP2PHost } from '../../services/webrtcPresence';
import { formatCountdown, formatTime } from '../../utils/format';
import FormField, { inputBaseClass } from '../../components/ui/FormField';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton, Spinner } from '../../components/ui/LoadingState';

export default function InstructorLiveSessionsPage() {
  const { toast, confirm } = useToast();

  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [activeSessions, setActiveSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [sessionDetail, setSessionDetail] = useState(null);
  const [presence, setPresence] = useState(null);

  // New session form
  const [courseId, setCourseId] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('15');
  const [requiredSeconds, setRequiredSeconds] = useState('30');
  const [formError, setFormError] = useState('');
  const [starting, setStarting] = useState(false);
  const [closingId, setClosingId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [tick, setTick] = useState(0);

  const loadSessions = useCallback(async () => {
    try {
      const [profileRes, activeRes] = await Promise.all([
        userApi.getProfile(),
        attendanceApi.getActiveSessions(),
      ]);
      const taught = profileRes.courses || [];
      const active = activeRes.sessions || [];
      setCourses(taught);
      setActiveSessions(active);
      if (taught.length > 0 && !courseId) {
        setCourseId(taught[0].id);
      }
      if (active.length > 0) {
        setSelectedSessionId((prev) =>
          active.some((s) => s.sessionId === prev) ? prev : active[0].sessionId
        );
      } else {
        setSelectedSessionId('');
        setSessionDetail(null);
        setPresence(null);
      }
    } catch (err) {
      toast.error(parseApiError(err).message, 'Live Sessions Error');
    } finally {
      setLoading(false);
    }
  }, [courseId, toast]);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    if (activeSessions.length === 0) return undefined;
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [activeSessions.length]);

  // Register Instructor as WebRTC P2P Host Device + subscribe to live presence & verified roster
  useEffect(() => {
    if (!selectedSessionId) return undefined;
    let mounted = true;

    attendanceApi
      .getSessionDetails(selectedSessionId)
      .then((res) => {
        if (!mounted) return;
        setSessionDetail(res);
        if (res.presence) setPresence(res.presence);
      })
      .catch(() => {});

    const socket = getSocket() || connectSocket();
    if (!socket) {
      return () => {
        mounted = false;
      };
    }

    const p2pHost = createInstructorP2PHost(socket, selectedSessionId);

    const registerHost = () => {
      socket.emit('attendance:host_device', { sessionId: selectedSessionId }, (ack) => {
        if (mounted && ack?.presence) {
          setPresence(ack.presence);
        }
      });
    };

    if (socket.connected) registerHost();
    socket.on('connect', registerHost);

    const onPresenceUpdate = (snapshot) => {
      if (mounted && snapshot?.sessionId === selectedSessionId) {
        setPresence(snapshot);
      }
    };

    const onCheckedIn = (payload) => {
      if (!mounted || payload.sessionId !== selectedSessionId) return;
      toast.success(`${payload.fullName} completed device verification & is Present!`, 'Verified Present');
      setSessionDetail((prev) => {
        if (!prev) return prev;
        const exists = prev.roster.some((r) => r.studentId === payload.studentId);
        if (exists) return prev;
        return {
          ...prev,
          totalPresent: prev.totalPresent + 1,
          roster: [
            ...prev.roster,
            {
              id: `${payload.studentId}-${Date.now()}`,
              studentId: payload.studentId,
              universityId: payload.universityId,
              fullName: payload.fullName,
              status: payload.status,
              checkedInAt: payload.checkedInAt,
            },
          ],
        };
      });
      setActiveSessions((prev) =>
        prev.map((s) =>
          s.sessionId === selectedSessionId
            ? { ...s, checkedInCount: (s.checkedInCount || 0) + 1 }
            : s
        )
      );
    };

    socket.on('attendance:presence_update', onPresenceUpdate);
    socket.on('attendance:checked_in', onCheckedIn);

    return () => {
      mounted = false;
      p2pHost.destroy();
      socket.off('connect', registerHost);
      socket.off('attendance:presence_update', onPresenceUpdate);
      socket.off('attendance:checked_in', onCheckedIn);
      socket.emit('attendance:leave_session', { sessionId: selectedSessionId });
    };
  }, [selectedSessionId, toast]);

  const handleStartSession = async (e) => {
    e.preventDefault();
    const mins = parseInt(durationMinutes, 10);
    const reqSec = parseInt(requiredSeconds, 10);
    if (!courseId) {
      setFormError('Please select a course first.');
      return;
    }
    if (Number.isNaN(mins) || mins < 1 || mins > 180) {
      setFormError('Session window must be between 1 and 180 minutes.');
      return;
    }
    if (Number.isNaN(reqSec) || reqSec < 5 || reqSec > 600) {
      setFormError('Required connected duration must be between 5 and 600 seconds.');
      return;
    }

    setFormError('');
    setStarting(true);

    try {
      const res = await attendanceApi.startSession({
        courseId,
        durationMinutes: mins,
        requiredSeconds: reqSec,
      });
      toast.success(
        `Device-Link session opened! Token: ${res.sessionToken} · Students must stay connected ${reqSec}s.`,
        'Live Host Active'
      );
      await loadSessions();
      setSelectedSessionId(res.sessionId);
    } catch (err) {
      const parsed = parseApiError(err, 'Failed to open session');
      setFormError(parsed.message);
      toast.error(parsed.message, 'Session Error');
    } finally {
      setStarting(false);
    }
  };

  const handleCloseSession = async (session) => {
    const ok = await confirm({
      title: `Close ${session.courseCode} attendance?`,
      description:
        'Closing this window will disconnect active student device links and finalize the verified roster in PostgreSQL.',
      confirmLabel: 'Close Session',
      tone: 'danger',
    });
    if (!ok) return;

    setClosingId(session.sessionId);
    try {
      const res = await attendanceApi.closeSession(session.sessionId);
      toast.success(
        `Session closed. Verified total present: ${res.totalPresent}.`,
        'Session Finalized'
      );
      await loadSessions();
    } catch (err) {
      toast.error(parseApiError(err).message, 'Close Failed');
    } finally {
      setClosingId(null);
    }
  };

  const copyToken = (session) => {
    navigator.clipboard?.writeText(session.sessionToken);
    setCopiedId(session.sessionId);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const activeConnectingPeers = (presence?.peers || []).filter((p) => !p.verified);
  void tick;

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton lines={2} />
        <CardSkeleton lines={5} />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div>
        <div className="w-11 h-11 rounded-2xl bg-[#E6F2EC] border border-[#CFE4D8] text-[#1A4D3B] flex items-center justify-center mb-3">
          <Radio className="w-5 h-5" />
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
          Campulse · Live Device-Link Attendance
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
          Make every class <span className="italic text-[#1A4D3B]">minute count.</span>
        </h1>
        <p className="text-sm text-[#5A655F] mt-1.5 max-w-2xl">
          Host a peer-to-peer WebRTC device session. Students connect their phones to your device and must maintain the live connection for the required timestamp to be counted Present.
        </p>
      </div>

      {/* Start New Session Form */}
      <form onSubmit={handleStartSession} className="campulse-card p-6 space-y-4">
        <h2 className="font-serif text-2xl text-[#112A21]">Host a Live Device-Link Window</h2>
        {formError && (
          <p className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {formError}
          </p>
        )}
        <div className="grid sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-5">
            <FormField label="Course" htmlFor="sess-course" required>
              <select
                id="sess-course"
                value={courseId}
                onChange={(e) => setCourseId(e.target.value)}
                className={inputBaseClass(false)}
              >
                {courses.length === 0 ? (
                  <option value="">No courses assigned</option>
                ) : (
                  courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.courseCode} — {c.courseTitle} (Sec {c.section})
                    </option>
                  ))
                )}
              </select>
            </FormField>
          </div>

          <div className="sm:col-span-2">
            <FormField label="Window (Min)" htmlFor="sess-duration" required>
              <input
                id="sess-duration"
                type="number"
                min={1}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className={inputBaseClass(false)}
              />
            </FormField>
          </div>

          <div className="sm:col-span-3">
            <FormField label="Min. Connected Time" htmlFor="sess-req-sec" required>
              <select
                id="sess-req-sec"
                value={requiredSeconds}
                onChange={(e) => setRequiredSeconds(e.target.value)}
                className={inputBaseClass(false)}
              >
                <option value="15">15 seconds (Quick Demo)</option>
                <option value="30">30 seconds (Standard)</option>
                <option value="60">60 seconds (1 Minute)</option>
                <option value="120">120 seconds (2 Minutes)</option>
              </select>
            </FormField>
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={starting || courses.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer"
            >
              {starting ? <Spinner size="sm" /> : <Play className="w-4 h-4 text-[#DCBC6D]" />}
              <span>Launch</span>
            </button>
          </div>
        </div>
      </form>

      {/* Active Sessions & Live P2P Device Radar + Verified Roster */}
      {activeSessions.length === 0 ? (
        <EmptyState
          icon={Wifi}
          title="No active device-link sessions"
          description="Select a course above, set the required sustained connection duration, and launch your host radar so students in the room can link their phones."
        />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left: Active Session Cards */}
          <div className="lg:col-span-5 space-y-3">
            {activeSessions.map((session) => {
              const selected = session.sessionId === selectedSessionId;
              return (
                <div
                  key={session.sessionId}
                  onClick={() => setSelectedSessionId(session.sessionId)}
                  className={`rounded-2xl p-5 border cursor-pointer transition ${
                    selected
                      ? 'bg-[#112A21] text-white border-[#112A21] shadow-lg'
                      : 'campulse-card hover:border-[#1A4D3B]/40'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[#DCBC6D]">
                      <span className="w-2 h-2 rounded-full bg-[#7CE3B0] animate-live-dot" />
                      {session.courseCode}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono opacity-85">
                      <Clock className="w-3.5 h-3.5" />
                      {formatCountdown(session.expiresAt)}
                    </span>
                  </div>

                  <h3 className="font-serif text-2xl mt-2">{session.courseTitle}</h3>
                  <p className={`text-[11px] mt-1 ${selected ? 'text-[#9EB6AC]' : 'text-[#6E7872]'}`}>
                    Required connection duration: <strong>{session.requiredSeconds || 30}s</strong>
                  </p>

                  <div
                    className={`mt-4 p-3 rounded-xl flex items-center justify-between ${
                      selected ? 'bg-white/10' : 'bg-[#F4F2EC]'
                    }`}
                  >
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider opacity-75">
                        Pairing Token
                      </span>
                      <code
                        className={`font-mono text-lg font-bold tracking-wider ${
                          selected ? 'text-[#DCBC6D]' : 'text-[#112A21]'
                        }`}
                      >
                        {session.sessionToken}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        copyToken(session);
                      }}
                      className={`p-2 rounded-lg transition cursor-pointer ${
                        selected
                          ? 'bg-white/10 hover:bg-white/20 text-white'
                          : 'bg-white border border-[#DDD7C9] text-[#16261F]'
                      }`}
                      aria-label="Copy token"
                    >
                      {copiedId === session.sessionId ? (
                        <Check className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>
                  </div>

                  <div className="mt-4 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs opacity-85">
                      <Users className="w-3.5 h-3.5" />
                      {session.checkedInCount} verified present
                    </span>
                    <button
                      type="button"
                      disabled={closingId === session.sessionId}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCloseSession(session);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      {closingId === session.sessionId ? (
                        <Spinner size="sm" />
                      ) : (
                        <Square className="w-3 h-3" />
                      )}
                      <span>Close Session</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Live Connected Student Devices Radar + Verified Present Roster */}
          <div className="lg:col-span-7 space-y-5">
            {/* Live P2P Device Radar */}
            <div className="campulse-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#EFECE5]">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#1A4D3B] flex items-center gap-1.5">
                    <Wifi className="w-3.5 h-3.5" />
                    <span>Instructor Host Radar · WebRTC P2P</span>
                  </p>
                  <h2 className="font-serif text-2xl text-[#112A21]">
                    Connected Student Devices
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F2EC] text-[#1A4D3B] text-xs font-semibold">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 animate-live-dot" />
                  Host Ready ({presence?.requiredSeconds || 30}s target)
                </span>
              </div>

              {activeConnectingPeers.length === 0 ? (
                <div className="py-6 text-center space-y-1">
                  <p className="text-xs font-medium text-[#45544C]">
                    Listening for nearby student devices to pair...
                  </p>
                  <p className="text-[11px] text-[#7D8781]">
                    Keep this tab open. Students who stay connected for {presence?.requiredSeconds || 30}s will automatically move to Verified Present below.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {activeConnectingPeers.map((peer) => {
                    const pct = Math.min(
                      100,
                      Math.round((peer.connectedSeconds / (peer.requiredSeconds || 30)) * 100)
                    );
                    return (
                      <div
                        key={peer.studentId}
                        className="p-4 rounded-xl bg-[#F8F6F1] border border-[#EAE6DC] space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                peer.connected
                                  ? 'bg-[#1A4D3B] text-[#DCBC6D]'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              <Smartphone className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#16261F] truncate">
                                {peer.fullName}
                              </p>
                              <p className="text-[11px] font-mono text-[#6E7872]">
                                ID: {peer.universityId || '—'}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                !peer.connected
                                  ? 'bg-red-50 text-red-700'
                                  : peer.linkMode === 'webrtc-p2p-local'
                                  ? 'bg-[#E6F2EC] text-[#1A4D3B]'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {!peer.connected
                                ? 'Disconnected'
                                : peer.linkMode === 'webrtc-p2p-local'
                                ? 'Local Wi-Fi P2P Verified'
                                : 'Awaiting Local P2P (Blocked if Remote)'}
                            </span>
                            <p className="text-[11px] font-mono font-semibold text-[#112A21] mt-0.5">
                              {peer.connectedSeconds}s / {peer.requiredSeconds}s
                            </p>
                          </div>
                        </div>

                        <div className="w-full h-2 rounded-full bg-[#E6E2D8] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              peer.connected ? 'bg-[#1A4D3B]' : 'bg-red-400'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Verified Present Roster */}
            <div className="campulse-card p-6">
              <div className="flex items-center justify-between pb-4 border-b border-[#EFECE5]">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#1A4D3B]">
                    Verified Attendance Log
                  </p>
                  <h2 className="font-serif text-2xl text-[#112A21]">
                    {sessionDetail?.session?.courseCode || 'Selected Session'} Present Roster
                  </h2>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#E6F2EC] text-[#1A4D3B] text-xs font-bold">
                  {sessionDetail?.totalPresent ?? 0} Present
                </span>
              </div>

              {!sessionDetail || sessionDetail.roster.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#6E7872]">
                  No students have completed the sustained connection timestamp yet.
                </div>
              ) : (
                <div className="mt-3 divide-y divide-[#EFECE5]">
                  {sessionDetail.roster.map((row) => (
                    <div key={row.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <CheckCircle2 className="w-4 h-4 text-[#1A4D3B] shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-[#16261F]">{row.fullName}</p>
                          <p className="text-xs text-[#6E7872] font-mono">
                            ID: {row.universityId || '—'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-[#E6F2EC] text-[#1A4D3B] text-[10.5px] font-semibold uppercase">
                          {row.status}
                        </span>
                        <p className="text-[11px] text-[#7D8781] mt-0.5">
                          {formatTime(row.checkedInAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
