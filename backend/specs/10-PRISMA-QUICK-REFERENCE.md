# Prisma ORM Quick Reference Guide

## Setup Commands

```bash
# Install
npm install @prisma/client
npm install -D prisma

# Initialize
npx prisma init

# Generate Prisma Client
npx prisma generate

# Create migration
npx prisma migrate dev --name init

# Deploy migrations
npx prisma migrate deploy

# View database UI
npx prisma studio

# Reset database (dev only)
npx prisma migrate reset
```

---

## Basic CRUD Operations

### Create
```typescript
const user = await prisma.user.create({
  data: {
    email: 'john@example.com',
    username: 'john',
    displayName: 'John Doe',
    passwordHash: 'hashed'
  }
});
```

### Read (Find One)
```typescript
const user = await prisma.user.findUnique({
  where: { id: 'user-123' }
});

const user = await prisma.user.findFirst({
  where: { email: 'john@example.com' }
});
```

### Read (Find Many)
```typescript
const users = await prisma.user.findMany({
  where: { tier: 'PREMIUM' },
  orderBy: { createdAt: 'desc' },
  skip: 0,
  take: 20
});
```

### Update
```typescript
const user = await prisma.user.update({
  where: { id: 'user-123' },
  data: { displayName: 'New Name' }
});

// Update many
const result = await prisma.user.updateMany({
  where: { tier: 'FREE' },
  data: { notificationPreference: 'IMPORTANT' }
});
```

### Delete
```typescript
const user = await prisma.user.delete({
  where: { id: 'user-123' }
});

// Soft delete
const user = await prisma.user.update({
  where: { id: 'user-123' },
  data: {
    isDeleted: true,
    deletedAt: new Date()
  }
});
```

---

## Advanced Queries

### Include Relations
```typescript
const user = await prisma.user.findUnique({
  where: { id: 'user-123' },
  include: {
    streams: { take: 5 },
    followers: true,
    initiatedCalls: { take: 10 }
  }
});
```

### Select Specific Fields
```typescript
const user = await prisma.user.findUnique({
  where: { id: 'user-123' },
  select: {
    id: true,
    email: true,
    displayName: true,
    streams: { select: { id: true, title: true } }
  }
});
```

### Where Conditions
```typescript
// Equals
where: { status: 'ACTIVE' }

// Not equals
where: { status: { not: 'DELETED' } }

// In list
where: { status: { in: ['ACTIVE', 'PENDING'] } }

// Not in list
where: { status: { notIn: ['DELETED'] } }

// Greater than
where: { totalCalls: { gt: 10 } }

// Greater than or equal
where: { createdAt: { gte: new Date('2024-01-01') } }

// Less than
where: { totalCalls: { lt: 100 } }

// Contains string
where: { displayName: { contains: 'John' } }

// Starts with
where: { email: { startsWith: 'john' } }

// AND
where: {
  AND: [
    { tier: 'PREMIUM' },
    { isDeleted: false }
  ]
}

// OR
where: {
  OR: [
    { tier: 'PREMIUM' },
    { tier: 'ENTERPRISE' }
  ]
}

// NOT
where: {
  NOT: { isDeleted: true }
}
```

### Sorting
```typescript
// Single field
orderBy: { createdAt: 'desc' }

// Multiple fields
orderBy: [
  { tier: 'asc' },
  { createdAt: 'desc' }
]
```

### Pagination
```typescript
const page = 1;
const pageSize = 20;

const users = await prisma.user.findMany({
  skip: (page - 1) * pageSize,
  take: pageSize
});

const total = await prisma.user.count();
const totalPages = Math.ceil(total / pageSize);
```

---

## Aggregations

```typescript
// Count
const count = await prisma.user.count({
  where: { tier: 'PREMIUM' }
});

// Sum
const total = await prisma.call.aggregate({
  _sum: { durationSeconds: true }
});

// Average
const avg = await prisma.call.aggregate({
  _avg: { overallQualityScore: true }
});

// Min/Max
const stats = await prisma.call.aggregate({
  _min: { createdAt: true },
  _max: { createdAt: true }
});

// Group By
const stats = await prisma.call.groupBy({
  by: ['status'],
  _count: true,
  _avg: { durationSeconds: true }
});
```

---

## Transactions

### Transaction (Atomic)
```typescript
const result = await prisma.$transaction(async (prisma) => {
  const user = await prisma.user.create({
    data: {
      email: 'test@example.com',
      username: 'test',
      displayName: 'Test',
      passwordHash: 'hash'
    }
  });

  const notification = await prisma.notification.create({
    data: {
      recipientId: user.id,
      type: 'WELCOME',
      title: 'Welcome!',
      message: 'Welcome to VideoStream'
    }
  });

  return { user, notification };
});
```

