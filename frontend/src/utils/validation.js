export const EMAIL_REGEX = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export function validateEmail(email) {
  if (!email || !email.trim()) return 'Email address is required';
  if (!EMAIL_REGEX.test(email.trim())) return 'Please enter a valid university or personal email';
  return '';
}

export function validatePassword(password, { strict = false } = {}) {
  if (!password) return 'Password is required';
  if (strict) {
    if (password.length < 8) return 'Password must be at least 8 characters long';
    if (!/[A-Za-z]/.test(password)) return 'Password must contain at least one letter';
    if (!/[0-9]/.test(password)) return 'Password must contain at least one digit';
  }
  return '';
}

export function getPasswordStrength(password = '') {
  if (!password) return { score: 0, label: 'Empty', color: 'bg-parchment-300' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Za-z]/.test(password) && /[0-9]/.test(password)) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) score += 1;

  if (score <= 1) return { score: 1, label: 'Weak', color: 'bg-red-500' };
  if (score === 2) return { score: 2, label: 'Fair', color: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: 'Good', color: 'bg-emerald-500' };
  return { score: 4, label: 'Strong', color: 'bg-[#1A4D3B]' };
}

export function validateRequired(value, label, minLen = 1) {
  const str = String(value ?? '').trim();
  if (!str) return `${label} is required`;
  if (str.length < minLen) return `${label} must be at least ${minLen} characters`;
  return '';
}

export function validateLectureFile(file) {
  if (!file) return 'Please select a lecture file to upload';
  const allowedExts = ['.pdf', '.pptx', '.txt', '.md'];
  const name = file.name.toLowerCase();
  const hasAllowedExt = allowedExts.some((ext) => name.endsWith(ext));
  if (!hasAllowedExt) {
    return 'Unsupported file format. Allowed formats: .pdf, .pptx, .txt, .md';
  }
  const maxBytes = 15 * 1024 * 1024;
  if (file.size > maxBytes) {
    return 'File size exceeds the 15 MB upload limit';
  }
  return '';
}

export function validateLatexBasic(source) {
  if (!source || source.trim().length < 20) {
    return 'LaTeX source must be at least 20 characters';
  }
  if (!source.includes('\\documentclass')) {
    return 'Missing \\documentclass declaration';
  }
  if (!source.includes('\\begin{document}') || !source.includes('\\end{document}')) {
    return 'LaTeX must contain both \\begin{document} and \\end{document}';
  }
  return '';
}
