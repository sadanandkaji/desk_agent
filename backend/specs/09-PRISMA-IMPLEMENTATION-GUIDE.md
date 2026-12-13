# Prisma ORM Implementation Guide

## Complete Setup & Usage Guide for VideoStream Pro

---

## Part 1: Project Setup

### 1.1 Initialize Project with Prisma

```bash
# Create new project
mkdir backend
cd backend

# Initialize Node.js
npm init -y

# Install Prisma
npm install @prisma/client
npm install -D prisma

# Initialize Prisma
npx prisma init
```

### 1.2 Directory Structure

```
backend/
├── src/
│   ├── controllers/
│   │   ├── auth.controller.ts
│   │   ├── user.controller.ts
│   │   ├── call.controller.ts
│   │   ├── stream.controller.ts
│   │   └── message.controller.ts
│   ├── services/
│   │   ├── auth.service.ts
│   │   ├── user.service.ts
│   │   ├── call.service.ts
│   │   ├── stream.service.ts
│   │   └── message.service.ts
│   ├── repositories/
│   │   ├── user.repository.ts
│   │   ├── call.repository.ts
│   │   ├── stream.repository.ts
│   │   ├── message.repository.ts
│   │   └── conversation.repository.ts
│   ├── middleware/
│   │   ├── auth.middleware.ts
│   │   ├── error.middleware.ts
│   │   └── validation.middleware.ts
│   ├── utils/
│   │   ├── jwt.ts
│   │   ├── validators.ts
│   │   ├── logger.ts
│   │   └── errors.ts
│   ├── config/
│   │   ├── database.ts
│   │   └── env.ts
│   └── server.ts
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── tests/
│   ├── unit/
│   └── integration/
├── .env
├── .env.example
├── .gitignore
├── package.json
└── tsconfig.json
```

### 1.3 Install Dependencies

```bash
npm install express cors helmet dotenv bcryptjs jsonwebtoken uuid redis socket.io
npm install -D typescript @types/express @types/node @types/bcryptjs ts-node nodemon
```

### 1.4 Package.json Configuration

```json
{
  "name": "videostream-pro-backend",
  "version": "1.0.0",
  "description": "VideoStream Pro - Video Call Streaming Platform",
  "main": "dist/server.js",
  "scripts": {
    "dev": "nodemon --exec ts-node src/server.ts",
    "build": "tsc",
    "start": "node dist/server.js",
    "db:migrate": "prisma migrate dev",
    "db:push": "prisma db push",
    "db:seed": "prisma db seed",
    "db:studio": "prisma studio",
    "db:reset": "prisma migrate reset",
    "test": "jest",
    "test:watch": "jest --watch"
  },
  "dependencies": {
    "@prisma/client": "^5.7.0",
    "express": "^4.18.2",
    "cors": "^2.8.5",
    "helmet": "^7.1.0",
    "dotenv": "^16.3.1",
    "bcryptjs": "^2.4.3",
    "jsonwebtoken": "^9.1.2",
    "uuid": "^9.0.1",
    "redis": "^4.6.11",
    "socket.io": "^4.7.2"
  },
  "devDependencies": {
    "@types/express": "^4.17.21",
    "@types/node": "^20.10.6",
    "@types/bcryptjs": "^2.4.6",
    "typescript": "^5.3.3",
    "ts-node": "^10.9.2",
    "nodemon": "^3.0.2",
    "prisma": "^5.7.0"
  }
}
```

### 1.5 TypeScript Configuration

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "moduleResolution": "node"
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
```

---

## Part 2: Database Connection Setup

### 2.1 Prisma Client Configuration

```typescript
// src/config/database.ts
import { PrismaClient } from '@prisma/client';
import logger from '../utils/logger';

let prisma: PrismaClient;

function getPrismaClient(): PrismaClient {
  if (!prisma) {
    prisma = new PrismaClient({
      log: ['query', 'error', 'warn'],
    });

    // Add event listeners
    prisma.$on('query', (e) => {
      if (process.env.NODE_ENV === 'development') {
        logger.debug(`Query: ${e.query} (${e.duration}ms)`);
      }
    });
  }

  return prisma;
}

async function disconnectPrisma(): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
  }
}

