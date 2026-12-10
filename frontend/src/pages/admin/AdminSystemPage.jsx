import { useCallback, useEffect, useState } from 'react';
import {
  Sparkles,
  RefreshCw,
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  Database,
  X,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { adminApi, healthApi, parseApiError } from '../../services/api';
import { validateRequired } from '../../utils/validation';
import { formatShortDate } from '../../utils/format';
import FormField, { inputBaseClass } from '../../components/ui/FormField';
import { CardSkeleton, Spinner } from '../../components/ui/LoadingState';

export default function AdminSystemPage() {
  const { toast, confirm } = useToast();

  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [entries, setEntries] = useState([]);

  // Knowledge Base Form
  const [editingId, setEditingId] = useState(null);
  const [category, setCategory] = useState('Registrar');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const loadSystem = useCallback(async () => {
    try {
      const [hRes, kbRes] = await Promise.all([
        healthApi.check().catch(() => ({ status: 'degraded' })),
        adminApi.listKnowledge(),
      ]);
      setHealth(hRes);
      setEntries(kbRes.entries || []);
    } catch (err) {
      toast.error(parseApiError(err).message, 'System Console Error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadSystem();
  }, [loadSystem]);

  const recheckHealth = async () => {
    setCheckingHealth(true);
    try {
      const res = await healthApi.check();
      setHealth(res);
      toast.success(
        `API operational · PostgreSQL responded in ${res.database?.latencyMs ?? '—'} ms.`,
        'Health Check Passed'
      );
    } catch (err) {
      toast.error(parseApiError(err).message, 'Health Check Failed');
    } finally {
      setCheckingHealth(false);
    }
  };

  const startEdit = (entry) => {
    setEditingId(entry.id);
    setCategory(entry.category);
    setTitle(entry.title);
    setContent(entry.content);
    setErrors({});
  };

  const resetForm = () => {
    setEditingId(null);
    setCategory('Registrar');
    setTitle('');
    setContent('');
    setErrors({});
  };

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    const next = {
      category: validateRequired(category, 'Category', 2),
      title: validateRequired(title, 'Title', 3),
      content: validateRequired(content, 'Content', 5),
    };
    if (Object.values(next).some(Boolean)) {
      setErrors(next);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      await adminApi.upsertKnowledge({
        ...(editingId ? { id: editingId } : {}),
        category: category.trim(),
        title: title.trim(),
        content: content.trim(),
      });
      toast.success(
        editingId
          ? 'Knowledge base record updated for the Campus AI Assistant.'
          : 'New institutional knowledge entry published.',
        'Knowledge Base Updated'
      );
      resetForm();
      const kbRes = await adminApi.listKnowledge();
      setEntries(kbRes.entries || []);
    } catch (err) {
      const parsed = parseApiError(err, 'Failed to save entry');
      if (Object.keys(parsed.fieldErrors).length > 0) setErrors(parsed.fieldErrors);
      toast.error(parsed.message, 'Save Failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = async (entry) => {
    const ok = await confirm({
      title: 'Delete knowledge base record?',
      description: `Remove "${entry.title}" from NUBTK Campus Assistant context?`,
      confirmLabel: 'Delete Entry',
      tone: 'danger',
    });
    if (!ok) return;

    try {
      await adminApi.deleteKnowledge(entry.id);
      toast.success('Knowledge base entry removed.', 'Deleted');
      setEntries((prev) => prev.filter((e) => e.id !== entry.id));
      if (editingId === entry.id) resetForm();
    } catch (err) {
      toast.error(parseApiError(err).message, 'Delete Failed');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton lines={2} />
        <CardSkeleton lines={5} />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="w-11 h-11 rounded-2xl bg-[#E6F2EC] border border-[#CFE4D8] text-[#1A4D3B] flex items-center justify-center mb-3">
            <Sparkles className="w-5 h-5" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
            Campulse · System &amp; Knowledge Base
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
            A platform you <span className="italic text-[#1A4D3B]">can rely on.</span>
          </h1>
          <p className="text-sm text-[#5A655F] mt-1.5 max-w-2xl">
            Monitor live PostgreSQL &amp; API health and curate institutional knowledge entries that ground the Campus AI Assistant.
          </p>
        </div>

        <button
          type="button"
          onClick={recheckHealth}
          disabled={checkingHealth}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F8F6F1] border border-[#DDD7C9] text-xs font-semibold text-[#16261F] self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#1A4D3B] ${checkingHealth ? 'animate-spin' : ''}`} />
          <span>Run Health Check</span>
        </button>
      </div>

      {/* Live Telemetry Banner */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="campulse-card p-5 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#E6F2EC] text-[#1A4D3B] flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7D8781]">
              API Service
            </p>
            <p className="text-sm font-bold text-[#112A21] capitalize">
              {health?.status || 'Unknown'}
            </p>
          </div>
        </div>

        <div className="campulse-card p-5 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#E6F2EC] text-[#1A4D3B] flex items-center justify-center">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7D8781]">
              PostgreSQL Latency
            </p>
            <p className="text-sm font-bold font-mono text-[#112A21]">
              {health?.database?.latencyMs != null ? `${health.database.latencyMs} ms` : 'Unavailable'}
            </p>
          </div>
        </div>

        <div className="campulse-card p-5 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-[#E6F2EC] text-[#1A4D3B] flex items-center justify-center">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7D8781]">
              Knowledge Entries
            </p>
            <p className="text-sm font-bold text-[#112A21]">{entries.length} institutional docs</p>
          </div>
        </div>
      </div>

      {/* Knowledge Base Split Editor + List */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSaveEntry} noValidate className="lg:col-span-5 campulse-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-2xl text-[#112A21]">
              {editingId ? 'Edit Knowledge Entry' : 'Add Knowledge Entry'}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 text-xs text-[#6E7872] hover:text-[#16261F] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}
          </div>

          <FormField label="Category" htmlFor="kb-cat" error={errors.category} required>
            <input
              id="kb-cat"
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Registrar, Calendar, Navigation, Administrative..."
              className={inputBaseClass(Boolean(errors.category))}
            />
          </FormField>

          <FormField label="Entry Title" htmlFor="kb-title" error={errors.title} required>
            <input
              id="kb-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Library Extended Exam Hours"
              className={inputBaseClass(Boolean(errors.title))}
            />
          </FormField>

          <FormField label="Institutional Details" htmlFor="kb-content" error={errors.content} required>
            <textarea
              id="kb-content"
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Provide authoritative details used by the AI Campus Assistant to answer student questions..."
              className={inputBaseClass(Boolean(errors.content))}
            />
          </FormField>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
          >
            {saving ? <Spinner size="sm" /> : <Plus className="w-4 h-4 text-[#DCBC6D]" />}
            <span>{editingId ? 'Update Entry' : 'Publish to Knowledge Base'}</span>
          </button>
        </form>

        <div className="lg:col-span-7 campulse-card p-6 space-y-4">
          <h2 className="font-serif text-2xl text-[#112A21]">
            Institutional Knowledge Base ({entries.length})
          </h2>

          <div className="space-y-3">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="p-4 rounded-xl bg-[#F8F6F1] border border-[#EAE6DC] space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-block px-2 py-0.5 rounded-full bg-white border border-[#E2DDD1] text-[10px] font-semibold uppercase tracking-wider text-[#1A4D3B]">
                      {entry.category}
                    </span>
                    <h3 className="text-sm font-bold text-[#112A21] mt-1">{entry.title}</h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(entry)}
                      className="p-1.5 rounded-lg text-[#5A655F] hover:text-[#1A4D3B] hover:bg-white transition cursor-pointer"
                      aria-label="Edit knowledge entry"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteEntry(entry)}
                      className="p-1.5 rounded-lg text-[#5A655F] hover:text-red-700 hover:bg-red-50 transition cursor-pointer"
                      aria-label="Delete knowledge entry"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[#4C5A53] leading-relaxed">{entry.content}</p>
                <p className="text-[10.5px] text-[#8A938E]">
                  Updated {formatShortDate(entry.updatedAt)}
                  {entry.updatedByName ? ` by ${entry.updatedByName}` : ''}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
