import { describe, expect, it } from 'vitest';
import { login } from '../../auth.js';
import { parseBody, registerSchema, loginSchema } from '../../src/validation/schemas.js';

describe('validation', () => {
  it('normalizes email addresses', () => {
    const result = parseBody(registerSchema, {
      name: 'Ada',
      email: 'Ada@Example.COM',
      password: 'Correct horse battery staple 47!',
    });
    expect(result.ok).toBe(true);
    expect(result.data.email).toBe('ada@example.com');
  });

  it('returns field errors for invalid login payloads', () => {
    const result = parseBody(loginSchema, { email: 'not-an-email', password: '' });
    expect(result.ok).toBe(false);
    expect(result.fields.email).toBeTruthy();
  });
});

describe('legacy auth module', () => {
  it('no longer accepts empty credentials', async () => {
    await expect(login('', '')).resolves.toBe(false);
  });
});
