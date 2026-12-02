# Node.js Best Practices Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Node.js development standards and patterns  
> **Updated**: February 5, 2026

---

## Overview

This skill provides comprehensive Node.js development guidelines covering project structure, performance optimization, security, error handling, and async patterns for NestJS and Express applications.

---

## Project Structure (NestJS)

```
src/
├── app.module.ts              # Root module
├── main.ts                    # Application entry point
├── common/                    # Shared utilities
│   ├── decorators/
│   ├── filters/
│   ├── guards/
│   ├── interceptors/
│   └── pipes/
├── config/                    # Configuration modules
│   ├── app.config.ts
│   ├── database.config.ts
│   └── jwt.config.ts
├── domains/                   # Domain-driven modules
│   ├── identity/              # Auth, users, profiles
│   ├── connection/            # Matching, alignment
│   └── communication/         # Chat, notifications
└── infrastructure/            # External services
    ├── database/
    ├── cache/
    └── queue/
```

---

## Async/Await Patterns

### Always Use Async/Await

```typescript
// ✅ CORRECT
async function getUser(id: string): Promise<User> {
  const user = await this.userRepository.findOne(id);
  if (!user) {
    throw new NotFoundException(`User ${id} not found`);
  }
  return user;
}

// ❌ WRONG - Callback style
function getUser(id: string, callback: (err, user) => void) {
  this.userRepository.findOne(id, callback);
}
```

### Parallel Execution

```typescript
// ✅ Run independent operations in parallel
const [user, profile, settings] = await Promise.all([
  this.userService.findById(userId),
  this.profileService.findByUserId(userId),
  this.settingsService.findByUserId(userId),
]);

// ❌ Sequential when not needed
const user = await this.userService.findById(userId);
const profile = await this.profileService.findByUserId(userId);
const settings = await this.settingsService.findByUserId(userId);
```

### Promise.allSettled for Fault Tolerance

```typescript
// When some operations may fail but others should continue
const results = await Promise.allSettled([
  sendEmail(user.email),
  sendSMS(user.phone),
  sendPushNotification(user.deviceToken),
]);

const successes = results.filter((r) => r.status === 'fulfilled');
const failures = results.filter((r) => r.status === 'rejected');
this.logger.warn(`Notifications: ${successes.length} sent, ${failures.length} failed`);
```

---

## Error Handling

### Custom Exception Filter

```typescript
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    const message =
      exception instanceof HttpException ? exception.message : 'Internal server error';

    response.status(status).json({
      success: false,
      error: {
        code: this.getErrorCode(status),
        message,
        requestId: request.headers['x-request-id'],
        timestamp: new Date().toISOString(),
      },
    });
  }
}
```

### Domain-Specific Exceptions

```typescript
// Create domain-specific exceptions
export class UserNotFoundException extends NotFoundException {
  constructor(id: string) {
    super(`User with ID ${id} not found`);
  }
}

export class EmailAlreadyExistsException extends ConflictException {
  constructor(email: string) {
    super(`User with email ${email} already exists`);
  }
}

export class TokenExpiredException extends UnauthorizedException {
  constructor() {
    super('Token has expired');
  }
}
```

---

## Validation

### DTO Validation with class-validator

```typescript
import { IsEmail, IsString, MinLength, MaxLength, Matches } from 'class-validator';

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/, {
    message: 'Password must contain uppercase, lowercase, number, and special character',
  })
  password: string;
}
```

### Global Validation Pipe

```typescript
// main.ts
app.useGlobalPipes(
  new ValidationPipe({
    whitelist: true, // Strip non-DTO properties
    forbidNonWhitelisted: true, // Throw on extra properties
    transform: true, // Auto-transform types
    transformOptions: {
      enableImplicitConversion: true,
    },
  })
);
```

---

## Security Best Practices

### Environment Variables

```typescript
// ✅ Use @nestjs/config with validation
@Module({
  imports: [
    ConfigModule.forRoot({
      validate: (config) => configSchema.parse(config),
      isGlobal: true,
    }),
  ],
})
export class AppModule {}

// ❌ Never access process.env directly in services
const secret = process.env.JWT_SECRET; // BAD
```

