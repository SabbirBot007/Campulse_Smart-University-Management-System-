export function getInitials(name = '') {
  const parts = name
    .replace(/^(Dr\.|Prof\.|Mr\.|Ms\.|Md\.?)\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CP';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getDisplayFirstName(fullName = '', role = 'student') {
  const trimmed = fullName.trim();
  if (!trimmed) return 'there';
  if (role === 'instructor' && /^(Dr\.|Prof\.)/i.test(trimmed)) {
    const parts = trimmed.split(/\s+/);
    return parts.length >= 2 ? `${parts[0]} ${parts[parts.length - 1]}` : trimmed;
  }
  const cleaned = trimmed.replace(/^Md\.?\s+/i, '');
  return cleaned.split(/\s+/)[0] || trimmed;
}

export function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatLongDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
    .format(new Date(date))
    .toUpperCase();
}

export function formatShortDate(date) {
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(date));
}

export function formatTime(date) {
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(date));
}

export function formatRelativeTime(date) {
  if (!date) return 'Recently';
  const diffMs = Date.now() - new Date(date).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDate(date);
}

export function formatCountdown(expiresAt) {
  if (!expiresAt) return '00:00';
  const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  const mins = String(Math.floor(diff / 60)).padStart(2, '0');
  const secs = String(diff % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function getRoleDashboardPath(role) {
  switch (role) {
    case 'instructor':
      return '/instructor/overview';
    case 'admin':
      return '/admin/overview';
    case 'student':
    default:
      return '/student/overview';
  }
}

export function getRoleLabel(role) {
  switch (role) {
    case 'admin':
      return 'System Administrator';
    case 'instructor':
      return 'Faculty Instructor';
    case 'student':
    default:
      return 'Student';
  }
}

export function needsAcademicOnboarding(user) {
  if (!user || user.role !== 'student') return false;
  return !user.universityId || !user.department || !user.section;
}
