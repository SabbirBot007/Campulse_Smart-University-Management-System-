const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const compiledDir = path.resolve(__dirname, '../../compiled');
if (!fs.existsSync(compiledDir)) {
  fs.mkdirSync(compiledDir, { recursive: true });
}

function escapeLatex(text = '') {
  return String(text)
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

function generateLatexTemplate({ fullName, email, department, education = [], skills = [], projects = [], rawPrompt = '' }) {
  const safeName = escapeLatex(fullName || 'Student Name');
  const safeEmail = escapeLatex(email || 'student@nubtk.edu.bd');
  const safeDept = escapeLatex(department || 'Computer Science & Engineering');

  const eduBlock =
    Array.isArray(education) && education.length > 0
      ? education
          .map(
            (e) =>
              `\\item \\textbf{${escapeLatex(e.degree || 'B.Sc. in CSE')}} — ${escapeLatex(e.institution || 'Northern University of Business & Technology Khulna')} (${escapeLatex(e.year || '2023 - Present')})${e.cgpa ? ` \\hfill CGPA: ${escapeLatex(e.cgpa)}` : ''}`
          )
          .join('\n')
      : `\\item \\textbf{B.Sc. in ${safeDept}} — Northern University of Business \\& Technology Khulna (Present)`;

  const skillsBlock =
    Array.isArray(skills) && skills.length > 0
      ? skills.map((s) => escapeLatex(typeof s === 'string' ? s : s.name || '')).filter(Boolean).join(', ')
      : 'JavaScript, Node.js, Express.js, PostgreSQL, React, Tailwind CSS, Git';

  const projBlock =
    Array.isArray(projects) && projects.length > 0
      ? projects
          .map(
            (p) =>
              `\\item \\textbf{${escapeLatex(p.title || p.name || 'Academic Project')}}: ${escapeLatex(p.description || 'Full-stack software engineering project.')}`
          )
          .join('\n')
      : `\\item \\textbf{Campulse Smart University Management System}: Built REST APIs, real-time WebSocket attendance tracking, and AI-assisted study workflows.`;

  const summaryBlock = rawPrompt
    ? `\n\\section*{Professional Summary}\n${escapeLatex(rawPrompt)}\n`
    : '';

  return `\\documentclass[11pt,a4paper]{article}
\\usepackage[margin=0.8in]{geometry}
\\usepackage{enumitem}
\\usepackage{hyperref}
\\pagestyle{empty}

\\begin{document}

\\begin{center}
  {\\LARGE \\textbf{${safeName}}}\\\\[4pt]
  ${safeDept} \\textbar{} ${safeEmail}
\\end{center}
${summaryBlock}
\\section*{Education}
\\begin{itemize}[leftmargin=*]
${eduBlock}
\\end{itemize}

\\section*{Technical Skills}
${skillsBlock}

\\section*{Projects}
\\begin{itemize}[leftmargin=*]
${projBlock}
\\end{itemize}

\\end{document}
`;
}

function validateLatexSource(latexSource) {
  const errors = [];
  if (!latexSource || typeof latexSource !== 'string' || latexSource.trim().length < 20) {
    errors.push({ line: 1, message: 'LaTeX source is empty or too short' });
    return { valid: false, errors };
  }

  if (!latexSource.includes('\\documentclass')) {
    errors.push({ line: 1, message: 'Missing \\documentclass declaration' });
  }
  if (!latexSource.includes('\\begin{document}')) {
    errors.push({ line: 1, message: 'Missing \\begin{document} environment' });
  }
  if (!latexSource.includes('\\end{document}')) {
    errors.push({
      line: latexSource.split('\n').length,
      message: 'Missing \\end{document} closing tag',
    });
  }

  // Check brace balance
  let depth = 0;
  const lines = latexSource.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    for (let j = 0; j < line.length; j += 1) {
      if (line[j] === '%' && (j === 0 || line[j - 1] !== '\\')) break;
      if (line[j] === '{' && (j === 0 || line[j - 1] !== '\\')) depth += 1;
      if (line[j] === '}' && (j === 0 || line[j - 1] !== '\\')) depth -= 1;
      if (depth < 0) {
        errors.push({ line: i + 1, message: 'Unmatched closing brace "}"' });
        depth = 0;
      }
    }
  }
  if (depth > 0) {
    errors.push({ line: lines.length, message: `Unclosed opening brace "{" (${depth} remaining)` });
  }

  return { valid: errors.length === 0, errors };
}

function stripLatexToReadableSections(latexSource) {
  const bodyMatch = latexSource.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
  const body = bodyMatch ? bodyMatch[1] : latexSource;

  return body
    .replace(/\\section\*?\{([^}]+)\}/g, '\n=== $1 ===\n')
    .replace(/\\textbf\{([^}]+)\}/g, '$1')
    .replace(/\\LARGE\s*/g, '')
    .replace(/\\item\s*/g, '• ')
    .replace(/\\begin\{[^}]+\}(\[[^\]]*\])?/g, '')
    .replace(/\\end\{[^}]+\}/g, '')
    .replace(/\\\\(\[[^\]]*\])?/g, '\n')
    .replace(/\\textbar\{\}/g, '|')
    .replace(/\\hfill/g, ' — ')
    .replace(/\\([&%$#_{}])/g, '$1')
    .replace(/[{}]/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

/**
 * Compiles validated LaTeX source into a downloadable PDF stored in backend/compiled/.
 */
async function compileLatexToPdf(resumeId, title, latexSource) {
  const validation = validateLatexSource(latexSource);
  if (!validation.valid) {
    return { success: false, errors: validation.errors };
  }

  const fileName = `resume-${resumeId}.pdf`;
  const outputPath = path.join(compiledDir, fileName);
  const lines = stripLatexToReadableSections(latexSource);

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 54, size: 'A4' });
    const stream = fs.createWriteStream(outputPath);

    stream.on('finish', resolve);
    stream.on('error', reject);
    doc.on('error', reject);

    doc.pipe(stream);

    doc.fontSize(10).fillColor('#555555').text('Compiled via Campulse LaTeX Resume Pipeline', {
      align: 'right',
    });
    doc.moveDown(0.5);

    lines.forEach((line, idx) => {
      if (idx === 0) {
        doc.fontSize(20).fillColor('#1b4332').font('Helvetica-Bold').text(line, { align: 'center' });
        doc.moveDown(0.3);
      } else if (idx === 1 && !line.startsWith('===')) {
        doc.fontSize(10.5).fillColor('#444444').font('Helvetica').text(line, { align: 'center' });
        doc.moveDown(0.8);
        doc.moveTo(54, doc.y).lineTo(541, doc.y).strokeColor('#1b4332').lineWidth(1).stroke();
        doc.moveDown(0.6);
      } else if (line.startsWith('=== ') && line.endsWith(' ===')) {
        const heading = line.slice(4, -4);
        doc.moveDown(0.5);
        doc.fontSize(13).fillColor('#1b4332').font('Helvetica-Bold').text(heading.toUpperCase());
        doc.moveTo(54, doc.y + 2).lineTo(541, doc.y + 2).strokeColor('#cccccc').lineWidth(0.6).stroke();
        doc.moveDown(0.4);
      } else {
        doc.fontSize(10.5).fillColor('#222222').font('Helvetica').text(line, {
          indent: line.startsWith('•') ? 10 : 0,
          lineGap: 3,
        });
      }
    });

    doc.end();
  });

  return {
    success: true,
    fileName,
    outputPath,
    compiledAt: new Date().toISOString(),
  };
}

module.exports = {
  generateLatexTemplate,
  validateLatexSource,
  compileLatexToPdf,
};
