import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Users,
  CalendarCheck,
  FileText,
  Clock,
  ArrowRight,
  Radio,
  Copy,
  Check,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  userApi,
  attendanceApi,
  summarizerApi,
  parseApiError,
} from '../../services/api';
import { getDisplayFirstName, getTimeGreeting, formatCountdown } from '../../utils/format';
import { WeeklyBarChart } from '../../components/ui/Visualizations';
import { CardSkeleton, Spinner } from '../../components/ui/LoadingState';

export default function InstructorOverviewPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [activeSessions, setActiveSessions] = useState([]);
  const [materialsCount, setMaterialsCount] = useState(0);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [pulseData, setPulseData] = useState(null);
  const [starting, setStarting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tick, setTick] = useState(0);

  const loadData = useCallback(async () => {
    try {
      const [profileRes, activeRes, sumRes] = await Promise.all([
        userApi.getProfile(),
        attendanceApi.getActiveSessions(),
        summarizerApi.getHistory().catch(() => ({ count: 0 })),
      ]);
      const taught = profileRes.courses || [];
      setCourses(taught);
      setActiveSessions(activeRes.sessions || []);
      setMaterialsCount(sumRes.count || 0);
      if (taught.length > 0 && !selectedCourseId) {
        const preferred = taught.find((c) => c.courseCode === 'CSE 4104') || taught[0];
        setSelectedCourseId(preferred.id);
      }
    } catch (err) {
      toast.error(parseApiError(err).message, 'Instructor Dashboard Error');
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
    if (!selectedCourseId) return;
    let active = true;
    attendanceApi
      .getHeatmap(selectedCourseId)
      .then((res) => {
        if (active) setPulseData(res);
      })
      .catch(() => {
        if (active) setPulseData(null);
      });
    return () => {
      active = false;
    };
  }, [selectedCourseId]);

  const totalStudents = courses.reduce((sum, c) => sum + Number(c.enrolledCount || 0), 0);
  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || courses[0] || null;
  const activeSession = activeSessions[0] || null;
  void tick;

  const handleQuickStart = async () => {
    if (!selectedCourse) {
      navigate('/instructor/courses');
      return;
    }
    setStarting(true);
    try {
      const res = await attendanceApi.startSession({
        courseId: selectedCourse.id,
        durationMinutes: 15,
      });
      toast.success(
        `Live session started for ${selectedCourse.courseCode}! Token: ${res.sessionToken}`,
        'Session Open'
      );
      navigate('/instructor/live-sessions');
    } catch (err) {
      toast.error(parseApiError(err, 'Could not start session').message, 'Session Error');
    } finally {
      setStarting(false);
    }
  };

  const copyToken = (token) => {
    navigator.clipboard?.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton lines={2} />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <CardSkeleton lines={2} />
          <CardSkeleton lines={2} />
          <CardSkeleton lines={2} />
          <CardSkeleton lines={2} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Header matching Week 05 Instructor Overview */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
            Faculty Portal · {user?.department || 'Computer Science'}
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
            {getTimeGreeting()},{' '}
            <span className="italic text-[#1A4D3B]">
              {getDisplayFirstName(user?.fullName, 'instructor')}.
            </span>
          </h1>
          <p className="text-sm text-[#5A655F] mt-1">
            Your classes, students, and teaching insights are ready.
          </p>
        </div>

        <Link
          to="/instructor/live-sessions"
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white text-xs font-semibold shadow-xs transition self-start sm:self-auto"
        >
          <CalendarCheck className="w-4 h-4 text-[#DCBC6D]" />
          <span>Start attendance</span>
        </Link>
      </div>

      {/* 4 KPI Cards (exact match to Week 05 Instructor Overview) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Active Courses',
            value: courses.length,
            sub: 'this semester',
            icon: BookOpen,
          },
          {
            label: 'Total Students',
            value: totalStudents,
            sub: 'across all courses',
            icon: Users,
          },
          {
            label: 'Avg. Attendance',
            value: `${pulseData?.attendanceRate ?? 0}%`,
            sub: selectedCourse ? selectedCourse.courseCode : 'cohort rate',
            icon: CalendarCheck,
          },
          {
            label: 'Materials Shared',
            value: materialsCount,
            sub: 'lecture summaries',
            icon: FileText,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="campulse-card p-5">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#7D8781]">
                  {kpi.label}
                </p>
                <div className="w-8 h-8 rounded-xl bg-[#F2F8F5] text-[#1A4D3B] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="font-serif text-4xl text-[#112A21] mt-3">{kpi.value}</p>
              <p className="text-xs text-[#6E7872] mt-1">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Middle Row: Next Class / Live Session Card (7 cols) + Course Pulse Bar Chart (5 cols) */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 campulse-card p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
                {activeSession ? 'Live Window Open' : 'Next Class Session'}
              </p>
              <h2 className="font-serif text-3xl text-[#112A21] mt-0.5">
                {activeSession
                  ? activeSession.courseTitle
                  : selectedCourse?.courseTitle || 'Create your first course'}
              </h2>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                activeSession
                  ? 'bg-[#E6F2EC] text-[#1A4D3B]'
                  : 'bg-[#F4F2EC] text-[#5A655F]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  activeSession ? 'bg-emerald-600 animate-live-dot' : 'bg-[#8A938E]'
                }`}
              />
              {activeSession ? 'Active' : 'Scheduled'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-3 py-4 border-y border-[#EFECE5] text-xs">
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#7D8781]">Course</p>
              <p className="font-semibold text-[#16261F] mt-0.5 font-mono">
                {activeSession?.courseCode || selectedCourse?.courseCode || '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#7D8781]">Section</p>
              <p className="font-semibold text-[#16261F] mt-0.5">
                {selectedCourse ? `Sec ${selectedCourse.section} · ${selectedCourse.department}` : '—'}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider text-[#7D8781]">
                {activeSession ? 'Remaining' : 'Duration'}
              </p>
              <p className="font-semibold text-[#16261F] mt-0.5 font-mono">
                {activeSession ? formatCountdown(activeSession.expiresAt) : '15 minutes'}
              </p>
            </div>
          </div>

          {activeSession ? (
            <div className="rounded-2xl bg-[#112A21] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#9EB6AC]">
                  Verification Token · {activeSession.checkedInCount} checked in
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <code className="font-mono text-2xl font-bold text-[#DCBC6D] tracking-wider">
                    {activeSession.sessionToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyToken(activeSession.sessionToken)}
                    className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                    aria-label="Copy session token"
                  >
                    {copied ? <Check className="w-4 h-4 text-[#7CE3B0]" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <Link
                to="/instructor/live-sessions"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#22634C] text-white text-xs font-semibold transition"
              >
                <Radio className="w-4 h-4 text-[#DCBC6D]" />
                <span>Open Live Roster</span>
              </Link>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#F8F6F1] border border-[#EAE6DC] p-6 text-center space-y-3">
              <div className="w-10 h-10 mx-auto rounded-full bg-white border border-[#E2DDD1] text-[#1A4D3B] flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
              <p className="text-xs text-[#5A655F] max-w-md mx-auto leading-relaxed">
                Open a secure, time-bound WebSocket session when class begins. Enrolled students can check in from their portal instantaneously.
              </p>
              <button
                type="button"
                disabled={starting}
                onClick={handleQuickStart}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
              >
                {starting ? <Spinner size="sm" /> : null}
                <span>Start live session</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Course Pulse Chart Card */}
        <div className="lg:col-span-5 campulse-card p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
                Course Pulse
              </p>
              <h2 className="font-serif text-2xl text-[#112A21]">Attendance performance</h2>
            </div>

            {courses.length > 0 && (
              <select
                value={selectedCourseId}
                onChange={(e) => setSelectedCourseId(e.target.value)}
                aria-label="Select course for pulse analytics"
                className="rounded-xl border border-[#DDD7C9] bg-white px-3 py-1.5 text-xs font-semibold text-[#16261F]"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.courseCode}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-baseline gap-2">
            <span className="font-serif text-4xl text-[#112A21]">
              {pulseData?.attendanceRate ?? 0}%
            </span>
            <span className="text-xs text-[#6E7872]">class average</span>
          </div>

          <WeeklyBarChart
            data={pulseData?.heatmapData || []}
            maxStudents={pulseData?.totalStudents || 1}
          />

          <div className="pt-3 border-t border-[#EFECE5] flex items-center justify-between text-xs text-[#5A655F]">
            <span className="inline-flex items-center gap-1.5 text-[#1A4D3B] font-medium">
              <span className="w-2 h-2 rounded-full bg-[#1A4D3B]" />
              {pulseData?.totalSessions ?? 0} session(s) logged
            </span>
            <Link to="/instructor/analytics" className="font-semibold text-[#1A4D3B] hover:underline">
              Full analytics →
            </Link>
          </div>
        </div>
      </div>

      {/* Teaching Schedule / Courses Table */}
      <div className="campulse-card p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
              {user?.semester || 'FALL 2026'}
            </p>
            <h2 className="font-serif text-2xl text-[#112A21]">Teaching schedule &amp; courses</h2>
          </div>
          <Link to="/instructor/courses" className="text-xs font-semibold text-[#1A4D3B] hover:underline">
            Manage courses →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EAE6DC] text-[10.5px] uppercase tracking-[0.14em] text-[#7D8781]">
                <th className="py-3 pr-4 font-semibold">Code</th>
                <th className="py-3 pr-4 font-semibold">Course</th>
                <th className="py-3 pr-4 font-semibold">Section</th>
                <th className="py-3 pr-4 font-semibold">Enrolled</th>
                <th className="py-3 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] text-sm">
              {courses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-[#6E7872]">
                    No courses assigned yet. Create one in My Courses.
                  </td>
                </tr>
              ) : (
                courses.map((c) => {
                  const isLive = activeSessions.some((s) => s.courseId === c.id);
                  return (
                    <tr key={c.id} className="hover:bg-[#FAF9F5]">
                      <td className="py-3.5 pr-4 font-mono text-xs font-bold text-[#1A4D3B]">
                        {c.courseCode}
                      </td>
                      <td className="py-3.5 pr-4 font-medium text-[#16261F]">{c.courseTitle}</td>
                      <td className="py-3.5 pr-4 text-xs text-[#5A655F]">
                        {c.department} · Sec {c.section}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-[#5A655F]">
                        {c.enrolledCount} student{c.enrolledCount === 1 ? '' : 's'}
                      </td>
                      <td className="py-3.5 text-right">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isLive
                              ? 'bg-[#E6F2EC] text-[#1A4D3B]'
                              : 'bg-[#F4F2EC] text-[#5A655F]'
                          }`}
                        >
                          {isLive ? 'Live Now' : c.semester}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
