import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { login } from '../../auth.js';
import { loadConfig } from '../../src/config.js';
import { createDatabase } from '../../src/db/sqlite.js';
import { createMailer } from '../../src/services/mailer.js';
import { evaluatePassword } from '../../src/validation/passwordPolicy.js';
import { getRuntime, resetRuntime } from '../../src/runtime.js';
import { STRONG_PASSWORD } from '../helpers.js';

describe('config and runtime', () => {
  afterEach(async () => {
    await resetRuntime();
  });

  it('creates and reuses development secrets', () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-config-'));
    const first = loadConfig({
      nodeEnv: 'development',
      dataDir,
      env: {
        JWT_SECRET: '',
        COOKIE_SECRET: '',
        CSRF_SECRET: '',
        CORS_ORIGINS: 'https://app.example',
      },
    });
    const second = loadConfig({
      nodeEnv: 'development',
      dataDir,
      env: { JWT_SECRET: '', COOKIE_SECRET: '', CSRF_SECRET: '' },
    });
    expect(first.secrets.jwtSecret).toHaveLength(96);
    expect(second.secrets.jwtSecret).toBe(first.secrets.jwtSecret);
    expect(first.allowedOrigins).toContain('https://app.example');
  });

  it('requires secrets in production and parses flags', () => {
    expect(() =>
      loadConfig({
        nodeEnv: 'production',
        dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ag-prod-')),
        env: { JWT_SECRET: '', COOKIE_SECRET: '', CSRF_SECRET: '', NODE_ENV: 'production' },
      }),
    ).toThrow(/must be set in production/);

    const config = loadConfig({
      nodeEnv: 'production',
      env: {
        JWT_SECRET: 'prod-jwt-secret-value-with-enough-length-012345',
        COOKIE_SECRET: 'prod-cookie-secret-value-with-enough-length-01',
        CSRF_SECRET: 'prod-csrf-secret-value-with-enough-length-0123',
        TRUST_PROXY: 'true',
        PORT: 'not-a-number',
        COOKIE_SECURE: 'true',
      },
    });
    expect(config.trustProxy).toBe(true);
    expect(config.port).toBe(3000);
    expect(config.cookies.secure).toBe(true);
  });

  it('opens a file-backed sqlite database', () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-db-'));
    const db = createDatabase({ databasePath: path.join(dataDir, 'app.db') });
    expect(db.countUsers()).toBe(0);
    db.close();
  });

  it('logs reset mail outside tests and reports the last message', async () => {
    const mailer = createMailer({ isTest: false });
    expect(mailer.lastReset()).toBeNull();
    await mailer.sendPasswordReset({
      email: 'ada@example.com',
      resetUrl: 'http://localhost/reset',
      token: 'abc',
    });
    expect(mailer.lastReset().email).toBe('ada@example.com');
  });

  it('covers password policy edge cases', () => {
    expect(evaluatePassword(null, { minLength: 12, maxLength: 128, minScore: 3 }).ok).toBe(false);
    expect(
      evaluatePassword(`${'a'.repeat(130)}Z9!`, {
        minLength: 12,
        maxLength: 128,
        minScore: 3,
      }).errors.some((item) => item.includes('at most')),
    ).toBe(true);
    expect(
      evaluatePassword('ada-loves-correct-horse-battery', {
        email: 'ada@example.com',
        name: 'Ada',
        minLength: 12,
        maxLength: 128,
        minScore: 3,
      }).ok,
    ).toBe(false);
  });

  it('lets the legacy login helper verify real credentials', async () => {
    const runtime = await getRuntime();
    await runtime.auth.register(
      { email: 'legacy@example.com', password: STRONG_PASSWORD, name: 'Legacy' },
      { ip: 'local', get: () => 'test' },
    );
    await expect(login('legacy@example.com', STRONG_PASSWORD)).resolves.toBe(true);
    await expect(login('legacy@example.com', 'wrong-password-value')).resolves.toBe(false);
  });
});
