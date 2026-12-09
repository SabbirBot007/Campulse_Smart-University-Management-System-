import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Radio,
  FileText,
  BookOpen,
  Sparkles,
  ShieldCheck,
  BarChart3,
  CheckCircle2,
  GraduationCap,
  Users,
  Activity,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { healthApi } from '../../services/api';
import { getRoleDashboardPath } from '../../utils/format';
import BrandLogo from '../../components/ui/BrandLogo';

const FEATURES = [
  {
    num: '01',
    icon: Radio,
    title: 'Real-Time Socket Attendance',
    desc: 'Instructor-hosted, time-bound attendance windows over WebSockets with proxy-resistant single check-ins and live classroom rosters.',
  },
  {
    num: '02',
    icon: BarChart3,
    title: 'Attendance Analytics & Heatmaps',
    desc: 'GitHub-style contribution heatmaps and course participation rings that keep students ahead of NUBTK 75% exam eligibility rules.',
  },
  {
    num: '03',
    icon: BookOpen,
    title: 'AI Study Hub & Summarizer',
    desc: 'Upload PDF, PPTX, or Markdown lecture slides to automatically extract key definitions, mathematical formulas, and exam revision guides.',
  },
  {
    num: '04',
    icon: FileText,
    title: 'LaTeX Resume Studio',
    desc: 'Generate polished LaTeX resumes with AI or edit structured forms with live preview, syntax validation, and instant PDF compilation.',
  },
  {
    num: '05',
    icon: Sparkles,
    title: 'Grounded Campus Assistant',
    desc: '24/7 virtual assistant grounded in NUBTK institutional rules, office locations, library policies, and Fall 2026 academic deadlines.',
  },
  {
    num: '06',
    icon: ShieldCheck,
    title: 'Role-Based Academic Security',
    desc: 'Stateless JWT authentication with bcrypt hashing, server-side session revocation, and strict Student, Instructor, and Admin workspaces.',
  },
];

const WORKSPACES = [
  {
    role: 'Student Portal',
    accent: 'Live check-ins · Heatmaps · Study Hub · Resume Studio',
    desc: 'Check into live classes in seconds, monitor attendance streaks, condense lecture decks before exams, and compile internship-ready LaTeX resumes.',
  },
  {
    role: 'Instructor Portal',
    accent: 'Host sessions · Course roster · Cohort analytics',
    desc: 'Recover 5–10 minutes per lecture by opening verified WebSocket attendance windows, watching check-ins stream live, and spotting at-risk students early.',
  },
  {
    role: 'Admin Console',
    accent: 'User directory · Course registry · Knowledge Base',
    desc: 'Govern university roles, coordinate course offerings, monitor PostgreSQL & API telemetry, and maintain the institutional knowledge base.',
  },
];

