import { useEffect, useRef, useState } from 'react';
import { Sparkles, Send, BookOpen, Bot, User as UserIcon, Search } from 'lucide-react';
import { assistantApi, adminApi, parseApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { formatTime } from '../../utils/format';
import { Spinner } from '../../components/ui/LoadingState';

const SAMPLE_QUESTIONS = [
  'Where is the Office of the Registrar and what are its hours?',
  'What is the minimum attendance policy for final exams?',
  'When is the Fall 2026 add/drop deadline?',
  'Where are the CSE labs and Central Library located?',
];

function renderFormattedMessage(text = '') {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={idx} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export default function AssistantPage() {
  const { toast } = useToast();
  const [messages, setMessages] = useState([]);
  const [knowledge, setKnowledge] = useState([]);
  const [kbFilter, setKbFilter] = useState('');
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      assistantApi.getHistory(80),
      adminApi.listKnowledge().catch(() => ({ entries: [] })),
    ])
      .then(([histRes, kbRes]) => {
        if (!active) return;
        setMessages(histRes.history || []);
        setKnowledge(kbRes.entries || []);
      })
      .catch((err) => {
        if (active) toast.error(parseApiError(err).message, 'Assistant Load Error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [toast]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (textOverride) => {
    const trimmed = (textOverride ?? input).trim();
    if (trimmed.length < 2) {
      setError('Please enter a question (at least 2 characters).');
      return;
    }
    setError('');
    setInput('');
    setSending(true);

    setMessages((prev) => [
      ...prev,
      {
        id: `temp-${Date.now()}`,
        sender: 'user',
        message: trimmed,
        timestamp: new Date().toISOString(),
      },
    ]);

    try {
      const res = await assistantApi.chat(trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: res.messageId || `bot-${Date.now()}`,
          sender: 'assistant',
          message: res.reply,
          sources: res.sources || [],
          provider: res.provider,
          timestamp: res.timestamp || new Date().toISOString(),
        },
      ]);
    } catch (err) {
      const parsed = parseApiError(err, 'Failed to get a response from Campus Assistant.');
      setError(parsed.message);
      toast.error(parsed.message, 'Assistant Error');
    } finally {
      setSending(false);
    }
  };

  const filteredKb = knowledge.filter((k) => {
    if (!kbFilter.trim()) return true;
    const q = kbFilter.toLowerCase();
    return (
      k.title.toLowerCase().includes(q) ||
      k.category.toLowerCase().includes(q) ||
      k.content.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7D8781]">
          Campulse · AI Campus Guidance
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl text-[#112A21] mt-1">
          Ask Campus <span className="italic text-[#1A4D3B]">Assistant.</span>
        </h1>
        <p className="text-sm text-[#5A655F] mt-1.5 max-w-2xl">
          Grounded conversational guidance backed by the NUBTK institutional knowledge base with persistent chat history.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Chat Panel */}
        <div className="lg:col-span-8 campulse-card overflow-hidden flex flex-col h-[620px]">
          <div className="px-5 py-4 bg-[#112A21] text-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#1D4637] text-[#DCBC6D] flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="font-serif text-xl leading-none">Campulse AI</p>
                <p className="text-[11px] text-[#9EB6AC] mt-1">
                  OpenRouter LLM + NUBTK Knowledge Retrieval
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white/10 text-[10.5px] font-medium text-[#DCBC6D]">
              {messages.length} messages
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F6F4EE]">
            {loading ? (
              <div className="h-full flex items-center justify-center gap-2 text-sm text-[#5A655F]">
                <Spinner size="md" className="text-[#1A4D3B]" />
                <span>Loading your chat history...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
                <div className="w-12 h-12 rounded-2xl bg-[#E6F2EC] text-[#1A4D3B] flex items-center justify-center mb-3">
                  <Bot className="w-6 h-6" />
                </div>
                <h2 className="font-serif text-2xl text-[#112A21]">Start a campus inquiry</h2>
                <p className="text-xs text-[#5A655F] mt-1.5 leading-relaxed">
                  Ask anything about NUBTK offices, department rooms, attendance policies, or semester deadlines.
                </p>
                <div className="mt-5 grid gap-2 w-full">
                  {SAMPLE_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="text-left px-3.5 py-2.5 rounded-xl bg-white border border-[#E6E2D8] hover:border-[#1A4D3B] text-xs font-medium text-[#16261F] transition cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => {
                const isUser = m.sender === 'user';
                return (
                  <div
                    key={m.id}
                    className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-8 h-8 rounded-xl bg-[#1A4D3B] text-[#DCBC6D] flex items-center justify-center shrink-0 mt-0.5">
                        <Bot className="w-4 h-4" />
                      </div>
                    )}
                    <div
                      className={`max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        isUser
                          ? 'bg-[#1A4D3B] text-white rounded-br-sm'
                          : 'bg-white border border-[#E6E2D8] text-[#16261F] rounded-bl-sm'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{renderFormattedMessage(m.message)}</p>
                      {!isUser && m.sources?.length > 0 && (
                        <div className="mt-2.5 pt-2.5 border-t border-[#EFECE5] flex flex-wrap gap-1.5">
                          {m.sources.map((src, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F2F8F5] text-[#1A4D3B] text-[10.5px] font-medium"
                            >
                              <BookOpen className="w-3 h-3" />
                              {src}
                            </span>
                          ))}
                        </div>
                      )}
                      <p
                        className={`text-[10.5px] mt-1.5 ${
                          isUser ? 'text-white/65 text-right' : 'text-[#8A938E]'
                        }`}
                      >
                        {formatTime(m.timestamp)}
                        {m.provider ? ` · ${m.provider}` : ''}
                      </p>
                    </div>
                    {isUser && (
                      <div className="w-8 h-8 rounded-xl bg-[#EAE6DC] text-[#16261F] flex items-center justify-center shrink-0 mt-0.5">
                        <UserIcon className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                );
              })
            )}
            {sending && (
              <div className="flex items-center gap-2 text-xs text-[#5A655F]">
                <Spinner size="sm" className="text-[#1A4D3B]" />
                <span>Consulting NUBTK institutional knowledge base...</span>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-4 bg-white border-t border-[#E6E2D8]"
          >
            {error && <p className="text-xs text-red-700 mb-2">{error}</p>}
            <div className="flex items-center gap-2.5">
              <input
                type="text"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Ask about NUBTK offices, deadlines, library, or regulations..."
                className="flex-1 rounded-xl border border-[#DDD7C9] bg-[#F8F6F1] px-4 py-2.5 text-sm text-[#16261F] focus:outline-none focus:bg-white focus:border-[#1A4D3B]"
                disabled={sending}
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right: Grounded Knowledge Base Reference */}
        <div className="lg:col-span-4 campulse-card p-5 space-y-4">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#1A4D3B]">
              Verified Institutional Records
            </p>
            <h2 className="font-serif text-2xl text-[#112A21] mt-0.5">Campus Knowledge Base</h2>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#8A938E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={kbFilter}
              onChange={(e) => setKbFilter(e.target.value)}
              placeholder="Filter policies, locations..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DDD7C9] bg-[#F8F6F1] text-xs focus:outline-none focus:bg-white focus:border-[#1A4D3B]"
            />
          </div>

          <div className="space-y-2.5 max-h-[455px] overflow-y-auto pr-1">
            {filteredKb.length === 0 ? (
              <p className="text-xs text-[#7D8781] text-center py-6">
                No matching knowledge base entries.
              </p>
            ) : (
              filteredKb.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => sendMessage(`Tell me about ${entry.title}`)}
                  className="w-full text-left p-3.5 rounded-xl bg-[#F8F6F1] hover:bg-[#F2F8F5] border border-[#EAE6DC] hover:border-[#1A4D3B]/35 transition cursor-pointer"
                >
                  <span className="inline-block px-2 py-0.5 rounded-full bg-white border border-[#E2DDD1] text-[10px] font-semibold uppercase tracking-wider text-[#1A4D3B]">
                    {entry.category}
                  </span>
                  <p className="text-xs font-semibold text-[#16261F] mt-1.5">{entry.title}</p>
                  <p className="text-[11px] text-[#5A655F] mt-1 line-clamp-2 leading-relaxed">
                    {entry.content}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
