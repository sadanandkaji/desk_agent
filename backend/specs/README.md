# Backend Specifications

Complete technical specifications for the **VideoStream Pro** backend server (Node.js, Express 5, PostgreSQL, Prisma ORM, Socket.io, and Redis).

## Specification Files

| File | Description |
|------|-------------|
| `01-API-SPECIFICATION.md` | REST API contracts for Auth, Users, Calls, Streams, Messages, and Health |
| `03-SECURITY-SPECIFICATIONS.md` | JWT auth, password hashing, 2FA, RBAC, rate limiting, and compliance |
| `04-ERROR-HANDLING-GUIDE.md` | Standard error envelopes, HTTP status codes, and domain error codes |
| `05-PERFORMANCE-OPTIMIZATION.md` | Indexing, Redis caching, compression, and scaling strategies |
| `06-POSTGRESQL-SCHEMA.md` | Relational PostgreSQL database design |
| `08-PRISMA-ORM-SCHEMA.md` | Prisma ORM schema reference (live schema lives at `backend/prisma/schema.prisma`) |
| `09-AI-BOARD-AGENT-ANTHROPIC.md` | Board AI Teaching Agent using `@anthropic-ai/sdk` via OpenRouter (Claude Vision, SSE streaming, Prisma history, Socket.io sharing, and rate limits) |
| `10-AI-AGENT-HARNESS-GUARDRAILS-MEMORY.md` | Bounded ReAct agent harness, allowlisted tool registry, 4-layer tool/input/output guardrails, 6-layer context manager, multi-tier memory, and eval harness |