export { getPrismaClient, disconnectPrisma };
```

### 2.2 Environment Configuration

```typescript
// src/config/env.ts
import dotenv from 'dotenv';

dotenv.config();

export const config = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '3000'),
  DATABASE_URL: process.env.DATABASE_URL,
  JWT_SECRET: process.env.JWT_SECRET || 'your-secret-key',
  JWT_EXPIRY: process.env.JWT_EXPIRY || '1h',
  REFRESH_TOKEN_SECRET: process.env.REFRESH_TOKEN_SECRET || 'refresh-secret',
  REFRESH_TOKEN_EXPIRY: process.env.REFRESH_TOKEN_EXPIRY || '30d',
  REDIS_URL: process.env.REDIS_URL || 'redis://localhost:6379',
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:3000',
};

// Validate required env vars
const requiredEnvVars = ['DATABASE_URL', 'JWT_SECRET'];
requiredEnvVars.forEach((varName) => {
  if (!process.env[varName]) {
    throw new Error(`Missing required environment variable: ${varName}`);
  }
});
```

### 2.3 .env File

```env
# Database
DATABASE_URL="postgresql://videostream:password@localhost:5432/videostream_production?schema=public"
DATABASE_POOL_SIZE=20

# Server
NODE_ENV=development
PORT=3000

# JWT
JWT_SECRET=your-secret-jwt-key-here
JWT_EXPIRY=1h
REFRESH_TOKEN_SECRET=your-secret-refresh-key-here
REFRESH_TOKEN_EXPIRY=30d

# Redis
REDIS_URL=redis://localhost:6379

# CORS
CORS_ORIGIN=http://localhost:3000
```

---

## Part 3: Repository Pattern Implementation

### 3.1 User Repository

```typescript
// src/repositories/user.repository.ts
import { PrismaClient, User, Prisma } from '@prisma/client';

export class UserRepository {
  constructor(private prisma: PrismaClient) {}

  async create(data: Prisma.UserCreateInput): Promise<User> {
    return this.prisma.user.create({ data });
  }

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { id },
      include: {
        streams: { take: 5, orderBy: { createdAt: 'desc' } },
        followers: { take: 10 },
      }
    });
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findByUsername(username: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { username } });
  }

  async update(id: string, data: Prisma.UserUpdateInput): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data,
    });
  }

  async delete(id: string): Promise<User> {
    return this.prisma.user.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
      }
    });
  }

  async search(query: string, limit: number = 10): Promise<User[]> {
    return this.prisma.user.findMany({
      where: {
        AND: [
          { isDeleted: false },
          {
            OR: [
              { displayName: { search: query } },
              { username: { search: query } },
              { bio: { search: query } }
            ]
          }
        ]
      },
      take: limit
    });
  }

  async findMany(params: {
    skip?: number;
    take?: number;
    where?: Prisma.UserWhereInput;
    orderBy?: Prisma.UserOrderByWithRelationInput;
  }): Promise<User[]> {
    return this.prisma.user.findMany(params);
  }

  async count(where?: Prisma.UserWhereInput): Promise<number> {
    return this.prisma.user.count({ where });
  }
}
```

### 3.2 Call Repository

```typescript
// src/repositories/call.repository.ts
import { PrismaClient, Call, Prisma } from '@prisma/client';

export class CallRepository {
  constructor(private prisma: PrismaClient) {}

  async create(data: Prisma.CallCreateInput): Promise<Call> {
    return this.prisma.call.create({ data });
  }

  async findById(id: string): Promise<Call | null> {
    return this.prisma.call.findUnique({
      where: { id },
      include: {
        initiator: { select: { id: true, email: true, displayName: true } },
        recipient: { select: { id: true, email: true, displayName: true } }
      }
    });
  }

  async findByCallId(callId: string): Promise<Call | null> {
    return this.prisma.call.findUnique({ where: { callId } });
  }

  async update(id: string, data: Prisma.CallUpdateInput): Promise<Call> {
    return this.prisma.call.update({
      where: { id },
      data
    });
  }

  async findUserCalls(userId: string, limit: number = 20): Promise<Call[]> {
    return this.prisma.call.findMany({
      where: {
        OR: [
          { initiatorId: userId },
          { recipientId: userId }
        ]
      },
      orderBy: { createdAt: 'desc' },
      take: limit
    });
  }

