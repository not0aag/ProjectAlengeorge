import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { STRONG_PASSWORD, createTestApp, csrfAgent, registerUser } from '../helpers.js';

describe('security controls', () => {
  let ctx;

  afterEach(() => {
    ctx?.db.close();
  });

  it('sets helmet headers and rejects missing CSRF tokens', async () => {
    ctx = await createTestApp();
    const health = await request(ctx.app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['x-frame-options']).toBeTruthy();

    const blocked = await request(ctx.app).post('/api/auth/login').send({
      email: 'ada@example.com',
      password: STRONG_PASSWORD,
    });
    expect(blocked.status).toBe(403);
  });

  it('returns 400 for invalid registration payloads', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    const response = await agent.postCsrf('/api/auth/register').send({
      name: '',
      email: 'bad',
      password: 'short',
    });
    expect(response.status).toBe(400);
    expect(response.body.fields).toBeTruthy();
  });

  it('locks an account after repeated failures', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    await registerUser(agent);
    await agent.postCsrf('/api/auth/logout').send({});

    for (let i = 0; i < 5; i += 1) {
      const failure = await agent.postCsrf('/api/auth/login').send({
        email: 'ada@example.com',
        password: 'definitely-the-wrong-password',
      });
      expect(failure.status).toBe(401);
    }

    const locked = await agent.postCsrf('/api/auth/login').send({
      email: 'ada@example.com',
      password: STRONG_PASSWORD,
    });
    expect(locked.status).toBe(401);
    const events = ctx.db.listAudit(20).map((event) => event.event);
    expect(events).toContain('lockout');
  });

  it('returns 429 after the auth rate limit is exceeded', async () => {
    ctx = await createTestApp({ rateLimit: { authMax: 3 } });
    const agent = await csrfAgent(ctx.app);
    let lastStatus = 0;
    for (let i = 0; i < 4; i += 1) {
      const response = await agent.postCsrf('/api/auth/login').send({
        email: `user${i}@example.com`,
        password: STRONG_PASSWORD,
      });
      lastStatus = response.status;
    }
    expect(lastStatus).toBe(429);
  });

  it('exposes password strength without storing the candidate', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    const response = await agent.postCsrf('/api/auth/password-strength').send({
      password: STRONG_PASSWORD,
      email: 'ada@example.com',
      name: 'Ada',
    });
    expect(response.status).toBe(200);
    expect(response.body.score).toBeGreaterThanOrEqual(3);
  });
});
