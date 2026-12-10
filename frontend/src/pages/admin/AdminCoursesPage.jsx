import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Plus, X, CheckCircle2, UserPlus, Search } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { adminApi, courseApi, parseApiError } from '../../services/api';
import { validateRequired } from '../../utils/validation';
import { getInitials } from '../../utils/format';
import FormField, { inputBaseClass } from '../../components/ui/FormField';
import { CardSkeleton, Spinner } from '../../components/ui/LoadingState';

export default function AdminCoursesPage() {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [students, setStudents] = useState([]);
  const [deptFilter, setDeptFilter] = useState('');

  // Create Course Form
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [errors, setErrors] = useState({});
  const [form, setForm] = useState({
    courseCode: '',
    courseTitle: '',
    semester: 'Fall 2026',
    section: '7E',
    department: 'CSE',
    instructorId: '',
  });

  // Quick Enroll (Search by Student ID / Name / Email)
  const [enrollTargetCourse, setEnrollTargetCourse] = useState(null);
  const [enrolledIdsForCourse, setEnrolledIdsForCourse] = useState(new Set());
  const [studentQuery, setStudentQuery] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [enrolling, setEnrolling] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [coursesRes, instRes, studRes] = await Promise.all([
        courseApi.list(),
        adminApi.listUsers({ role: 'instructor' }),
        adminApi.listUsers({ role: 'student' }),
      ]);
      setCourses(coursesRes.courses || []);
      const instList = instRes.users || [];
      setInstructors(instList);
      setStudents(studRes.users || []);
      if (instList.length > 0 && !form.instructorId) {
        setForm((p) => ({ ...p, instructorId: instList[0].id }));
      }
    } catch (err) {
      toast.error(parseApiError(err).message, 'Course Registry Error');
    } finally {
      setLoading(false);
    }
  }, [form.instructorId, toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    const next = {
      courseCode: validateRequired(form.courseCode, 'Course code', 3),
      courseTitle: validateRequired(form.courseTitle, 'Course title', 3),
      semester: validateRequired(form.semester, 'Semester', 3),
      section: validateRequired(form.section, 'Section', 1),
    };
    if (Object.values(next).some(Boolean)) {
      setErrors(next);
      return;
    }

    setErrors({});
    setCreating(true);
    try {
      await courseApi.create({
        courseCode: form.courseCode.trim().toUpperCase(),
        courseTitle: form.courseTitle.trim(),
        semester: form.semester.trim(),
        section: form.section.trim().toUpperCase(),
        department: form.department.trim() || 'CSE',
        ...(form.instructorId ? { instructorId: form.instructorId } : {}),
      });
      toast.success('Course added to university registry.', 'Course Created');
      setShowCreate(false);
      setForm((p) => ({ ...p, courseCode: '', courseTitle: '' }));
      loadAll();
    } catch (err) {
      const parsed = parseApiError(err, 'Could not create course');
      if (Object.keys(parsed.fieldErrors).length > 0) setErrors(parsed.fieldErrors);
      toast.error(parsed.message, 'Create Failed');
    } finally {
      setCreating(false);
    }
  };

  const openEnrollPanel = async (course) => {
    setEnrollTargetCourse(course);
    setStudentQuery('');
    setSelectedStudent(null);
    setEnrolledIdsForCourse(new Set());
    try {
      const res = await courseApi.getStudents(course.id);
      setEnrolledIdsForCourse(new Set((res.students || []).map((s) => s.id)));
    } catch {
      // Non-blocking: backend still enforces duplicate enrollment guard
    }
  };

  const closeEnrollPanel = () => {
    setEnrollTargetCourse(null);
    setStudentQuery('');
    setSelectedStudent(null);
    setEnrolledIdsForCourse(new Set());
  };

  const matchingStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return [];

    return students
      .filter((st) => {
        const uid = (st.universityId || '').toLowerCase();
        const name = (st.fullName || '').toLowerCase();
        const email = (st.email || '').toLowerCase();
        return uid.includes(q) || name.includes(q) || email.includes(q);
      })
      .sort((a, b) => {
        const aId = (a.universityId || '').toLowerCase();
        const bId = (b.universityId || '').toLowerCase();
        // Prioritize exact and prefix University ID matches first
        if (aId === q && bId !== q) return -1;
        if (bId === q && aId !== q) return 1;
        if (aId.startsWith(q) && !bId.startsWith(q)) return -1;
        if (bId.startsWith(q) && !aId.startsWith(q)) return 1;
        return a.fullName.localeCompare(b.fullName);
      })
      .slice(0, 8);
  }, [students, studentQuery]);

  const handleEnrollStudent = async (e) => {
    e.preventDefault();
    if (!enrollTargetCourse) return;

    // Allow direct Enter submit if an exact University ID match exists
    const q = studentQuery.trim().toLowerCase();
    const target =
      selectedStudent ||
      (q
        ? students.find((st) => (st.universityId || '').toLowerCase() === q) ||
          (matchingStudents.length === 1 ? matchingStudents[0] : null)
        : null);

    if (!target) {
      toast.warning(
        'Search by Student ID (or name/email) and select a student to enroll.',
        'Student Required'
      );
      return;
    }

    if (enrolledIdsForCourse.has(target.id)) {
      toast.info(
        `${target.fullName} (${target.universityId || target.email}) is already enrolled in ${enrollTargetCourse.courseCode}.`,
        'Already Enrolled'
      );
      return;
    }

    setEnrolling(true);
    try {
      await courseApi.enroll(enrollTargetCourse.id, { studentId: target.id });
      toast.success(
        `${target.fullName} (${target.universityId || target.email}) enrolled in ${enrollTargetCourse.courseCode}.`,
        'Enrolled'
      );
      setEnrolledIdsForCourse((prev) => new Set([...prev, target.id]));
      setSelectedStudent(null);
      setStudentQuery('');
      loadAll();
    } catch (err) {
      toast.error(parseApiError(err, 'Enrollment failed').message, 'Enrollment Error');
    } finally {
      setEnrolling(false);
    }
  };

  const visibleCourses = courses.filter((c) =>
    deptFilter.trim()
      ? c.department.toLowerCase().includes(deptFilter.toLowerCase()) ||
        c.courseCode.toLowerCase().includes(deptFilter.toLowerCase()) ||
        c.courseTitle.toLowerCase().includes(deptFilter.toLowerCase())
      : true
  );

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
            <BookOpen className="w-5 h-5" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
            Campulse · Course Registry
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
            Academic structure, <span className="italic text-[#1A4D3B]">simplified.</span>
          </h1>
          <p className="text-sm text-[#5A655F] mt-1.5 max-w-2xl">
            Coordinate university courses, departments, sections, instructor assignments, and student enrollments.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white text-xs font-semibold self-start sm:self-auto cursor-pointer"
        >
          {showCreate ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4 text-[#DCBC6D]" />}
          <span>{showCreate ? 'Close Form' : 'Register New Course'}</span>
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreateCourse} noValidate className="campulse-card p-6 space-y-4">
          <h2 className="font-serif text-2xl text-[#112A21]">Register New Course</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <FormField label="Course Code" htmlFor="ac-code" error={errors.courseCode} required>
              <input
                id="ac-code"
                type="text"
                value={form.courseCode}
                onChange={(e) => setForm((p) => ({ ...p, courseCode: e.target.value }))}
                placeholder="CSE 4110"
                className={inputBaseClass(Boolean(errors.courseCode))}
              />
            </FormField>

            <FormField label="Course Title" htmlFor="ac-title" error={errors.courseTitle} required>
              <input
                id="ac-title"
                type="text"
                value={form.courseTitle}
                onChange={(e) => setForm((p) => ({ ...p, courseTitle: e.target.value }))}
                placeholder="Cloud & Distributed Systems"
                className={inputBaseClass(Boolean(errors.courseTitle))}
              />
            </FormField>

            <FormField label="Assigned Instructor" htmlFor="ac-inst">
              <select
                id="ac-inst"
                value={form.instructorId}
                onChange={(e) => setForm((p) => ({ ...p, instructorId: e.target.value }))}
                className={inputBaseClass(false)}
              >
                {instructors.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.fullName} ({inst.department || 'Faculty'})
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Department" htmlFor="ac-dept">
              <input
                id="ac-dept"
                type="text"
                value={form.department}
                onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
                className={inputBaseClass(false)}
              />
            </FormField>

            <FormField label="Semester" htmlFor="ac-sem" error={errors.semester} required>
              <input
                id="ac-sem"
                type="text"
                value={form.semester}
                onChange={(e) => setForm((p) => ({ ...p, semester: e.target.value }))}
                className={inputBaseClass(Boolean(errors.semester))}
              />
            </FormField>

            <FormField label="Section" htmlFor="ac-sec" error={errors.section} required>
              <input
                id="ac-sec"
                type="text"
                value={form.section}
                onChange={(e) => setForm((p) => ({ ...p, section: e.target.value }))}
                className={inputBaseClass(Boolean(errors.section))}
              />
            </FormField>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white text-xs font-semibold cursor-pointer"
            >
              {creating ? <Spinner size="sm" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>Save to Registry</span>
            </button>
          </div>
        </form>
      )}

      {/* Quick Enroll Search-by-ID Panel */}
      {enrollTargetCourse && (
        <form
          onSubmit={handleEnrollStudent}
          className="p-5 sm:p-6 rounded-2xl bg-[#112A21] text-white space-y-4 shadow-lg border border-[#224A3B]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#DCBC6D] font-semibold">
                Admin Enrollment · Search by Student ID
              </p>
              <p className="font-serif text-2xl mt-0.5">
                Enroll student in {enrollTargetCourse.courseCode} — {enrollTargetCourse.courseTitle}
              </p>
            </div>
            <button
              type="button"
              onClick={closeEnrollPanel}
              aria-label="Close enrollment panel"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#8FA99E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => {
                  setStudentQuery(e.target.value);
                  setSelectedStudent(null);
                }}
                placeholder="Type Student ID (e.g., 11230321374), name, or email..."
                autoFocus
                className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-white text-[#16261F] placeholder:text-[#8A938E] text-sm focus:outline-none focus:ring-2 focus:ring-[#C8A24A]"
              />
              {studentQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setStudentQuery('');
                    setSelectedStudent(null);
                  }}
                  aria-label="Clear student search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A938E] hover:text-[#16261F] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={enrolling || (!selectedStudent && !studentQuery.trim())}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8A24A] hover:bg-[#B8933E] disabled:opacity-50 text-[#112A21] text-xs font-bold transition cursor-pointer shrink-0"
            >
              {enrolling ? <Spinner size="sm" /> : <UserPlus className="w-4 h-4" />}
              <span>{enrolling ? 'Enrolling...' : 'Enroll Student'}</span>
            </button>
          </div>

          {/* Selected Student Confirmation Chip */}
          {selectedStudent && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#1A4D3B] border border-[#2F6E57]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[#DCBC6D] text-[#112A21] text-xs font-bold flex items-center justify-center shrink-0">
                  {getInitials(selectedStudent.fullName)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {selectedStudent.fullName}
                  </p>
                  <p className="text-xs text-[#B5D2C6] font-mono truncate">
                    ID: {selectedStudent.universityId || 'N/A'} · {selectedStudent.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStudent(null)}
                className="text-xs text-[#DCBC6D] hover:underline shrink-0 cursor-pointer"
              >
                Change
              </button>
            </div>
          )}

          {/* Live Filtered Student Matches */}
          {!selectedStudent && studentQuery.trim().length > 0 && (
            <div className="rounded-xl bg-[#FDFCFA] text-[#16261F] border border-[#DDD7C9] overflow-hidden max-h-60 overflow-y-auto divide-y divide-[#EFECE5]">
              {matchingStudents.length === 0 ? (
                <p className="px-4 py-4 text-xs text-[#6E7872] text-center">
                  No students found matching &ldquo;{studentQuery}&rdquo;. Try checking the University ID.
                </p>
              ) : (
                matchingStudents.map((st) => {
                  const alreadyIn = enrolledIdsForCourse.has(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      disabled={alreadyIn}
                      onClick={() => {
                        setSelectedStudent(st);
                        setStudentQuery(st.universityId || st.fullName);
                      }}
                      className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F2F8F5] disabled:opacity-55 disabled:hover:bg-transparent transition cursor-pointer disabled:cursor-not-allowed"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-[#112A21] text-[#DCBC6D] text-[11px] font-semibold flex items-center justify-center shrink-0">
                          {getInitials(st.fullName)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#16261F] truncate">
                            {st.fullName}
                          </p>
                          <p className="text-[11px] text-[#6E7872] truncate">{st.email}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="block font-mono text-xs font-bold text-[#1A4D3B]">
                          {st.universityId || 'No ID'}
                        </span>
                        <span className="block text-[10px] text-[#7D8781]">
                          {alreadyIn ? 'Already enrolled' : `${st.department || 'Student'} ${st.section || ''}`}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </form>
      )}

      {/* Registry Table */}
      <div className="campulse-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-serif text-2xl text-[#112A21]">
            Active Course Catalog ({visibleCourses.length})
          </h2>
          <input
            type="text"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            placeholder="Filter code, title, or department..."
            className="w-full sm:w-64 px-3.5 py-2 rounded-xl border border-[#DDD7C9] bg-[#F8F6F1] text-xs focus:outline-none focus:bg-white focus:border-[#1A4D3B]"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EAE6DC] text-[10.5px] uppercase tracking-[0.14em] text-[#7D8781]">
                <th className="py-3 pr-4">Code</th>
                <th className="py-3 pr-4">Title</th>
                <th className="py-3 pr-4">Instructor</th>
                <th className="py-3 pr-4">Term &amp; Sec</th>
                <th className="py-3 pr-4">Enrolled</th>
                <th className="py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] text-xs">
              {visibleCourses.map((c) => (
                <tr key={c.id} className="hover:bg-[#FAF9F5]">
                  <td className="py-3.5 pr-4 font-mono font-bold text-[#1A4D3B]">{c.courseCode}</td>
                  <td className="py-3.5 pr-4 font-semibold text-[#16261F]">{c.courseTitle}</td>
                  <td className="py-3.5 pr-4 text-[#5A655F]">{c.instructorName}</td>
                  <td className="py-3.5 pr-4 text-[#5A655F]">
                    {c.semester} · {c.department} {c.section}
                  </td>
                  <td className="py-3.5 pr-4 font-semibold text-[#16261F]">{c.enrolledCount}</td>
                  <td className="py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => openEnrollPanel(c)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F2F8F5] hover:bg-[#E6F2EC] text-[#1A4D3B] font-semibold transition cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Enroll Student</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