  async findActiveCalls(userId: string): Promise<Call[]> {
    return this.prisma.call.findMany({
      where: {
        AND: [
          { OR: [{ initiatorId: userId }, { recipientId: userId }] },
          { status: { in: ['PENDING', 'RINGING', 'ACTIVE', 'ON_HOLD'] } }
        ]
      }
    });
  }

  async getCallStatistics(userId: string): Promise<any> {
    return this.prisma.call.aggregate({
      where: { OR: [{ initiatorId: userId }, { recipientId: userId }] },
      _count: true,
      _avg: { durationSeconds: true }
    });
  }
}
```

### 3.3 Stream Repository

```typescript
// src/repositories/stream.repository.ts
import { PrismaClient, Stream, Prisma } from '@prisma/client';

export class StreamRepository {
  constructor(private prisma: PrismaClient) {}

  async create(data: Prisma.StreamCreateInput): Promise<Stream> {
    return this.prisma.stream.create({ data });
  }

  async findById(id: string): Promise<Stream | null> {
    return this.prisma.stream.findUnique({
      where: { id },
      include: {
        streamer: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true
          }
        },
        recording: true
      }
    });
  }

  async findByStreamId(streamId: string): Promise<Stream | null> {
    return this.prisma.stream.findUnique({ where: { streamId } });
  }

  async findByStreamKey(streamKey: string): Promise<Stream | null> {
    return this.prisma.stream.findUnique({ where: { streamKey } });
  }

  async update(id: string, data: Prisma.StreamUpdateInput): Promise<Stream> {
    return this.prisma.stream.update({
      where: { id },
      data
    });
  }

  async findStreamerStreams(streamerId: string): Promise<Stream[]> {
    return this.prisma.stream.findMany({
      where: { streamerId },
      orderBy: { createdAt: 'desc' }
    });
  }

  async findActiveStreams(): Promise<Stream[]> {
    return this.prisma.stream.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { concurrentViewers: 'desc' }
    });
  }

  async findByCategory(category: string, limit: number = 20): Promise<Stream[]> {
    return this.prisma.stream.findMany({
      where: { category, status: 'ACTIVE' },
      take: limit,
      orderBy: { concurrentViewers: 'desc' }
    });
  }

  async search(query: string, limit: number = 10): Promise<Stream[]> {
    return this.prisma.stream.findMany({
      where: {
        OR: [
          { title: { search: query } },
          { description: { search: query } }
        ]
      },
      take: limit
    });
  }
}
```

### 3.4 Message Repository

```typescript
// src/repositories/message.repository.ts
import { PrismaClient, Message, Prisma } from '@prisma/client';

export class MessageRepository {
  constructor(private prisma: PrismaClient) {}

  async create(data: Prisma.MessageCreateInput): Promise<Message> {
    return this.prisma.message.create({ data });
  }

  async findById(id: string): Promise<Message | null> {
    return this.prisma.message.findUnique({
      where: { id },
      include: {
        sender: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true
          }
        }
      }
    });
  }

  async findConversationMessages(
    conversationId: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<Message[]> {
    return this.prisma.message.findMany({
      where: {
        AND: [
          { conversationId },
          { isDeleted: false }
        ]
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset
    });
  }

  async update(id: string, data: Prisma.MessageUpdateInput): Promise<Message> {
    return this.prisma.message.update({
      where: { id },
      data
    });
  }

  async softDelete(id: string, deletedBy: string): Promise<Message> {
    return this.prisma.message.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        deletedBy
      }
    });
  }

  async search(query: string, conversationId: string): Promise<Message[]> {
    return this.prisma.message.findMany({
      where: {
        AND: [
          { conversationId },
          { content: { search: query } },
          { isDeleted: false }
        ]
      }
    });
  }

  async markAsRead(messageId: string, userId: string): Promise<Message> {
    const message = await this.findById(messageId);
    if (!message) throw new Error('Message not found');

    const readBy = JSON.parse(message.readBy as string || '[]');
    if (!readBy.some((r: any) => r.userId === userId)) {
      readBy.push({ userId, readAt: new Date() });
    }

    return this.update(messageId, {
      readBy: JSON.stringify(readBy),
      status: 'READ'
    });
  }
}
```

### 3.5 Conversation Repository

```typescript
// src/repositories/conversation.repository.ts
import { PrismaClient, Conversation, Prisma } from '@prisma/client';

