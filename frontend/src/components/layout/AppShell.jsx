import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Home,
  CalendarCheck,
  BookOpen,
  FileText,
  Users,
  BarChart3,
  Sparkles,
  Search,
  Bell,
  ChevronDown,
  LogOut,
  User as UserIcon,
  ShieldCheck,
  Radio,
  ArrowRight,
  Menu,
  X,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { attendanceApi } from '../../services/api';
import { getInitials } from '../../utils/format';
import BrandLogo from '../ui/BrandLogo';
import CampusAssistantDrawer from './CampusAssistantDrawer';

const NAV_BY_ROLE = {
  student: {
    heading: 'STUDENT WORKSPACE',
    footerSubtitle: 'Smart University Management System',
    items: [
      { to: '/student/overview', label: 'Overview', mobileLabel: 'Overview', icon: Home },
      { to: '/student/attendance', label: 'Attendance', mobileLabel: 'Attendance', icon: CalendarCheck },
      { to: '/student/study-hub', label: 'Study Hub', mobileLabel: 'Study Hub', icon: BookOpen },
      { to: '/student/resume-studio', label: 'Resume Studio', mobileLabel: 'Resume', icon: FileText },
    ],
  },
  instructor: {
    heading: 'INSTRUCTOR WORKSPACE',
    footerSubtitle: 'Faculty workspace · Smart University Management System',
    items: [
      { to: '/instructor/overview', label: 'Overview', mobileLabel: 'Overview', icon: Home },
      { to: '/instructor/live-sessions', label: 'Live Sessions', mobileLabel: 'Live Sessions', icon: Radio },
      { to: '/instructor/courses', label: 'My Courses', mobileLabel: 'My Courses', icon: BookOpen },
      { to: '/instructor/analytics', label: 'Analytics', mobileLabel: 'Analytics', icon: BarChart3 },
    ],
  },
  admin: {
    heading: 'ADMIN WORKSPACE',
    footerSubtitle: 'Administration workspace · Smart University Management System',
    items: [
      { to: '/admin/overview', label: 'Overview', mobileLabel: 'Overview', icon: Home },
      { to: '/admin/people', label: 'People', mobileLabel: 'People', icon: Users },
      { to: '/admin/courses', label: 'Course Registry', mobileLabel: 'Course Registry', icon: BookOpen },
      { to: '/admin/system', label: 'System', mobileLabel: 'System', icon: Sparkles },
    ],
  },
};

