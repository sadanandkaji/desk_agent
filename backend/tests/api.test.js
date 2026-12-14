const request = require('supertest');

// Mock Prisma before loading the app
jest.mock('../config/prisma', () => ({
  prisma: {
    $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(),
      update: jest.fn().mockResolvedValue({}),
    },
    session: {
      create: jest.fn(),
      update: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    stream: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    call: {
      findFirst: jest.fn().mockResolvedValue(null),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    notification: {
      create: jest.fn().mockResolvedValue({}),
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    analyticsEvent: {
      create: jest.fn().mockResolvedValue({}),
    },
    whiteboard: {
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    $disconnect: jest.fn(),
  },
  checkDatabaseHealth: jest.fn().mockResolvedValue(true),
}));

const { createApp } = require('../app');
const { validateEmail, validatePassword, validateUsername } = require('../utils/validators');
const { generateAccessToken, verifyAccessToken } = require('../utils/jwt');

describe('VideoStream Pro Backend API', () => {
  const app = createApp();

  describe('GET /health', () => {
    it('returns 200 OK with PostgreSQL + Prisma health status', async () => {
      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('OK');
      expect(res.body.database).toContain('PostgreSQL');
      expect(res.body).toHaveProperty('timestamp');
    });
  });

  describe('Auth Validation', () => {
    it('rejects registration with invalid email and weak password', async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'not-an-email',
        username: 'a',
        password: '123',
      });
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(res.body.errors)).toBe(true);
    });

    it('rejects unauthenticated access to protected routes', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('AUTH_006');
    });

    it('rejects unauthenticated access to /api/calls/history', async () => {
      const res = await request(app).get('/api/calls/history');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('rejects unauthenticated access to /api/boards', async () => {
      const res = await request(app).get('/api/boards');
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it('returns live streams list publicly', async () => {
      const res = await request(app).get('/api/streams/live');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body).toHaveProperty('pagination');
    });

    it('returns 404 JSON for unknown routes', async () => {
      const res = await request(app).get('/api/does-not-exist');
      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('NOT_FOUND');
    });

    it('blocks duplicate call when already ringing/active with the same user', async () => {
      const { prisma } = require('../config/prisma');
      const token = generateAccessToken({
        id: 'user-a',
        email: 'a@example.com',
        username: 'usera',
        tier: 'FREE',
        role: 'USER',
      });

      prisma.user.findUnique.mockResolvedValueOnce({
        id: 'user-a',
        email: 'a@example.com',
        username: 'usera',
        displayName: 'User A',
        tier: 'FREE',
        role: 'USER',
        status: 'ACTIVE',
        isDeleted: false,
        emailVerified: true,
      });
      prisma.user.findFirst.mockResolvedValueOnce({
        id: 'user-b',
        username: 'userb',
        displayName: 'User B',
        isDeleted: false,
      });
      prisma.call.findFirst.mockResolvedValueOnce({
        id: 'existing-1',
        callId: 'call_existing',
        status: 'ACTIVE',
        initiatorId: 'user-a',
        recipientId: 'user-b',
      });

      const res = await request(app)
        .post('/api/calls/initiate')
        .set('Authorization', `Bearer ${token}`)
        .send({ recipientId: 'user-b' });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.code).toBe('CALL_011');
    });
  });

  describe('Utilities', () => {
    it('validates email, username, and password rules accurately', () => {
      expect(validateEmail('demo@example.com')).toBe(true);
      expect(validateEmail('bad-email')).toBe(false);
      expect(validateUsername('john_doe1')).toBe(true);
      expect(validateUsername('ab')).toBe(false);
      expect(validatePassword('DemoPass123!').isValid).toBe(true);
      expect(validatePassword('weak').isValid).toBe(false);
    });

    it('generates and verifies JWT access tokens', () => {
      const token = generateAccessToken({
        id: 'user-1',
        email: 'demo@example.com',
        username: 'demouser',
        tier: 'STREAMER',
        role: 'USER',
      });
      const decoded = verifyAccessToken(token);
      expect(decoded.userId).toBe('user-1');
      expect(decoded.tier).toBe('streamer');
    });
  });
});
