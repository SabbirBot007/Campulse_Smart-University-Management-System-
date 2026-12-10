import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Save,
  LogOut,
  ShieldCheck,
  BookOpen,
  CheckCircle2,
  User as UserIcon,
  Award,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { userApi, parseApiError } from '../../services/api';
import { getInitials, getRoleLabel, formatShortDate } from '../../utils/format';
import { validateRequired } from '../../utils/validation';
import FormField, { inputBaseClass } from '../../components/ui/FormField';
import { CardSkeleton, Spinner } from '../../components/ui/LoadingState';

export default function ProfilePage() {
  const { user, permissions, updateLocalUser, logout } = useAuth();
  const { toast, confirm } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [courses, setCourses] = useState([]);
  const [errors, setErrors] = useState({});

  const [form, setForm] = useState({
    fullName: '',
    universityId: '',
    department: '',
    section: '',
    semester: '',
    cgpa: '',
    skillsText: '',
    bio: '',
  });

  useEffect(() => {
    let active = true;
    userApi
      .getProfile()
      .then((res) => {
        if (!active) return;
        const u = res.user;
        const meta = u.profileMetadata || {};
        setForm({
          fullName: u.fullName || '',
          universityId: u.universityId || '',
          department: u.department || '',
          section: u.section || '',
          semester: u.semester || '',
          cgpa: meta.cgpa || '',
          skillsText: Array.isArray(meta.skills) ? meta.skills.join(', ') : '',
          bio: meta.bio || '',
        });
        setCourses(res.courses || []);
      })
      .catch((err) => {
        if (active) toast.error(parseApiError(err).message, 'Profile Load Error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  const handleSave = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    const nameErr = validateRequired(form.fullName, 'Full name', 2);
    if (nameErr) nextErrors.fullName = nameErr;
    if (form.universityId.trim() && form.universityId.trim().length < 3) {
      nextErrors.universityId = 'University ID must be at least 3 characters';
    }
    if (form.department.trim() && form.department.trim().length < 2) {
      nextErrors.department = 'Department must be at least 2 characters';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const skills = form.skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        fullName: form.fullName.trim(),
        ...(form.universityId.trim() ? { universityId: form.universityId.trim() } : {}),
        ...(form.department.trim() ? { department: form.department.trim() } : {}),
        ...(form.section.trim() ? { section: form.section.trim() } : {}),
        ...(form.semester.trim() ? { semester: form.semester.trim() } : {}),
        profileMetadata: {
          skills,
          bio: form.bio.trim(),
        },
      };

      const res = await userApi.updateProfile(payload);
      updateLocalUser(res.user);
      setForm((p) => ({
        ...p,
        cgpa: res.user?.profileMetadata?.cgpa || '',
      }));
      toast.success('Your academic profile has been saved.', 'Profile Updated');
    } catch (err) {
      const parsed = parseApiError(err, 'Could not update profile');
      if (Object.keys(parsed.fieldErrors).length > 0) setErrors(parsed.fieldErrors);
      toast.error(parsed.message, 'Update Failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    const ok = await confirm({
      title: 'Sign out and revoke session?',
      description: 'Your current JWT token will be invalidated immediately in PostgreSQL.',
      confirmLabel: 'Sign Out',
      tone: 'danger',
    });
    if (ok) {
      await logout();
      navigate('/login', { replace: true });
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton lines={2} />
        <div className="grid lg:grid-cols-3 gap-6">
          <CardSkeleton lines={5} className="lg:col-span-2" />
          <CardSkeleton lines={4} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
            Campulse · Account &amp; Academic Record
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
            Academic <span className="italic text-[#1A4D3B]">Profile.</span>
          </h1>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-sm font-medium transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Editable Profile Form */}
        <form onSubmit={handleSave} noValidate className="lg:col-span-8 campulse-card p-6 sm:p-7 space-y-5">
          <div className="flex items-center gap-4 pb-5 border-b border-[#EAE6DC]">
            <div className="w-16 h-16 rounded-2xl bg-[#112A21] text-[#DCBC6D] font-serif text-2xl flex items-center justify-center shrink-0">
              {getInitials(form.fullName || user?.fullName)}
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-2xl text-[#112A21] truncate">
                {form.fullName || user?.fullName}
              </h2>
              <p className="text-xs text-[#5A655F]">{user?.email}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E6F2EC] text-[#1A4D3B] text-[11px] font-semibold">
                  <UserIcon className="w-3 h-3" />
                  {getRoleLabel(user?.role)}
                </span>
                <span className="text-[11px] text-[#7D8781]">
                  Joined {formatShortDate(user?.createdAt)}
                </span>
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <FormField label="Full Name" htmlFor="prof-name" error={errors.fullName} required>
              <input
                id="prof-name"
                type="text"
                value={form.fullName}
                onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
                className={inputBaseClass(Boolean(errors.fullName))}
              />
            </FormField>

            <FormField label="University ID" htmlFor="prof-uid" error={errors.universityId}>
              <input
                id="prof-uid"
                type="text"
                value={form.universityId}
                onChange={(e) => setForm((p) => ({ ...p, universityId: e.target.value }))}
                placeholder="e.g., 11230321374"
                className={inputBaseClass(Boolean(errors.universityId))}
              />
            </FormField>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <FormField label="Department" htmlFor="prof-dept" error={errors.department}>
              <input
                id="prof-dept"
                type="text"
                value={form.department}
                onChange={(e) => setForm((p) => ({ ...p, department: e.target.value }))}
                className={inputBaseClass(Boolean(errors.department))}
              />
            </FormField>

            <FormField label="Section" htmlFor="prof-section" error={errors.section}>
              <input
                id="prof-section"
                type="text"
                value={form.section}
                onChange={(e) => setForm((p) => ({ ...p, section: e.target.value }))}
                className={inputBaseClass(Boolean(errors.section))}
              />
            </FormField>

            <FormField label="Semester" htmlFor="prof-sem" error={errors.semester}>
              <input
                id="prof-sem"
                type="text"
                value={form.semester}
                onChange={(e) => setForm((p) => ({ ...p, semester: e.target.value }))}
                className={inputBaseClass(Boolean(errors.semester))}
              />
            </FormField>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <FormField
              label="Official Result (Bound to Student ID)"
              htmlFor="prof-cgpa"
              hint={
                form.universityId
                  ? `Verified automatically via Student ID ${form.universityId}. Managed by Registrar / Admin.`
                  : 'Add your University ID to link official institutional results.'
              }
            >
              <div
                id="prof-cgpa"
                className="w-full rounded-xl border border-[#E6E2D8] px-3.5 py-2.5 text-sm bg-[#F8F6F1] text-[#16261F] flex items-center justify-between"
              >
                <span className="font-semibold">
                  {form.cgpa ? `${form.cgpa} CGPA` : 'Pending Registrar Sync'}
                </span>
                <span className="text-[10.5px] font-mono text-[#1A4D3B] bg-[#E6F2EC] px-2 py-0.5 rounded-full">
                  {form.universityId || 'Unbound'}
                </span>
              </div>
            </FormField>

            <FormField
              label="Technical Skills (Comma-Separated)"
              htmlFor="prof-skills"
              hint="Synced with your AI LaTeX Resume Studio."
            >
              <input
                id="prof-skills"
                type="text"
                value={form.skillsText}
                onChange={(e) => setForm((p) => ({ ...p, skillsText: e.target.value }))}
                placeholder="React, Node.js, PostgreSQL, LaTeX"
                className={inputBaseClass(false)}
              />
            </FormField>
          </div>

          <FormField label="Academic Summary / Bio" htmlFor="prof-bio">
            <textarea
              id="prof-bio"
              rows={3}
              value={form.bio}
              onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
              placeholder="Brief summary of your academic focus, research interests, or career goal..."
              className={inputBaseClass(false)}
            />
          </FormField>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer"
            >
              {saving ? <Spinner size="sm" /> : <Save className="w-4 h-4" />}
              <span>{saving ? 'Saving Changes...' : 'Save Academic Profile'}</span>
            </button>
          </div>
        </form>

        {/* Right Side: Permissions & Courses */}
        <div className="lg:col-span-4 space-y-5">
          <div className="campulse-card p-6">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#1A4D3B]">
              <ShieldCheck className="w-4 h-4" />
              <span>RBAC Permissions</span>
            </div>
            <div className="mt-4 space-y-2.5 text-xs">
              {[
                { label: 'Live Attendance Check-In', allowed: permissions?.canCheckInAttendance },
                { label: 'Host WebSocket Sessions', allowed: permissions?.canHostAttendance },
                { label: 'AI LaTeX Resume Studio', allowed: permissions?.canUseCvBuilder },
                { label: 'System & Knowledge Admin', allowed: permissions?.canManageSystem },
              ].map((perm) => (
                <div
                  key={perm.label}
                  className="flex items-center justify-between py-2 border-b border-[#EFECE5] last:border-0"
                >
                  <span className="text-[#45544C]">{perm.label}</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold ${
                      perm.allowed
                        ? 'bg-[#E6F2EC] text-[#1A4D3B]'
                        : 'bg-[#F4F2EC] text-[#8A938E]'
                    }`}
                  >
                    {perm.allowed && <CheckCircle2 className="w-3 h-3" />}
                    {perm.allowed ? 'Enabled' : 'Restricted'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="campulse-card p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#1A4D3B]">
                <BookOpen className="w-4 h-4" />
                <span>
                  {user?.role === 'instructor'
                    ? 'Assigned Courses'
                    : user?.role === 'admin'
                    ? 'Active Catalog'
                    : 'Enrolled Courses'}
                </span>
              </div>
              <span className="text-xs font-semibold text-[#7D8781]">{courses.length}</span>
            </div>

            {courses.length === 0 ? (
              <p className="text-xs text-[#6E7872] py-4 text-center">
                No courses linked to this profile yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {courses.slice(0, 6).map((c) => (
                  <div
                    key={c.id}
                    className="p-3 rounded-xl bg-[#F8F6F1] border border-[#EAE6DC]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#1A4D3B]">{c.courseCode}</span>
                      <span className="text-[10.5px] text-[#7D8781]">Sec {c.section}</span>
                    </div>
                    <p className="text-xs font-medium text-[#16261F] mt-0.5">{c.courseTitle}</p>
                    {c.instructorName && (
                      <p className="text-[11px] text-[#6E7872] mt-0.5">{c.instructorName}</p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {form.cgpa && (
              <div className="mt-4 pt-4 border-t border-[#EAE6DC] flex items-center gap-2 text-xs text-[#1A4D3B] font-medium">
                <Award className="w-4 h-4 text-[#C8A24A]" />
                <span>Academic Standing: {form.cgpa} CGPA</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
