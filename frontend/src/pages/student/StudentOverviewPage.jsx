import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  CheckCircle2,
  BookOpen,
  FileText,
  Upload,
  Award,
  Radio,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { userApi, attendanceApi, parseApiError } from '../../services/api';
import { getSocket } from '../../services/socket';
import {
  formatLongDate,
  getDisplayFirstName,
  getTimeGreeting,
  getInitials,
  formatCountdown,
} from '../../utils/format';
import { AttendanceRing, ContributionHeatmap } from '../../components/ui/Visualizations';
import { CardSkeleton, Spinner } from '../../components/ui/LoadingState';

export default function StudentOverviewPage() {
  const { user, socketConnected } = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [activeSessions, setActiveSessions] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [heatmap, setHeatmap] = useState(null);
  const [loadingHeatmap, setLoadingHeatmap] = useState(false);

  // Quick inline check-in state
  const [showCheckInInput, setShowCheckInInput] = useState(false);
  const [sessionToken, setSessionToken] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);
  const [tick, setTick] = useState(0);

  const loadOverview = useCallback(async () => {
    try {
      const [profileRes, sessionsRes] = await Promise.all([
        userApi.getProfile(),
        attendanceApi.getActiveSessions(),
      ]);
      const enrolled = profileRes.courses || [];
      setCourses(enrolled);
      setActiveSessions(sessionsRes.sessions || []);
      if (enrolled.length > 0 && !selectedCourseId) {
        const preferred = enrolled.find((c) => c.courseCode === 'CSE 4104') || enrolled[0];
        setSelectedCourseId(preferred.id);
      }
    } catch (err) {
      toast.error(parseApiError(err).message, 'Dashboard Load Error');
    } finally {
      setLoading(false);
    }
  }, [selectedCourseId, toast]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Countdown tick every second when a live session exists
  useEffect(() => {
    if (activeSessions.length === 0) return undefined;
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, [activeSessions.length]);

  // Subscribe to real-time Socket.io session events
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const handleStarted = (payload) => {
      toast.info(
        `${payload.courseCode} live attendance window is now open!`,
        'Live Session Started'
      );
      loadOverview();
    };
    const handleClosed = () => {
      loadOverview();
    };

    socket.on('attendance:session_started', handleStarted);
    socket.on('attendance:session_closed', handleClosed);
    return () => {
      socket.off('attendance:session_started', handleStarted);
      socket.off('attendance:session_closed', handleClosed);
    };
  }, [loadOverview, toast]);

  // Load heatmap whenever selectedCourseId changes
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

  const liveSession = activeSessions[0] || null;
  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || courses[0] || null;
  const cgpa = user?.profileMetadata?.cgpa;

  const handleQuickCheckIn = async (e) => {
    e.preventDefault();
    if (!liveSession) return;
    const trimmed = sessionToken.trim();
    if (trimmed.length < 4) {
      toast.warning('Please enter the verification token shared by your instructor.', 'Token Required');
      return;
    }

    setCheckingIn(true);
    try {
      const res = await attendanceApi.checkIn({
        sessionId: liveSession.sessionId,
        sessionToken: trimmed,
      });
      toast.success(
        `Checked in as ${res.status.toUpperCase()} for ${liveSession.courseCode}!`,
        'Attendance Recorded'
      );
      setSessionToken('');
      setShowCheckInInput(false);
      loadOverview();
      if (selectedCourseId) {
        attendanceApi.getHeatmap(selectedCourseId).then(setHeatmap).catch(() => {});
      }
    } catch (err) {
      toast.error(parseApiError(err, 'Check-in failed').message, 'Check-In Error');
    } finally {
      setCheckingIn(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton lines={2} />
        <div className="grid lg:grid-cols-12 gap-6">
          <CardSkeleton lines={5} className="lg:col-span-7" />
          <CardSkeleton lines={5} className="lg:col-span-5" />
        </div>
      </div>
    );
  }

  // Silence unused tick warning by referencing it for countdown recalculation
  const remainingDisplay = liveSession ? formatCountdown(liveSession.expiresAt) : null;
  void tick;

  return (
    <div className="space-y-7">
      {/* Greeting Row (exact match to Week 05 Student Overview) */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
            {formatLongDate()}
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1 leading-tight">
            {getTimeGreeting()},{' '}
            <span className="italic text-[#1A4D3B]">
              {getDisplayFirstName(user?.fullName, 'student')}.
            </span>
          </h1>
          <p className="text-sm text-[#5A655F] mt-1">
            Here&apos;s what&apos;s happening across your academic day.
          </p>
        </div>

        <div className="inline-flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[#FDFCFA] border border-[#E6E2D8] self-start sm:self-auto">
          <div className="w-8 h-8 rounded-full bg-[#E6F2EC] text-[#1A4D3B] flex items-center justify-center">
            <Award className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[9.5px] uppercase tracking-[0.16em] text-[#7D8781] font-semibold">
              Academic Standing
            </p>
            <p className="text-xs font-semibold text-[#16261F]">
              {cgpa
                ? `Excellent · ${cgpa} CGPA`
                : `${user?.department || 'CSE'} · Sec ${user?.section || '7E'}`}
            </p>
          </div>
        </div>
      </div>

      {/* Top Grid: Live Session Hero (7 cols) + Attendance Overview Ring & Heatmap (5 cols) */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6 min-w-0">
          {/* Live Session Card */}
          <div className="campulse-card overflow-hidden">
            <div className="px-5 py-3 bg-[#153B2D] text-white flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-2 font-semibold uppercase tracking-[0.14em] text-[11px]">
                <span
                  className={`w-2 h-2 rounded-full ${
                    liveSession ? 'bg-[#7CE3B0] animate-live-dot' : 'bg-[#DCBC6D]'
                  }`}
                />
                {liveSession ? 'Live Session' : 'Classroom Attendance Channel'}
              </span>
              {liveSession ? (
                <span className="inline-flex items-center gap-1.5 font-mono text-[#DCBC6D]">
                  <Clock className="w-3.5 h-3.5" />
                  {remainingDisplay} remaining
                </span>
              ) : (
                <span className="text-[11px] text-[#9EB6AC]">
                  {socketConnected ? 'Socket Connected' : 'Standby'}
                </span>
              )}
            </div>

            <div className="p-6">
              {liveSession ? (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7D8781]">
                        {liveSession.courseCode} · Active Attendance Window
                      </p>
                      <h2 className="font-serif text-3xl text-[#112A21] mt-1">
                        {liveSession.courseTitle}
                      </h2>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="w-9 h-9 rounded-full bg-[#1A4D3B] text-white text-xs font-semibold flex items-center justify-center">
                        {getInitials(liveSession.instructorName)}
                      </div>
                      <div className="text-left">
                        <p className="text-[10px] uppercase tracking-wider text-[#7D8781]">
                          Instructor
                        </p>
                        <p className="text-xs font-semibold text-[#16261F]">
                          {liveSession.instructorName}
                        </p>
                      </div>
                    </div>
                  </div>

                  {liveSession.alreadyCheckedIn ? (
                    <div className="mt-5 p-4 rounded-xl bg-[#E6F2EC] border border-[#BFE0CE] flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-sm font-semibold text-[#112A21]">
                        <CheckCircle2 className="w-5 h-5 text-[#1A4D3B]" />
                        <span>You have already checked in to this live session.</span>
                      </div>
                      <Link
                        to="/student/attendance"
                        className="text-xs font-semibold text-[#1A4D3B] hover:underline shrink-0"
                      >
                        View details →
                      </Link>
                    </div>
                  ) : showCheckInInput ? (
                    <form onSubmit={handleQuickCheckIn} className="mt-5 flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={sessionToken}
                        onChange={(e) => setSessionToken(e.target.value.toUpperCase())}
                        placeholder="Enter instructor token (e.g., CMP-4F8A9B2C)"
                        className="flex-1 rounded-xl border border-[#1A4D3B] bg-white px-4 py-3 text-sm font-mono text-[#16261F] focus:outline-none focus:ring-2 focus:ring-[#1A4D3B]/20"
                        autoFocus
                      />
                      <button
                        type="submit"
                        disabled={checkingIn}
                        className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white text-sm font-semibold transition cursor-pointer"
                      >
                        {checkingIn ? <Spinner size="sm" /> : <CheckCircle2 className="w-4 h-4" />}
                        <span>Verify Check-In</span>
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowCheckInInput(true)}
                      className="mt-5 w-full flex items-center justify-between px-5 py-3.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 text-left">
                        <ArrowRight className="w-4 h-4 text-[#DCBC6D]" />
                        <div>
                          <span className="block text-[10px] uppercase tracking-[0.15em] text-[#B5D6C7]">
                            Session Is Open
                          </span>
                          <span className="block text-sm font-semibold">
                            Check in to this class
                          </span>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7D8781]">
                      {selectedCourse ? `${selectedCourse.courseCode} · ${selectedCourse.semester}` : 'Real-Time Attendance'}
                    </p>
                    <h2 className="font-serif text-3xl text-[#112A21] mt-1">
                      {selectedCourse ? selectedCourse.courseTitle : 'No active session right now'}
                    </h2>
                    <p className="text-xs text-[#5A655F] mt-1.5">
                      When your instructor opens a live attendance window, your check-in prompt will appear here automatically over Socket.io.
                    </p>
                  </div>
                  <Link
                    to="/student/attendance"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white text-xs font-semibold shrink-0 transition"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>Open Attendance</span>
                  </Link>
                </div>
              )}

              <div className="mt-5 pt-3.5 border-t border-[#EFECE5] flex items-center justify-between text-[11px] text-[#6E7872]">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      socketConnected ? 'bg-emerald-600' : 'bg-amber-500'
                    }`}
                  />
                  {socketConnected ? 'Connected in real time' : 'Reconnecting WebSocket...'}
                </span>
                <span>{courses.length} enrolled course(s)</span>
              </div>
            </div>
          </div>

          {/* Enrolled Courses / Schedule Card (matches "Today's schedule" card) */}
          <div className="campulse-card p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
                  {user?.semester || 'FALL 2026'}
                </p>
                <h2 className="font-serif text-2xl text-[#112A21]">Enrolled Courses</h2>
              </div>
              <Link
                to="/student/attendance"
                className="text-xs font-semibold text-[#1A4D3B] hover:underline"
              >
                Manage enrollment →
              </Link>
            </div>

            {courses.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#6E7872]">
                You are not enrolled in any courses yet. Visit Attendance to enroll in Fall 2026 courses.
              </div>
            ) : (
              <div className="divide-y divide-[#EFECE5]">
                {courses.map((course) => {
                  const isLive = activeSessions.some((s) => s.courseId === course.id);
                  return (
                    <div
                      key={course.id}
                      onClick={() => setSelectedCourseId(course.id)}
                      className={`py-3.5 flex items-center justify-between gap-4 cursor-pointer rounded-xl px-2 -mx-2 transition ${
                        selectedCourseId === course.id ? 'bg-[#F8F6F1]' : 'hover:bg-[#FAF9F5]'
                      }`}
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="w-16 shrink-0 pt-0.5">
                          <span className="text-xs font-bold text-[#1A4D3B] font-mono">
                            {course.courseCode}
                          </span>
                          <span className="block text-[10px] text-[#7D8781]">
                            Sec {course.section}
                          </span>
                        </div>
                        <div className="min-w-0">
                          {isLive && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 mb-0.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-live-dot" />
                              Happening Now
                            </span>
                          )}
                          <p className="text-sm font-semibold text-[#16261F] truncate">
                            {course.courseTitle}
                          </p>
                          <p className="text-xs text-[#6E7872] mt-0.5">
                            {course.department} · {course.instructorName || 'Faculty Assigned'}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-[#7D8781] shrink-0">
                        {course.semester}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Attendance Overview Ring + 12-week Heatmap */}
        <div className="lg:col-span-5 campulse-card p-6 space-y-5 min-w-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
                This Semester
              </p>
              <h2 className="font-serif text-2xl text-[#112A21]">Attendance overview</h2>
            </div>

            {courses.length > 0 && (
              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                aria-label="Select course for attendance overview"
                className="rounded-xl border border-[#DDD7C9] bg-white px-3 py-1.5 text-xs font-semibold text-[#16261F] focus:outline-none focus:border-[#1A4D3B]"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.courseCode}
                  </option>
                ))}
              </select>
            )}
          </div>

          {loadingHeatmap ? (
            <div className="py-12 flex justify-center">
              <Spinner size="md" className="text-[#1A4D3B]" />
            </div>
          ) : (
            <>
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#F8F6F1] border border-[#EAE6DC]">
                <AttendanceRing percentage={heatmap?.attendanceRate ?? 0} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#16261F] truncate">
                    {selectedCourse?.courseTitle || 'Select a course'}
                  </p>
                  <p className="text-xs text-[#5A655F] mt-0.5">
                    {heatmap?.attendedSessions ?? 0} of {heatmap?.totalSessions ?? 0} sessions attended
                  </p>
                  <p
                    className={`text-xs font-medium mt-1.5 ${
                      (heatmap?.attendanceRate ?? 0) >= 75
                        ? 'text-[#1A4D3B]'
                        : 'text-amber-700'
                    }`}
                  >
                    {(heatmap?.totalSessions ?? 0) === 0
                      ? 'No sessions recorded yet.'
                      : (heatmap?.attendanceRate ?? 0) >= 75
                      ? 'Excellent standing · Exam eligible (≥75%).'
                      : 'Below 75% threshold · Attend upcoming classes.'}
                  </p>
                </div>
              </div>

              <ContributionHeatmap data={heatmap?.heatmapData || []} weeks={12} mode="student" />
            </>
          )}

          <div className="pt-2 border-t border-[#EFECE5] flex justify-end">
            <Link
              to="/student/attendance"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A4D3B] hover:text-[#112A21]"
            >
              <span>View detailed analytics</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* Productivity Suite Section (exact match to Week 05 Desktop & Mobile) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
              Your Productivity Suite
            </p>
            <h2 className="font-serif text-3xl text-[#112A21]">Continue your work</h2>
          </div>
          <p className="text-xs text-[#6E7872]">
            AI-supported tools designed for your academic workflow.
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* AI Study Assistant Dark Forest-Green Card */}
          <div className="rounded-2xl bg-gradient-to-br from-[#13382A] via-[#174232] to-[#112C22] text-white p-7 relative overflow-hidden border border-[#21513F] flex flex-col justify-between min-h-[235px]">
            <div className="absolute -bottom-14 -right-14 w-48 h-48 rounded-full border border-white/10 pointer-events-none" />
            <div className="absolute -bottom-24 -right-24 w-72 h-72 rounded-full border border-white/5 pointer-events-none" />

            <div>
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/10 flex items-center justify-center text-[#DCBC6D] mb-4">
                <BookOpen className="w-5 h-5" />
              </div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#DCBC6D]">
                AI Study Assistant
              </p>
              <h3 className="font-serif text-3xl text-white mt-1">
                Turn lectures into clarity.
              </h3>
              <p className="text-xs text-[#BDD1C8] mt-2 max-w-md leading-relaxed">
                Upload your slides or PDFs and receive concise notes, key definitions, and formulas in seconds.
              </p>
            </div>

            <div className="mt-6">
              <Link
                to="/student/study-hub"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold transition"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload lecture material</span>
              </Link>
            </div>
          </div>

          {/* Resume Studio Warm Parchment Split Card */}
          <div className="campulse-card overflow-hidden grid sm:grid-cols-12 min-h-[235px]">
            <div className="sm:col-span-5 bg-[#EFECE5] p-6 flex items-center justify-center">
              <div className="w-32 bg-white rounded-lg shadow-md border border-[#E2DDD1] p-3.5 space-y-2">
                <div className="h-2 w-14 bg-[#1A4D3B] rounded-full" />
                <div className="h-1.5 w-20 bg-[#D8D3C7] rounded-full" />
                <div className="pt-2 space-y-1.5">
                  <div className="h-1.5 w-full bg-[#E8E4DA] rounded-full" />
                  <div className="h-1.5 w-5/6 bg-[#E8E4DA] rounded-full" />
                  <div className="h-1.5 w-3/4 bg-[#E8E4DA] rounded-full" />
                </div>
                <div className="pt-1.5 space-y-1.5">
                  <div className="h-1.5 w-12 bg-[#C8A24A]/70 rounded-full" />
                  <div className="h-1.5 w-full bg-[#E8E4DA] rounded-full" />
                  <div className="h-1.5 w-2/3 bg-[#E8E4DA] rounded-full" />
                </div>
              </div>
            </div>

            <div className="sm:col-span-7 p-6 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#F2F8F5] border border-[#DCEBE3] text-[#1A4D3B] flex items-center justify-center mb-4">
                  <FileText className="w-5 h-5" />
                </div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#B8933E]">
                  Resume Studio
                </p>
                <h3 className="font-serif text-3xl text-[#112A21] mt-1 leading-tight">
                  Your next opportunity starts here.
                </h3>
                <p className="text-xs text-[#5A655F] mt-2 leading-relaxed">
                  Build a polished, LaTeX-powered résumé with AI guidance, live preview, and instant PDF compilation.
                </p>
              </div>

              <div className="mt-5">
                <Link
                  to="/student/resume-studio"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F4F2EC] border border-[#DDD7C9] text-[#16261F] text-xs font-semibold transition"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#1A4D3B]" />
                  <span>Continue editing</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
