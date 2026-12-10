import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';

export default function ConfirmDialog() {
  const { confirmState, handleConfirmClose } = useToast();
  if (!confirmState) return null;

  const isDanger = confirmState.tone === 'danger';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0C1F18]/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md campulse-card p-6 shadow-2xl border-[#DCD6C8] animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isDanger
                  ? 'bg-red-50 text-red-700 border border-red-200'
                  : 'bg-[#E6F2EC] text-[#1A4D3B] border border-[#CCE4D7]'
              }`}
            >
              {isDanger ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 id="confirm-dialog-title" className="font-serif text-2xl text-[#16261F] leading-tight">
                {confirmState.title}
              </h3>
              <p className="mt-1.5 text-sm text-[#5A655F] leading-relaxed">
                {confirmState.description}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleConfirmClose(false)}
            className="text-[#8A938E] hover:text-[#16261F] p-1 rounded-lg transition cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-6 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => handleConfirmClose(false)}
            className="px-4 py-2 rounded-xl border border-[#DDD7C9] bg-white hover:bg-[#F8F6F1] text-sm font-medium text-[#16261F] transition cursor-pointer"
          >
            {confirmState.cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => handleConfirmClose(true)}
            className={`px-4 py-2 rounded-xl text-sm font-medium text-white transition cursor-pointer ${
              isDanger
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-[#1A4D3B] hover:bg-[#133B2D]'
            }`}
          >
            {confirmState.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
