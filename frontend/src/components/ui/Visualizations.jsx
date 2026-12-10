/**
 * Data visualizations faithful to Week 05 UI/UX Design (CSE4104-7E-T01-UIDesign.pdf):
 * 1. AttendanceRing — Circular progress gauge (e.g., 92% ATTENDANCE)
 * 2. ContributionHeatmap — GitHub-style attendance heatmap grid
 * 3. WeeklyBarChart — Instructor Course Pulse bar chart
 * 4. DailyEngagementChart — Admin Platform Activity dual-series bar chart
 */

export function AttendanceRing({ percentage = 0, size = 86, strokeWidth = 7 }) {
  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 75 ? '#1A4D3B' : clamped >= 60 ? '#C8A24A' : '#B42318';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#EAE6DC"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-serif text-xl font-semibold text-[#16261F] leading-none">
          {Math.round(clamped)}%
        </span>
        <span className="text-[8px] uppercase tracking-[0.14em] text-[#7D8781] mt-1 font-semibold">
          Attendance
        </span>
      </div>
    </div>
  );
}

export function ContributionHeatmap({ data = [], weeks = 12, mode = 'student' }) {
  // Map backend heatmapData [{ date, status, count }] into an easy lookup
  const byDate = new Map();
  data.forEach((item) => {
    if (item?.date) {
      const existing = byDate.get(item.date);
      byDate.set(item.date, {
        date: item.date,
        status: item.status,
        count: (existing?.count || 0) + Number(item.count || 0),
      });
    }
  });

  // Build rolling `weeks * 5` academic-day grid (Sun–Thu NUBTK calendar) ending today
  const totalCells = weeks * 5;
  const today = new Date();
  const cells = [];

  for (let i = totalCells - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const iso = d.toISOString().slice(0, 10);
    const entry = byDate.get(iso);
    cells.push({
      date: iso,
      entry: entry || null,
    });
  }

  // Also ensure any historical dates older than window still appear if data exists
  const getCellColor = (entry) => {
    if (!entry) return 'bg-[#EFECE5] border-[#E5E1D8]';
    if (mode === 'student') {
      if (entry.status === 'present' || entry.count > 0) return 'bg-[#1A4D3B] border-[#143D2F]';
      if (entry.status === 'late') return 'bg-[#C8A24A] border-[#B28E3A]';
      return 'bg-[#D99B9B] border-[#C98484]';
    }
    // Cohort mode intensity scale
    if (entry.count >= 4) return 'bg-[#112A21] border-[#0C1F18]';
    if (entry.count >= 2) return 'bg-[#1A4D3B] border-[#143D2F]';
    if (entry.count >= 1) return 'bg-[#5E967E] border-[#4D836C]';
    return 'bg-[#EFECE5] border-[#E5E1D8]';
  };

  return (
    <div>
      <div className="flex items-center justify-between text-[11px] text-[#7D8781] mb-2">
        <span className="uppercase tracking-[0.12em] font-medium">Last {weeks} weeks</span>
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          <span className="w-2.5 h-2.5 rounded-[3px] bg-[#EFECE5] border border-[#E5E1D8]" />
          <span className="w-2.5 h-2.5 rounded-[3px] bg-[#8BB8A4]" />
          <span className="w-2.5 h-2.5 rounded-[3px] bg-[#3E7B63]" />
          <span className="w-2.5 h-2.5 rounded-[3px] bg-[#1A4D3B]" />
          <span>More</span>
        </div>
      </div>

      <div
        className="grid gap-1.5"
        style={{
          gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))`,
        }}
      >
        {cells.map((cell) => {
          const tooltip = cell.entry
            ? mode === 'student'
              ? `${cell.date}: ${cell.entry.status.toUpperCase()}`
              : `${cell.date}: ${cell.entry.count} check-in(s)`
            : `${cell.date}: No session`;
          return (
            <div
              key={cell.date}
              title={tooltip}
              className={`aspect-square rounded-[4px] border transition-transform hover:scale-110 ${getCellColor(
                cell.entry
              )}`}
            />
          );
        })}
      </div>

      {data.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {data.slice(-6).map((item, idx) => (
            <span
              key={`${item.date}-${idx}`}
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                item.count > 0
                  ? 'bg-[#E6F2EC] text-[#1A4D3B]'
                  : 'bg-[#F8ECEC] text-[#9E2A2B]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  item.count > 0 ? 'bg-[#1A4D3B]' : 'bg-[#B42318]'
                }`}
              />
              {item.date} {mode === 'student' ? `· ${item.status}` : `· ${item.count}`}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function WeeklyBarChart({ data = [], maxStudents = 1 }) {
  const safeMax = Math.max(
    1,
    maxStudents,
    ...data.map((d) => Number(d.count || d.value || 0))
  );

  const items =
    data.length > 0
      ? data.slice(-8).map((d, idx) => ({
          label: d.label || `S${idx + 1}`,
          sublabel: d.date || '',
          value: Number(d.count ?? d.value ?? 0),
          pct: Math.round((Number(d.count ?? d.value ?? 0) / safeMax) * 100),
        }))
      : [];

  if (items.length === 0) {
    return (
      <div className="h-40 flex items-center justify-center rounded-xl bg-[#F8F6F1] border border-dashed border-[#DDD7C9] text-xs text-[#7D8781]">
        No attendance sessions recorded yet for this course.
      </div>
    );
  }

  return (
    <div className="h-44 flex items-end justify-between gap-2.5 pt-4">
      {items.map((item, i) => (
        <div key={`${item.label}-${i}`} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
          <div className="w-full flex-1 flex items-end justify-center">
            <div
              title={`${item.sublabel || item.label}: ${item.value} check-in(s)`}
              className="w-full max-w-[44px] rounded-t-lg bg-[#5B8E79] hover:bg-[#1A4D3B] transition-all duration-500 min-h-[10px]"
              style={{ height: `${Math.max(12, item.pct)}%` }}
            />
          </div>
          <span className="text-[10px] font-medium text-[#7D8781] uppercase tracking-wider">
            {item.label}
          </span>
        </div>
      ))}
    </div>
  );
}

export function DailyEngagementChart({ series = [] }) {
  const maxVal = Math.max(
    1,
    ...series.flatMap((s) => [Number(s.primary || 0), Number(s.secondary || 0)])
  );

  return (
    <div className="h-48 flex items-end justify-between gap-3 pt-4">
      {series.map((item, idx) => {
        const pHeight = Math.max(10, Math.round((item.primary / maxVal) * 100));
        const sHeight = Math.max(8, Math.round((item.secondary / maxVal) * 100));
        return (
          <div key={`${item.label}-${idx}`} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
            <div className="w-full flex-1 flex items-end justify-center gap-1">
              <div
                title={`${item.label} (${item.primaryLabel || 'Primary'}): ${item.primary}`}
                className="w-2.5 sm:w-3.5 rounded-t-md bg-[#1A4D3B] transition-all duration-500"
                style={{ height: `${pHeight}%` }}
              />
              <div
                title={`${item.label} (${item.secondaryLabel || 'Secondary'}): ${item.secondary}`}
                className="w-2.5 sm:w-3.5 rounded-t-md bg-[#D6B86C] transition-all duration-500"
                style={{ height: `${sHeight}%` }}
              />
            </div>
            <span className="text-[10px] font-medium text-[#7D8781] truncate max-w-full">
              {item.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