### Raw Queries
```typescript
const users = await prisma.$queryRaw`
  SELECT * FROM users WHERE tier = $1
`;

const result = await prisma.$executeRaw`
  UPDATE users SET tier = $1 WHERE id = $2
`;
```

---

## Common Patterns

### Create or Update (Upsert)
```typescript
const user = await prisma.user.upsert({
  where: { email: 'john@example.com' },
  update: { displayName: 'New Name' },
  create: {
    email: 'john@example.com',
    username: 'john',
    displayName: 'John',
    passwordHash: 'hash'
  }
});
```

### Find or Throw
```typescript
const user = await prisma.user.findUniqueOrThrow({
  where: { id: 'user-123' }
});
```

### Batch Operations
```typescript
const users = await prisma.user.findMany({
  where: { tier: 'FREE' },
  take: 1000
});

const updated = await prisma.user.updateMany({
  where: { id: { in: users.map(u => u.id) } },
  data: { tier: 'PREMIUM' }
});
```

### Search with Full-Text
```typescript
const results = await prisma.user.findMany({
  where: {
    OR: [
      { displayName: { search: 'john' } },
      { username: { search: 'john' } },
      { bio: { search: 'john' } }
    ]
  },
  take: 10
});
```

---

## Enums

### Define in Schema
```prisma
enum Tier {
  FREE
  PREMIUM
  STREAMER
  ENTERPRISE
}

enum UserStatus {
  ACTIVE
  INACTIVE
  SUSPENDED
  DELETED
}
```

### Use in Queries
```typescript
const user = await prisma.user.create({
  data: {
    email: 'test@example.com',
    tier: 'PREMIUM',
    status: 'ACTIVE'
  }
});

const premiumUsers = await prisma.user.findMany({
  where: { tier: 'PREMIUM' }
});
```

---

## Relationships

### One-to-Many (User → Calls)
```typescript
// Create with relation
const call = await prisma.call.create({
  data: {
    callId: 'call-123',
    initiatorId: 'user-1',
    recipientId: 'user-2',
    status: 'ACTIVE'
  }
});

// Query with relation
const user = await prisma.user.findUnique({
  where: { id: 'user-1' },
  include: { initiatedCalls: true }
});
```

### Many-to-Many (User → User followers)
```typescript
// Add follower
const user = await prisma.user.update({
  where: { id: 'user-1' },
  data: {
    followers: {
      connect: { id: 'user-2' }
    }
  }
});

// Query followers
const user = await prisma.user.findUnique({
  where: { id: 'user-1' },
  include: { followers: true }
});

// Disconnect (remove follower)
const user = await prisma.user.update({
  where: { id: 'user-1' },
  data: {
    followers: {
      disconnect: { id: 'user-2' }
    }
  }
});
```

---

## Middleware

### Query Logging
```typescript
prisma.$use(async (params, next) => {
  const before = Date.now();
  const result = await next(params);
  const after = Date.now();
  
  console.log(`${params.model}.${params.action} - ${after - before}ms`);
  return result;
});
```

### Soft Delete Middleware
```typescript
prisma.$use(async (params, next) => {
  if (params.model === 'User' && params.action === 'delete') {
    params.action = 'update';
    params.args.data = {
      isDeleted: true,
      deletedAt: new Date()
    };
  }
  
  if (params.model === 'User' && params.action === 'findMany') {
    if (params.args.where) {
      params.args.where.AND = params.args.where.AND || [];
      params.args.where.AND.push({ isDeleted: false });
    } else {
      params.args.where = { isDeleted: false };
    }
  }
  
  return next(params);
});
```

---

## Error Handling

### Error Types
```typescript
import { PrismaClientKnownRequestError } from '@prisma/client/runtime';

try {
  const user = await prisma.user.create({
    data: {
      email: 'test@example.com',
      username: 'test',
      displayName: 'Test',
      passwordHash: 'hash'
    }
  });
} catch (error) {
  if (error instanceof PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      // Unique constraint failed
      console.error('User already exists');
    } else if (error.code === 'P2025') {
      // Record not found
      console.error('User not found');
    } else if (error.code === 'P2003') {
      // Foreign key constraint failed
      console.error('Invalid reference');
    }
  }
}
```

