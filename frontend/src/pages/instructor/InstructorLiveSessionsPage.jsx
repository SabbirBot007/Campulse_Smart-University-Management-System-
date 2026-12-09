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
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { attendanceApi, userApi, parseApiError } from '../../services/api';
import { getSocket } from '../../services/socket';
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

  // New session form
  const [courseId, setCourseId] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('15');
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

  // Fetch selected session roster + join Socket.io room
  useEffect(() => {
    if (!selectedSessionId) return undefined;
    let mounted = true;
    attendanceApi
      .getSessionDetails(selectedSessionId)
      .then((res) => {
        if (mounted) setSessionDetail(res);
      })
      .catch(() => {});

    const socket = getSocket();
    if (socket) {
      socket.emit('attendance:join_session', { sessionId: selectedSessionId });

      const onCheckedIn = (payload) => {
        if (payload.sessionId !== selectedSessionId) return;
        toast.success(`${payload.fullName} checked in!`, 'Live Check-In');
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

      socket.on('attendance:checked_in', onCheckedIn);
      return () => {
        mounted = false;
        socket.emit('attendance:leave_session', { sessionId: selectedSessionId });
        socket.off('attendance:checked_in', onCheckedIn);
      };
    }

    return () => {
      mounted = false;
    };
  }, [selectedSessionId, toast]);

  const handleStartSession = async (e) => {
    e.preventDefault();
    const mins = parseInt(durationMinutes, 10);
    if (!courseId) {
      setFormError('Please select a course first.');
      return;
    }
    if (Number.isNaN(mins) || mins < 1 || mins > 180) {
      setFormError('Duration must be between 1 and 180 minutes.');
      return;
    }
    setFormError('');
    setStarting(true);

    try {
      const res = await attendanceApi.startSession({ courseId, durationMinutes: mins });
      toast.success(
        `Session opened! Share verification token ${res.sessionToken} with your class.`,
        'Live Session Active'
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
        'Closing this window will immediately stop incoming student check-ins and lock the session tally in PostgreSQL.',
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
          Campulse · Live Sessions
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
          Make every class <span className="italic text-[#1A4D3B]">minute count.</span>
        </h1>
        <p className="text-sm text-[#5A655F] mt-1.5 max-w-2xl">
          Open secure, time-bound WebSocket attendance windows, follow real-time student check-ins as they stream in, and finalize verified records.
        </p>
      </div>

      {/* Start New Session Form */}
      <form onSubmit={handleStartSession} className="campulse-card p-6 space-y-4">
        <h2 className="font-serif text-2xl text-[#112A21]">Open a New Attendance Window</h2>
        {formError && (
          <p className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {formError}
          </p>
        )}
        <div className="grid sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-6">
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

          <div className="sm:col-span-3">
            <FormField label="Duration (Minutes)" htmlFor="sess-duration" required>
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
            <button
              type="submit"
              disabled={starting || courses.length === 0}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer"
            >
              {starting ? <Spinner size="sm" /> : <Play className="w-4 h-4 text-[#DCBC6D]" />}
              <span>Launch Session</span>
            </button>
          </div>
        </div>
      </form>

      {/* Active Sessions & Real-Time Roster */}
      {activeSessions.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No active attendance sessions"
          description="Select one of your courses above and launch a live attendance window to generate a verification token and monitor live check-ins."
        />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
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

                  <div
                    className={`mt-4 p-3 rounded-xl flex items-center justify-between ${
                      selected ? 'bg-white/10' : 'bg-[#F4F2EC]'
                    }`}
                  >
                    <div>
                      <span className="block text-[10px] uppercase tracking-wider opacity-75">
                        Class Token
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
                      {session.checkedInCount} checked in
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

          {/* Real-Time Check-in Roster */}
          <div className="lg:col-span-7 campulse-card p-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#EFECE5]">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#1A4D3B]">
                  Live WebSocket Roster
                </p>
                <h2 className="font-serif text-2xl text-[#112A21]">
                  {sessionDetail?.session?.courseCode || 'Selected Session'} Check-Ins
                </h2>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#E6F2EC] text-[#1A4D3B] text-xs font-bold">
                {sessionDetail?.totalPresent ?? 0} Present
              </span>
            </div>

            {!sessionDetail || sessionDetail.roster.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#6E7872]">
                Waiting for students to submit the session token... Check-ins will appear here in real time.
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
      )}
    </div>
  );
}
