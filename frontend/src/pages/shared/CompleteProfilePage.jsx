import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, GraduationCap, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { userApi, parseApiError } from '../../services/api';
import { validateRequired } from '../../utils/validation';
import {
  getInitials,
  getRoleDashboardPath,
  needsAcademicOnboarding,
} from '../../utils/format';
import BrandLogo from '../../components/ui/BrandLogo';
import FormField, { inputBaseClass } from '../../components/ui/FormField';
import { Spinner } from '../../components/ui/LoadingState';

const DEPARTMENTS = ['CSE', 'EEE', 'BBA', 'Civil Engineering', 'Architecture', 'English', 'Economics'];

export default function CompleteProfilePage() {
  const { user, updateLocalUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: user?.fullName || '',
    universityId: user?.universityId || '',
    department: user?.department || 'CSE',
    section: user?.section || '',
    semester: user?.semester || 'Fall 2026',
    cgpa: user?.profileMetadata?.cgpa || '',
    skillsText: Array.isArray(user?.profileMetadata?.skills)
      ? user.profileMetadata.skills.join(', ')
      : '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  if (user && !needsAcademicOnboarding(user)) {
    return <Navigate to={getRoleDashboardPath(user.role)} replace />;
  }

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {};
    const nameErr = validateRequired(form.fullName, 'Full name', 2);
    if (nameErr) nextErrors.fullName = nameErr;

    const uidErr = validateRequired(form.universityId, 'Student ID', 3);
    if (uidErr) nextErrors.universityId = uidErr;

    const deptErr = validateRequired(form.department, 'Department', 2);
    if (deptErr) nextErrors.department = deptErr;

    const secErr = validateRequired(form.section, 'Section', 1);
    if (secErr) nextErrors.section = secErr;

    const semErr = validateRequired(form.semester, 'Semester', 2);
    if (semErr) nextErrors.semester = semErr;

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setFormError('');
    setSaving(true);

    try {
      const skills = form.skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        fullName: form.fullName.trim(),
        universityId: form.universityId.trim(),
        department: form.department.trim(),
        section: form.section.trim().toUpperCase(),
        semester: form.semester.trim(),
        profileMetadata: {
          ...(user?.profileMetadata || {}),
          ...(form.cgpa.trim() ? { cgpa: form.cgpa.trim() } : {}),
          ...(skills.length > 0 ? { skills } : {}),
        },
      };

      const res = await userApi.updateProfile(payload);
      updateLocalUser(res.user);
      sessionStorage.removeItem('campulse_skip_onboarding');
      toast.success(
        'Your student details have been saved. Welcome to Campulse!',
        'Profile Complete'
      );
      navigate(getRoleDashboardPath(res.user?.role || user?.role), { replace: true });
    } catch (err) {
      const parsed = parseApiError(err, 'Could not save your student details.');
      const friendly =
        parsed.code === 'DUPLICATE_RESOURCE'
          ? 'This University ID is already linked to another student account. Please check your ID.'
          : parsed.message;
      setFormError(friendly);
      if (Object.keys(parsed.fieldErrors).length > 0) {
        setErrors(parsed.fieldErrors);
      }
      toast.error(friendly, 'Profile Setup Error');
    } finally {
      setSaving(false);
    }
  };

  const handleSkipForNow = () => {
    sessionStorage.setItem('campulse_skip_onboarding', '1');
    toast.info('You can finish adding your student ID and section anytime in My Profile.', 'Reminder');
    navigate(getRoleDashboardPath(user?.role), { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F4F2EC] grid lg:grid-cols-12">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 bg-[#112A21] text-white p-10 flex-col justify-between relative overflow-hidden">
        <div className="absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-[#1C4A39]/50 blur-3xl pointer-events-none" />
        <BrandLogo size="lg" dark />

        <div className="space-y-5 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-[#DCBC6D] text-xs font-semibold">
            <GraduationCap className="w-4 h-4" />
            <span>Almost Ready · Step 2 of 2</span>
          </div>
          <h1 className="font-serif text-5xl leading-[1.06] text-white">
            Complete your <span className="italic text-[#DCBC6D]">student record.</span>
          </h1>
          <p className="text-sm text-[#B3C8BF] leading-relaxed max-w-md">
            Your Google account is verified! Add your NUBTK Student ID, department, and section so
            instructors can verify your live classroom attendance and pre-fill your LaTeX resumes.
          </p>

          <div className="pt-3 space-y-2.5 text-xs text-[#C6D8D0]">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#7CE3B0] shrink-0" />
              <span>Google account authenticated ({user?.email})</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#DCBC6D] shrink-0" />
              <span>Enables real-time attendance check-ins &amp; course enrollment</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#7E9C90]">
          Northern University of Business &amp; Technology Khulna · Campulse
        </p>
      </div>

      {/* Right Onboarding Form */}
      <div className="lg:col-span-7 flex flex-col justify-center px-4 sm:px-8 py-10">
        <div className="w-full max-w-xl mx-auto">
          <div className="mb-6 lg:hidden">
            <BrandLogo size="sm" dark={false} />
          </div>

          <div className="campulse-card p-6 sm:p-8 shadow-sm">
            <div className="flex items-center gap-3.5 pb-5 border-b border-[#EAE6DC]">
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.fullName}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-2xl object-cover border border-[#DDD7C9]"
                />
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-[#112A21] text-[#DCBC6D] font-serif text-xl flex items-center justify-center shrink-0">
                  {getInitials(user?.fullName)}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#1A4D3B]">
                  Google Sign-In Verified
                </p>
                <h2 className="font-serif text-3xl text-[#112A21] leading-tight truncate">
                  Tell us your academic details
                </h2>
                <p className="text-xs text-[#5A655F] truncate">{user?.email}</p>
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="mt-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <FormField label="Full Name" htmlFor="ob-name" error={errors.fullName} required>
                  <input
                    id="ob-name"
                    type="text"
                    value={form.fullName}
                    onChange={(e) => updateField('fullName', e.target.value)}
                    placeholder="Your full academic name"
                    className={inputBaseClass(Boolean(errors.fullName))}
                  />
                </FormField>

                <FormField
                  label="Student / University ID"
                  htmlFor="ob-uid"
                  error={errors.universityId}
                  required
                >
                  <input
                    id="ob-uid"
                    type="text"
                    value={form.universityId}
                    onChange={(e) => updateField('universityId', e.target.value)}
                    placeholder="e.g., 11230321374"
                    autoFocus
                    className={inputBaseClass(Boolean(errors.universityId))}
                  />
                </FormField>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <FormField
                  label="Department"
                  htmlFor="ob-dept"
                  error={errors.department}
                  required
                >
                  <input
                    id="ob-dept"
                    list="nubtk-departments"
                    type="text"
                    value={form.department}
                    onChange={(e) => updateField('department', e.target.value)}
                    placeholder="CSE"
                    className={inputBaseClass(Boolean(errors.department))}
                  />
                  <datalist id="nubtk-departments">
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </FormField>

                <FormField label="Section" htmlFor="ob-section" error={errors.section} required>
                  <input
                    id="ob-section"
                    type="text"
                    value={form.section}
                    onChange={(e) => updateField('section', e.target.value)}
                    placeholder="e.g., 7E"
                    className={inputBaseClass(Boolean(errors.section))}
                  />
                </FormField>

                <FormField label="Semester" htmlFor="ob-sem" error={errors.semester} required>
                  <input
                    id="ob-sem"
                    type="text"
                    value={form.semester}
                    onChange={(e) => updateField('semester', e.target.value)}
                    placeholder="Fall 2026"
                    className={inputBaseClass(Boolean(errors.semester))}
                  />
                </FormField>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <FormField label="Current CGPA (Optional)" htmlFor="ob-cgpa">
                  <input
                    id="ob-cgpa"
                    type="text"
                    value={form.cgpa}
                    onChange={(e) => updateField('cgpa', e.target.value)}
                    placeholder="e.g., 3.82"
                    className={inputBaseClass(false)}
                  />
                </FormField>

                <FormField
                  label="Key Skills (Optional)"
                  htmlFor="ob-skills"
                  hint="Pre-fills your Resume Studio."
                >
                  <input
                    id="ob-skills"
                    type="text"
                    value={form.skillsText}
                    onChange={(e) => updateField('skillsText', e.target.value)}
                    placeholder="React, Node.js, Python"
                    className={inputBaseClass(false)}
                  />
                </FormField>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleSkipForNow}
                  className="text-xs font-medium text-[#6E7872] hover:text-[#112A21] transition cursor-pointer order-2 sm:order-1"
                >
                  Skip for now
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer order-1 sm:order-2"
                >
                  {saving ? (
                    <>
                      <Spinner size="sm" />
                      <span>Saving Details...</span>
                    </>
                  ) : (
                    <>
                      <span>Save &amp; Continue to Portal</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
