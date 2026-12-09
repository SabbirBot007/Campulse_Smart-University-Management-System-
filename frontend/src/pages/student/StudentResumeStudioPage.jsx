import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Sparkles,
  Download,
  Save,
  Trash2,
  Plus,
  Code2,
  SlidersHorizontal,
  CheckCircle2,
  AlertCircle,
  Play,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { cvApi, parseApiError } from '../../services/api';
import { validateLatexBasic, validateRequired } from '../../utils/validation';
import { formatShortDate } from '../../utils/format';
import FormField, { inputBaseClass } from '../../components/ui/FormField';
import { CardSkeleton, Spinner } from '../../components/ui/LoadingState';

function parseLatexPreview(source = '') {
  if (!source) return [];
  const bodyMatch = source.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
  const body = bodyMatch ? bodyMatch[1] : source;
  return body
    .replace(/\\section\*?\{([^}]+)\}/g, '\n@@SECTION@@$1\n')
    .replace(/\\textbf\{([^}]+)\}/g, '$1')
    .replace(/\\LARGE\s*/g, '')
    .replace(/\\item\s*/g, '• ')
    .replace(/\\begin\{[^}]+\}(\[[^\]]*\])?/g, '')
    .replace(/\\end\{[^}]+\}/g, '')
    .replace(/\\\\(\[[^\]]*\])?/g, '\n')
    .replace(/\\textbar\{\}/g, ' | ')
    .replace(/\\hfill/g, ' — ')
    .replace(/\\([&%$#_{}])/g, '$1')
    .replace(/[{}]/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

export default function StudentResumeStudioPage() {
  const { user } = useAuth();
  const { toast, confirm } = useToast();

  const [loading, setLoading] = useState(true);
  const [resumes, setResumes] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [editorMode, setEditorMode] = useState('form'); // 'form' | 'latex'

  // Structured CV Form State
  const [title, setTitle] = useState('');
  const [fullName, setFullName] = useState('');
  const [degree, setDegree] = useState('B.Sc. in Computer Science & Engineering');
  const [institution, setInstitution] = useState(
    'Northern University of Business & Technology Khulna'
  );
  const [gradYear, setGradYear] = useState('2023 – Present');
  const [cgpa, setCgpa] = useState('3.82');
  const [skillsText, setSkillsText] = useState(
    'React.js, Node.js, Express.js, PostgreSQL, Socket.io, Tailwind CSS, Git'
  );
  const [projectTitle, setProjectTitle] = useState('Campulse Smart University Management System');
  const [projectDesc, setProjectDesc] = useState(
    'Engineered a full-stack academic platform with real-time WebSocket attendance tracking, AI lecture summarization, and LaTeX PDF resume compilation.'
  );
  const [rawPrompt, setRawPrompt] = useState('');

  // LaTeX + Compile State
  const [latexSource, setLatexSource] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [compileErrors, setCompileErrors] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [compiling, setCompiling] = useState(false);

  const hydrateFromResume = useCallback((r) => {
    setActiveId(r.id);
    setTitle(r.title || '');
    setLatexSource(r.latexSource || '');
    setPdfUrl(r.pdfUrl || '');
    setCompileErrors([]);
    const sd = r.structuredData || {};
    if (sd.fullName) setFullName(sd.fullName);
    if (Array.isArray(sd.education) && sd.education[0]) {
      setDegree(sd.education[0].degree || '');
      setInstitution(sd.education[0].institution || '');
      setGradYear(sd.education[0].year || '');
      setCgpa(sd.education[0].cgpa || '');
    }
    if (Array.isArray(sd.skills) && sd.skills.length > 0) {
      setSkillsText(sd.skills.map((s) => (typeof s === 'string' ? s : s.name)).join(', '));
    }
    if (Array.isArray(sd.projects) && sd.projects[0]) {
      setProjectTitle(sd.projects[0].title || sd.projects[0].name || '');
      setProjectDesc(sd.projects[0].description || '');
    }
    setRawPrompt(sd.rawPrompt || '');
  }, []);

  const loadResumes = useCallback(async () => {
    try {
      const res = await cvApi.list();
      const list = res.resumes || [];
      setResumes(list);
      if (list.length > 0) {
        const detail = await cvApi.getById(list[0].id);
        hydrateFromResume(detail.resume);
      } else {
        setFullName(user?.fullName || '');
        setTitle(`${user?.fullName || 'Student'} - Internship Resume`);
        if (user?.profileMetadata?.cgpa) setCgpa(user.profileMetadata.cgpa);
        if (Array.isArray(user?.profileMetadata?.skills) && user.profileMetadata.skills.length > 0) {
          setSkillsText(user.profileMetadata.skills.join(', '));
        }
      }
    } catch (err) {
      toast.error(parseApiError(err).message, 'Resume Studio Load Error');
    } finally {
      setLoading(false);
    }
  }, [hydrateFromResume, toast, user]);

  useEffect(() => {
    loadResumes();
  }, [loadResumes]);

  const openResume = async (id) => {
    try {
      const res = await cvApi.getById(id);
      hydrateFromResume(res.resume);
    } catch (err) {
      toast.error(parseApiError(err).message, 'Could not load resume');
    }
  };

  const resetNewDraft = () => {
    setActiveId(null);
    setTitle(`${user?.fullName || 'Student'} - Software Engineering CV`);
    setFullName(user?.fullName || '');
    setLatexSource('');
    setPdfUrl('');
    setCompileErrors([]);
    setEditorMode('form');
  };

  const buildStructuredPayload = () => ({
    title: title.trim() || `${fullName || user?.fullName} - Resume`,
    fullName: fullName.trim() || user?.fullName || 'Student',
    education: [
      {
        degree: degree.trim(),
        institution: institution.trim(),
        year: gradYear.trim(),
        cgpa: cgpa.trim(),
      },
    ],
    skills: skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    projects: projectTitle.trim()
      ? [{ title: projectTitle.trim(), description: projectDesc.trim() }]
      : [],
    rawPrompt: rawPrompt.trim(),
  });

  const handleGenerate = async (e) => {
    e.preventDefault();
    const titleErr = validateRequired(title, 'Resume title', 2);
    if (titleErr) {
      toast.warning(titleErr, 'Validation');
      return;
    }

    setGenerating(true);
    setCompileErrors([]);
    try {
      const payload = buildStructuredPayload();
      const res = await cvApi.generate(payload);
      setActiveId(res.resumeId);
      setLatexSource(res.latexSource);
      setPdfUrl('');
      toast.success(
        `LaTeX draft generated (${res.provider}). You can now preview, edit, and compile to PDF.`,
        'LaTeX Generated'
      );
      const listRes = await cvApi.list();
      setResumes(listRes.resumes || []);
    } catch (err) {
      toast.error(parseApiError(err, 'Failed to generate resume').message, 'Generation Error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = async () => {
    if (!activeId) {
      toast.warning('Generate your LaTeX draft first before saving updates.', 'No Active Draft');
      return;
    }
    const latexErr = validateLatexBasic(latexSource);
    if (latexErr) {
      toast.warning(latexErr, 'LaTeX Validation');
      return;
    }

    setSaving(true);
    try {
      await cvApi.update(activeId, {
        title: title.trim(),
        structuredData: buildStructuredPayload(),
        latexSource,
      });
      toast.success('Resume draft saved to PostgreSQL.', 'Draft Saved');
      const listRes = await cvApi.list();
      setResumes(listRes.resumes || []);
    } catch (err) {
      toast.error(parseApiError(err, 'Could not save draft').message, 'Save Failed');
    } finally {
      setSaving(false);
    }
  };

  const handleCompile = async () => {
    if (!activeId) {
      toast.warning('Generate a LaTeX draft first so it can be compiled to PDF.', 'No Draft Yet');
      return;
    }
    setCompiling(true);
    setCompileErrors([]);
    try {
      const res = await cvApi.compile({
        resumeId: activeId,
        latexSource,
      });
      setPdfUrl(res.pdfUrl);
      toast.success('LaTeX validated and compiled into a downloadable PDF!', 'PDF Ready');
      const listRes = await cvApi.list();
      setResumes(listRes.resumes || []);
    } catch (err) {
      const parsed = parseApiError(err, 'LaTeX compilation failed');
      if (Array.isArray(parsed.details)) {
        setCompileErrors(parsed.details);
      }
      toast.error(parsed.message, 'LaTeX Compiler');
    } finally {
      setCompiling(false);
    }
  };

  const handleDelete = async (id, label) => {
    const ok = await confirm({
      title: 'Delete saved resume?',
      description: `Are you sure you want to permanently delete "${label}"?`,
      confirmLabel: 'Delete Resume',
      tone: 'danger',
    });
    if (!ok) return;

    try {
      await cvApi.remove(id);
      toast.success('Resume deleted.', 'Removed');
      const nextList = resumes.filter((r) => r.id !== id);
      setResumes(nextList);
      if (activeId === id) {
        if (nextList.length > 0) openResume(nextList[0].id);
        else resetNewDraft();
      }
    } catch (err) {
      toast.error(parseApiError(err).message, 'Delete Failed');
    }
  };

  const previewLines = useMemo(() => parseLatexPreview(latexSource), [latexSource]);

  if (loading) {
    return (
      <div className="space-y-6">
        <CardSkeleton lines={2} />
        <CardSkeleton lines={6} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header matching Week 05 Resume Studio */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="w-11 h-11 rounded-2xl bg-[#E6F2EC] border border-[#CFE4D8] text-[#1A4D3B] flex items-center justify-center mb-3">
            <FileText className="w-5 h-5" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
            Campulse · Resume Studio
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
            Present your <span className="italic text-[#1A4D3B]">best work.</span>
          </h1>
          <p className="text-sm text-[#5A655F] mt-1.5 max-w-2xl">
            Shape your academic experience into a LaTeX-powered résumé with AI generation, manual{' '}
            <code className="font-mono text-xs bg-[#EAE6DC] px-1.5 py-0.5 rounded">.tex</code>{' '}
            editing, syntax validation, and instant PDF compilation.
          </p>
        </div>

        <button
          type="button"
          onClick={resetNewDraft}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#F8F6F1] border border-[#DDD7C9] text-xs font-semibold text-[#16261F] self-start cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[#1A4D3B]" />
          <span>New Resume Draft</span>
        </button>
      </div>

      {/* Saved Resumes Bar */}
      {resumes.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {resumes.map((r) => {
            const active = r.id === activeId;
            return (
              <div
                key={r.id}
                className={`inline-flex items-center gap-2 pl-3.5 pr-2 py-2 rounded-xl border text-xs shrink-0 transition ${
                  active
                    ? 'bg-[#112A21] text-white border-[#112A21]'
                    : 'bg-white text-[#16261F] border-[#E2DDD1] hover:border-[#1A4D3B]/40'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openResume(r.id)}
                  className="font-medium cursor-pointer"
                >
                  {r.title}
                </button>
                <span className={`text-[10px] ${active ? 'text-[#9EB6AC]' : 'text-[#8A938E]'}`}>
                  {formatShortDate(r.updatedAt)}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(r.id, r.title)}
                  className={`p-1 rounded-md cursor-pointer ${
                    active ? 'hover:bg-white/10 text-[#B5C9C0]' : 'hover:bg-red-50 text-[#8A938E] hover:text-red-700'
                  }`}
                  aria-label="Delete resume"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Dual-Pane Studio */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Structured Form OR Raw LaTeX Source */}
        <div className="lg:col-span-6 campulse-card p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#EFECE5]">
            <div className="inline-flex p-1 rounded-xl bg-[#F4F2EC] border border-[#E6E2D8]">
              <button
                type="button"
                onClick={() => setEditorMode('form')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  editorMode === 'form'
                    ? 'bg-white text-[#112A21] shadow-xs'
                    : 'text-[#6E7872] hover:text-[#16261F]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Guided Builder</span>
              </button>
              <button
                type="button"
                onClick={() => setEditorMode('latex')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  editorMode === 'latex'
                    ? 'bg-white text-[#112A21] shadow-xs'
                    : 'text-[#6E7872] hover:text-[#16261F]'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span>LaTeX Source (.tex)</span>
              </button>
            </div>

            {activeId && (
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#DDD7C9] bg-white hover:bg-[#F8F6F1] text-xs font-semibold text-[#16261F] cursor-pointer"
              >
                {saving ? <Spinner size="sm" /> : <Save className="w-3.5 h-3.5 text-[#1A4D3B]" />}
                <span>Save</span>
              </button>
            )}
          </div>

          {editorMode === 'form' ? (
            <form onSubmit={handleGenerate} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3.5">
                <FormField label="Resume Title" htmlFor="cv-title" required>
                  <input
                    id="cv-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Software Engineering Intern CV"
                    className={inputBaseClass(false)}
                  />
                </FormField>
                <FormField label="Full Name" htmlFor="cv-name" required>
                  <input
                    id="cv-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={inputBaseClass(false)}
                  />
                </FormField>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <FormField label="Degree Program" htmlFor="cv-degree">
                  <input
                    id="cv-degree"
                    type="text"
                    value={degree}
                    onChange={(e) => setDegree(e.target.value)}
                    className={inputBaseClass(false)}
                  />
                </FormField>
                <FormField label="Institution" htmlFor="cv-inst">
                  <input
                    id="cv-inst"
                    type="text"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    className={inputBaseClass(false)}
                  />
                </FormField>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <FormField label="Timeline" htmlFor="cv-year">
                  <input
                    id="cv-year"
                    type="text"
                    value={gradYear}
                    onChange={(e) => setGradYear(e.target.value)}
                    className={inputBaseClass(false)}
                  />
                </FormField>
                <FormField label="CGPA" htmlFor="cv-cgpa">
                  <input
                    id="cv-cgpa"
                    type="text"
                    value={cgpa}
                    onChange={(e) => setCgpa(e.target.value)}
                    className={inputBaseClass(false)}
                  />
                </FormField>
              </div>

              <FormField label="Technical Skills (Comma-Separated)" htmlFor="cv-skills">
                <input
                  id="cv-skills"
                  type="text"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  className={inputBaseClass(false)}
                />
              </FormField>

              <FormField label="Featured Project Title" htmlFor="cv-proj-title">
                <input
                  id="cv-proj-title"
                  type="text"
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  className={inputBaseClass(false)}
                />
              </FormField>

              <FormField label="Project Impact Description" htmlFor="cv-proj-desc">
                <textarea
                  id="cv-proj-desc"
                  rows={2}
                  value={projectDesc}
                  onChange={(e) => setProjectDesc(e.target.value)}
                  className={inputBaseClass(false)}
                />
              </FormField>

              <FormField
                label="Professional Summary / AI Prompt (Optional)"
                htmlFor="cv-prompt"
              >
                <textarea
                  id="cv-prompt"
                  rows={2}
                  value={rawPrompt}
                  onChange={(e) => setRawPrompt(e.target.value)}
                  placeholder="e.g., Emphasize backend Node.js systems, PostgreSQL modeling, and real-time WebSocket engineering..."
                  className={inputBaseClass(false)}
                />
              </FormField>

              <button
                type="submit"
                disabled={generating}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer"
              >
                {generating ? (
                  <>
                    <Spinner size="sm" />
                    <span>Generating LaTeX...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#DCBC6D]" />
                    <span>Generate LaTeX Draft</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-[#5A655F]">
                Edit your raw LaTeX source directly. Click <strong>Compile PDF</strong> on the right to validate syntax and build a downloadable PDF.
              </p>
              <textarea
                rows={18}
                value={latexSource}
                onChange={(e) => setLatexSource(e.target.value)}
                spellCheck={false}
                placeholder="\documentclass[11pt,a4paper]{article}..."
                className="w-full rounded-xl border border-[#1E4436] bg-[#112A21] text-[#E6F2EC] font-mono text-xs p-4 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#C8A24A]/40"
              />
            </div>
          )}

          {/* LaTeX 422 Syntax Diagnostics */}
          {compileErrors.length > 0 && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 space-y-1.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-red-800">
                <AlertCircle className="w-4 h-4" />
                <span>LaTeX Syntax Errors Detected (422)</span>
              </p>
              {compileErrors.map((err, i) => (
                <p key={i} className="text-xs text-red-700 font-mono">
                  Line {err.line}: {err.message}
                </p>
              ))}
            </div>
          )}
        </div>

        {/* Right: Live Formatted Document Preview + PDF Compile Actions */}
        <div className="lg:col-span-6 campulse-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFECE5]">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
                Live Document Preview
              </p>
              <p className="text-xs text-[#5A655F] mt-0.5">
                {pdfUrl ? 'Compiled PDF ready for download' : 'Preview updates in real time'}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCompile}
                disabled={compiling || !latexSource}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
              >
                {compiling ? <Spinner size="sm" /> : <Play className="w-3.5 h-3.5" />}
                <span>Compile PDF</span>
              </button>

              {pdfUrl && (
                <a
                  href={pdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E6F2EC] hover:bg-[#D4EADF] text-[#112A21] border border-[#BFE0CE] text-xs font-semibold transition"
                >
                  <Download className="w-3.5 h-3.5 text-[#1A4D3B]" />
                  <span>Download PDF</span>
                </a>
              )}
            </div>
          </div>

          {pdfUrl && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F2F8F5] border border-[#CFE4D8] flex items-center gap-2 text-xs text-[#1A4D3B] font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">PDF compiled successfully via Campulse LaTeX Pipeline.</span>
            </div>
          )}

          {/* Simulated A4 Paper Preview */}
          <div className="rounded-xl bg-white border border-[#DFD9CC] shadow-inner p-6 sm:p-8 min-h-[460px]">
            {previewLines.length === 0 ? (
              <div className="h-[380px] flex flex-col items-center justify-center text-center text-[#7D8781]">
                <FileText className="w-8 h-8 mb-2 text-[#B8B1A2]" />
                <p className="font-serif text-xl text-[#16261F]">No LaTeX preview yet</p>
                <p className="text-xs mt-1 max-w-xs">
                  Fill in your academic profile on the left and click &ldquo;Generate LaTeX Draft&rdquo; to preview your formatted résumé here.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 text-[#1F2A24]">
                {previewLines.map((line, idx) => {
                  if (idx === 0) {
                    return (
                      <h3
                        key={idx}
                        className="font-serif text-2xl sm:text-3xl text-center text-[#112A21] font-semibold"
                      >
                        {line}
                      </h3>
                    );
                  }
                  if (idx === 1 && !line.startsWith('@@SECTION@@')) {
                    return (
                      <p
                        key={idx}
                        className="text-xs text-center text-[#5A655F] pb-3 border-b border-[#1A4D3B]/40"
                      >
                        {line}
                      </p>
                    );
                  }
                  if (line.startsWith('@@SECTION@@')) {
                    return (
                      <h4
                        key={idx}
                        className="pt-3 text-xs font-bold uppercase tracking-[0.14em] text-[#1A4D3B] border-b border-[#EAE6DC] pb-1"
                      >
                        {line.replace('@@SECTION@@', '')}
                      </h4>
                    );
                  }
                  return (
                    <p
                      key={idx}
                      className={`text-xs leading-relaxed ${
                        line.startsWith('•') ? 'pl-3' : ''
                      }`}
                    >
                      {line}
                    </p>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
