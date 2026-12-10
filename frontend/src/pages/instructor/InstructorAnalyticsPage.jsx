import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Users, CalendarCheck } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { attendanceApi, courseApi, userApi, parseApiError } from '../../services/api';
import {
  AttendanceRing,
  ContributionHeatmap,
  WeeklyBarChart,
} from '../../components/ui/Visualizations';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton, Spinner } from '../../components/ui/LoadingState';

export default function InstructorAnalyticsPage() {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [cohortHeatmap, setCohortHeatmap] = useState(null);
  const [students, setStudents] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [studentHeatmap, setStudentHeatmap] = useState(null);
  const [loadingCourseData, setLoadingCourseData] = useState(false);

  const loadInitial = useCallback(async () => {
    try {
      const res = await userApi.getProfile();
      const list = res.courses || [];
      setCourses(list);
      if (list.length > 0) {
        setSelectedCourseId(list[0].id);
      }
    } catch (err) {
      toast.error(parseApiError(err).message, 'Analytics Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!selectedCourseId) return;
    let active = true;
    setLoadingCourseData(true);
    setSelectedStudentId('');
    setStudentHeatmap(null);

    Promise.all([
      attendanceApi.getHeatmap(selectedCourseId),
      courseApi.getStudents(selectedCourseId),
    ])
      .then(([hmRes, stRes]) => {
        if (!active) return;
        setCohortHeatmap(hmRes);
        setStudents(stRes.students || []);
      })
      .catch((err) => {
        if (active) toast.error(parseApiError(err).message, 'Course Analytics Error');
      })
      .finally(() => {
        if (active) setLoadingCourseData(false);
      });

    return () => {
      active = false;
    };
  }, [selectedCourseId, toast]);

  const inspectStudent = async (studentId) => {
    setSelectedStudentId(studentId);
    if (!studentId) {
      setStudentHeatmap(null);
      return;
    }
    try {
      const res = await attendanceApi.getHeatmap(selectedCourseId, { studentId });
      setStudentHeatmap(res);
    } catch (err) {
      toast.error(parseApiError(err).message, 'Student Heatmap Error');
    }
  };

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
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="w-11 h-11 rounded-2xl bg-[#E6F2EC] border border-[#CFE4D8] text-[#1A4D3B] flex items-center justify-center mb-3">
            <BarChart3 className="w-5 h-5" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
            Campulse · Analytics
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
            See where <span className="italic text-[#1A4D3B]">students thrive.</span>
          </h1>
          <p className="text-sm text-[#5A655F] mt-1.5 max-w-2xl">
            Explore cohort participation trends, session-by-session attendance bars, and individual student engagement heatmaps.
          </p>
        </div>

        {courses.length > 0 && (
          <select
            value={selectedCourseId}
            onChange={(e) => setSelectedCourseId(e.target.value)}
            aria-label="Choose course for analytics"
            className="rounded-xl border border-[#DDD7C9] bg-white px-4 py-2.5 text-sm font-semibold text-[#16261F] self-start sm:self-auto"
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.courseCode} — {c.courseTitle}
              </option>
            ))}
          </select>
        )}
      </div>

      {courses.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No course data available"
          description="Once you have courses and recorded attendance sessions, cohort metrics will render here."
        />
      ) : loadingCourseData ? (
        <div className="py-16 flex justify-center">
          <Spinner size="lg" className="text-[#1A4D3B]" />
        </div>
      ) : (
        <>
          {/* Cohort Summary Cards */}
          <div className="grid md:grid-cols-3 gap-5">
            <div className="campulse-card p-6 flex items-center gap-4">
              <AttendanceRing percentage={cohortHeatmap?.attendanceRate ?? 0} />
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#7D8781]">
                  Cohort Average
                </p>
                <p className="font-serif text-2xl text-[#112A21] mt-0.5">
                  {cohortHeatmap?.courseCode}
                </p>
                <p className="text-xs text-[#5A655F]">Overall attendance rate</p>
              </div>
            </div>

            <div className="campulse-card p-6 flex flex-col justify-center">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#7D8781]">
                <CalendarCheck className="w-4 h-4 text-[#1A4D3B]" />
                <span>Sessions Conducted</span>
              </div>
              <p className="font-serif text-4xl text-[#112A21] mt-2">
                {cohortHeatmap?.totalSessions ?? 0}
              </p>
              <p className="text-xs text-[#6E7872] mt-1">Recorded in PostgreSQL</p>
            </div>

            <div className="campulse-card p-6 flex flex-col justify-center">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#7D8781]">
                <Users className="w-4 h-4 text-[#1A4D3B]" />
                <span>Enrolled Cohort</span>
              </div>
              <p className="font-serif text-4xl text-[#112A21] mt-2">
                {cohortHeatmap?.totalStudents ?? students.length}
              </p>
              <p className="text-xs text-[#6E7872] mt-1">Active students tracked</p>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 campulse-card p-6 space-y-4">
              <h2 className="font-serif text-2xl text-[#112A21]">Session-by-Session Turnout</h2>
              <WeeklyBarChart
                data={cohortHeatmap?.heatmapData || []}
                maxStudents={cohortHeatmap?.totalStudents || 1}
              />
            </div>

            <div className="lg:col-span-6 campulse-card p-6 space-y-4">
              <h2 className="font-serif text-2xl text-[#112A21]">Cohort Activity Heatmap</h2>
              <ContributionHeatmap
                data={cohortHeatmap?.heatmapData || []}
                weeks={12}
                mode="cohort"
              />
            </div>
          </div>

          {/* Per-Student Drill-Down */}
          <div className="campulse-card p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl text-[#112A21]">Individual Student Inspection</h2>
                <p className="text-xs text-[#5A655F]">
                  Select a student to audit their personal attendance record for {cohortHeatmap?.courseCode}.
                </p>
              </div>
              <select
                value={selectedStudentId}
                onChange={(e) => inspectStudent(e.target.value)}
                className="rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-2 text-xs font-semibold text-[#16261F]"
              >
                <option value="">Choose a student...</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.universityId || s.email})
                  </option>
                ))}
              </select>
            </div>

            {studentHeatmap && (
              <div className="pt-4 border-t border-[#EFECE5] grid md:grid-cols-12 gap-6 items-center">
                <div className="md:col-span-4 flex items-center gap-4">
                  <AttendanceRing percentage={studentHeatmap.attendanceRate} />
                  <div>
                    <p className="text-sm font-semibold text-[#112A21]">
                      {students.find((s) => s.id === selectedStudentId)?.fullName}
                    </p>
                    <p className="text-xs text-[#5A655F]">
                      {studentHeatmap.attendedSessions} / {studentHeatmap.totalSessions} sessions attended
                    </p>
                  </div>
                </div>
                <div className="md:col-span-8">
                  <ContributionHeatmap
                    data={studentHeatmap.heatmapData || []}
                    weeks={12}
                    mode="student"
                  />
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
