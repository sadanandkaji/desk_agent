const express = require('express');
const router = express.Router({ mergeParams: true });

const boardAiService = require('../services/boardAi.service');
const { getAnthropicConfig, isAiConfigured } = require('../config/anthropic');
const { verifyToken } = require('../middleware/auth.middleware');
const { aiRateLimiter, getAiQuotaSnapshot } = require('../middleware/rateLimiter.middleware');
const { asyncHandler } = require('../middleware/errorHandler.middleware');
const { sendSuccess } = require('../utils/response');

const writeSseEvent = (res, eventName, data) => {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
  if (typeof res.flush === 'function') {
    res.flush();
  }
};

// GET /api/boards/:boardId/ai/status
router.get(
  '/status',
  verifyToken,
  asyncHandler(async (req, res) => {
    await boardAiService.resolveAuthorizedBoard(req.params.boardId, req.user);
    const cfg = getAnthropicConfig();
    const limits = await getAiQuotaSnapshot(req.user);

    return sendSuccess(
      res,
      {
        enabled: isAiConfigured(),
        provider: cfg.provider,
        model: cfg.model,
        maxImageBytes: cfg.maxImageBytes,
        limits,
      },
      'Board AI status retrieved'
    );
  })
);

// POST /api/boards/:boardId/ai/explain
router.post(
  '/explain',
  verifyToken,
  aiRateLimiter,
  asyncHandler(async (req, res) => {
    const wantsStream = req.body?.stream !== false;
    const abortController = new AbortController();

    req.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    if (!wantsStream) {
      const result = await boardAiService.explainBoard({
        boardIdOrKey: req.params.boardId,
        user: req.user,
        body: req.body,
        signal: abortController.signal,
        quotaRemaining: req.aiQuotaRemaining ?? null,
      });
      return sendSuccess(res, result, 'Board explanation generated');
    }

    // Streaming SSE response
    let headersSent = false;
    const ensureSseHeaders = () => {
      if (headersSent) return;
      headersSent = true;
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
      }
    };

    try {
      const result = await boardAiService.explainBoard({
        boardIdOrKey: req.params.boardId,
        user: req.user,
        body: req.body,
        signal: abortController.signal,
        quotaRemaining: req.aiQuotaRemaining ?? null,
        onEvent: (eventName, payload) => {
          ensureSseHeaders();
          writeSseEvent(res, eventName, payload);
        },
      });

      ensureSseHeaders();
      writeSseEvent(res, 'done', {
        messageId: result.messageId,
        sessionId: result.sessionId,
        provider: result.provider,
        model: result.model,
        stepsUsed: result.stepsUsed,
        toolUsage: result.toolUsage,
        visualDiagrams: result.visualDiagrams,
        boardDiagram: result.boardDiagram,
        guardNotices: result.guardNotices,
        usage: result.usage,
        latencyMs: result.latencyMs,
        quotaRemaining: result.quotaRemaining,
      });
      res.end();
    } catch (err) {
      if (!headersSent) {
        throw err;
      }
      if (!res.writableEnded && !res.destroyed) {
        writeSseEvent(res, 'error', {
          code: err.code || 'AI_007',
          message: err.message || 'AI explanation interrupted',
          retryable: err.statusCode === 502 || err.statusCode === 504 || err.statusCode === 429,
        });
        res.end();
      }
    }
  })
);

// GET /api/boards/:boardId/ai/history
router.get(
  '/history',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await boardAiService.getHistory(req.params.boardId, req.user, req.query);
    return sendSuccess(res, data, 'Board AI history retrieved');
  })
);

// DELETE /api/boards/:boardId/ai/history
router.delete(
  '/history',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await boardAiService.clearHistory(req.params.boardId, req.user);
    return sendSuccess(res, data, 'Board AI history cleared');
  })
);

// GET /api/boards/:boardId/ai/memory
router.get(
  '/memory',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await boardAiService.getMemories(req.params.boardId, req.user);
    return sendSuccess(res, data, 'Board AI memories retrieved');
  })
);

// POST /api/boards/:boardId/ai/memory
router.post(
  '/memory',
  verifyToken,
  asyncHandler(async (req, res) => {
    const saved = await boardAiService.createMemory(req.params.boardId, req.user, req.body);
    return sendSuccess(res, saved, 'Board AI memory saved', 201);
  })
);

// DELETE /api/boards/:boardId/ai/memory/:memoryId
router.delete(
  '/memory/:memoryId',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await boardAiService.deleteMemory(
      req.params.boardId,
      req.user,
      req.params.memoryId
    );
    return sendSuccess(res, data, 'Board AI memory deleted');
  })
);

// DELETE /api/boards/:boardId/ai/memory
router.delete(
  '/memory',
  verifyToken,
  asyncHandler(async (req, res) => {
    const data = await boardAiService.clearMemories(req.params.boardId, req.user, req.query);
    return sendSuccess(res, data, 'Board AI memories cleared');
  })
);

module.exports = router;
