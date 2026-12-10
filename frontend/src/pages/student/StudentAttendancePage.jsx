import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarCheck,
  Radio,
  CheckCircle2,
  Clock,
  PlusCircle,
  BookOpen,
  Wifi,
  WifiOff,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { attendanceApi, courseApi, userApi, parseApiError } from '../../services/api';
import { connectSocket, getSocket } from '../../services/socket';
import { createStudentP2PClient } from '../../services/webrtcPresence';
import { formatCountdown } from '../../utils/format';
import { AttendanceRing, ContributionHeatmap } from '../../components/ui/Visualizations';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton, Spinner } from '../../components/ui/LoadingState';

export default function StudentAttendancePage() {
  const { socketConnected } = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [enrolledCourses, setEnrolledCourses] = useState([]);
  const [allCourses, setAllCourses] = useState([]);
  const [activeSessions, setActiveSessions] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [heatmap, setHeatmap] = useState(null);
  const [loadingHeatmap, setLoadingHeatmap] = useState(false);

  const [tokensBySession, setTokensBySession] = useState({});
  const [connectingId, setConnectingId] = useState(null);
  const [enrollingId, setEnrollingId] = useState(null);
  const [tick, setTick] = useState(0);

  // Live Device-Link presence state (strict Same-Wi-Fi / Hotspot WebRTC P2P)
  const [linkedSession, setLinkedSession] = useState(null);
  // { sessionId, courseCode, courseId, connectedSeconds, requiredSeconds, p2pOpen, p2pFailed, linkMode, startedAt }
  const p2pNonceRef = useRef('');
  const p2pOpenRef = useRef(false);
  const p2pClientRef = useRef(null);
  const heartbeatTimerRef = useRef(null);

  const loadData = useCallback(async () => {
    try {
      const [profileRes, catalogRes, sessionsRes] = await Promise.all([
        userApi.getProfile(),
        courseApi.list(),
        attendanceApi.getActiveSessions(),
      ]);
      const enrolled = profileRes.courses || [];
      setEnrolledCourses(enrolled);
      setAllCourses(catalogRes.courses || []);
      setActiveSessions(sessionsRes.sessions || []);
      if (enrolled.length > 0 && !selectedCourseId) {
        const preferred = enrolled.find((c) => c.courseCode === 'CSE 4104') || enrolled[0];
        setSelectedCourseId(preferred.id);
      }
    } catch (err) {
      toast.error(parseApiError(err).message, 'Attendance Load Error');
    } finally {
      setLoading(false);
    }
  }, [selectedCourseId, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (activeSessions.length === 0) return undefined;
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [activeSessions.length]);

  const stopDeviceLink = useCallback((notifyServer = false, sessionIdOverride = null) => {
    if (heartbeatTimerRef.current) {
      clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    if (p2pClientRef.current) {
      p2pClientRef.current.destroy();
      p2pClientRef.current = null;
    }
    p2pOpenRef.current = false;
    p2pNonceRef.current = '';
    const sid = sessionIdOverride;
    if (notifyServer && sid) {
      getSocket()?.emit('attendance:disconnect_device', { sessionId: sid });
    }
    setLinkedSession(null);
  }, []);

  // Cleanup active P2P link if student leaves page
  useEffect(() => {
    return () => {
      if (heartbeatTimerRef.current) clearInterval(heartbeatTimerRef.current);
      p2pClientRef.current?.destroy();
    };
  }, []);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const onRefresh = () => loadData();
    const onClosed = ({ sessionId }) => {
      setLinkedSession((prev) => {
        if (prev?.sessionId === sessionId) {
          stopDeviceLink(false);
          toast.warning('Instructor closed this attendance session.', 'Session Closed');
        }
        return prev?.sessionId === sessionId ? null : prev;
      });
      loadData();
    };
    socket.on('attendance:session_started', onRefresh);
    socket.on('attendance:session_closed', onClosed);
    return () => {
      socket.off('attendance:session_started', onRefresh);
      socket.off('attendance:session_closed', onClosed);
    };
  }, [loadData, stopDeviceLink, toast]);

  useEffect(() => {
    if (!selectedCourseId) return;
    let active = true;
    setLoadingHeatmap(true);
    attendanceApi
      .getHeatmap(selectedCourseId)
      .then((res) => {
        if (active) setHeatmap(res);
      })
      .catch(() => {
        if (active) setHeatmap(null);
      })
      .finally(() => {
        if (active) setLoadingHeatmap(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCourseId]);

  const handleConnectDevice = (session) => {
    const token = (tokensBySession[session.sessionId] || '').trim();
    if (token.length < 4) {
      toast.warning(
        'Enter the pairing token shown on your instructor screen to connect your device.',
        'Pairing Token Required'
      );
      return;
    }

    const socket = getSocket() || connectSocket();
    if (!socket) {
      toast.error('Real-time socket is not connected yet. Please wait a second and retry.', 'Connection Error');
      return;
    }

    // Stop any previous device link cleanly
    if (linkedSession) {
      stopDeviceLink(true, linkedSession.sessionId);
    }

    setConnectingId(session.sessionId);

    // Prepare strict Local-LAN WebRTC P2P client listener BEFORE emitting connect_device
    p2pClientRef.current = createStudentP2PClient(socket, session.sessionId, {
      onP2PState: ({ open, nonce, failed }) => {
        p2pOpenRef.current = Boolean(open);
        if (nonce) p2pNonceRef.current = nonce;
        if (!open) p2pNonceRef.current = '';
        setLinkedSession((prev) =>
          prev && prev.sessionId === session.sessionId
            ? {
                ...prev,
                p2pOpen: Boolean(open),
                p2pFailed: Boolean(failed),
                linkMode: open ? 'webrtc-p2p-local' : 'waiting-local-p2p',
              }
            : prev
        );
      },
    });

    socket.emit(
      'attendance:connect_device',
      { sessionId: session.sessionId, sessionToken: token },
      (ack) => {
        setConnectingId(null);
        if (!ack?.success) {
          stopDeviceLink(false);
          toast.error(ack?.error || 'Could not pair with instructor device', 'Pairing Failed');
          return;
        }

        if (ack.alreadyCheckedIn) {
          stopDeviceLink(false);
          toast.info(`You are already marked present for ${session.courseCode}.`, 'Already Checked In');
          loadData();
          return;
        }

        const reqSec = ack.requiredSeconds || session.requiredSeconds || 30;
        const startedAt = Date.now();
        setLinkedSession({
          sessionId: session.sessionId,
          courseId: session.courseId,
          courseCode: session.courseCode,
          connectedSeconds: ack.connectedSeconds || 0,
          requiredSeconds: reqSec,
          p2pOpen: p2pOpenRef.current,
          p2pFailed: false,
          linkMode: p2pOpenRef.current ? 'webrtc-p2p-local' : 'waiting-local-p2p',
          startedAt,
        });

        toast.info(
          `Pairing with instructor over local Wi-Fi / Hotspot... Stay connected ${reqSec}s once linked.`,
          'Local P2P Pairing'
        );

        // Server-verified heartbeat every 2 seconds (requires secret local WebRTC P2P nonce)
        heartbeatTimerRef.current = setInterval(() => {
          socket.emit(
            'attendance:presence_heartbeat',
            { sessionId: session.sessionId, p2pNonce: p2pNonceRef.current },
            (hb) => {
              if (!hb?.success) {
                if (hb?.error) {
                  toast.warning(hb.error, 'Connection Interrupted');
                  stopDeviceLink(false);
                  loadData();
                }
                return;
              }

              if (hb.verified) {
                stopDeviceLink(false);
                toast.success(
                  `Local P2P presence verified for ${session.courseCode} (${reqSec}s)! Marked PRESENT.`,
                  'Attendance Recorded'
                );
                setTokensBySession((p) => ({ ...p, [session.sessionId]: '' }));
                loadData();
                if (selectedCourseId === session.courseId) {
                  attendanceApi.getHeatmap(selectedCourseId).then(setHeatmap).catch(() => {});
                }
                return;
              }

              const timedOut = !hb.localP2PActive && Date.now() - startedAt > 10000;
              setLinkedSession((prev) =>
                prev && prev.sessionId === session.sessionId
                  ? {
                      ...prev,
                      connectedSeconds: hb.connectedSeconds,
                      requiredSeconds: hb.requiredSeconds,
                      linkMode: hb.linkMode,
                      p2pOpen: Boolean(hb.localP2PActive),
                      p2pFailed: prev.p2pFailed || timedOut,
                    }
                  : prev
              );
            }
          );
        }, 2000);
      }
    );
  };

  const handleEnroll = async (course) => {
    setEnrollingId(course.id);
    try {
      await courseApi.enroll(course.id);
      toast.success(`Enrolled in ${course.courseCode} — ${course.courseTitle}.`, 'Enrollment Complete');
      await loadData();
      setSelectedCourseId(course.id);
    } catch (err) {
      toast.error(parseApiError(err, 'Enrollment failed').message, 'Enrollment Error');
    } finally {
      setEnrollingId(null);
    }
  };

  const enrolledIds = new Set(enrolledCourses.map((c) => c.id));
  const availableToEnroll = allCourses.filter((c) => !enrolledIds.has(c.id));
  const selectedCourse = enrolledCourses.find((c) => c.id === selectedCourseId);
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
      {/* Editorial Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="w-11 h-11 rounded-2xl bg-[#E6F2EC] border border-[#CFE4D8] text-[#1A4D3B] flex items-center justify-center mb-3">
            <CalendarCheck className="w-5 h-5" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
            Campulse · Device-Link Attendance
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
            Your attendance, <span className="italic text-[#1A4D3B]">clearly understood.</span>
          </h1>
          <p className="text-sm text-[#5A655F] mt-1.5 max-w-2xl">
            Connect your phone directly to your instructor&apos;s live host device over WebRTC P2P and maintain the connection for the required timestamp to be verified Present.
          </p>
        </div>

        <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white border border-[#E6E2D8] text-xs font-medium text-[#3F5148] self-start">
          <span
            className={`w-2 h-2 rounded-full ${
              socketConnected ? 'bg-emerald-600 animate-live-dot' : 'bg-amber-500'
            }`}
          />
          {socketConnected ? 'Real-Time Socket Active' : 'Syncing Socket'}
        </span>
      </div>

      {/* Active Live Sessions */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl text-[#112A21]">Live Classroom Host Windows</h2>
          <span className="text-xs font-semibold text-[#7D8781]">
            {activeSessions.length} open now
          </span>
        </div>

        {activeSessions.length === 0 ? (
          <EmptyState
            icon={Radio}
            compact
            title="No open classroom sessions right now"
            description="Stay connected—when your instructor opens a live device-link attendance window for any enrolled course, it will appear here automatically."
          />
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {activeSessions.map((session) => {
              const isLinkedHere = linkedSession?.sessionId === session.sessionId;
              const linkPct = isLinkedHere
                ? Math.min(
                    100,
                    Math.round(
                      (linkedSession.connectedSeconds / (linkedSession.requiredSeconds || 30)) *
                        100
                    )
                  )
                : 0;

              return (
                <div key={session.sessionId} className="campulse-card overflow-hidden">
                  <div className="px-5 py-2.5 bg-[#153B2D] text-white flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 font-semibold uppercase tracking-wider">
                      <span className="w-2 h-2 rounded-full bg-[#7CE3B0] animate-live-dot" />
                      {session.courseCode} · Open
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[#DCBC6D]">
                      <Clock className="w-3.5 h-3.5" />
                      {formatCountdown(session.expiresAt)}
                    </span>
                  </div>
                  <div className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-2xl text-[#112A21]">{session.courseTitle}</h3>
                        <p className="text-xs text-[#5A655F] mt-0.5">
                          Host: {session.instructorName} · Hold link for{' '}
                          <strong>{session.requiredSeconds || 30}s</strong>
                        </p>
                      </div>
                      {session.hostOnline && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6F2EC] text-[#1A4D3B] text-[10px] font-bold shrink-0">
                          <Wifi className="w-3 h-3" />
                          Host Live
                        </span>
                      )}
                    </div>

                    {session.alreadyCheckedIn ? (
                      <div className="p-3.5 rounded-xl bg-[#E6F2EC] border border-[#BFE0CE] flex items-center gap-2 text-xs font-semibold text-[#112A21]">
                        <CheckCircle2 className="w-4 h-4 text-[#1A4D3B]" />
                        <span>Device presence verified &amp; recorded in PostgreSQL.</span>
                      </div>
                    ) : isLinkedHere ? (
                      <div className="p-4 rounded-xl bg-[#112A21] text-white space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-2 text-xs font-semibold ${
                              linkedSession.p2pOpen ? 'text-[#7CE3B0]' : 'text-[#DCBC6D]'
                            }`}
                          >
                            <Smartphone className="w-4 h-4 animate-pulse" />
                            {linkedSession.p2pOpen
                              ? 'Local Wi-Fi / Hotspot P2P Verified'
                              : 'Waiting for Local Wi-Fi / Hotspot Link...'}
                          </span>
                          <span className="font-mono text-sm font-bold text-[#DCBC6D]">
                            {linkedSession.connectedSeconds}s / {linkedSession.requiredSeconds}s
                          </span>
                        </div>

                        <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              linkedSession.p2pOpen ? 'bg-[#7CE3B0]' : 'bg-[#DCBC6D]'
                            }`}
                            style={{ width: `${linkPct}%` }}
                          />
                        </div>

                        {linkedSession.p2pFailed && !linkedSession.p2pOpen && (
                          <div className="p-2.5 rounded-lg bg-red-950/70 border border-red-700/60 text-[11px] text-red-200 leading-relaxed">
                            <strong>Remote / Different Network Blocked:</strong> Could not establish a direct local WebRTC link. Connect your phone to the same classroom Wi-Fi or instructor hotspot to begin counting attendance.
                          </div>
                        )}

                        <div className="flex items-center justify-between text-[11px] text-[#B5C9C0]">
                          <span>
                            {linkedSession.p2pOpen
                              ? 'Direct local P2P link active — stay connected...'
                              : 'Timer starts only when local P2P connects.'}
                          </span>
                          <button
                            type="button"
                            onClick={() => stopDeviceLink(true, session.sessionId)}
                            className="inline-flex items-center gap-1 text-red-300 hover:text-red-200 font-semibold cursor-pointer"
                          >
                            <WifiOff className="w-3 h-3" />
                            <span>Disconnect</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={tokensBySession[session.sessionId] || ''}
                          onChange={(e) =>
                            setTokensBySession((p) => ({
                              ...p,
                              [session.sessionId]: e.target.value.toUpperCase(),
                            }))
                          }
                          placeholder="Pairing Token (e.g., CMP-1A2B3C4D)"
                          className="flex-1 rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-[#1A4D3B]"
                        />
                        <button
                          type="button"
                          disabled={connectingId === session.sessionId}
                          onClick={() => handleConnectDevice(session)}
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                        >
                          {connectingId === session.sessionId ? (
                            <Spinner size="sm" />
                          ) : (
                            <Wifi className="w-4 h-4 text-[#DCBC6D]" />
                          )}
                          <span>Connect Device</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Course Analytics & Contribution Heatmap */}
      <section className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 campulse-card p-5 space-y-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
            Enrolled Courses ({enrolledCourses.length})
          </p>
          {enrolledCourses.length === 0 ? (
            <p className="text-xs text-[#6E7872] py-4">
              Enroll in a course below to track your attendance heatmap.
            </p>
          ) : (
            <div className="space-y-2">
              {enrolledCourses.map((c) => {
                const active = c.id === selectedCourseId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCourseId(c.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                      active
                        ? 'bg-[#112A21] text-white border-[#112A21]'
                        : 'bg-[#F8F6F1] hover:bg-[#F2F8F5] text-[#16261F] border-[#EAE6DC]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-bold font-mono ${
                          active ? 'text-[#DCBC6D]' : 'text-[#1A4D3B]'
                        }`}
                      >
                        {c.courseCode}
                      </span>
                      <span
                        className={`text-[10.5px] ${active ? 'text-[#A2B9AF]' : 'text-[#7D8781]'}`}
                      >
                        Sec {c.section}
                      </span>
                    </div>
                    <p className="text-sm font-semibold mt-1">{c.courseTitle}</p>
                    <p className={`text-[11px] mt-0.5 ${active ? 'text-[#B5C9C0]' : 'text-[#6E7872]'}`}>
                      {c.instructorName}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-8 campulse-card p-6 space-y-5">
          {!selectedCourse ? (
            <EmptyState
              icon={BookOpen}
              compact
              title="Select a course"
              description="Choose an enrolled course on the left to inspect its personal attendance rate and contribution heatmap."
            />
          ) : loadingHeatmap ? (
            <div className="py-16 flex justify-center">
              <Spinner size="md" className="text-[#1A4D3B]" />
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#EFECE5]">
                <div className="flex items-center gap-4">
                  <AttendanceRing percentage={heatmap?.attendanceRate ?? 0} size={94} />
                  <div>
                    <span className="text-xs font-bold font-mono text-[#1A4D3B]">
                      {selectedCourse.courseCode} · {selectedCourse.semester}
                    </span>
                    <h3 className="font-serif text-3xl text-[#112A21] mt-0.5">
                      {selectedCourse.courseTitle}
                    </h3>
                    <p className="text-xs text-[#5A655F] mt-1">
                      {heatmap?.attendedSessions ?? 0} present out of {heatmap?.totalSessions ?? 0}{' '}
                      recorded sessions
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center px-3 py-1.5 rounded-full text-xs font-semibold self-start sm:self-center ${
                    (heatmap?.attendanceRate ?? 0) >= 75
                      ? 'bg-[#E6F2EC] text-[#1A4D3B]'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {(heatmap?.totalSessions ?? 0) === 0
                    ? 'Awaiting Sessions'
                    : (heatmap?.attendanceRate ?? 0) >= 75
                    ? 'Exam Eligible (≥75%)'
                    : 'Attendance Warning (<75%)'}
                </span>
              </div>

              <ContributionHeatmap data={heatmap?.heatmapData || []} weeks={14} mode="student" />
            </>
          )}
        </div>
      </section>

      {/* Course Enrollment Catalog */}
      {availableToEnroll.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl text-[#112A21]">Available Courses to Enroll</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {availableToEnroll.map((course) => (
              <div key={course.id} className="campulse-card p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold font-mono text-[#1A4D3B]">
                      {course.courseCode}
                    </span>
                    <span className="text-[11px] text-[#7D8781]">
                      {course.semester} · Sec {course.section}
                    </span>
                  </div>
                  <h3 className="font-serif text-xl text-[#112A21] mt-1">{course.courseTitle}</h3>
                  <p className="text-xs text-[#5A655F] mt-1">
                    Instructor: {course.instructorName} · {course.enrolledCount} enrolled
                  </p>
                </div>
                <button
                  type="button"
                  disabled={enrollingId === course.id}
                  onClick={() => handleEnroll(course)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {enrollingId === course.id ? (
                    <Spinner size="sm" />
                  ) : (
                    <PlusCircle className="w-3.5 h-3.5" />
                  )}
                  <span>Enroll in Course</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
