/**
 * Shared test harness for the AuthService specs: builds the service with mocked
 * collaborators (no Nest testing module needed).
 */

import { AuthService } from './auth.service';

export const mockUser = {
  id: '123e4567-e89b-12d3-a456-426614174000',
  email: 'test@example.com',
  passwordHash: '$2b$12$hashedpassword',
  phoneNumber: '+31612345678',
  emailVerified: false,
  phoneVerified: false,
  idVerified: false,
  photoVerified: false,
  photoVerifiedPhotoId: null,
  soulIdVerified: false,
  soulIdToken: null,
  accountStatus: 'ACTIVE' as const,
  subscriptionTier: 'FREE' as const,
  subscriptionExpires: null,
  accessLevel: 'WAITLIST' as const,
  referralCode: 'ABC123XY',
  referredById: null,
  preferredCharityId: null,
  tokenVersion: 0,
  googleSub: null as string | null,
  appleSub: null as string | null,
  createdAt: new Date(),
  updatedAt: new Date(),
  lastLoginAt: null,
  deletedAt: null,
};

export function createAuthHarness(
  configValues: Record<string, string> = {},
  replayGuard?: { assertFresh: (...args: never[]) => Promise<void> }
) {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn().mockResolvedValue(mockUser),
    },
    photo: { findFirst: jest.fn() },
    refreshToken: {
      findUnique: jest.fn(),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({}),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    emailVerificationToken: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    passwordResetToken: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
      deleteMany: jest.fn(),
    },
    // Row lock in the refresh transaction: current tokenVersion / status of the user
    $queryRaw: jest.fn().mockResolvedValue([{ token_version: 0, account_status: 'ACTIVE' }]),
    // Array form resolves every operation; callback form runs against this same mock (the "tx")
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((arg: unknown) =>
    Array.isArray(arg) ? Promise.all(arg) : (arg as (tx: unknown) => unknown)(prisma)
  );
  const jwt = { sign: jest.fn().mockReturnValue('mock-jwt-token') };
  const email = {
    sendVerificationEmail: jest.fn().mockResolvedValue(true),
    sendPasswordResetEmail: jest.fn().mockResolvedValue(true),
  };
  const blacklist = {
    blacklistToken: jest.fn().mockResolvedValue(undefined),
    isBlacklisted: jest.fn().mockResolvedValue(false),
    revokeFamily: jest.fn().mockResolvedValue(undefined),
    isFamilyRevoked: jest.fn().mockResolvedValue(false),
  };
  const backoff = {
    assertLoginAllowed: jest.fn().mockResolvedValue(undefined),
    recordLoginFailure: jest.fn().mockResolvedValue(undefined),
    recordLoginSuccess: jest.fn().mockResolvedValue(undefined),
    clearLoginState: jest.fn().mockResolvedValue(undefined),
    consume: jest.fn().mockResolvedValue(true),
  };
  const sessionEvents = { emitSessionRevoked: jest.fn(), onSessionRevoked: jest.fn() };
  const socialVerifier = { verify: jest.fn() };
  // Replay protection passes unless a spec swaps in the real guard or changes this mock
  const socialReplay = (replayGuard ?? {
    assertFresh: jest.fn().mockResolvedValue(undefined),
  }) as { assertFresh: jest.Mock };
  const config = {
    get: jest.fn((key: string, defaultValue?: string) => configValues[key] ?? defaultValue ?? ''),
  };

  const service = new AuthService(
    prisma as any,
    jwt as any,
    email as any,
    blacklist as any,
    config as any,
    backoff as any,
    sessionEvents as any,
    socialVerifier as any,
    socialReplay as never
  );

  return {
    service,
    prisma,
    jwt,
    email,
    blacklist,
    backoff,
    sessionEvents,
    socialVerifier,
    socialReplay,
  };
}

export type AuthHarness = ReturnType<typeof createAuthHarness>;