export class ConversationRepository {
  constructor(private prisma: PrismaClient) {}

  async create(data: Prisma.ConversationCreateInput): Promise<Conversation> {
    return this.prisma.conversation.create({ data });
  }

  async findById(id: string): Promise<Conversation | null> {
    return this.prisma.conversation.findUnique({
      where: { id },
      include: {
        messages: {
          take: 50,
          orderBy: { createdAt: 'desc' }
        }
      }
    });
  }

  async findOrCreateDirect(members: string[]): Promise<Conversation> {
    const sorted = members.sort();
    const existing = await this.prisma.conversation.findFirst({
      where: {
        AND: [
          { type: 'DIRECT' },
          {
            directMembers: {
              hasEvery: sorted
            }
          }
        ]
      }
    });

    if (existing) return existing;

    return this.create({
      type: 'DIRECT',
      conversationId: `direct-${sorted.join('-')}`,
      directMembers: sorted
    });
  }

  async findUserConversations(userId: string): Promise<Conversation[]> {
    return this.prisma.conversation.findMany({
      where: {
        directMembers: { has: userId },
        isArchived: false
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' }
        }
      }
    });
  }

  async update(id: string, data: Prisma.ConversationUpdateInput): Promise<Conversation> {
    return this.prisma.conversation.update({
      where: { id },
      data
    });
  }

  async archive(id: string): Promise<Conversation> {
    return this.update(id, { isArchived: true });
  }

  async unarchive(id: string): Promise<Conversation> {
    return this.update(id, { isArchived: false });
  }

  async mute(id: string): Promise<Conversation> {
    return this.update(id, { isMuted: true });
  }

  async unmute(id: string): Promise<Conversation> {
    return this.update(id, { isMuted: false });
  }
}
```

---

## Part 4: Service Layer Implementation

### 4.1 User Service

```typescript
// src/services/user.service.ts
import { UserRepository } from '../repositories/user.repository';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

export class UserService {
  private userRepository: UserRepository;

  constructor(prisma: PrismaClient) {
    this.userRepository = new UserRepository(prisma);
  }

  async createUser(input: {
    email: string;
    username: string;
    displayName: string;
    password: string;
  }) {
    // Check if user exists
    const existing = await this.userRepository.findByEmail(input.email);
    if (existing) {
      throw new Error('Email already in use');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(input.password, 12);

    // Create user
    return this.userRepository.create({
      id: uuidv4(),
      email: input.email,
      username: input.username,
      displayName: input.displayName,
      passwordHash
    });
  }

  async authenticateUser(email: string, password: string) {
    const user = await this.userRepository.findByEmail(email);
    if (!user) {
      throw new Error('User not found');
    }

    // Compare password
    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      throw new Error('Invalid password');
    }

    return user;
  }

  async getUserProfile(userId: string) {
    return this.userRepository.findById(userId);
  }

  async updateUserProfile(userId: string, data: any) {
    return this.userRepository.update(userId, data);
  }

  async searchUsers(query: string) {
    return this.userRepository.search(query);
  }

  async getUserStats(userId: string) {
    const user = await this.userRepository.findById(userId);
    if (!user) throw new Error('User not found');

    return {
      userId,
      totalCalls: user.totalCalls,
      totalStreams: user.totalStreams,
      totalFollowers: user.totalFollowers,
      totalFollowing: user.totalFollowing,
      totalDonationsReceived: user.totalDonationsReceived,
      totalHoursStreamed: user.totalHoursStreamed
    };
  }
}
```

### 4.2 Call Service

```typescript
// src/services/call.service.ts
import { CallRepository } from '../repositories/call.repository';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';

export class CallService {
  private callRepository: CallRepository;

  constructor(private prisma: PrismaClient) {
    this.callRepository = new CallRepository(prisma);
  }

