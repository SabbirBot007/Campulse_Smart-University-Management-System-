import { useCallback, useEffect, useMemo, useState } from 'react';
import { Users, Search, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { adminApi, parseApiError } from '../../services/api';
import { formatShortDate, getInitials } from '../../utils/format';
import { CardSkeleton, Spinner } from '../../components/ui/LoadingState';

export default function AdminPeoplePage() {
  const { user: currentUser } = useAuth();
  const { toast, confirm } = useToast();

  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState([]);
  const [roleTab, setRoleTab] = useState('all');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState(null);

  const loadUsers = useCallback(async () => {
    try {
      const res = await adminApi.listUsers();
      setUsers(res.users || []);
    } catch (err) {
      toast.error(parseApiError(err).message, 'Directory Load Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleRoleChange = async (targetUser, nextRole) => {
    if (targetUser.role === nextRole) return;
    const ok = await confirm({
      title: `Change role for ${targetUser.fullName}?`,
      description: `This will update ${targetUser.email} from "${targetUser.role}" to "${nextRole}" and immediately change their RBAC portal access.`,
      confirmLabel: 'Update Role',
    });
    if (!ok) return;

    setUpdatingId(targetUser.id);
    try {
      await adminApi.updateUserRole(targetUser.id, nextRole);
      toast.success(`${targetUser.fullName} is now assigned the ${nextRole} role.`, 'Role Updated');
      setUsers((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, role: nextRole } : u))
      );
    } catch (err) {
      toast.error(parseApiError(err, 'Role update failed').message, 'RBAC Error');
    } finally {
      setUpdatingId(null);
    }
  };

  const filtered = useMemo(() => {
    return users
      .filter((u) => (roleTab === 'all' ? true : u.role === roleTab))
      .filter((u) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.universityId || '').toLowerCase().includes(q) ||
          (u.department || '').toLowerCase().includes(q)
        );
      });
  }, [users, roleTab, search]);

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton lines={2} />
        <CardSkeleton lines={6} />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div>
        <div className="w-11 h-11 rounded-2xl bg-[#E6F2EC] border border-[#CFE4D8] text-[#1A4D3B] flex items-center justify-center mb-3">
          <Users className="w-5 h-5" />
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
          Campulse · People
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
          A connected <span className="italic text-[#1A4D3B]">academic community.</span>
        </h1>
        <p className="text-sm text-[#5A655F] mt-1.5 max-w-2xl">
          Manage student, instructor, and administrator accounts with clear RBAC role permissions and auditability.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="campulse-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-xl bg-[#F4F2EC] border border-[#E6E2D8] self-start">
            {['all', 'student', 'instructor', 'admin'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setRoleTab(tab)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                  roleTab === tab
                    ? 'bg-white text-[#112A21] shadow-xs'
                    : 'text-[#6E7872] hover:text-[#16261F]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#8A938E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, university ID..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DDD7C9] bg-[#F8F6F1] text-xs focus:outline-none focus:bg-white focus:border-[#1A4D3B]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#EAE6DC] text-[10.5px] uppercase tracking-[0.14em] text-[#7D8781]">
                <th className="py-3 pr-4">Account</th>
                <th className="py-3 pr-4">University ID</th>
                <th className="py-3 pr-4">Department</th>
                <th className="py-3 pr-4">Joined</th>
                <th className="py-3 text-right">Assigned Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE5] text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-[#6E7872]">
                    No users match the selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id} className="hover:bg-[#FAF9F5]">
                      <td className="py-3.5 pr-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-[#112A21] text-[#DCBC6D] text-xs font-semibold flex items-center justify-center shrink-0">
                            {getInitials(u.fullName)}
                          </div>
                          <div>
                            <p className="font-semibold text-[#16261F] flex items-center gap-1.5">
                              <span>{u.fullName}</span>
                              {isSelf && (
                                <span className="px-1.5 py-0.5 rounded bg-[#E6F2EC] text-[#1A4D3B] text-[10px] font-bold">
                                  You
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-[#6E7872]">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-[#1A4D3B]">
                        {u.universityId || '—'}
                      </td>
                      <td className="py-3.5 pr-4 text-[#5A655F]">
                        {u.department || '—'} {u.section ? `· Sec ${u.section}` : ''}
                      </td>
                      <td className="py-3.5 pr-4 text-[#7D8781]">
                        {formatShortDate(u.createdAt)}
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {updatingId === u.id && <Spinner size="sm" className="text-[#1A4D3B]" />}
                          <select
                            value={u.role}
                            disabled={updatingId === u.id || isSelf}
                            onChange={(e) => handleRoleChange(u, e.target.value)}
                            aria-label={`Role for ${u.fullName}`}
                            className="rounded-xl border border-[#DDD7C9] bg-white disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-[#16261F] focus:outline-none focus:border-[#1A4D3B]"
                          >
                            <option value="student">Student</option>
                            <option value="instructor">Instructor</option>
                            <option value="admin">Admin</option>
                          </select>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="pt-2 border-t border-[#EFECE5] flex items-center gap-2 text-[11px] text-[#6E7872]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#1A4D3B]" />
          <span>Showing {filtered.length} of {users.length} total institutional accounts.</span>
        </div>
      </div>
    </div>
  );
}
