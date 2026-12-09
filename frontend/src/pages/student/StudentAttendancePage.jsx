import { useCallback, useEffect, useState } from 'react';
import {
  CalendarCheck,
  Radio,
  CheckCircle2,
  Clock,
  PlusCircle,
  BookOpen,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { attendanceApi, courseApi, userApi, parseApiError } from '../../services/api';
import { getSocket } from '../../services/socket';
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
  const [submittingId, setSubmittingId] = useState(null);
  const [enrollingId, setEnrollingId] = useState(null);
  const [tick, setTick] = useState(0);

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

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const onRefresh = () => loadData();
    socket.on('attendance:session_started', onRefresh);
    socket.on('attendance:session_closed', onRefresh);
    return () => {
      socket.off('attendance:session_started', onRefresh);
      socket.off('attendance:session_closed', onRefresh);
    };
  }, [loadData]);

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

  const handleCheckIn = async (session) => {
    const token = (tokensBySession[session.sessionId] || '').trim();
    if (token.length < 4) {
      toast.warning('Enter the valid session verification token from your instructor.', 'Token Required');
      return;
    }

    setSubmittingId(session.sessionId);
    try {
      const res = await attendanceApi.checkIn({
        sessionId: session.sessionId,
        sessionToken: token,
      });
      toast.success(
        `Verified check-in (${res.status}) recorded for ${session.courseCode}.`,
        'Checked In'
      );
      setTokensBySession((p) => ({ ...p, [session.sessionId]: '' }));
      await loadData();
      if (selectedCourseId === session.courseId) {
        attendanceApi.getHeatmap(selectedCourseId).then(setHeatmap).catch(() => {});
      }
    } catch (err) {
      toast.error(parseApiError(err, 'Check-in rejected').message, 'Check-In Failed');
    } finally {
      setSubmittingId(null);
    }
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
      {/* Editorial Section Header (matches Week 05 Attendance Page) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="w-11 h-11 rounded-2xl bg-[#E6F2EC] border border-[#CFE4D8] text-[#1A4D3B] flex items-center justify-center mb-3">
            <CalendarCheck className="w-5 h-5" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
            Campulse · Attendance
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
            Your attendance, <span className="italic text-[#1A4D3B]">clearly understood.</span>
          </h1>
          <p className="text-sm text-[#5A655F] mt-1.5 max-w-2xl">
            Check into live classroom sessions over WebSockets, explore weekly heatmaps, and stay ahead of NUBTK&apos;s 75% eligibility requirement.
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
          <h2 className="font-serif text-2xl text-[#112A21]">Live Attendance Windows</h2>
          <span className="text-xs font-semibold text-[#7D8781]">
            {activeSessions.length} open now
          </span>
        </div>

        {activeSessions.length === 0 ? (
          <EmptyState
            icon={Radio}
            compact
            title="No open classroom sessions right now"
            description="Stay connected—when an instructor opens an attendance window for any of your enrolled courses, it will appear here instantaneously."
          />
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {activeSessions.map((session) => (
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
                  <div>
                    <h3 className="font-serif text-2xl text-[#112A21]">{session.courseTitle}</h3>
                    <p className="text-xs text-[#5A655F] mt-0.5">
                      Instructor: {session.instructorName}
                    </p>
                  </div>

                  {session.alreadyCheckedIn ? (
                    <div className="p-3.5 rounded-xl bg-[#E6F2EC] border border-[#BFE0CE] flex items-center gap-2 text-xs font-semibold text-[#112A21]">
                      <CheckCircle2 className="w-4 h-4 text-[#1A4D3B]" />
                      <span>Attendance verified &amp; recorded in PostgreSQL.</span>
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
                        placeholder="Token (e.g., CMP-1A2B3C4D)"
                        className="flex-1 rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-[#1A4D3B]"
                      />
                      <button
                        type="button"
                        disabled={submittingId === session.sessionId}
                        onClick={() => handleCheckIn(session)}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        {submittingId === session.sessionId ? (
                          <Spinner size="sm" />
                        ) : (
                          <ShieldCheck className="w-4 h-4" />
                        )}
                        <span>Check In</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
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
                      <span className={`text-xs font-bold font-mono ${active ? 'text-[#DCBC6D]' : 'text-[#1A4D3B]'}`}>
                        {c.courseCode}
                      </span>
                      <span className={`text-[10.5px] ${active ? 'text-[#A2B9AF]' : 'text-[#7D8781]'}`}>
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
