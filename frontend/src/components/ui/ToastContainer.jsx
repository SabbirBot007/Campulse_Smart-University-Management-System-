import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

const STYLES = {
  success: {
    icon: CheckCircle2,
    wrap: 'bg-[#FDFCFA] border-[#B7DCC8] text-[#16261F]',
    badge: 'bg-[#E6F2EC] text-[#1A4D3B]',
  },
  error: {
    icon: AlertCircle,
    wrap: 'bg-[#FDFCFA] border-red-200 text-[#16261F]',
    badge: 'bg-red-50 text-red-700',
  },
  warning: {
    icon: AlertTriangle,
    wrap: 'bg-[#FDFCFA] border-amber-200 text-[#16261F]',
    badge: 'bg-amber-50 text-amber-700',
  },
  info: {
    icon: Info,
    wrap: 'bg-[#FDFCFA] border-[#DDD7C9] text-[#16261F]',
    badge: 'bg-[#F4F2EC] text-[#1A4D3B]',
  },
};

export default function ToastContainer() {
  const { toasts, dismissToast } = useToast();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-4 right-4 z-[60] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const style = STYLES[t.type] || STYLES.info;
        const Icon = style.icon;
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl border shadow-lg ${style.wrap}`}
          >
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${style.badge}`}>
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              {t.title && <p className="text-xs font-bold uppercase tracking-wider text-[#16261F]">{t.title}</p>}
              <p className="text-xs text-[#4C5A53] mt-0.5 leading-relaxed">{t.message}</p>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-[#8A938E] hover:text-[#16261F] p-1 rounded-lg transition cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
