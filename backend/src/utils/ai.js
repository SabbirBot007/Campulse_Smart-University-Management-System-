const env = require('../config/env');
const { generateLatexTemplate } = require('./latex');

async function callOpenRouter(messages, maxTokens = 1200) {
  if (!env.openRouterApiKey) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.openRouterApiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': env.apiBaseUrl,
        'X-Title': 'Campulse Smart University Management System',
      },
      body: JSON.stringify({
        model: env.openRouterModel,
        messages,
        max_tokens: maxTokens,
        temperature: 0.3,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      console.warn(`[AI] OpenRouter returned HTTP ${response.status}; using graceful fallback.`);
      return null;
    }

    const data = await response.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  } catch (err) {
    console.warn(`[AI] OpenRouter call failed (${err.message}); using graceful fallback.`);
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function generateResumeLatex(payload) {
  const aiResult = await callOpenRouter([
    {
      role: 'system',
      content:
        'You are an expert LaTeX resume generator. Return ONLY valid, compilable LaTeX code starting with \\documentclass and ending with \\end{document}. Do not wrap in markdown fences.',
    },
    {
      role: 'user',
      content: `Generate a clean academic/internship LaTeX resume from this JSON data:\n${JSON.stringify(payload)}`,
    },
  ]);

  if (aiResult && aiResult.includes('\\documentclass') && aiResult.includes('\\end{document}')) {
    return { latexSource: aiResult, provider: 'openrouter' };
  }

  return {
    latexSource: generateLatexTemplate(payload),
    provider: 'template-fallback',
  };
}

async function summarizeLectureText(filename, extractedText) {
  const clipped = (extractedText || '').slice(0, 8000);

  const aiResult = await callOpenRouter([
    {
      role: 'system',
      content:
        'You are an academic study assistant. Return strict JSON with keys: summaryMarkdown (string), definitions (array of {term, definition}), formulas (array of {name, expression}), concepts (array of strings).',
    },
    {
      role: 'user',
      content: `Analyze lecture file "${filename}" and extract key study material:\n\n${clipped}`,
    },
  ]);

  if (aiResult) {
    try {
      const cleaned = aiResult.replace(/^```json\s*/i, '').replace(/```$/, '').trim();
      const parsed = JSON.parse(cleaned);
      if (parsed.summaryMarkdown) {
        return {
          summaryMarkdown: parsed.summaryMarkdown,
          definitions: Array.isArray(parsed.definitions) ? parsed.definitions : [],
          formulas: Array.isArray(parsed.formulas) ? parsed.formulas : [],
          concepts: Array.isArray(parsed.concepts) ? parsed.concepts : [],
          provider: 'openrouter',
        };
      }
    } catch (_err) {
      // Fall through to deterministic parser below
    }
  }

  // Deterministic academic parser fallback (works offline & during rate limits per NFR-08)
  const lines = clipped
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 3);

  const definitions = [];
  const formulas = [];
  const concepts = [];

  for (const line of lines) {
    if (line.includes(':') && line.length < 220 && definitions.length < 6) {
      const [term, ...rest] = line.split(':');
      const def = rest.join(':').trim();
      if (term.trim().length >= 2 && term.trim().length <= 60 && def.length >= 5) {
        definitions.push({ term: term.trim(), definition: def });
      }
    }
    if (/[=∑∫√]|O\([^)]+\)|\^/.test(line) && line.length < 160 && formulas.length < 6) {
      formulas.push({ name: `Formula ${formulas.length + 1}`, expression: line });
    }
    if ((line.startsWith('#') || line.startsWith('-') || line.startsWith('*')) && concepts.length < 8) {
      concepts.push(line.replace(/^[#\-*\s]+/, '').trim());
    }
  }

  if (definitions.length === 0) {
    definitions.push({
      term: filename.replace(/\.[^.]+$/, ''),
      definition: 'Core lecture module uploaded for structured academic review.',
    });
  }

  if (concepts.length === 0) {
    concepts.push(...lines.slice(0, 5));
  }

  const bulletList = concepts.slice(0, 6).map((c) => `- ${c}`).join('\n');
  const summaryMarkdown = `## Study Summary: ${filename}\n\n### Key Takeaways\n${bulletList || '- Lecture document processed successfully.'}\n\n### Extracted Definitions (${definitions.length})\n${definitions.map((d) => `- **${d.term}**: ${d.definition}`).join('\n')}`;

  return {
    summaryMarkdown,
    definitions,
    formulas,
    concepts,
    provider: 'local-parser-fallback',
  };
}

async function answerCampusQuery(userMessage, knowledgeEntries = []) {
  const contextText = knowledgeEntries
    .map((k) => `[${k.category}] ${k.title}: ${k.content}`)
    .join('\n\n');

  const aiReply = await callOpenRouter([
    {
      role: 'system',
      content:
        'You are Campulse Campus Assistant for Northern University of Business & Technology Khulna (NUBTK). Answer concisely and accurately using ONLY the provided campus knowledge base context when applicable.',
    },
    {
      role: 'user',
      content: `Institutional Knowledge Base:\n${contextText || 'No matching records found.'}\n\nUser Question: ${userMessage}`,
    },
  ]);

  if (aiReply) {
    return {
      reply: aiReply,
      sources: knowledgeEntries.map((k) => k.title),
      provider: 'openrouter',
    };
  }

  // Grounded knowledge-base fallback
  if (knowledgeEntries.length > 0) {
    const primary = knowledgeEntries[0];
    const extra = knowledgeEntries
      .slice(1, 3)
      .map((k) => `\n\n**${k.title} (${k.category}):** ${k.content}`)
      .join('');

    return {
      reply: `Based on NUBTK institutional records (**${primary.title}**): ${primary.content}${extra}`,
      sources: knowledgeEntries.map((k) => k.title),
      provider: 'knowledge-base-grounded',
    };
  }

  return {
    reply:
      'I could not find a specific policy matching your query in the NUBTK campus knowledge base. Please visit the Office of the Registrar (Academic Building, Room 201) or ask an administrator to add this topic.',
    sources: [],
    provider: 'knowledge-base-grounded',
  };
}

module.exports = {
  generateResumeLatex,
  summarizeLectureText,
  answerCampusQuery,
};
