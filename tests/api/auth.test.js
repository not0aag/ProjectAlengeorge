import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import {
  OTHER_PASSWORD,
  STRONG_PASSWORD,
  cookieValue,
  createTestApp,
  csrfAgent,
  registerUser,
} from '../helpers.js';

describe('auth API', () => {
  let ctx;

  afterEach(() => {
    ctx?.db.close();
  });

  it('registers, reads the session, refreshes, and logs out', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    const { response } = await registerUser(agent);
    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('admin');
    expect(response.headers['set-cookie'].join(';')).toMatch(/HttpOnly/i);

    const stored = ctx.db.findUserByEmail('ada@example.com');
    expect(stored.password_hash.startsWith('$argon2id$')).toBe(true);
    expect(stored.password_hash).not.toContain(STRONG_PASSWORD);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('ada@example.com');

    const refreshed = await agent.postCsrf('/api/auth/refresh').send({});
    expect(refreshed.status).toBe(200);

    const logout = await agent.postCsrf('/api/auth/logout').send({});
    expect(logout.status).toBe(200);
    const after = await agent.get('/api/auth/me');
    expect(after.status).toBe(401);
  });

  it('rejects wrong passwords with a generic 401', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    await registerUser(agent);
    await agent.postCsrf('/api/auth/logout').send({});

    const unknown = await agent.postCsrf('/api/auth/login').send({
      email: 'missing@example.com',
      password: STRONG_PASSWORD,
    });
    const wrong = await agent.postCsrf('/api/auth/login').send({
      email: 'ada@example.com',
      password: OTHER_PASSWORD,
    });
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body.error).toBe(wrong.body.error);
  });

  it('rotates refresh tokens and detects reuse', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    const { response } = await registerUser(agent);
    const originalRefresh = cookieValue(response, 'ag_refresh');
    expect(originalRefresh).toBeTruthy();

    const rotated = await agent.postCsrf('/api/auth/refresh').send({});
    expect(rotated.status).toBe(200);
    const newRefresh = cookieValue(rotated, 'ag_refresh');
    expect(newRefresh).toBeTruthy();
    expect(newRefresh).not.toBe(originalRefresh);

    const reuse = await request(ctx.app)
      .post('/api/auth/refresh')
      .set('X-CSRF-Token', agent.csrfToken)
      .set('Cookie', [`ag_csrf=${agent.csrfToken}`, `ag_refresh=${originalRefresh}`])
      .send({});
    expect(reuse.status).toBe(401);

    const afterReuse = await agent.postCsrf('/api/auth/refresh').send({});
    expect(afterReuse.status).toBe(401);
  });

  it('completes forgot and reset password without enumerating users', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    await registerUser(agent);
    await agent.postCsrf('/api/auth/logout').send({});

    const missing = await agent.postCsrf('/api/auth/forgot-password').send({
      email: 'nobody@example.com',
    });
    const existing = await agent.postCsrf('/api/auth/forgot-password').send({
      email: 'ada@example.com',
    });
    expect(missing.status).toBe(200);
    expect(existing.status).toBe(200);
    expect(missing.body.message).toBe(existing.body.message);
    expect(existing.body.devResetToken).toBeTruthy();

    const reset = await agent.postCsrf('/api/auth/reset-password').send({
      token: existing.body.devResetToken,
      password: OTHER_PASSWORD,
    });
    expect(reset.status).toBe(200);

    const oldLogin = await agent.postCsrf('/api/auth/login').send({
      email: 'ada@example.com',
      password: STRONG_PASSWORD,
    });
    expect(oldLogin.status).toBe(401);

    const newLogin = await agent.postCsrf('/api/auth/login').send({
      email: 'ada@example.com',
      password: OTHER_PASSWORD,
    });
    expect(newLogin.status).toBe(200);
  });

  it('changes a password for the signed-in user', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    await registerUser(agent);
    const changed = await agent.postCsrf('/api/auth/change-password').send({
      currentPassword: STRONG_PASSWORD,
      newPassword: OTHER_PASSWORD,
    });
    expect(changed.status).toBe(200);
    await agent.postCsrf('/api/auth/logout').send({});
    const login = await agent.postCsrf('/api/auth/login').send({
      email: 'ada@example.com',
      password: OTHER_PASSWORD,
    });
    expect(login.status).toBe(200);
  });
});
