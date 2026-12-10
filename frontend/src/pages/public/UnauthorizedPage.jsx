import { Link, useLocation } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getRoleDashboardPath, getRoleLabel } from '../../utils/format';

export default function UnauthorizedPage() {
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const attempted = location.state?.attemptedPath;

  return (
    <div className="min-h-screen bg-[#F4F2EC] flex items-center justify-center p-6">
      <div className="campulse-card max-w-md w-full p-8 text-center">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 border border-red-200 text-red-700 flex items-center justify-center mb-5">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-red-700">
          403 · Access Restricted
        </p>
        <h1 className="font-serif text-4xl text-[#112A21] mt-2">
          Workspace permission required
        </h1>
        <p className="mt-3 text-sm text-[#5A655F] leading-relaxed">
          {attempted ? (
            <>
              The route <code className="font-mono text-xs bg-[#F4F2EC] px-1.5 py-0.5 rounded">{attempted}</code> is
              restricted to a different academic role.
            </>
          ) : (
            'Your current account role does not have permission to view this page.'
          )}{' '}
          {user && (
            <>
              You are signed in as <strong className="text-[#16261F]">{getRoleLabel(user.role)}</strong>.
            </>
          )}
        </p>

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to={isAuthenticated ? getRoleDashboardPath(user?.role) : '/login'}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white text-sm font-medium transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isAuthenticated ? 'Return to My Workspace' : 'Go to Login'}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