  async initiateCall(input: {
    initiatorId: string;
    recipientId: string;
  }) {
    return this.callRepository.create({
      id: uuidv4(),
      callId: `call-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      initiatorId: input.initiatorId,
      recipientId: input.recipientId,
      status: 'PENDING'
    });
  }

  async acceptCall(callId: string) {
    const call = await this.callRepository.findByCallId(callId);
    if (!call) throw new Error('Call not found');

    return this.callRepository.update(call.id, {
      status: 'ACTIVE',
      startTime: new Date()
    });
  }

  async rejectCall(callId: string) {
    const call = await this.callRepository.findByCallId(callId);
    if (!call) throw new Error('Call not found');

    return this.callRepository.update(call.id, {
      status: 'REJECTED'
    });
  }

  async endCall(callId: string) {
    const call = await this.callRepository.findByCallId(callId);
    if (!call) throw new Error('Call not found');

    const duration = call.startTime
      ? Math.floor((Date.now() - call.startTime.getTime()) / 1000)
      : 0;

    return this.callRepository.update(call.id, {
      status: 'ENDED',
      endTime: new Date(),
      durationSeconds: duration
    });
  }

  async recordQuality(callId: string, metrics: {
    audioQualityScore: number;
    videoQualityScore: number;
    averageLatencyMs: number;
    packetLossPercentage: number;
    jitterMs: number;
  }) {
    const call = await this.callRepository.findByCallId(callId);
    if (!call) throw new Error('Call not found');

    const overallScore = (
      metrics.audioQualityScore +
      metrics.videoQualityScore
    ) / 2;

    return this.callRepository.update(call.id, {
      audioQualityScore: metrics.audioQualityScore,
      videoQualityScore: metrics.videoQualityScore,
      overallQualityScore: overallScore,
      averageLatencyMs: metrics.averageLatencyMs,
      packetLossPercentage: metrics.packetLossPercentage,
      jitterMs: metrics.jitterMs
    });
  }

  async getUserCallHistory(userId: string, limit: number = 20) {
    return this.callRepository.findUserCalls(userId, limit);
  }

  async getCallStatistics(userId: string) {
    return this.callRepository.getCallStatistics(userId);
  }
}
```

---

## Part 5: Controller Implementation

### 5.1 Auth Controller

```typescript
// src/controllers/auth.controller.ts
import { Request, Response } from 'express';
import { UserService } from '../services/user.service';
import { generateTokens } from '../utils/jwt';
import { getPrismaClient } from '../config/database';

const prisma = getPrismaClient();
const userService = new UserService(prisma);

export const authController = {
  async register(req: Request, res: Response) {
    try {
      const { email, username, displayName, password } = req.body;

      const user = await userService.createUser({
        email,
        username,
        displayName,
        password
      });

      const { accessToken, refreshToken } = generateTokens(user.id);

      res.status(201).json({
        success: true,
        data: {
          user: {
            id: user.id,
            email: user.email,
            username: user.username,
            displayName: user.displayName
          },
          accessToken,
          refreshToken
        }
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message
      });
    }
  },

  async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body;

      const user = await userService.authenticateUser(email, password);
      const { accessToken, refreshToken } = generateTokens(user.id);

      res.status(200).json({
        success: true,
        data: {
          user: {
            id: user.id,
            email: user.email,
            username: user.username,
            displayName: user.displayName
          },
          accessToken,
          refreshToken
        }
      });
    } catch (error: any) {
      res.status(401).json({
        success: false,
        error: error.message
      });
    }
  },

  async getProfile(req: Request, res: Response) {
    try {
      const user = await userService.getUserProfile(req.user.id);

      res.status(200).json({
        success: true,
        data: { user }
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message
      });
    }
  }
};
```

### 5.2 User Controller

```typescript
// src/controllers/user.controller.ts
import { Request, Response } from 'express';
import { UserService } from '../services/user.service';
import { getPrismaClient } from '../config/database';

const prisma = getPrismaClient();
const userService = new UserService(prisma);

export const userController = {
  async updateProfile(req: Request, res: Response) {
    try {
      const { displayName, bio, avatarUrl } = req.body;

      const user = await userService.updateUserProfile(req.user.id, {
        displayName,
        bio,
        avatarUrl
      });

      res.status(200).json({
        success: true,
        data: { user }
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message
      });
    }
  },

  async searchUsers(req: Request, res: Response) {
    try {
      const { q, limit } = req.query;

      if (!q || typeof q !== 'string') {
        return res.status(400).json({
          success: false,
          error: 'Query parameter required'
        });
      }

      const users = await userService.searchUsers(q);

      res.status(200).json({
        success: true,
        data: { users }
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message
      });
    }
  },

  async getStats(req: Request, res: Response) {
    try {
      const stats = await userService.getUserStats(req.user.id);

      res.status(200).json({
        success: true,
        data: { stats }
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message
      });
    }
  }
};
```

---

## Part 6: Express Server Setup

### 6.1 Main Server File

```typescript
// src/server.ts
import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config/env';
import { getPrismaClient, disconnectPrisma } from './config/database';
import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import callRoutes from './routes/call.routes';
import streamRoutes from './routes/stream.routes';
import messageRoutes from './routes/message.routes';
import { errorMiddleware } from './middleware/error.middleware';

const app: Application = express();

// Middleware
app.use(helmet());
app.use(cors({
  origin: config.CORS_ORIGIN,
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date() });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/calls', callRoutes);
app.use('/api/streams', streamRoutes);
app.use('/api/messages', messageRoutes);

// Error handling
app.use(errorMiddleware);

// Start server
const PORT = config.PORT;
const server = app.listen(PORT, () => {
  console.log(`✅ Server running on port ${PORT}`);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('Shutting down gracefully...');
  server.close(async () => {
    await disconnectPrisma();
    console.log('Database connection closed');
    process.exit(0);
  });
});

export default app;
```

---

## Part 7: Database Migrations

### 7.1 Create Initial Migration

```bash
npx prisma migrate dev --name init
```

### 7.2 Add Migration for New Fields

```bash
npx prisma migrate dev --name add_new_fields
```

### 7.3 Deploy to Production

```bash
npx prisma migrate deploy
```

---

## Part 8: Testing

### 8.1 Unit Test Example

```typescript
// tests/unit/user.service.test.ts
import { UserService } from '../../src/services/user.service';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

jest.mock('@prisma/client');

describe('UserService', () => {
  let userService: UserService;
  let prismaMock: any;

  beforeEach(() => {
    prismaMock = {
      user: {
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn()
      }
    };
    userService = new UserService(prismaMock as PrismaClient);
  });

  describe('createUser', () => {
    it('should create a new user', async () => {
      const input = {
        email: 'test@example.com',
        username: 'testuser',
        displayName: 'Test User',
        password: 'password123'
      };

      prismaMock.user.create.mockResolvedValue({
        id: 'user-1',
        ...input,
        passwordHash: 'hashed'
      });

      const result = await userService.createUser(input);

      expect(result.email).toBe(input.email);
      expect(prismaMock.user.create).toHaveBeenCalled();
    });
  });
});
```

---

## Part 9: Deployment

### 9.1 Docker Setup

```dockerfile
# Dockerfile
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY prisma ./prisma/
COPY src ./src/
COPY tsconfig.json ./

RUN npm run build

RUN npx prisma migrate deploy

CMD ["npm", "start"]
```

### 9.2 Docker Compose

```yaml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    environment:
      POSTGRES_USER: videostream
      POSTGRES_PASSWORD: password
      POSTGRES_DB: videostream_production
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

  app:
    build: .
    ports:
      - "3000:3000"
    depends_on:
      - postgres
    environment:
      DATABASE_URL: postgresql://videostream:password@postgres:5432/videostream_production
    command: npm run dev

volumes:
  postgres_data:
```

---

## Best Practices Checklist

- [ ] Use repository pattern for data access
- [ ] Implement service layer for business logic
- [ ] Use TypeScript for type safety
- [ ] Implement error handling middleware
- [ ] Use transactions for atomic operations
- [ ] Validate inputs before database operations
- [ ] Implement pagination for list endpoints
- [ ] Use middleware for authentication/authorization
- [ ] Log all database queries in development
- [ ] Implement connection pooling
- [ ] Use prepared statements (Prisma does this)
- [ ] Implement rate limiting
- [ ] Use Prisma migrations for schema changes
- [ ] Test database operations
- [ ] Monitor query performance
- [ ] Implement caching strategy
- [ ] Use environment variables for configuration
- [ ] Implement soft deletes where appropriate

---

**Last Updated:** January 15, 2024
**Version:** 1.0
**Status:** Production Ready
**Framework:** Express.js + Prisma ORM
**Database:** PostgreSQL
