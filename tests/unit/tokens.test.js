import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config.js';
import { createTokenService } from '../../src/crypto/tokens.js';
import { createTotpService } from '../../src/crypto/totp.js';
import { sha256, timingSafeEqualString } from '../../src/crypto/timing.js';

describe('tokens', () => {
  it('signs and verifies access tokens', async () => {
    const tokens = createTokenService(loadConfig({ nodeEnv: 'test' }));
    const jwt = await tokens.signAccessToken({
      id: 'user-1',
      email: 'ada@example.com',
      role: 'admin',
      name: 'Ada',
    });
    const payload = await tokens.verifyAccessToken(jwt);
    expect(payload.sub).toBe('user-1');
    expect(payload.role).toBe('admin');
  });

  it('hashes refresh tokens and compares safely', () => {
    const tokens = createTokenService(loadConfig({ nodeEnv: 'test' }));
    const refresh = tokens.createRefreshToken();
    expect(refresh.tokenHash).toBe(sha256(refresh.token));
    expect(timingSafeEqualString('abc', 'abc')).toBe(true);
    expect(timingSafeEqualString('abc', 'abd')).toBe(false);
    expect(timingSafeEqualString('abc', 'abcd')).toBe(false);
  });
});

describe('totp', () => {
  it('generates secrets, verifies codes, and hashes recovery codes', () => {
    const totp = createTotpService();
    const secret = totp.generateSecret();
    const uri = totp.buildUri({ secret, email: 'ada@example.com' });
    expect(uri).toContain('otpauth://totp/');
    expect(totp.verify(secret, '000000')).toBe(false);
    const codes = totp.generateRecoveryCodes(2);
    expect(codes).toHaveLength(2);
    expect(totp.hashRecoveryCode(codes[0])).toHaveLength(64);
  });
});
