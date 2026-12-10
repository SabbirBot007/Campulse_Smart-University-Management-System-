import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { needsAcademicOnboarding } from '../../utils/format';
import { PageLoader } from '../ui/LoadingState';

export default function ProtectedRoute({ allowedRoles, allowIncompleteProfile = false }) {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F2EC] flex items-center justify-center">
        <PageLoader label="Verifying your Campulse session..." />
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    return (
      <Navigate
        to="/unauthorized"
        state={{
          attemptedPath: location.pathname,
          requiredRoles: allowedRoles,
        }}
        replace
      />
    );
  }

  const skippedOnboarding = sessionStorage.getItem('campulse_skip_onboarding') === '1';
  if (
    !allowIncompleteProfile &&
    !skippedOnboarding &&
    location.pathname !== '/complete-profile' &&
    location.pathname !== '/profile' &&
    needsAcademicOnboarding(user)
  ) {
    return <Navigate to="/complete-profile" replace />;
  }

  return <Outlet />;
}
