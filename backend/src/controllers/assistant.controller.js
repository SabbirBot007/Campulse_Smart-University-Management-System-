const db = require('../config/db');
const { answerCampusQuery } = require('../utils/ai');
const { asyncHandler } = require('../middleware/error.middleware');

/**
 * POST /api/assistant/chat
 * Searches campus_knowledge_base for grounded context, invokes LLM/fallback,
 * and logs both user and assistant messages into chat_history.
 */
const chat = asyncHandler(async (req, res) => {
  const { message } = req.body;
  const trimmedMessage = message.trim();

  // Save user prompt to chat_history
  await db.query(
    `INSERT INTO chat_history (user_id, sender, message) VALUES ($1, 'user', $2)`,
    [req.user.id, trimmedMessage]
  );

  // Extract keywords for grounded retrieval from campus_knowledge_base
  const stopWords = new Set(['where', 'what', 'when', 'is', 'the', 'for', 'and', 'how', 'can', 'to', 'of', 'in', 'a', 'an', 'are']);
  const keywords = trimmedMessage
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w))
    .slice(0, 6);

  let knowledgeRows = [];
  if (keywords.length > 0) {
    const patterns = keywords.map((k) => `%${k}%`);
    const kbRes = await db.query(
      `SELECT id, category, title, content
       FROM campus_knowledge_base
       WHERE LOWER(title) LIKE ANY($1)
          OR LOWER(content) LIKE ANY($1)
          OR LOWER(category) LIKE ANY($1)
       ORDER BY updated_at DESC
       LIMIT 4`,
      [patterns]
    );
    knowledgeRows = kbRes.rows;
  }

  if (knowledgeRows.length === 0) {
    const fallbackKb = await db.query(
      'SELECT id, category, title, content FROM campus_knowledge_base ORDER BY updated_at DESC LIMIT 3'
    );
    knowledgeRows = fallbackKb.rows;
  }

  const aiResponse = await answerCampusQuery(trimmedMessage, knowledgeRows);

  const assistantMsg = await db.query(
    `INSERT INTO chat_history (user_id, sender, message)
     VALUES ($1, 'assistant', $2)
     RETURNING id, created_at`,
    [req.user.id, aiResponse.reply]
  );

  res.status(200).json({
    success: true,
    messageId: assistantMsg.rows[0].id,
    reply: aiResponse.reply,
    sources: aiResponse.sources,
    provider: aiResponse.provider,
    timestamp: assistantMsg.rows[0].created_at,
  });
});

/**
 * GET /api/assistant/history
 * Returns the authenticated user's chat history in chronological order.
 */
const getChatHistory = asyncHandler(async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit || '50', 10) || 50, 100);

  const result = await db.query(
    `SELECT id, sender, message, created_at AS "timestamp"
     FROM chat_history
     WHERE user_id = $1
     ORDER BY created_at ASC
     LIMIT $2`,
    [req.user.id, limit]
  );

  res.status(200).json({
    success: true,
    count: result.rowCount,
    history: result.rows,
  });
});

module.exports = {
  chat,
  getChatHistory,
};
