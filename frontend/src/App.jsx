import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { getRoleDashboardPath } from './utils/format';

import ToastContainer from './components/ui/ToastContainer';
import ConfirmDialog from './components/ui/ConfirmDialog';
import ProtectedRoute from './components/layout/ProtectedRoute';
import AppShell from './components/layout/AppShell';

import LandingPage from './pages/public/LandingPage';
import LoginPage from './pages/public/LoginPage';
import RegisterPage from './pages/public/RegisterPage';
import UnauthorizedPage from './pages/public/UnauthorizedPage';

import ProfilePage from './pages/shared/ProfilePage';
import AssistantPage from './pages/shared/AssistantPage';
import CompleteProfilePage from './pages/shared/CompleteProfilePage';

import StudentOverviewPage from './pages/student/StudentOverviewPage';
import StudentAttendancePage from './pages/student/StudentAttendancePage';
import StudentStudyHubPage from './pages/student/StudentStudyHubPage';
import StudentResumeStudioPage from './pages/student/StudentResumeStudioPage';

import InstructorOverviewPage from './pages/instructor/InstructorOverviewPage';
import InstructorLiveSessionsPage from './pages/instructor/InstructorLiveSessionsPage';
import InstructorCoursesPage from './pages/instructor/InstructorCoursesPage';
import InstructorAnalyticsPage from './pages/instructor/InstructorAnalyticsPage';

import AdminOverviewPage from './pages/admin/AdminOverviewPage';
import AdminPeoplePage from './pages/admin/AdminPeoplePage';
import AdminCoursesPage from './pages/admin/AdminCoursesPage';
import AdminSystemPage from './pages/admin/AdminSystemPage';

function DashboardRedirect() {
  const { user } = useAuth();
  return <Navigate to={getRoleDashboardPath(user?.role)} replace />;
}

function GuestOnly({ children }) {
  const { isAuthenticated, user, loading } = useAuth();
  if (loading) return null;
  if (isAuthenticated && user) {
    return <Navigate to={getRoleDashboardPath(user.role)} replace />;
  }
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route
              path="/login"
              element={
                <GuestOnly>
                  <LoginPage />
                </GuestOnly>
              }
            />
            <Route
              path="/register"
              element={
                <GuestOnly>
                  <RegisterPage />
                </GuestOnly>
              }
            />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />

            {/* Post-Google-Login Student Onboarding */}
            <Route element={<ProtectedRoute allowIncompleteProfile />}>
              <Route path="/complete-profile" element={<CompleteProfilePage />} />
            </Route>

            {/* Authenticated Shared Routes */}
            <Route element={<ProtectedRoute />}>
              <Route path="/dashboard" element={<DashboardRedirect />} />
              <Route element={<AppShell />}>
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/assistant" element={<AssistantPage />} />
              </Route>
            </Route>

            {/* Student Workspace (RBAC: student) */}
            <Route element={<ProtectedRoute allowedRoles={['student']} />}>
              <Route element={<AppShell />}>
                <Route path="/student/overview" element={<StudentOverviewPage />} />
                <Route path="/student/attendance" element={<StudentAttendancePage />} />
                <Route path="/student/study-hub" element={<StudentStudyHubPage />} />
                <Route path="/student/resume-studio" element={<StudentResumeStudioPage />} />
              </Route>
            </Route>

            {/* Instructor Workspace (RBAC: instructor) */}
            <Route element={<ProtectedRoute allowedRoles={['instructor']} />}>
              <Route element={<AppShell />}>
                <Route path="/instructor/overview" element={<InstructorOverviewPage />} />
                <Route path="/instructor/live-sessions" element={<InstructorLiveSessionsPage />} />
                <Route path="/instructor/courses" element={<InstructorCoursesPage />} />
                <Route path="/instructor/analytics" element={<InstructorAnalyticsPage />} />
              </Route>
            </Route>

            {/* Admin Workspace (RBAC: admin) */}
            <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
              <Route element={<AppShell />}>
                <Route path="/admin/overview" element={<AdminOverviewPage />} />
                <Route path="/admin/people" element={<AdminPeoplePage />} />
                <Route path="/admin/courses" element={<AdminCoursesPage />} />
                <Route path="/admin/system" element={<AdminSystemPage />} />
              </Route>
            </Route>

            {/* Catch-all fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>

          <ToastContainer />
          <ConfirmDialog />
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
