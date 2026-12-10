import { Loader2 } from 'lucide-react';

export function PageLoader({ label = 'Loading workspace...' }) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-[#5A655F] p-8">
      <div className="w-11 h-11 rounded-2xl bg-[#1A4D3B]/10 flex items-center justify-center text-[#1A4D3B]">
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
      <p className="text-sm font-medium tracking-wide">{label}</p>
    </div>
  );
}

export function CardSkeleton({ lines = 3, className = '' }) {
  return (
    <div className={`campulse-card p-6 animate-pulse ${className}`}>
      <div className="h-3 w-24 bg-[#E6E2D8] rounded mb-3" />
      <div className="h-6 w-48 bg-[#EAE6DC] rounded mb-5" />
      <div className="space-y-2.5">
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className="h-3 bg-[#EFECE5] rounded"
            style={{ width: `${92 - idx * 14}%` }}
          />
        ))}
      </div>
    </div>
  );
}

export function Spinner({ size = 'sm', className = '' }) {
  const s = size === 'md' ? 'w-5 h-5' : size === 'lg' ? 'w-6 h-6' : 'w-4 h-4';
  return <Loader2 className={`${s} animate-spin ${className}`} />;
}
