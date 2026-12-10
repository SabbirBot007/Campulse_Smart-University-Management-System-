import { AlertCircle } from 'lucide-react';

export default function FormField({
  label,
  htmlFor,
  error,
  hint,
  required = false,
  children,
  className = '',
}) {
  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={htmlFor}
          className="block text-xs font-semibold uppercase tracking-[0.08em] text-[#45544C] mb-1.5"
        >
          {label}
          {required && <span className="text-red-600 ml-0.5">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-700 font-medium" role="alert">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-[#7D8781]">{hint}</p>
      ) : null}
    </div>
  );
}

export const inputBaseClass = (hasError = false) =>
  `w-full rounded-xl border px-3.5 py-2.5 text-sm bg-white text-[#16261F] placeholder:text-[#9AA39E] transition focus:outline-none focus:ring-2 ${
    hasError
      ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
      : 'border-[#DDD7C9] focus:border-[#1A4D3B] focus:ring-[#1A4D3B]/15'
  }`;
