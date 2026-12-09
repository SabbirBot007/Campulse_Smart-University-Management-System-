export default function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
}) {
  return (
    <div
      className={`campulse-card flex flex-col items-center justify-center text-center ${
        compact ? 'p-6' : 'p-10'
      }`}
    >
      {Icon && (
        <div className="w-12 h-12 rounded-2xl bg-[#F2F8F5] border border-[#DCEBE3] text-[#1A4D3B] flex items-center justify-center mb-4">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h3 className="font-serif text-xl text-[#16261F]">{title}</h3>
      {description && (
        <p className="mt-1.5 text-sm text-[#5A655F] max-w-md leading-relaxed">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1A4D3B] hover:bg-[#133A2C] text-white text-sm font-medium transition cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
