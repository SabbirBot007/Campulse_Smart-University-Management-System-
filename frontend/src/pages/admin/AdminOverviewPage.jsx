import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  BookOpen,
  CalendarCheck,
  Sparkles,
  Search,
  ArrowRight,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { adminApi, healthApi, parseApiError } from '../../services/api';
import {
  getDisplayFirstName,
  getInitials,
  formatRelativeTime,
} from '../../utils/format';
import { DailyEngagementChart } from '../../components/ui/Visualizations';
import { CardSkeleton } from '../../components/ui/LoadingState';

export default function AdminOverviewPage() {
  const { user, socketConnected } = useAuth();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [health, setHealth] = useState(null);
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');

  const loadData = useCallback(async () => {
    try {
      const [statsRes, usersRes, healthRes] = await Promise.all([
        adminApi.getStats(),
        adminApi.listUsers(),
        healthApi.check().catch(() => ({ status: 'degraded' })),
      ]);
      setStats(statsRes.stats || null);
      setUsers(usersRes.users || []);
      setHealth(healthRes);
    } catch (err) {
      toast.error(parseApiError(err).message, 'Admin Overview Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalAiRequests =
    (stats?.aiUsage?.total_resumes || 0) +
    (stats?.aiUsage?.total_summaries || 0) +
    (stats?.aiUsage?.total_chat_queries || 0);

  const engagementSeries = useMemo(
    () => [
      {
        label: 'Students',
        primary: stats?.users?.students || 0,
        secondary: stats?.users?.instructors || 0,
        primaryLabel: 'Students',
        secondaryLabel: 'Instructors',
      },
      {
        label: 'Courses',
        primary: stats?.courses || 0,
        secondary: stats?.users?.admins || 0,
        primaryLabel: 'Courses',
        secondaryLabel: 'Admins',
      },
      {
        label: 'Sessions',
        primary: stats?.attendance?.total_sessions || 0,
        secondary: stats?.attendance?.active_sessions || 0,
        primaryLabel: 'Total Sessions',
        secondaryLabel: 'Active',
      },
      {
        label: 'Resumes',
        primary: stats?.aiUsage?.total_resumes || 0,
        secondary: stats?.aiUsage?.total_summaries || 0,
        primaryLabel: 'LaTeX CVs',
        secondaryLabel: 'Summaries',
      },
      {
        label: 'AI Chats',
        primary: stats?.aiUsage?.total_chat_queries || 0,
        secondary: totalAiRequests,
        primaryLabel: 'Chat Queries',
        secondaryLabel: 'All AI Calls',
      },
    ],
    [stats, totalAiRequests]
  );

  const filteredUsers = useMemo(() => {
    return users
      .filter((u) => (roleFilter === 'all' ? true : u.role === roleFilter))
      .filter((u) => {
        if (!userSearch.trim()) return true;
        const q = userSearch.toLowerCase();
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.universityId || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [users, roleFilter, userSearch]);

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton lines={2} />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <CardSkeleton lines={2} />
          <CardSkeleton lines={2} />
          <CardSkeleton lines={2} />
          <CardSkeleton lines={2} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Header matching Week 05 Admin Overview */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
            Administration · System Overview
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
            Welcome back,{' '}
            <span className="italic text-[#1A4D3B]">
              {getDisplayFirstName(user?.fullName, 'admin')}.
            </span>
          </h1>
          <p className="text-sm text-[#5A655F] mt-1">
            Here is the latest live activity across the Campulse platform.
          </p>
        </div>

        <Link
          to="/admin/people"
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white text-xs font-semibold transition self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4 text-[#DCBC6D]" />
          <span>Manage directory</span>
        </Link>
      </div>

      {/* 4 Admin KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Users',
            value: stats?.users?.total ?? 0,
            sub: `${stats?.users?.students ?? 0} students · ${stats?.users?.instructors ?? 0} faculty`,
            icon: Users,
          },
          {
            label: 'Active Courses',
            value: stats?.courses ?? 0,
            sub: 'registered offerings',
            icon: BookOpen,
          },
          {
            label: 'Sessions Logged',
            value: stats?.attendance?.total_sessions ?? 0,
            sub: `${stats?.attendance?.active_sessions ?? 0} live right now`,
            icon: CalendarCheck,
          },
          {
            label: 'AI Requests',
            value: totalAiRequests,
            sub: `${stats?.aiUsage?.total_summaries ?? 0} summaries · ${stats?.aiUsage?.total_resumes ?? 0} CVs`,
            icon: Sparkles,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="campulse-card p-5">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#7D8781]">
                  {kpi.label}
                </p>
                <div className="w-8 h-8 rounded-xl bg-[#F2F8F5] text-[#1A4D3B] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="font-serif text-4xl text-[#112A21] mt-3">{kpi.value}</p>
              <p className="text-xs text-[#6E7872] mt-1">{kpi.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Platform Activity + System Health */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 campulse-card p-6 space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
                Platform Activity
              </p>
              <h2 className="font-serif text-2xl text-[#112A21]">Live platform metrics</h2>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[#5A655F]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#1A4D3B]" />
                Primary
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-[#D6B86C]" />
                Secondary
              </span>
            </div>
          </div>

          <DailyEngagementChart series={engagementSeries} />
        </div>

        {/* System Health Card (matches Week 05 "All services operational") */}
        <div className="lg:col-span-5 campulse-card p-6 space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
                System Health
              </p>
              <h2 className="font-serif text-2xl text-[#112A21]">
                {health?.status === 'operational'
                  ? 'All services operational'
                  : 'Telemetry check'}
              </h2>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                health?.status === 'operational'
                  ? 'bg-[#E6F2EC] text-[#1A4D3B]'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  health?.status === 'operational' ? 'bg-emerald-600' : 'bg-amber-500'
                }`}
              />
              {health?.status === 'operational' ? 'Healthy' : 'Degraded'}
            </span>
          </div>

          <div className="divide-y divide-[#EFECE5] text-xs">
            {[
              {
                name: 'Application API',
                sub: 'Express REST + JWT Auth',
                metric: health?.status === 'operational' ? 'Online' : 'Check',
                ok: health?.status === 'operational',
              },
              {
                name: 'PostgreSQL database',
                sub: health?.database?.database || 'Supabase Pooler',
                metric: health?.database?.latencyMs != null ? `${health.database.latencyMs} ms` : '—',
                ok: Boolean(health?.database?.connected),
              },
              {
                name: 'WebSocket attendance',
                sub: 'Socket.io real-time engine',
                metric: socketConnected ? 'Connected' : 'Syncing',
                ok: socketConnected,
              },
              {
                name: 'AI inference services',
                sub: 'OpenRouter + Fallback Pipeline',
                metric: 'Ready',
                ok: true,
              },
            ].map((svc) => (
              <div key={svc.name} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      svc.ok ? 'bg-emerald-600' : 'bg-amber-500'
                    }`}
                  />
                  <div>
                    <p className="font-semibold text-[#16261F]">{svc.name}</p>
                    <p className="text-[11px] text-[#7D8781]">{svc.sub}</p>
                  </div>
                </div>
                <span className="font-mono text-[11px] font-semibold text-[#45544C]">
                  {svc.metric}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-[#EFECE5] flex justify-end">
            <Link
              to="/admin/system"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A4D3B] hover:underline"
            >
              <span>Open system console</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>

      {/* User Directory Preview */}
      <div className="campulse-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
              User Directory
            </p>
            <h2 className="font-serif text-2xl text-[#112A21]">Recently registered accounts</h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8A938E] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Find a user..."
                className="pl-8 pr-3 py-1.5 rounded-xl border border-[#DDD7C9] bg-[#F8F6F1] text-xs focus:outline-none focus:bg-white focus:border-[#1A4D3B]"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-xl border border-[#DDD7C9] bg-white px-3 py-1.5 text-xs font-semibold text-[#16261F]"
            >
              <option value="all">All users</option>
              <option value="student">Students</option>
              <option value="instructor">Instructors</option>
              <option value="admin">Admins</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EAE6DC] text-[10.5px] uppercase tracking-[0.14em] text-[#7D8781]">
                <th className="py-3 pr-4">User</th>
                <th className="py-3 pr-4">Role</th>
                <th className="py-3 pr-4">Department</th>
                <th className="py-3 text-right">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] text-xs">
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-[#FAF9F5]">
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-[#EAE6DC] text-[#112A21] font-semibold text-[11px] flex items-center justify-center shrink-0">
                        {getInitials(u.fullName)}
                      </div>
                      <div>
                        <p className="font-semibold text-[#16261F]">{u.fullName}</p>
                        <p className="text-[11px] text-[#7D8781]">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4">
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#F4F2EC] border border-[#E2DDD1] text-[11px] font-semibold capitalize text-[#16261F]">
                      {u.role}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-[#5A655F]">
                    {u.department || '—'} {u.section ? `· ${u.section}` : ''}
                  </td>
                  <td className="py-3 text-right text-[#7D8781]">
                    {formatRelativeTime(u.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pt-2 border-t border-[#EFECE5] flex justify-end">
          <Link
            to="/admin/people"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A4D3B] hover:underline"
          >
            <span>View all users</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