### Helmet & CORS

```typescript
// main.ts
app.use(helmet());
app.enableCors({
  origin: ['http://localhost:3000', 'https://besync.app'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
});
```

### Rate Limiting

```typescript
import { ThrottlerModule } from '@nestjs/throttler';

@Module({
  imports: [
    ThrottlerModule.forRoot([
      { name: 'short', ttl: 1000, limit: 3 }, // 3 requests per second
      { name: 'medium', ttl: 10000, limit: 20 }, // 20 requests per 10 seconds
      { name: 'long', ttl: 60000, limit: 100 }, // 100 requests per minute
    ]),
  ],
})
export class AppModule {}
```

---

## Performance Optimization

### Database Connection Pooling

```typescript
// prisma.service.ts
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  constructor() {
    super({
      datasources: {
        db: {
          url: process.env.DATABASE_URL,
        },
      },
      log: process.env.NODE_ENV === 'development' ? ['query', 'info', 'warn', 'error'] : ['error'],
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
```

### Caching Strategy

```typescript
import { CacheInterceptor, CacheTTL } from '@nestjs/cache-manager';

@Controller('users')
@UseInterceptors(CacheInterceptor)
export class UsersController {
  @Get(':id')
  @CacheTTL(300) // 5 minutes
  async findOne(@Param('id') id: string) {
    return this.usersService.findOne(id);
  }
}
```

### Compression

```typescript
import compression from 'compression';

// main.ts
app.use(
  compression({
    filter: (req, res) => {
      if (req.headers['x-no-compression']) return false;
      return compression.filter(req, res);
    },
    threshold: 1024, // Only compress responses > 1KB
  })
);
```

---

## Logging

### Structured Logging with Pino

```typescript
import { LoggerModule } from 'nestjs-pino';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
        transport: process.env.NODE_ENV !== 'production' ? { target: 'pino-pretty' } : undefined,
        redact: ['req.headers.authorization', 'req.body.password'],
      },
    }),
  ],
})
export class AppModule {}
```

### Request ID Middleware

```typescript
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction) {
    const requestId = (req.headers['x-request-id'] as string) || randomUUID();
    req.headers['x-request-id'] = requestId;
    res.setHeader('x-request-id', requestId);
    next();
  }
}
```

---

## Module Organization

### Feature Module Pattern

```typescript
@Module({
  imports: [TypeOrmModule.forFeature([User]), CacheModule.register()],
  controllers: [UsersController],
  providers: [UsersService, UsersRepository, UserEventsHandler],
  exports: [UsersService], // Only export service, not internal details
})
export class UsersModule {}
```

### Graceful Shutdown

```typescript
// main.ts
app.enableShutdownHooks();

// service.ts
@Injectable()
export class DatabaseService implements OnModuleDestroy {
  async onModuleDestroy() {
    await this.closeConnection();
    this.logger.log('Database connection closed');
  }
}
```

---

## BeSync-Specific Standards

### Trust-Grade Logging

```typescript
// Always log authentication events
this.logger.log({
  event: 'user.login',
  userId: user.id,
  ip: request.ip,
  userAgent: request.headers['user-agent'],
});

// Always log security events
this.logger.warn({
  event: 'auth.failed',
  email,
  reason: 'invalid_credentials',
  ip: request.ip,
});
```

### Health Checks

```typescript
@Controller('health')
export class HealthController {
  @Get()
  check(): HealthCheckResult {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      version: process.env.APP_VERSION,
      uptime: process.uptime(),
    };
  }

  @Get('ready')
  async readiness() {
    // Check database, Redis, etc.
    return { ready: true };
  }
}
```

---

## Quick Reference

| Pattern | Usage |
|:--------|:------|
| `async/await` | All async operations |
| `try/catch` | Error handling |
| `Injectable()` | NestJS services |
| `ConfigService` | Environment variables |

### NestJS Module Template
```typescript
@Module({
  imports: [PrismaModule],
  controllers: [FeatureController],
  providers: [FeatureService],
  exports: [FeatureService],
})
export class FeatureModule {}
```
