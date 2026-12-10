import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Plus, Users, X, CheckCircle2, Award, Send } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { courseApi, userApi, parseApiError } from '../../services/api';
import { validateRequired } from '../../utils/validation';
import FormField, { inputBaseClass } from '../../components/ui/FormField';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton, Spinner } from '../../components/ui/LoadingState';

const GRADE_OPTIONS = [
  { letter: 'A+', gp: '4.00' },
  { letter: 'A', gp: '3.75' },
  { letter: 'A-', gp: '3.50' },
  { letter: 'B+', gp: '3.25' },
  { letter: 'B', gp: '3.00' },
  { letter: 'B-', gp: '2.75' },
  { letter: 'C+', gp: '2.50' },
  { letter: 'C', gp: '2.25' },
  { letter: 'D', gp: '2.00' },
  { letter: 'F', gp: '0.00' },
];

export default function InstructorCoursesPage() {
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [students, setStudents] = useState([]);
  const [resultsByStudent, setResultsByStudent] = useState({});
  const [draftGrades, setDraftGrades] = useState({});
  const [credits, setCredits] = useState('3.0');
  const [resultSemester, setResultSemester] = useState('Fall 2026');
  const [postingStudentId, setPostingStudentId] = useState(null);
  const [loadingStudents, setLoadingStudents] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [errors, setErrors] = useState({});
  const [form, setForm] = useState({
    courseCode: '',
    courseTitle: '',
    semester: 'Fall 2026',
    section: '7E',
    department: 'CSE',
  });

  const loadCourses = useCallback(async () => {
    try {
      const res = await userApi.getProfile();
      const list = res.courses || [];
      setCourses(list);
      if (list.length > 0 && !selectedCourse) {
        setSelectedCourse(list[0]);
      }
    } catch (err) {
      toast.error(parseApiError(err).message, 'Courses Load Error');
    } finally {
      setLoading(false);
    }
  }, [selectedCourse, toast]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const loadCourseRosterAndResults = useCallback(
    async (course) => {
      if (!course) return;
      setLoadingStudents(true);
      setResultSemester(course.semester || 'Fall 2026');
      try {
        const [stRes, resRes] = await Promise.all([
          courseApi.getStudents(course.id),
          courseApi.getResults(course.id).catch(() => ({ results: [] })),
        ]);
        const studentList = stRes.students || [];
        setStudents(studentList);

        const byStudent = {};
        const initialDrafts = {};
        (resRes.results || []).forEach((r) => {
          byStudent[r.studentId] = r;
          initialDrafts[r.studentId] = r.gradeLetter;
        });
        studentList.forEach((st) => {
          if (!initialDrafts[st.id]) initialDrafts[st.id] = 'A';
        });
        setResultsByStudent(byStudent);
        setDraftGrades(initialDrafts);
      } catch (err) {
        toast.error(parseApiError(err).message, 'Roster Error');
      } finally {
        setLoadingStudents(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    if (selectedCourse) {
      loadCourseRosterAndResults(selectedCourse);
    }
  }, [selectedCourse, loadCourseRosterAndResults]);

  const handleCreate = async (e) => {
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
      const res = await courseApi.create({
        courseCode: form.courseCode.trim().toUpperCase(),
        courseTitle: form.courseTitle.trim(),
        semester: form.semester.trim(),
        section: form.section.trim().toUpperCase(),
        department: form.department.trim() || 'CSE',
      });
      toast.success(`Course ${res.course.courseCode} created.`, 'Course Added');
      setShowCreate(false);
      setForm({
        courseCode: '',
        courseTitle: '',
        semester: 'Fall 2026',
        section: '7E',
        department: 'CSE',
      });
      await loadCourses();
    } catch (err) {
      const parsed = parseApiError(err, 'Could not create course');
      if (Object.keys(parsed.fieldErrors).length > 0) setErrors(parsed.fieldErrors);
      toast.error(parsed.message, 'Create Course Failed');
    } finally {
      setCreating(false);
    }
  };

  const handlePostResult = async (student) => {
    if (!selectedCourse) return;
    if (!student.universityId) {
      toast.warning(
        `${student.fullName} has not linked a Student ID yet. Ask them to add their Student ID first.`,
        'Student ID Required'
      );
      return;
    }

    const gradeLetter = draftGrades[student.id] || 'A';
    const numericCredits = Number(credits);
    if (Number.isNaN(numericCredits) || numericCredits < 0.5 || numericCredits > 6) {
      toast.warning('Credits must be between 0.5 and 6.0.', 'Invalid Credits');
      return;
    }

    setPostingStudentId(student.id);
    try {
      const res = await courseApi.postResult(selectedCourse.id, {
        studentId: student.id,
        gradeLetter,
        credits: numericCredits,
        semester: resultSemester.trim() || selectedCourse.semester,
      });
      setResultsByStudent((prev) => ({ ...prev, [student.id]: res.result }));
      toast.success(
        `Posted ${gradeLetter} for ${student.fullName} (ID ${student.universityId})${
          res.studentSummary?.cgpa ? ` · Updated CGPA: ${res.studentSummary.cgpa}` : ''
        }`,
        'Semester Result Published'
      );
    } catch (err) {
      toast.error(parseApiError(err, 'Failed to post semester result').message, 'Grade Post Error');
    } finally {
      setPostingStudentId(null);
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
            <BookOpen className="w-5 h-5" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
            Campulse · My Courses &amp; Semester Grading
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
            Your teaching, <span className="italic text-[#1A4D3B]">organized.</span>
          </h1>
          <p className="text-sm text-[#5A655F] mt-1.5 max-w-2xl">
            Manage course offerings, view enrolled rosters, and publish official end-of-semester results bound directly to each student&apos;s University ID.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white text-xs font-semibold self-start sm:self-auto transition cursor-pointer"
        >
          {showCreate ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4 text-[#DCBC6D]" />}
          <span>{showCreate ? 'Close Form' : 'New Course Offering'}</span>
        </button>
      </div>

      {/* Create Course Form */}
      {showCreate && (
        <form onSubmit={handleCreate} noValidate className="campulse-card p-6 space-y-4">
          <h2 className="font-serif text-2xl text-[#112A21]">Create a New Course Offering</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <FormField label="Course Code" htmlFor="c-code" error={errors.courseCode} required>
              <input
                id="c-code"
                type="text"
                value={form.courseCode}
                onChange={(e) => setForm((p) => ({ ...p, courseCode: e.target.value }))}
                placeholder="CSE 4201"
                className={inputBaseClass(Boolean(errors.courseCode))}
              />
            </FormField>

            <FormField
              label="Course Title"
              htmlFor="c-title"
              error={errors.courseTitle}
              required
              className="lg:col-span-2"
            >
              <input
                id="c-title"
                type="text"
                value={form.courseTitle}
                onChange={(e) => setForm((p) => ({ ...p, courseTitle: e.target.value }))}
                placeholder="Computer Networks"
                className={inputBaseClass(Boolean(errors.courseTitle))}
              />
            </FormField>

            <FormField label="Semester" htmlFor="c-sem" error={errors.semester} required>
              <input
                id="c-sem"
                type="text"
                value={form.semester}
                onChange={(e) => setForm((p) => ({ ...p, semester: e.target.value }))}
                className={inputBaseClass(Boolean(errors.semester))}
              />
            </FormField>

            <FormField label="Section" htmlFor="c-sec" error={errors.section} required>
              <input
                id="c-sec"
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
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
            >
              {creating ? <Spinner size="sm" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>Save Course</span>
            </button>
          </div>
        </form>
      )}

      {courses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No courses created yet"
          description="Create your first course offering to start enrolling students, hosting attendance, and posting semester results."
          actionLabel="Create Course"
          onAction={() => setShowCreate(true)}
        />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-3">
            {courses.map((c) => {
              const active = selectedCourse?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCourse(c)}
                  className={`w-full text-left p-5 rounded-2xl border transition cursor-pointer ${
                    active
                      ? 'bg-[#112A21] text-white border-[#112A21]'
                      : 'campulse-card hover:border-[#1A4D3B]/40'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-mono text-xs font-bold ${
                        active ? 'text-[#DCBC6D]' : 'text-[#1A4D3B]'
                      }`}
                    >
                      {c.courseCode}
                    </span>
                    <span
                      className={`text-[11px] ${active ? 'text-[#9EB6AC]' : 'text-[#7D8781]'}`}
                    >
                      {c.semester} · Sec {c.section}
                    </span>
                  </div>
                  <h3 className="font-serif text-2xl mt-1.5">{c.courseTitle}</h3>
                  <p className={`text-xs mt-2 ${active ? 'text-[#B5C9C0]' : 'text-[#5A655F]'}`}>
                    {c.department} · {c.enrolledCount} enrolled student(s)
                  </p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 campulse-card p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EFECE5]">
              <div>
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#1A4D3B] flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" />
                  <span>Enrolled Roster &amp; Semester Results</span>
                </p>
                <h2 className="font-serif text-2xl text-[#112A21] mt-0.5">
                  {selectedCourse?.courseCode} — {selectedCourse?.courseTitle}
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F2F8F5] text-[#1A4D3B] text-xs font-semibold self-start sm:self-auto">
                <Users className="w-3.5 h-3.5" />
                {students.length} enrolled
              </span>
            </div>

            {/* Term & Credit Hours Controls for Result Publishing */}
            <div className="grid sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-[#F8F6F1] border border-[#EAE6DC]">
              <div>
                <label
                  htmlFor="res-semester"
                  className="block text-[10px] font-semibold uppercase tracking-wider text-[#5A655F] mb-1"
                >
                  Result Semester
                </label>
                <input
                  id="res-semester"
                  type="text"
                  value={resultSemester}
                  onChange={(e) => setResultSemester(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD7C9] bg-white px-3 py-1.5 text-xs font-medium text-[#16261F] focus:outline-none focus:border-[#1A4D3B]"
                />
              </div>
              <div>
                <label
                  htmlFor="res-credits"
                  className="block text-[10px] font-semibold uppercase tracking-wider text-[#5A655F] mb-1"
                >
                  Course Credit Hours
                </label>
                <select
                  id="res-credits"
                  value={credits}
                  onChange={(e) => setCredits(e.target.value)}
                  className="w-full rounded-lg border border-[#DDD7C9] bg-white px-3 py-1.5 text-xs font-medium text-[#16261F] focus:outline-none focus:border-[#1A4D3B]"
                >
                  <option value="1.5">1.5 Credits (Lab)</option>
                  <option value="2.0">2.0 Credits</option>
                  <option value="3.0">3.0 Credits (Theory)</option>
                  <option value="4.0">4.0 Credits</option>
                </select>
              </div>
            </div>

            {loadingStudents ? (
              <div className="py-12 flex justify-center">
                <Spinner size="md" className="text-[#1A4D3B]" />
              </div>
            ) : students.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#6E7872]">
                No students enrolled in this course yet.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#EFECE5] text-[10.5px] uppercase tracking-wider text-[#7D8781]">
                      <th className="py-2.5 pr-3">Student</th>
                      <th className="py-2.5 pr-3">Student ID</th>
                      <th className="py-2.5 pr-3">Published</th>
                      <th className="py-2.5 text-right">Post Semester Grade</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFECE5] text-xs">
                    {students.map((st) => {
                      const posted = resultsByStudent[st.id];
                      const isPosting = postingStudentId === st.id;
                      return (
                        <tr key={st.id} className="hover:bg-[#FAF9F5]">
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-[#16261F]">{st.fullName}</p>
                            <p className="text-[11px] text-[#6E7872]">{st.email}</p>
                          </td>
                          <td className="py-3 pr-3 font-mono">
                            {st.universityId ? (
                              <span className="text-[#1A4D3B] font-semibold">
                                {st.universityId}
                              </span>
                            ) : (
                              <span className="text-amber-700 text-[11px]">Unlinked ID</span>
                            )}
                          </td>
                          <td className="py-3 pr-3">
                            {posted ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E6F2EC] text-[#1A4D3B] font-semibold">
                                {posted.gradeLetter} ({Number(posted.gradePoint).toFixed(2)})
                              </span>
                            ) : (
                              <span className="text-[#8A938E]">Not posted</span>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-2">
                              <select
                                value={draftGrades[st.id] || 'A'}
                                disabled={!st.universityId || isPosting}
                                onChange={(e) =>
                                  setDraftGrades((prev) => ({ ...prev, [st.id]: e.target.value }))
                                }
                                aria-label={`Grade for ${st.fullName}`}
                                className="rounded-lg border border-[#DDD7C9] bg-white disabled:opacity-50 px-2.5 py-1.5 text-xs font-semibold text-[#16261F]"
                              >
                                {GRADE_OPTIONS.map((g) => (
                                  <option key={g.letter} value={g.letter}>
                                    {g.letter} ({g.gp})
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={!st.universityId || isPosting}
                                onClick={() => handlePostResult(st)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
                              >
                                {isPosting ? (
                                  <Spinner size="sm" />
                                ) : (
                                  <Send className="w-3 h-3 text-[#DCBC6D]" />
                                )}
                                <span>{posted ? 'Update' : 'Post'}</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