### Error Codes
- `P2000`: Query argument exceeds limit
- `P2001`: Record not found
- `P2002`: Unique constraint violated
- `P2003`: Foreign key constraint failed
- `P2004`: Required relation violation
- `P2005`: Invalid field value
- `P2006`: Value too long for column
- `P2007`: Data validation error
- `P2008`: Query parsing error
- `P2009`: Query validation error
- `P2010`: Query execution error
- `P2011`: Null constraint violation
- `P2012`: Missing required field
- `P2013`: Missing required argument
- `P2014`: Required relation violation
- `P2015`: Related records not found
- `P2016`: Query interpretation error
- `P2017`: Related records not connected
- `P2018`: Required connected records not found
- `P2019`: Input validation error
- `P2020`: Value too long
- `P2021`: Table does not exist
- `P2022`: Column does not exist
- `P2023`: Inconsistent column data
- `P2024`: Failed to fetch
- `P2025`: Required record not found

---

## Performance Tips

### 1. Use `select` over `include`
```typescript
// Good - only gets needed fields
const data = await prisma.user.findMany({
  select: {
    id: true,
    email: true,
    streams: { select: { id: true, title: true } }
  }
});

// Slower - gets all fields
const data = await prisma.user.findMany({
  include: { streams: true }
});
```

### 2. Batch Updates
```typescript
// Good
const result = await prisma.user.updateMany({
  where: { tier: 'FREE' },
  data: { notificationPreference: 'IMPORTANT' }
});

// Slower - multiple updates
for (const user of users) {
  await prisma.user.update({
    where: { id: user.id },
    data: { notificationPreference: 'IMPORTANT' }
  });
}
```

### 3. Pagination
```typescript
const page = 1;
const pageSize = 50;

const users = await prisma.user.findMany({
  skip: (page - 1) * pageSize,
  take: pageSize
});
```

### 4. Use Indexes
```prisma
model User {
  id String @id @default(uuid())
  email String @unique
  username String @unique
  createdAt DateTime @default(now())

  @@index([createdAt])
  @@index([email])
}
```

---

## Connection String Examples

### Local Development
```
postgresql://user:password@localhost:5432/dbname
```

### Docker
```
postgresql://user:password@postgres:5432/dbname
```

### AWS RDS
```
postgresql://user:password@db.xxxxx.amazonaws.com:5432/dbname
```

### Production with SSL
```
postgresql://user:password@host:5432/dbname?sslmode=require
```

### Connection Pool
```
postgresql://user:password@host:5432/dbname?connection_limit=20
```

---

## Useful Commands

```bash
# Generate Prisma Client after schema changes
npx prisma generate

# View current schema
npx prisma db pull

# Format schema file
npx prisma format

# Validate schema
npx prisma validate

# Check migrations status
npx prisma migrate status

# View specific migration
npx prisma migrate resolve --applied "init"

# Create data only (no schema)
npx prisma db seed

# Check database connection
npx prisma db execute --stdin < query.sql
```

---

## TypeScript Types

```typescript
import { User, Call, Stream, Message, Prisma } from '@prisma/client';

// Use Prisma input types
type UserCreateInput = Prisma.UserCreateInput;
type UserUpdateInput = Prisma.UserUpdateInput;
type UserWhereInput = Prisma.UserWhereInput;

// Type-safe query functions
async function getUser(id: string): Promise<User | null> {
  return prisma.user.findUnique({ where: { id } });
}

// Extend types for custom operations
interface UserWithStats extends User {
  totalCalls: number;
  totalStreams: number;
}
```

---

## Environment Variables

```env
# Required
DATABASE_URL="postgresql://user:pass@localhost:5432/db"

# Optional
DATABASE_POOL_SIZE=20
DATABASE_URL_REPLICA="postgresql://user:pass@replica:5432/db"
DATABASE_STATEMENT_CACHE_SIZE=200
DATABASE_STATEMENT_CACHE_SIZE_MULTIPLIER=1
```

---

## Debugging

### Enable Query Logging
```typescript
const prisma = new PrismaClient({
  log: ['query', 'error', 'warn', 'info']
});
```

### View Prisma Debug Logs
```bash
DEBUG=prisma:* node server.js
```

### Use Prisma Studio
```bash
npx prisma studio
```

---

## Resources

- [Prisma Documentation](https://www.prisma.io/docs/)
- [Prisma GitHub](https://github.com/prisma/prisma)
- [Prisma Discord](https://discord.gg/KQyTW2H5ca)
- [Prisma Blog](https://www.prisma.io/blog/)

---

**Last Updated:** January 15, 2024
**Version:** 1.0
**Status:** Production Ready
