import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowRight, ShieldCheck, Chrome, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { authApi, parseApiError } from '../../services/api';
import { validateEmail, validatePassword } from '../../utils/validation';
import { getRoleDashboardPath, needsAcademicOnboarding } from '../../utils/format';
import BrandLogo from '../../components/ui/BrandLogo';
import FormField, { inputBaseClass } from '../../components/ui/FormField';
import { Spinner } from '../../components/ui/LoadingState';

const DEMO_ACCOUNTS = [
  { label: 'Student', name: 'Md Sabbir Hossain', email: 'sabbir@campulse.edu.bd' },
  { label: 'Instructor', name: 'Dr. Samira Rahman', email: 'samira.rahman@campulse.edu.bd' },
  { label: 'Admin', name: 'Nadia Alam', email: 'admin@campulse.edu.bd' },
];

export default function LoginPage() {
  const { login, googleLogin } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [googleClientId, setGoogleClientId] = useState(
    import.meta.env.VITE_GOOGLE_CLIENT_ID || ''
  );
  const [gisReady, setGisReady] = useState(false);
  const googleBtnRef = useRef(null);

  const redirectAfterLogin = useCallback(
    (user) => {
      if (needsAcademicOnboarding(user)) {
        sessionStorage.removeItem('campulse_skip_onboarding');
        navigate('/complete-profile', { replace: true });
        return;
      }
      const requestedPath = location.state?.from?.pathname;
      if (requestedPath && requestedPath !== '/login' && requestedPath !== '/register') {
        navigate(requestedPath, { replace: true });
      } else {
        navigate(getRoleDashboardPath(user?.role), { replace: true });
      }
    },
    [location.state?.from?.pathname, navigate]
  );

  // Fetch public Google OAuth Client ID from backend /api/auth/config
  useEffect(() => {
    let active = true;
    authApi
      .getConfig()
      .then((cfg) => {
        if (active && cfg?.googleClientId) {
          setGoogleClientId(cfg.googleClientId);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Initialize official Google Identity Services button when Client ID is configured
  useEffect(() => {
    if (!googleClientId) return undefined;

    let cancelled = false;
    let pollTimer = null;

    const handleCredentialResponse = async (response) => {
      if (!response?.credential) {
        setFormError('Google sign-in did not return a valid credential. Please try again.');
        return;
      }
      setFormError('');
      setGoogleSubmitting(true);
      try {
        const loggedUser = await googleLogin({
          idToken: response.credential,
          role: 'student',
        });
        toast.success(`Signed in with Google as ${loggedUser.fullName}`, 'Google OAuth');
        redirectAfterLogin(loggedUser);
      } catch (err) {
        const parsed = parseApiError(err, 'Google OAuth verification failed');
        setFormError(parsed.message);
        toast.error(parsed.message, 'Google OAuth');
      } finally {
        setGoogleSubmitting(false);
      }
    };

    const initGis = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return false;
      try {
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: handleCredentialResponse,
        });
        googleBtnRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text: 'continue_with',
          width: Math.min(380, googleBtnRef.current.offsetWidth || 360),
        });
        setGisReady(true);
        return true;
      } catch {
        return false;
      }
    };

    if (!initGis()) {
      let attempts = 0;
      pollTimer = setInterval(() => {
        attempts += 1;
        if (initGis() || attempts >= 25) {
          clearInterval(pollTimer);
        }
      }, 250);
    }

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
    };
  }, [googleClientId, googleLogin, redirectAfterLogin, toast]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = {
      email: validateEmail(email),
      password: validatePassword(password),
    };
    if (nextErrors.email || nextErrors.password) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setFormError('');
    setSubmitting(true);

    try {
      const loggedUser = await login({ email: email.trim(), password });
      toast.success(`Welcome back, ${loggedUser.fullName}!`, 'Signed In');
      redirectAfterLogin(loggedUser);
    } catch (err) {
      const parsed = parseApiError(err, 'Unable to sign in. Check your credentials.');
      setFormError(parsed.message);
      if (Object.keys(parsed.fieldErrors).length > 0) {
        setErrors(parsed.fieldErrors);
      }
      toast.error(parsed.message, 'Sign In Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDevGoogleSignIn = async () => {
    if (googleClientId) {
      if (window.google?.accounts?.id) {
        window.google.accounts.id.prompt();
      } else {
        setFormError(
          'Google Sign-In script is still loading or blocked by your browser. Please disable ad/script blockers and retry.'
        );
      }
      return;
    }
    setFormError('');
    setGoogleSubmitting(true);
    try {
      const loggedUser = await googleLogin({
        idToken: `campulse-oauth-dev-${Date.now()}`,
        role: 'student',
        email: email.trim() && !validateEmail(email) ? email.trim() : 'google.student@nubtk.edu.bd',
        fullName: 'NUBTK Google Student',
      });
      toast.success(`Signed in with Google as ${loggedUser.fullName}`, 'Google OAuth');
      redirectAfterLogin(loggedUser);
    } catch (err) {
      const parsed = parseApiError(err, 'Google OAuth sign-in failed');
      setFormError(parsed.message);
      toast.error(parsed.message, 'Google OAuth');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const fillDemo = (demoEmail) => {
    setEmail(demoEmail);
    setPassword('Campulse@2026');
    setErrors({});
    setFormError('');
  };

  return (
    <div className="min-h-screen bg-[#F4F2EC] grid lg:grid-cols-12">
      {/* Editorial Left Panel */}
      <div className="hidden lg:flex lg:col-span-5 bg-[#112A21] text-white p-10 flex-col justify-between relative overflow-hidden">
        <div className="absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-[#1C4A39]/50 blur-3xl pointer-events-none" />
        <Link to="/">
          <BrandLogo size="lg" dark />
        </Link>

        <div className="space-y-5 relative z-10">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#DCBC6D] font-semibold">
            Academic Portal · NUBTK
          </p>
          <h1 className="font-serif text-5xl leading-[1.06] text-white">
            Your entire semester,{' '}
            <span className="italic text-[#DCBC6D]">clearly organized.</span>
          </h1>
          <p className="text-sm text-[#B3C8BF] leading-relaxed max-w-md">
            Sign in with your university account to access real-time classroom attendance,
            AI lecture summaries, LaTeX resume compilation, and campus guidance.
          </p>

          <div className="pt-4 space-y-2.5 text-xs text-[#C6D8D0]">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#DCBC6D] shrink-0" />
              <span>Bcrypt-encrypted credentials &amp; revocable JWT sessions</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-[#DCBC6D] shrink-0" />
              <span>Automatic role routing for Students, Instructors &amp; Admins</span>
            </div>
          </div>
        </div>

        <p className="text-xs text-[#7E9C90]">
          Northern University of Business &amp; Technology Khulna · CSE 4104
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="lg:col-span-7 flex flex-col justify-center px-4 sm:px-8 py-10">
        <div className="w-full max-w-md mx-auto">
          <div className="mb-7 flex items-center justify-between lg:justify-end">
            <Link to="/" className="lg:hidden">
              <BrandLogo size="sm" dark={false} />
            </Link>
            <Link
              to="/"
              className="text-xs font-medium text-[#5A655F] hover:text-[#112A21] transition"
            >
              ← Back to Home
            </Link>
          </div>

          <div className="campulse-card p-7 sm:p-8 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1A4D3B]">
              Welcome Back
            </p>
            <h2 className="font-serif text-4xl text-[#112A21] mt-1">Sign in to Campulse</h2>
            <p className="text-sm text-[#5A655F] mt-1.5">
              Enter your academic credentials to open your workspace.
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
              <FormField label="Email Address" htmlFor="login-email" error={errors.email} required>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors((p) => ({ ...p, email: '' }));
                  }}
                  placeholder="sabbir@campulse.edu.bd"
                  className={inputBaseClass(Boolean(errors.email))}
                />
              </FormField>

              <FormField label="Password" htmlFor="login-password" error={errors.password} required>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors((p) => ({ ...p, password: '' }));
                    }}
                    placeholder="Enter your password"
                    className={`${inputBaseClass(Boolean(errors.password))} pr-10`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#7D8781] hover:text-[#16261F] cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </FormField>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Spinner size="sm" />
                    <span>Authenticating...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#E6E2D8]" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-[#FDFCFA] px-3 text-[#7D8781]">or continue with</span>
              </div>
            </div>

            {googleClientId ? (
              <div className="space-y-2">
                <div
                  ref={googleBtnRef}
                  className="w-full flex justify-center min-h-[44px]"
                />
                {googleSubmitting && (
                  <p className="flex items-center justify-center gap-2 text-xs text-[#1A4D3B] font-medium">
                    <Spinner size="sm" />
                    <span>Verifying Google account...</span>
                  </p>
                )}
                {!gisReady && !googleSubmitting && (
                  <button
                    type="button"
                    onClick={handleDevGoogleSignIn}
                    className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border border-[#DDD7C9] bg-white hover:bg-[#F8F6F1] text-sm font-medium text-[#16261F] transition cursor-pointer"
                  >
                    <Chrome className="w-4 h-4 text-[#1A4D3B]" />
                    <span>Continue with Google OAuth 2.0</span>
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={handleDevGoogleSignIn}
                disabled={googleSubmitting}
                className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border border-[#DDD7C9] bg-white hover:bg-[#F8F6F1] text-sm font-medium text-[#16261F] transition cursor-pointer"
              >
                {googleSubmitting ? (
                  <Spinner size="sm" />
                ) : (
                  <Chrome className="w-4 h-4 text-[#1A4D3B]" />
                )}
                <span>Continue with Google OAuth 2.0</span>
              </button>
            )}

            {/* Quick Seeded Demo Accounts for Reviewers & Team */}
            <div className="mt-6 pt-5 border-t border-[#EAE6DC]">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7D8781] mb-2.5">
                Quick-Fill Seeded Demo Accounts
              </p>
              <div className="grid grid-cols-3 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => fillDemo(acc.email)}
                    className="px-2.5 py-2 rounded-xl bg-[#F4F2EC] hover:bg-[#E6F2EC] border border-[#E2DDD1] hover:border-[#1A4D3B]/40 text-left transition cursor-pointer"
                  >
                    <span className="block text-[11px] font-bold text-[#1A4D3B]">{acc.label}</span>
                    <span className="block text-[10px] text-[#5A655F] truncate">{acc.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-6 text-center text-xs text-[#5A655F]">
              New to Campulse?{' '}
              <Link
                to="/register"
                className="font-semibold text-[#1A4D3B] hover:underline"
              >
                Create an academic account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
