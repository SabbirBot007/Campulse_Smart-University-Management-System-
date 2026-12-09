import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, X, Send, ExternalLink, BookOpen, Bot, User as UserIcon } from 'lucide-react';
import { assistantApi, parseApiError } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { formatTime } from '../../utils/format';
import { Spinner } from '../ui/LoadingState';

const QUICK_PROMPTS = [
  'Where is the Office of the Registrar?',
  'What is the minimum attendance requirement?',
  'When is the Fall 2026 add/drop deadline?',
  'Where is the CSE department and Central Library?',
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

export default function CampusAssistantDrawer({ open, onClose }) {
  const { toast } = useToast();
  const [messages, setMessages] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoadingHistory(true);
    assistantApi
      .getHistory(40)
      .then((data) => {
        if (active) setMessages(data.history || []);
      })
      .catch((err) => {
        if (active) toast.error(parseApiError(err).message, 'Assistant History');
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [open, toast]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  if (!open) return null;

  const handleSend = async (customText) => {
    const text = (customText ?? input).trim();
    if (text.length < 2) {
      setError('Please enter at least 2 characters to ask a question.');
      return;
    }
    setError('');
    setInput('');
    setSending(true);

    const optimisticUserMsg = {
      id: `temp-${Date.now()}`,
      sender: 'user',
      message: text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUserMsg]);

    try {
      const res = await assistantApi.chat(text);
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
      const parsed = parseApiError(err, 'Could not reach the Campus Assistant');
      setError(parsed.message);
      toast.error(parsed.message, 'Assistant Error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#0C1F18]/40 backdrop-blur-[1.5px]">
      <div className="w-full max-w-md bg-[#FDFCFA] h-full shadow-2xl border-l border-[#E6E2D8] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 bg-[#112A21] text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1D4637] border border-[#C8A24A]/40 flex items-center justify-center text-[#DCBC6D]">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-xl leading-none">Campus Assistant</h2>
              <p className="text-[11px] text-[#9EB6AC] mt-1">
                Grounded in NUBTK Knowledge Base
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <Link
              to="/assistant"
              onClick={onClose}
              title="Open full AI Assistant page"
              className="p-2 rounded-lg text-[#B5C9C0] hover:text-white hover:bg-white/10 transition"
            >
              <ExternalLink className="w-4 h-4" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-[#B5C9C0] hover:text-white hover:bg-white/10 transition cursor-pointer"
              aria-label="Close Campus Assistant"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F6F4EE]">
          {loadingHistory ? (
            <div className="py-12 flex flex-col items-center gap-2 text-[#5A655F] text-sm">
              <Spinner size="md" className="text-[#1A4D3B]" />
              <span>Loading conversation history...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="py-6 space-y-4">
              <div className="campulse-card p-4 text-center">
                <div className="w-10 h-10 mx-auto rounded-xl bg-[#E6F2EC] text-[#1A4D3B] flex items-center justify-center mb-2.5">
                  <Bot className="w-5 h-5" />
                </div>
                <h3 className="font-serif text-xl text-[#16261F]">How can I help today?</h3>
                <p className="text-xs text-[#5A655F] mt-1 leading-relaxed">
                  Ask about NUBTK campus buildings, registrar hours, attendance rules, or semester deadlines.
                </p>
              </div>
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7D8781] px-1">
                  Suggested questions
                </p>
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl bg-white border border-[#E6E2D8] hover:border-[#1A4D3B] text-xs font-medium text-[#16261F] transition cursor-pointer"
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
                  className={`flex gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="w-7 h-7 rounded-lg bg-[#1A4D3B] text-[#DCBC6D] flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-3.5 h-3.5" />
                    </div>
                  )}
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      isUser
                        ? 'bg-[#1A4D3B] text-white rounded-br-sm'
                        : 'bg-white border border-[#E6E2D8] text-[#16261F] rounded-bl-sm'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{renderFormattedMessage(m.message)}</p>
                    {!isUser && m.sources?.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-[#EFECE5] flex flex-wrap gap-1">
                        {m.sources.map((src, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F2F8F5] text-[#1A4D3B] text-[10px] font-medium"
                          >
                            <BookOpen className="w-2.5 h-2.5" />
                            {src}
                          </span>
                        ))}
                      </div>
                    )}
                    <p
                      className={`text-[10px] mt-1 ${
                        isUser ? 'text-white/65 text-right' : 'text-[#8A938E]'
                      }`}
                    >
                      {formatTime(m.timestamp)}
                    </p>
                  </div>
                  {isUser && (
                    <div className="w-7 h-7 rounded-lg bg-[#EAE6DC] text-[#16261F] flex items-center justify-center shrink-0 mt-0.5">
                      <UserIcon className="w-3.5 h-3.5" />
                    </div>
                  )}
                </div>
              );
            })
          )}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#5A655F] px-2">
              <Spinner size="sm" className="text-[#1A4D3B]" />
              <span>Searching NUBTK institutional records...</span>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3.5 bg-white border-t border-[#E6E2D8]"
        >
          {error && <p className="text-xs text-red-700 mb-2">{error}</p>}
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ask about offices, dates, rules..."
              className="flex-1 rounded-xl border border-[#DDD7C9] bg-[#F8F6F1] px-3.5 py-2.5 text-sm text-[#16261F] placeholder:text-[#8A938E] focus:outline-none focus:bg-white focus:border-[#1A4D3B]"
              disabled={sending}
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="p-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] disabled:opacity-50 text-white transition cursor-pointer"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