export default function LandingPage() {
  const { isAuthenticated, user } = useAuth();
  const [health, setHealth] = useState(null);

  useEffect(() => {
    let active = true;
    healthApi
      .check()
      .then((res) => {
        if (active) setHealth(res);
      })
      .catch(() => {
        if (active) setHealth({ status: 'offline' });
      });
    return () => {
      active = false;
    };
  }, []);

  const dashboardLink = isAuthenticated ? getRoleDashboardPath(user?.role) : '/login';

  return (
    <div className="min-h-screen bg-[#F4F2EC] text-[#16261F] flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-[#F4F2EC]/90 backdrop-blur-md border-b border-[#E6E2D8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/">
            <BrandLogo size="md" dark={false} />
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4D5C54]">
            <a href="#features" className="hover:text-[#112A21] transition">
              Capabilities
            </a>
            <a href="#workspaces" className="hover:text-[#112A21] transition">
              Workspaces
            </a>
            <a href="#architecture" className="hover:text-[#112A21] transition">
              University Portal
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <Link
                to={dashboardLink}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white text-sm font-medium transition"
              >
                <span>Open Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-xl text-sm font-medium text-[#16261F] hover:bg-[#EAE6DC] transition"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white text-sm font-medium transition"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Editorial Hero Section */}
      <section className="relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E2DDD1] text-xs font-medium text-[#3F5148]">
                <GraduationCap className="w-3.5 h-3.5 text-[#1A4D3B]" />
                <span>Northern University of Business &amp; Technology Khulna · CSE 4104</span>
              </div>

              <h1 className="font-serif text-5xl sm:text-6xl lg:text-[64px] leading-[1.03] tracking-tight text-[#112A21]">
                Academic clarity,{' '}
                <span className="italic text-[#1A4D3B]">thoughtfully unified.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#505E57] max-w-2xl leading-relaxed">
                Campulse brings real-time classroom attendance, AI lecture summarization,
                LaTeX resume publishing, and an institutional campus assistant into one calm,
                role-based university workspace.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to={isAuthenticated ? dashboardLink : '/register'}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white text-sm font-semibold shadow-sm transition"
                >
                  <span>{isAuthenticated ? 'Continue to Dashboard' : 'Create Student Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {!isAuthenticated && (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-[#F8F6F1] border border-[#DDD7C9] text-[#16261F] text-sm font-semibold transition"
                  >
                    <span>Sign In to Portal</span>
                  </Link>
                )}
              </div>

              {/* Live Backend Status Pill */}
              <div className="pt-3 flex flex-wrap items-center gap-4 text-xs text-[#5A655F]">
                <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#FDFCFA] border border-[#E6E2D8]">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      health?.status === 'operational'
                        ? 'bg-emerald-600 animate-live-dot'
                        : health?.status === 'offline'
                        ? 'bg-amber-500'
                        : 'bg-[#8A938E]'
                    }`}
                  />
                  {health?.status === 'operational'
                    ? `API Operational · PostgreSQL ${health.database?.latencyMs ?? '—'}ms`
                    : health?.status === 'offline'
                    ? 'Backend standby (start server on port 5000)'
                    : 'Checking backend health...'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1A4D3B]" />
                  JWT + Socket.io + PostgreSQL
                </span>
              </div>
            </div>

            {/* Hero Preview Card matching Week 05 Aesthetic */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl bg-[#112A21] text-white p-6 sm:p-7 shadow-2xl border border-[#1E4436] relative overflow-hidden">
                <div className="absolute -top-16 -right-16 w-48 h-48 rounded-full bg-[#1F5642]/50 blur-2xl pointer-events-none" />
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.16em] text-[#9EB6AC] pb-4 border-b border-white/10">
                  <span className="inline-flex items-center gap-2 text-[#DCBC6D] font-semibold">
                    <span className="w-2 h-2 rounded-full bg-[#DCBC6D] animate-live-dot" />
                    Live Classroom Session
                  </span>
                  <span>CSE 4104</span>
                </div>

                <div className="mt-5">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-[#9EB6AC]">
                    Software Development III · Section 7E
                  </p>
                  <h2 className="font-serif text-3xl text-white mt-1">
                    Design Patterns &amp; Architecture
                  </h2>
                  <p className="text-xs text-[#B5C9C0] mt-2">
                    Instructor: Dr. Samira Rahman · Real-time WebSocket check-in window
                  </p>
                </div>

                <div className="mt-6 grid grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-3.5">
                    <p className="text-[10px] uppercase tracking-wider text-[#9EB6AC]">Attendance</p>
                    <p className="font-serif text-2xl text-white mt-1">92%</p>
                  </div>
                  <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-3.5">
                    <p className="text-[10px] uppercase tracking-wider text-[#9EB6AC]">AI Tools</p>
                    <p className="font-serif text-2xl text-[#DCBC6D] mt-1">3</p>
                  </div>
                  <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-3.5">
                    <p className="text-[10px] uppercase tracking-wider text-[#9EB6AC]">Portals</p>
                    <p className="font-serif text-2xl text-white mt-1">3 Roles</p>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between px-4 py-3 rounded-xl bg-[#1A4D3B] border border-[#2B6B54] text-xs">
                  <span className="font-medium text-white">Verified Socket.io Roster Sync</span>
                  <span className="text-[#DCBC6D] font-mono">ACTIVE</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Grid */}
      <section id="features" className="py-14 border-t border-[#E6E2D8] bg-[#F8F6F1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#1A4D3B]">
              Core Capabilities
            </p>
            <h2 className="font-serif text-4xl text-[#112A21] mt-2">
              Everything academic life needs, in one calm place.
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div key={f.num} className="campulse-card campulse-card-hover p-6">
                  <div className="flex items-center justify-between mb-4">
                    <div className="w-10 h-10 rounded-xl bg-[#F2F8F5] border border-[#DCEBE3] text-[#1A4D3B] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="font-serif text-base text-[#C8A24A]">{f.num}</span>
                  </div>
                  <h3 className="font-serif text-2xl text-[#16261F]">{f.title}</h3>
                  <p className="mt-2 text-sm text-[#5A655F] leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Role-Based Workspaces */}
      <section id="workspaces" className="py-14 border-t border-[#E6E2D8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#1A4D3B]">
                Role-Based Architecture
              </p>
              <h2 className="font-serif text-4xl text-[#112A21] mt-2">
                Dedicated workspaces for every campus role.
              </h2>
            </div>
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1A4D3B] hover:text-[#112A21]"
            >
              <span>Explore with demo accounts</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            {WORKSPACES.map((w, idx) => (
              <div
                key={w.role}
                className={`rounded-2xl p-6 border ${
                  idx === 0
                    ? 'bg-[#112A21] text-white border-[#1D4235]'
                    : 'campulse-card text-[#16261F]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] opacity-80">
                  {idx === 0 ? (
                    <GraduationCap className="w-4 h-4 text-[#DCBC6D]" />
                  ) : idx === 1 ? (
                    <Users className="w-4 h-4 text-[#1A4D3B]" />
                  ) : (
                    <Activity className="w-4 h-4 text-[#1A4D3B]" />
                  )}
                  <span>{w.role}</span>
                </div>
                <p
                  className={`mt-3 text-xs font-medium ${
                    idx === 0 ? 'text-[#DCBC6D]' : 'text-[#1A4D3B]'
                  }`}
                >
                  {w.accent}
                </p>
                <p
                  className={`mt-3 text-sm leading-relaxed ${
                    idx === 0 ? 'text-[#C5D6CF]' : 'text-[#5A655F]'
                  }`}
                >
                  {w.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer id="architecture" className="mt-auto border-t border-[#E6E2D8] bg-[#FDFCFA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogo size="sm" dark={false} showSubtitle={false} />
            <span className="text-xs text-[#7D8781]">
              · Smart University Management System · Team CSE4104-7E-T01
            </span>
          </div>
          <div className="flex items-center gap-5 text-xs font-medium text-[#5A655F]">
            <Link to="/login" className="hover:text-[#112A21]">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-[#112A21]">
              Register
            </Link>
            <span>NUBTK · Fall 2026</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
