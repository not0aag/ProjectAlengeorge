import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ quiet: true });

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function int(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function loadOrCreateSecrets(dataDir, env) {
  const secretsPath = path.join(dataDir, 'secrets.json');
  const fromEnv = {
    jwtSecret: env.JWT_SECRET || '',
    cookieSecret: env.COOKIE_SECRET || '',
    csrfSecret: env.CSRF_SECRET || '',
  };

  if (fromEnv.jwtSecret && fromEnv.cookieSecret && fromEnv.csrfSecret) {
    return fromEnv;
  }

  if (env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET, COOKIE_SECRET, and CSRF_SECRET must be set in production.');
  }

  ensureDir(dataDir);
  let stored = {};
  if (fs.existsSync(secretsPath)) {
    stored = JSON.parse(fs.readFileSync(secretsPath, 'utf8'));
  }

  const secrets = {
    jwtSecret: fromEnv.jwtSecret || stored.jwtSecret || crypto.randomBytes(48).toString('hex'),
    cookieSecret:
      fromEnv.cookieSecret || stored.cookieSecret || crypto.randomBytes(48).toString('hex'),
    csrfSecret: fromEnv.csrfSecret || stored.csrfSecret || crypto.randomBytes(48).toString('hex'),
  };

  fs.writeFileSync(secretsPath, `${JSON.stringify(secrets, null, 2)}\n`, { mode: 0o600 });
  return secrets;
}

export function loadConfig(overrides = {}) {
  const env = { ...process.env, ...overrides.env };
  const nodeEnv = overrides.nodeEnv ?? env.NODE_ENV ?? 'development';
  const isProduction = nodeEnv === 'production';
  const isTest = nodeEnv === 'test';
  const dataDir = path.resolve(overrides.dataDir ?? env.DATA_DIR ?? './data');
  const databasePath =
    overrides.databasePath ??
    env.DATABASE_PATH ??
    (isTest ? ':memory:' : path.join(dataDir, 'alengeorge.db'));

  const secrets =
    overrides.secrets ??
    (isTest
      ? {
          jwtSecret: env.JWT_SECRET,
          cookieSecret: env.COOKIE_SECRET,
          csrfSecret: env.CSRF_SECRET,
        }
      : loadOrCreateSecrets(dataDir, { ...env, NODE_ENV: nodeEnv }));

  const appOrigin = overrides.appOrigin ?? env.APP_ORIGIN ?? 'http://localhost:5173';
  const allowedOrigins = new Set(
    [
      appOrigin,
      'http://localhost:5173',
      'http://127.0.0.1:5173',
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      ...(env.CORS_ORIGINS ? env.CORS_ORIGINS.split(',').map((item) => item.trim()) : []),
    ].filter(Boolean),
  );

  return {
    nodeEnv,
    isProduction,
    isTest,
    port: int(overrides.port ?? env.PORT, 3000),
    dataDir,
    databasePath,
    trustProxy: bool(env.TRUST_PROXY, false),
    appOrigin,
    allowedOrigins: [...allowedOrigins],
    secrets,
    tokens: {
      accessTtlSeconds: int(env.ACCESS_TOKEN_TTL_SECONDS, 900),
      refreshTtlSeconds: int(env.REFRESH_TOKEN_TTL_SECONDS, 604800),
      resetTtlSeconds: int(env.RESET_TOKEN_TTL_SECONDS, 3600),
      challengeTtlSeconds: int(env.CHALLENGE_TOKEN_TTL_SECONDS, 300),
    },
    cookies: {
      access: 'ag_access',
      refresh: 'ag_refresh',
      csrf: 'ag_csrf',
      secure: bool(env.COOKIE_SECURE, isProduction),
      sameSite: env.COOKIE_SAMESITE || 'strict',
    },
    lockout: {
      threshold: int(env.LOCKOUT_THRESHOLD, 5),
      baseSeconds: int(env.LOCKOUT_BASE_SECONDS, 60),
      maxSeconds: int(env.LOCKOUT_MAX_SECONDS, 3600),
    },
    rateLimit: {
      windowMs: int(env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
      max: int(env.RATE_LIMIT_MAX, isTest ? 200 : 100),
      authMax: int(env.AUTH_RATE_LIMIT_MAX, isTest ? 8 : 20),
    },
    passwords: {
      memoryCost: isTest ? 4096 : 19456,
      timeCost: isTest ? 1 : 2,
      parallelism: 1,
      minLength: 12,
      maxLength: 128,
      minScore: 3,
    },
    exposeDevResetLinks: bool(env.EXPOSE_DEV_RESET_LINKS, !isProduction),
    bootstrapAdmin: {
      email: env.BOOTSTRAP_ADMIN_EMAIL || '',
      password: env.BOOTSTRAP_ADMIN_PASSWORD || '',
      name: env.BOOTSTRAP_ADMIN_NAME || 'Administrator',
    },
    serveClient: overrides.serveClient ?? !isTest,
  };
}
