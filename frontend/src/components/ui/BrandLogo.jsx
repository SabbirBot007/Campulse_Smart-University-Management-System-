export default function BrandLogo({ size = 'md', dark = true, showSubtitle = true }) {
  const sizes = {
    sm: { box: 'w-7 h-7 text-xs', title: 'text-base', sub: 'text-[9px]' },
    md: { box: 'w-9 h-9 text-sm', title: 'text-lg', sub: 'text-[9.5px]' },
    lg: { box: 'w-11 h-11 text-base', title: 'text-2xl', sub: 'text-[10px]' },
  }[size] || { box: 'w-9 h-9 text-sm', title: 'text-lg', sub: 'text-[9.5px]' };

  return (
    <div className="inline-flex items-center gap-3 select-none">
      <div
        className={`${sizes.box} relative flex items-center justify-center shrink-0`}
        aria-hidden="true"
      >
        <div
          className={`w-full h-full rotate-45 rounded-[7px] border ${
            dark
              ? 'border-[#C8A24A]/65 bg-[#194032]/70'
              : 'border-[#1A4D3B]/35 bg-[#1A4D3B]'
          } flex items-center justify-center shadow-xs`}
        >
          <span
            className={`-rotate-45 font-serif font-semibold tracking-tight ${
              dark ? 'text-[#E8D59C]' : 'text-[#FDFCFA]'
            }`}
          >
            C
          </span>
        </div>
      </div>
      <div className="leading-none">
        <div
          className={`font-serif ${sizes.title} tracking-tight font-normal ${
            dark ? 'text-[#FDFCFA]' : 'text-[#112A21]'
          }`}
        >
          Campulse
        </div>
        {showSubtitle && (
          <div
            className={`${sizes.sub} mt-1 uppercase tracking-[0.18em] font-medium ${
              dark ? 'text-[#8FA99E]' : 'text-[#5A655F]'
            }`}
          >
            Academic Portal
          </div>
        )}
      </div>
    </div>
  );
}