export default function AppShell() {
  const { user, logout, socketConnected } = useAuth();
  const { confirm } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [activeSessions, setActiveSessions] = useState([]);

  const roleConfig = NAV_BY_ROLE[user?.role] || NAV_BY_ROLE.student;
  const termLabel = (user?.semester || import.meta.env.VITE_TERM_LABEL || 'FALL 2026').toUpperCase();

  useEffect(() => {
    setUserMenuOpen(false);
    setNotifOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    let mounted = true;
    attendanceApi
      .getActiveSessions()
      .then((res) => {
        if (mounted) setActiveSessions(res.sessions || []);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [location.pathname]);

  const quickSearchTargets = useMemo(() => {
    const base = [
      ...roleConfig.items.map((i) => ({ label: i.label, to: i.to, category: 'Workspace' })),
      { label: 'Campus AI Assistant', to: '/assistant', category: 'AI Services' },
      { label: 'My Academic Profile & Settings', to: '/profile', category: 'Account' },
    ];
    if (!searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase();
    return base.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)
    );
  }, [roleConfig.items, searchQuery]);

  const handleSignOut = async () => {
    const ok = await confirm({
      title: 'Sign out of Campulse?',
      description:
        'Your active JWT session will be revoked immediately on the server so no previous tokens can be reused.',
      confirmLabel: 'Sign Out',
      cancelLabel: 'Stay Signed In',
      tone: 'danger',
    });
    if (ok) {
      await logout();
      navigate('/login', { replace: true });
    }
  };

  const userSubtitle =
    user?.role === 'student'
      ? `ID ${user?.universityId || 'Pending'}`
      : user?.role === 'instructor'
      ? `Faculty · ${user?.department || 'CSE'}`
      : 'System Administrator';

  return (
    <div className="min-h-screen bg-[#F4F2EC] text-[#16261F] flex">
      {/* Desktop Forest-Green Sidebar (matches Week 05 UI Design) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[252px] lg:fixed lg:inset-y-0 bg-[#112A21] text-white border-r border-[#1C3D30] z-30">
        {/* Brand */}
        <div className="px-6 py-5 border-b border-white/[0.07]">
          <Link to={roleConfig.items[0].to} className="inline-block">
            <BrandLogo size="md" dark />
          </Link>
        </div>

        {/* Nav Section */}
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
          <div>
            <p className="px-3 mb-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7D9B8F]">
              {roleConfig.heading}
            </p>
            <nav className="space-y-1" aria-label="Primary workspace navigation">
              {roleConfig.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `group relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] font-medium transition ${
                        isActive
                          ? 'bg-[#1B3E31] text-white shadow-xs'
                          : 'text-[#B5C9C0] hover:text-white hover:bg-white/[0.06]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[#C8A24A]" />
                        )}
                        <Icon
                          className={`w-[17px] h-[17px] shrink-0 ${
                            isActive ? 'text-[#DCBC6D]' : 'text-[#84A396] group-hover:text-white'
                          }`}
                        />
                        <span>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>

          <div>
            <p className="px-3 mb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#7D9B8F]">
              CAMPUS SERVICES
            </p>
            <nav className="space-y-1">
              <NavLink
                to="/assistant"
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2 rounded-xl text-[13px] font-medium transition ${
                    isActive
                      ? 'bg-[#1B3E31] text-white'
                      : 'text-[#A2B9AF] hover:text-white hover:bg-white/[0.06]'
                  }`
                }
              >
                <MessageSquare className="w-4 h-4 text-[#84A396]" />
                <span>Campus AI</span>
              </NavLink>
              <NavLink
                to="/profile"
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2 rounded-xl text-[13px] font-medium transition ${
                    isActive
                      ? 'bg-[#1B3E31] text-white'
                      : 'text-[#A2B9AF] hover:text-white hover:bg-white/[0.06]'
                  }`
                }
              >
                <UserIcon className="w-4 h-4 text-[#84A396]" />
                <span>My Profile</span>
              </NavLink>
            </nav>
          </div>
        </div>

        {/* Bottom Need a hand? Card & User Profile Pill */}
        <div className="p-4 space-y-3 border-t border-white/[0.07]">
          <div className="rounded-2xl bg-[#17362A] border border-[#254D3E] p-4">
            <div className="w-8 h-8 rounded-lg bg-[#224A3B] text-[#DCBC6D] flex items-center justify-center mb-2.5">
              <Sparkles className="w-4 h-4" />
            </div>
            <p className="font-serif text-base text-white leading-snug">Need a hand?</p>
            <p className="text-[11.5px] text-[#9EB6AC] mt-1 leading-relaxed">
              Ask the campus assistant about services, dates, or directions.
            </p>
            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#DCBC6D] hover:text-[#F0D999] transition cursor-pointer"
            >
              <span>Ask Campulse</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* User Profile Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setUserMenuOpen((v) => !v)}
              className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.06] transition text-left cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full bg-[#ECE7DA] text-[#112A21] font-semibold text-xs flex items-center justify-center shrink-0">
                {getInitials(user?.fullName)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">{user?.fullName}</p>
                <p className="text-[11px] text-[#8EA99E] truncate">{userSubtitle}</p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-[#8EA99E] transition-transform ${
                  userMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {userMenuOpen && (
              <div className="absolute bottom-full left-0 right-0 mb-2 rounded-2xl bg-[#FDFCFA] text-[#16261F] border border-[#DDD7C9] shadow-xl p-1.5 z-40">
                <Link
                  to="/profile"
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#F4F2EC] transition"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[#1A4D3B]" />
                  <span>Academic Profile</span>
                </Link>
                <Link
                  to="/assistant"
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#F4F2EC] transition"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#1A4D3B]" />
                  <span>Campus Assistant</span>
                </Link>
                <div className="my-1 border-t border-[#EAE6DC]" />
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-red-700 hover:bg-red-50 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 lg:pl-[252px] flex flex-col min-w-0 max-w-full overflow-x-hidden">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-[#F4F2EC]/92 backdrop-blur-md border-b border-[#E6E2D8]">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            {/* Mobile Brand + Menu */}
            <div className="flex items-center gap-3 lg:hidden">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="p-2 rounded-xl border border-[#DDD7C9] bg-white text-[#16261F] cursor-pointer"
                aria-label="Open menu"
              >
                <Menu className="w-4 h-4" />
              </button>
              <Link to={roleConfig.items[0].to}>
                <BrandLogo size="sm" dark={false} showSubtitle={false} />
              </Link>
            </div>

            {/* Desktop Search Input */}
            <div className="hidden md:block relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#8A938E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                placeholder="Search courses, materials, services..."
                className="w-full pl-10 pr-4 py-2 rounded-full bg-[#EBE8E0]/85 border border-[#E0DBD0] text-sm text-[#16261F] placeholder:text-[#8A938E] focus:outline-none focus:bg-white focus:border-[#1A4D3B] transition"
              />
              {searchFocused && (
                <div className="absolute left-0 right-0 mt-2 rounded-2xl bg-white border border-[#E6E2D8] shadow-xl p-2 z-30">
                  {quickSearchTargets.length === 0 ? (
                    <p className="text-xs text-[#7D8781] px-3 py-2">
                      No matching workspace tools found.
                    </p>
                  ) : (
                    quickSearchTargets.map((item) => (
                      <button
                        key={item.to}
                        type="button"
                        onMouseDown={() => {
                          navigate(item.to);
                          setSearchQuery('');
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#F4F2EC] text-left text-xs transition cursor-pointer"
                      >
                        <span className="font-medium text-[#16261F]">{item.label}</span>
                        <span className="text-[10px] uppercase tracking-wider text-[#7D8781]">
                          {item.category}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Right Controls */}
            <div className="flex items-center gap-2.5 sm:gap-4">
              {/* Socket.io Live Indicator */}
              <div
                title={
                  socketConnected
                    ? 'Connected to real-time attendance WebSocket'
                    : 'Real-time socket reconnecting'
                }
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#E6E2D8] text-[11px] font-medium text-[#4D5C54]"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    socketConnected ? 'bg-emerald-600 animate-live-dot' : 'bg-amber-500'
                  }`}
                />
                <span>{socketConnected ? 'Live' : 'Syncing'}</span>
              </div>

              {/* Notifications Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  className="relative p-2 rounded-xl hover:bg-[#EAE6DC] text-[#45544C] transition cursor-pointer"
                  aria-label="Notifications"
                >
                  <Bell className="w-[18px] h-[18px]" />
                  {activeSessions.length > 0 && (
                    <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#C8A24A] ring-2 ring-[#F4F2EC]" />
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-white border border-[#E6E2D8] shadow-xl p-4 z-30">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#16261F]">
                        Live Notifications
                      </span>
                      <span className="text-[11px] text-[#7D8781]">
                        {activeSessions.length} active
                      </span>
                    </div>
                    {activeSessions.length === 0 ? (
                      <p className="text-xs text-[#6B7670] py-3 text-center">
                        No live attendance sessions right now.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {activeSessions.map((s) => (
                          <button
                            key={s.sessionId}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              navigate(
                                user?.role === 'student'
                                  ? '/student/attendance'
                                  : '/instructor/live-sessions'
                              );
                            }}
                            className="w-full text-left p-2.5 rounded-xl bg-[#F2F8F5] hover:bg-[#E6F2EC] border border-[#D4E8DD] transition cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-[#112A21]">
                              {s.courseCode} · Live Session Open
                            </p>
                            <p className="text-[11px] text-[#4C5E56] mt-0.5 truncate">
                              {s.courseTitle}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Term Badge (SPRING/FALL 2026) */}
              <div className="hidden sm:block text-right pl-2 border-l border-[#DDD7C9]">
                <p className="text-[9.5px] uppercase tracking-[0.18em] text-[#7D8781] font-semibold leading-none">
                  {termLabel.split(' ')[0] || 'TERM'}
                </p>
                <p className="font-serif text-base text-[#16261F] leading-tight">
                  {termLabel.split(' ')[1] || '2026'}
                </p>
              </div>

              {/* Mobile Profile Button */}
              <Link
                to="/profile"
                className="lg:hidden w-8 h-8 rounded-full bg-[#112A21] text-[#FDFCFA] text-xs font-semibold flex items-center justify-center"
                aria-label="Open profile"
              >
                {getInitials(user?.fullName)}
              </Link>
            </div>
          </div>
        </header>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex bg-[#0C1F18]/50">
            <div className="w-72 bg-[#112A21] text-white h-full flex flex-col p-5">
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <BrandLogo size="sm" dark />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 rounded-lg text-[#B5C9C0] hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-5 flex-1 space-y-1">
                {roleConfig.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                          isActive ? 'bg-[#1B3E31] text-white' : 'text-[#B5C9C0]'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
                <div className="my-3 border-t border-white/10" />
                <NavLink
                  to="/assistant"
                  className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm text-[#B5C9C0]"
                >
                  <Sparkles className="w-4 h-4 text-[#DCBC6D]" />
                  <span>Campus AI Assistant</span>
                </NavLink>
                <NavLink
                  to="/profile"
                  className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm text-[#B5C9C0]"
                >
                  <UserIcon className="w-4 h-4" />
                  <span>My Profile</span>
                </NavLink>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-red-950/60 border border-red-800/50 text-red-200 text-sm font-medium cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
            <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
          </div>
        )}

        {/* Main Routed Workspace Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-12 max-w-[1360px] w-full mx-auto">
          <Outlet />
        </main>

        {/* Footer */}
        <footer className="hidden lg:flex items-center justify-between px-8 py-4 border-t border-[#E6E2D8] text-xs text-[#7D8781]">
          <div className="flex items-center gap-2.5">
            <span className="font-serif text-base text-[#16261F]">Campulse</span>
            <span>·</span>
            <span>{roleConfig.footerSubtitle}</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#1A4D3B]" />
              NUBTK · CSE 4104
            </span>
          </div>
        </footer>
      </div>

      {/* Desktop Floating Campus Assistant Pill (matches Week 05 UI Design bottom-right) */}
      <button
        type="button"
        onClick={() => setAssistantOpen(true)}
        className="hidden lg:flex fixed bottom-5 right-6 z-30 items-center gap-3 pl-3.5 pr-4 py-2.5 rounded-full bg-[#112A21] hover:bg-[#1A4D3B] text-white shadow-xl border border-[#244D3D] transition cursor-pointer"
      >
        <span className="w-7 h-7 rounded-full bg-[#1D4637] text-[#DCBC6D] flex items-center justify-center">
          <Sparkles className="w-3.5 h-3.5" />
        </span>
        <span className="text-left leading-tight">
          <span className="block text-[9px] uppercase tracking-[0.16em] text-[#9EB6AC] font-semibold">
            Campus Assistant
          </span>
          <span className="block text-xs font-medium text-white">How can I help?</span>
        </span>
      </button>

      {/* Mobile Floating Sparkle FAB (matches Week 05 Mobile UI Design) */}
      <button
        type="button"
        onClick={() => setAssistantOpen(true)}
        aria-label="Open Campus Assistant"
        className="lg:hidden fixed bottom-20 right-4 z-30 w-12 h-12 rounded-full bg-[#112A21] hover:bg-[#1A4D3B] text-[#DCBC6D] shadow-xl border border-[#2B5947] flex items-center justify-center transition cursor-pointer"
      >
        <Sparkles className="w-5 h-5" />
      </button>

      {/* Mobile Bottom 4-Tab Bar (exact match to Week 05 Mobile UI Design) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FDFCFA]/95 backdrop-blur-md border-t border-[#E6E2D8] grid grid-cols-4 h-16 px-1"
      >
        {roleConfig.items.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `relative flex flex-col items-center justify-center gap-1 text-[10.5px] font-medium transition ${
                  isActive ? 'text-[#112A21]' : 'text-[#848E88]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[2.5px] rounded-b-full bg-[#1A4D3B]" />
                  )}
                  <Icon className={`w-[18px] h-[18px] ${isActive ? 'text-[#1A4D3B]' : ''}`} />
                  <span className="truncate max-w-full px-1">{item.mobileLabel}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Slide-over Campus AI Assistant Drawer */}
      <CampusAssistantDrawer open={assistantOpen} onClose={() => setAssistantOpen(false)} />
    </div>
  );
}
