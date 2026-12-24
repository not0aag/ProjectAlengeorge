import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config.js';
import { createPasswordService } from '../../src/crypto/password.js';
import { evaluatePassword } from '../../src/validation/passwordPolicy.js';
import { STRONG_PASSWORD } from '../helpers.js';

describe('password hashing', () => {
  it('hashes with argon2id and verifies in constant workflow', async () => {
    const passwords = createPasswordService(loadConfig({ nodeEnv: 'test' }));
    await passwords.init();
    const hash = await passwords.hash(STRONG_PASSWORD);
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await passwords.verify(hash, STRONG_PASSWORD)).toBe(true);
    expect(await passwords.verify(hash, 'wrong-password')).toBe(false);
    expect(await passwords.verify('not-a-hash', STRONG_PASSWORD)).toBe(false);
  });

  it('runs dummy verification without throwing', async () => {
    const passwords = createPasswordService(loadConfig({ nodeEnv: 'test' }));
    await expect(passwords.verifyDummy('anything')).resolves.toBe(false);
  });
});

describe('password policy', () => {
  it('rejects short or common passwords', () => {
    const weak = evaluatePassword('password', {
      email: 'ada@example.com',
      name: 'Ada',
      minLength: 12,
      maxLength: 128,
      minScore: 3,
    });
    expect(weak.ok).toBe(false);
    expect(weak.errors.length).toBeGreaterThan(0);
  });

  it('accepts a long uncommon passphrase', () => {
    const strong = evaluatePassword(STRONG_PASSWORD, {
      email: 'ada@example.com',
      name: 'Ada',
      minLength: 12,
      maxLength: 128,
      minScore: 3,
    });
    expect(strong.ok).toBe(true);
    expect(strong.score).toBeGreaterThanOrEqual(3);
  });
});
