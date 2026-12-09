import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Upload,
  FileText,
  Sparkles,
  Trash2,
  ExternalLink,
  Sigma,
  BookmarkCheck,
  Tag,
} from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { summarizerApi, userApi, parseApiError } from '../../services/api';
import { validateLectureFile } from '../../utils/validation';
import { formatShortDate } from '../../utils/format';
import EmptyState from '../../components/ui/EmptyState';
import { CardSkeleton, Spinner } from '../../components/ui/LoadingState';

export default function StudentStudyHubPage() {
  const { toast, confirm } = useToast();

  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState([]);
  const [history, setHistory] = useState([]);
  const [activeSummary, setActiveSummary] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Upload form
  const [selectedFile, setSelectedFile] = useState(null);
  const [courseId, setCourseId] = useState('');
  const [fileError, setFileError] = useState('');
  const [uploading, setUploading] = useState(false);

  const loadHub = useCallback(async () => {
    try {
      const [profileRes, histRes] = await Promise.all([
        userApi.getProfile(),
        summarizerApi.getHistory(),
      ]);
      setCourses(profileRes.courses || []);
      const list = histRes.summaries || [];
      setHistory(list);
      if (list.length > 0 && !activeSummary) {
        const detail = await summarizerApi.getById(list[0].id);
        setActiveSummary(detail.summary);
      }
    } catch (err) {
      toast.error(parseApiError(err).message, 'Study Hub Load Error');
    } finally {
      setLoading(false);
    }
  }, [activeSummary, toast]);

  useEffect(() => {
    loadHub();
  }, [loadHub]);

  const handleFileChange = (file) => {
    setFileError('');
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const err = validateLectureFile(file);
    if (err) {
      setFileError(err);
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    const err = validateLectureFile(selectedFile);
    if (err) {
      setFileError(err);
      return;
    }

    setUploading(true);
    try {
      const res = await summarizerApi.upload(selectedFile, courseId || undefined);
      toast.success(
        `Extracted ${res.definitions?.length || 0} definitions and ${res.formulas?.length || 0} formulas from ${res.originalFilename}.`,
        'Lecture Summarized'
      );
      setSelectedFile(null);
      setActiveSummary({
        id: res.summaryId,
        originalFilename: res.originalFilename,
        fileUrl: res.fileUrl,
        summaryMarkdown: res.summaryMarkdown,
        definitions: res.definitions || [],
        formulas: res.formulas || [],
        concepts: res.concepts || [],
        createdAt: res.createdAt,
        provider: res.provider,
      });
      const histRes = await summarizerApi.getHistory();
      setHistory(histRes.summaries || []);
    } catch (err) {
      toast.error(parseApiError(err, 'Failed to analyze lecture file').message, 'Upload Error');
    } finally {
      setUploading(false);
    }
  };

  const openSummary = async (summaryId) => {
    setLoadingDetail(true);
    try {
      const res = await summarizerApi.getById(summaryId);
      setActiveSummary(res.summary);
    } catch (err) {
      toast.error(parseApiError(err).message, 'Load Summary Failed');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleDelete = async (summaryId, filename) => {
    const ok = await confirm({
      title: 'Delete study summary?',
      description: `This will permanently remove the extracted notes for "${filename}" from your Study Hub.`,
      confirmLabel: 'Delete Summary',
      tone: 'danger',
    });
    if (!ok) return;

    try {
      await summarizerApi.remove(summaryId);
      toast.success('Lecture summary removed.', 'Deleted');
      const nextHistory = history.filter((h) => h.id !== summaryId);
      setHistory(nextHistory);
      if (activeSummary?.id === summaryId) {
        if (nextHistory.length > 0) {
          openSummary(nextHistory[0].id);
        } else {
          setActiveSummary(null);
        }
      }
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
      {/* Header matching Week 05 Study Hub */}
      <div>
        <div className="w-11 h-11 rounded-2xl bg-[#E6F2EC] border border-[#CFE4D8] text-[#1A4D3B] flex items-center justify-center mb-3">
          <BookOpen className="w-5 h-5" />
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
          Campulse · Study Hub
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
          Study with <span className="italic text-[#1A4D3B]">more direction.</span>
        </h1>
        <p className="text-sm text-[#5A655F] mt-1.5 max-w-2xl">
          Upload lecture slides or notes (.pdf, .pptx, .txt, .md) to automatically extract concise revision summaries, definitions, and mathematical formulas.
        </p>
      </div>

      {/* Upload Box */}
      <form onSubmit={handleUpload} className="campulse-card p-6 space-y-4">
        <div className="grid lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-6">
            <label className="block text-xs font-semibold uppercase tracking-[0.08em] text-[#45544C] mb-1.5">
              Lecture Material (PDF, PPTX, TXT, MD · Max 15 MB)
            </label>
            <label
              htmlFor="lecture-file-input"
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border-2 border-dashed cursor-pointer transition ${
                fileError
                  ? 'border-red-300 bg-red-50/50'
                  : selectedFile
                  ? 'border-[#1A4D3B] bg-[#F2F8F5]'
                  : 'border-[#D8D2C5] bg-[#F8F6F1] hover:border-[#1A4D3B]/60'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Upload className="w-4 h-4 text-[#1A4D3B] shrink-0" />
                <span className="text-sm text-[#16261F] truncate">
                  {selectedFile
                    ? `${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)`
                    : 'Choose a lecture file to analyze...'}
                </span>
              </div>
              <span className="text-xs font-semibold text-[#1A4D3B] shrink-0">Browse</span>
              <input
                id="lecture-file-input"
                type="file"
                accept=".pdf,.pptx,.txt,.md"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
              />
            </label>
            {fileError && <p className="mt-1.5 text-xs text-red-700 font-medium">{fileError}</p>}
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="summary-course"
              className="block text-xs font-semibold uppercase tracking-[0.08em] text-[#45544C] mb-1.5"
            >
              Link to Course (Optional)
            </label>
            <select
              id="summary-course"
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="w-full rounded-xl border border-[#DDD7C9] bg-white px-3.5 py-3 text-sm text-[#16261F] focus:outline-none focus:border-[#1A4D3B]"
            >
              <option value="">General Study Material</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.courseCode} — {c.courseTitle}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <button
              type="submit"
              disabled={uploading}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer"
            >
              {uploading ? (
                <>
                  <Spinner size="sm" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-[#DCBC6D]" />
                  <span>Generate Study Guide</span>
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Split Workspace: Saved History + Active Study Guide */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 campulse-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
              Your Study History
            </p>
            <span className="text-xs font-semibold text-[#1A4D3B]">{history.length}</span>
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-[#6E7872] py-6 text-center">
              Upload your first lecture document above to build your personal revision library.
            </p>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {history.map((item) => {
                const isSelected = activeSummary?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-xl border flex items-start justify-between gap-2 transition ${
                      isSelected
                        ? 'bg-[#112A21] text-white border-[#112A21]'
                        : 'bg-[#F8F6F1] hover:bg-[#F2F8F5] text-[#16261F] border-[#EAE6DC]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => openSummary(item.id)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="flex items-center gap-1.5">
                        <FileText
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-[#DCBC6D]' : 'text-[#1A4D3B]'
                          }`}
                        />
                        <p className="text-xs font-semibold truncate">{item.originalFilename}</p>
                      </div>
                      <p
                        className={`text-[10.5px] mt-1 ${
                          isSelected ? 'text-[#9EB6AC]' : 'text-[#7D8781]'
                        }`}
                      >
                        {item.courseCode ? `${item.courseCode} · ` : ''}
                        {formatShortDate(item.createdAt)}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id, item.originalFilename)}
                      title="Delete summary"
                      className={`p-1.5 rounded-lg transition cursor-pointer ${
                        isSelected
                          ? 'text-[#B5C9C0] hover:text-red-300 hover:bg-white/10'
                          : 'text-[#8A938E] hover:text-red-700 hover:bg-red-50'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-8">
          {loadingDetail ? (
            <CardSkeleton lines={6} />
          ) : !activeSummary ? (
            <EmptyState
              icon={Sparkles}
              title="Ready to turn slides into clarity"
              description="Upload a lecture PDF, PPTX, TXT, or Markdown file to view structured revision notes, definitions, and formulas here."
            />
          ) : (
            <div className="campulse-card p-6 sm:p-7 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#EFECE5]">
                <div>
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#1A4D3B]">
                    Extracted Revision Guide
                  </p>
                  <h2 className="font-serif text-3xl text-[#112A21] mt-0.5 break-all">
                    {activeSummary.originalFilename}
                  </h2>
                  <p className="text-xs text-[#7D8781] mt-1">
                    Created {formatShortDate(activeSummary.createdAt)}
                  </p>
                </div>
                {activeSummary.fileUrl && (
                  <a
                    href={activeSummary.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DDD7C9] bg-white hover:bg-[#F8F6F1] text-xs font-semibold text-[#16261F] shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#1A4D3B]" />
                    <span>Open Source File</span>
                  </a>
                )}
              </div>

              {/* Condensed Summary */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-[0.14em] text-[#45544C] mb-2">
                  Condensed Study Notes
                </h3>
                <div className="p-4 rounded-2xl bg-[#F8F6F1] border border-[#EAE6DC] text-sm text-[#16261F] whitespace-pre-wrap leading-relaxed">
                  {activeSummary.summaryMarkdown}
                </div>
              </div>

              {/* Definitions */}
              {Array.isArray(activeSummary.definitions) && activeSummary.definitions.length > 0 && (
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#45544C] mb-3">
                    <BookmarkCheck className="w-4 h-4 text-[#1A4D3B]" />
                    <span>Key Definitions ({activeSummary.definitions.length})</span>
                  </h3>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {activeSummary.definitions.map((def, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-white border border-[#E6E2D8]"
                      >
                        <p className="text-xs font-bold text-[#1A4D3B]">{def.term}</p>
                        <p className="text-xs text-[#4C5A53] mt-1 leading-relaxed">
                          {def.definition}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Formulas */}
              {Array.isArray(activeSummary.formulas) && activeSummary.formulas.length > 0 && (
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#45544C] mb-3">
                    <Sigma className="w-4 h-4 text-[#1A4D3B]" />
                    <span>Extracted Formulas ({activeSummary.formulas.length})</span>
                  </h3>
                  <div className="space-y-2">
                    {activeSummary.formulas.map((f, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-[#112A21] text-[#FDFCFA] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <span className="text-xs font-medium text-[#DCBC6D]">
                          {f.name || `Formula ${idx + 1}`}
                        </span>
                        <code className="font-mono text-xs text-white break-all">
                          {f.expression}
                        </code>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Concepts */}
              {Array.isArray(activeSummary.concepts) && activeSummary.concepts.length > 0 && (
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#45544C] mb-2.5">
                    <Tag className="w-3.5 h-3.5 text-[#1A4D3B]" />
                    <span>Core Concepts</span>
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {activeSummary.concepts.map((concept, idx) => (
                      <span
                        key={idx}
                        className="px-3 py-1 rounded-full bg-[#F2F8F5] border border-[#DCEBE3] text-xs font-medium text-[#1A4D3B]"
                      >
                        {concept}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
