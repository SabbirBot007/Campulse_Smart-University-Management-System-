import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight, GraduationCap, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { parseApiError } from '../../services/api';
import {
  validateEmail,
  validatePassword,
  validateRequired,
  getPasswordStrength,
} from '../../utils/validation';
import { getRoleDashboardPath } from '../../utils/format';
import BrandLogo from '../../components/ui/BrandLogo';
import FormField, { inputBaseClass } from '../../components/ui/FormField';
import { Spinner } from '../../components/ui/LoadingState';

export default function RegisterPage() {
  const { register } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'student',
    universityId: '',
    department: 'CSE',
    section: '7E',
    semester: 'Fall 2026',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const strength = getPasswordStrength(form.password);

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => ({ ...prev, [key]: '' }));
    }
  };

  const validateAll = () => {
    const next = {};
    const nameErr = validateRequired(form.fullName, 'Full name', 2);
    if (nameErr) next.fullName = nameErr;

    const emailErr = validateEmail(form.email);
    if (emailErr) next.email = emailErr;

    const passErr = validatePassword(form.password, { strict: true });
    if (passErr) next.password = passErr;

    if (!form.confirmPassword) {
      next.confirmPassword = 'Please confirm your password';
    } else if (form.confirmPassword !== form.password) {
      next.confirmPassword = 'Passwords do not match';
    }

    if (form.universityId.trim() && form.universityId.trim().length < 3) {
      next.universityId = 'University ID must be at least 3 characters';
    }
    if (form.department.trim() && form.department.trim().length < 2) {
      next.department = 'Department must be at least 2 characters';
    }
    return next;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErrors = validateAll();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setFormError('');
    setSubmitting(true);

    try {
      const payload = {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
        universityId: form.universityId.trim() || null,
        department: form.department.trim() || null,
        section: form.section.trim() || null,
        semester: form.semester.trim() || null,
      };

      const createdUser = await register(payload);
      toast.success(
        `Account created! Welcome to Campulse, ${createdUser.fullName}.`,
        'Registration Complete'
      );
      navigate(getRoleDashboardPath(createdUser.role), { replace: true });
    } catch (err) {
      const parsed = parseApiError(err, 'Registration failed. Please check your entries.');
      setFormError(parsed.message);
      if (Object.keys(parsed.fieldErrors).length > 0) {
        setErrors(parsed.fieldErrors);
      }
      toast.error(parsed.message, 'Registration Error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F2EC] grid lg:grid-cols-12">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 bg-[#112A21] text-white p-10 flex-col justify-between relative overflow-hidden">
        <div className="absolute -top-20 -left-20 w-72 h-72 rounded-full bg-[#1C4A39]/50 blur-3xl pointer-events-none" />
        <Link to="/">
          <BrandLogo size="lg" dark />
        </Link>

        <div className="space-y-5 relative z-10">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#DCBC6D] font-semibold">
            Join Campulse
          </p>
          <h1 className="font-serif text-5xl leading-[1.06] text-white">
            Start building a{' '}
            <span className="italic text-[#DCBC6D]">smarter semester.</span>
          </h1>
          <p className="text-sm text-[#B3C8BF] leading-relaxed max-w-md">
            Create your Student or Instructor account to join live WebSocket attendance rooms,
            summarize course slides with AI, and maintain your academic profile.
          </p>
        </div>

        <p className="text-xs text-[#7E9C90]">
          Team CSE4104-7E-T01 · Software Development III
        </p>
      </div>

      {/* Right Registration Form */}
      <div className="lg:col-span-7 flex flex-col justify-center px-4 sm:px-8 py-8">
        <div className="w-full max-w-xl mx-auto">
          <div className="mb-6 flex items-center justify-between lg:justify-end">
            <Link to="/" className="lg:hidden">
              <BrandLogo size="sm" dark={false} />
            </Link>
            <Link
              to="/login"
              className="text-xs font-medium text-[#5A655F] hover:text-[#112A21] transition"
            >
              Already have an account? Sign In →
            </Link>
          </div>

          <div className="campulse-card p-6 sm:p-8 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1A4D3B]">
              New Account
            </p>
            <h2 className="font-serif text-4xl text-[#112A21] mt-1">Create your account</h2>
            <p className="text-sm text-[#5A655F] mt-1">
              Select your academic role and complete your university profile.
            </p>

            {formError && (
              <div
                role="alert"
                className="mt-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              {/* Role Selector */}
              <div>
                <span className="block text-xs font-semibold uppercase tracking-[0.08em] text-[#45544C] mb-2">
                  Account Role <span className="text-red-600">*</span>
                </span>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { value: 'student', label: 'Student', sub: 'Attendance, Study Hub & CV', icon: GraduationCap },
                    { value: 'instructor', label: 'Instructor', sub: 'Host sessions & analytics', icon: Users },
                  ].map((r) => {
                    const Icon = r.icon;
                    const active = form.role === r.value;
                    return (
                      <button
                        key={r.value}
                        type="button"
                        onClick={() => updateField('role', r.value)}
                        className={`flex items-center gap-3 p-3.5 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? 'bg-[#F2F8F5] border-[#1A4D3B] ring-1 ring-[#1A4D3B]'
                            : 'bg-white border-[#DDD7C9] hover:border-[#B8B1A2]'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            active ? 'bg-[#1A4D3B] text-white' : 'bg-[#F4F2EC] text-[#5A655F]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#16261F]">{r.label}</p>
                          <p className="text-[11px] text-[#6E7872] truncate">{r.sub}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <FormField label="Full Name" htmlFor="reg-name" error={errors.fullName} required>
                  <input
                    id="reg-name"
                    type="text"
                    value={form.fullName}
                    onChange={(e) => updateField('fullName', e.target.value)}
                    placeholder="e.g., Aria Mahmood"
                    className={inputBaseClass(Boolean(errors.fullName))}
                  />
                </FormField>

                <FormField label="Email Address" htmlFor="reg-email" error={errors.email} required>
                  <input
                    id="reg-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value)}
                    placeholder="name@campulse.edu.bd"
                    className={inputBaseClass(Boolean(errors.email))}
                  />
                </FormField>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <FormField label="Password" htmlFor="reg-pass" error={errors.password} required>
                  <div className="relative">
                    <input
                      id="reg-pass"
                      type={showPassword ? 'text' : 'password'}
                      value={form.password}
                      onChange={(e) => updateField('password', e.target.value)}
                      placeholder="Min 8 chars, letter & digit"
                      className={`${inputBaseClass(Boolean(errors.password))} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7D8781] hover:text-[#16261F] cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {form.password && (
                    <div className="mt-2">
                      <div className="grid grid-cols-4 gap-1">
                        {[1, 2, 3, 4].map((level) => (
                          <div
                            key={level}
                            className={`h-1 rounded-full ${
                              strength.score >= level ? strength.color : 'bg-[#EAE6DC]'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-[11px] text-[#6E7872] mt-1">
                        Strength: <span className="font-semibold text-[#16261F]">{strength.label}</span>
                      </p>
                    </div>
                  )}
                </FormField>

                <FormField
                  label="Confirm Password"
                  htmlFor="reg-confirm"
                  error={errors.confirmPassword}
                  required
                >
                  <input
                    id="reg-confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={form.confirmPassword}
                    onChange={(e) => updateField('confirmPassword', e.target.value)}
                    placeholder="Re-enter password"
                    className={inputBaseClass(Boolean(errors.confirmPassword))}
                  />
                </FormField>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <FormField
                  label={form.role === 'student' ? 'Student ID' : 'Faculty ID'}
                  htmlFor="reg-uid"
                  error={errors.universityId}
                >
                  <input
                    id="reg-uid"
                    type="text"
                    value={form.universityId}
                    onChange={(e) => updateField('universityId', e.target.value)}
                    placeholder={form.role === 'student' ? '11230321374' : 'FAC-CSE-204'}
                    className={inputBaseClass(Boolean(errors.universityId))}
                  />
                </FormField>

                <FormField label="Department" htmlFor="reg-dept" error={errors.department}>
                  <input
                    id="reg-dept"
                    type="text"
                    value={form.department}
                    onChange={(e) => updateField('department', e.target.value)}
                    placeholder="CSE"
                    className={inputBaseClass(Boolean(errors.department))}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField label="Section" htmlFor="reg-section" error={errors.section}>
                  <input
                    id="reg-section"
                    type="text"
                    value={form.section}
                    onChange={(e) => updateField('section', e.target.value)}
                    placeholder="7E"
                    className={inputBaseClass(Boolean(errors.section))}
                  />
                </FormField>

                <FormField label="Semester" htmlFor="reg-semester" error={errors.semester}>
                  <input
                    id="reg-semester"
                    type="text"
                    value={form.semester}
                    onChange={(e) => updateField('semester', e.target.value)}
                    placeholder="Fall 2026"
                    className={inputBaseClass(Boolean(errors.semester))}
                  />
                </FormField>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Spinner size="sm" />
                    <span>Creating Account...</span>
                  </>
                ) : (
                  <>
                    <span>Create Account</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
