import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import * as OTPAuth from 'otpauth';
import { createApp } from '../../src/createApp.js';
import { loadConfig } from '../../src/config.js';
import {
  OTHER_PASSWORD,
  STRONG_PASSWORD,
  cookieValue,
  createTestApp,
  csrfAgent,
  registerUser,
} from '../helpers.js';

function currentCode(secret) {
  return new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  }).generate();
}

describe('additional API coverage', () => {
  let ctx;

  afterEach(() => {
    ctx?.db.close();
  });

  it('rejects duplicate registration, weak passwords, and unknown routes', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    await registerUser(agent);
    const duplicate = await agent.postCsrf('/api/auth/register').send({
      name: 'Ada',
      email: 'ada@example.com',
      password: STRONG_PASSWORD,
    });
    expect(duplicate.status).toBe(409);

    const weak = await agent.postCsrf('/api/auth/register').send({
      name: 'Weak',
      email: 'weak@example.com',
      password: 'password1234',
    });
    expect(weak.status).toBe(400);

    const missing = await agent.get('/api/does-not-exist');
    expect(missing.status).toBe(404);
  });

  it('handles invalid JSON, missing refresh tokens, and bad bearer sessions', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    const invalidJson = await agent
      .postCsrf('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{');
    expect(invalidJson.status).toBe(400);

    const refresh = await agent.postCsrf('/api/auth/refresh').send({});
    expect(refresh.status).toBe(401);

    const me = await request(ctx.app).get('/api/auth/me').set('Authorization', 'Bearer nope');
    expect(me.status).toBe(401);

    const session = await request(ctx.app).get('/api/auth/session');
    expect(session.status).toBe(200);
    expect(session.body.user).toBeNull();
  });

  it('accepts bearer access tokens and refresh tokens in the body', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    const { response } = await registerUser(agent);
    const access = cookieValue(response, 'ag_access');
    const refresh = cookieValue(response, 'ag_refresh');

    const me = await request(ctx.app).get('/api/auth/me').set('Authorization', `Bearer ${access}`);
    expect(me.status).toBe(200);

    const session = await request(ctx.app)
      .get('/api/auth/session')
      .set('Authorization', `Bearer ${access}`);
    expect(session.status).toBe(200);
    expect(session.body.user.email).toBe('ada@example.com');

    const badSession = await request(ctx.app)
      .get('/api/auth/session')
      .set('Authorization', 'Bearer nope');
    expect(badSession.body.user).toBeNull();

    const rotated = await request(ctx.app)
      .post('/api/auth/refresh')
      .set('X-CSRF-Token', agent.csrfToken)
      .set('Cookie', [`ag_csrf=${agent.csrfToken}`])
      .send({ refreshToken: refresh });
    expect(rotated.status).toBe(200);
  });

  it('rejects invalid reset tokens and password-change mistakes', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    await registerUser(agent);

    const badReset = await agent.postCsrf('/api/auth/reset-password').send({
      token: 'totally-invalid-reset-token',
      password: OTHER_PASSWORD,
    });
    expect(badReset.status).toBe(400);

    const wrongCurrent = await agent.postCsrf('/api/auth/change-password').send({
      currentPassword: OTHER_PASSWORD,
      newPassword: STRONG_PASSWORD,
    });
    expect(wrongCurrent.status).toBe(401);

    const same = await agent.postCsrf('/api/auth/change-password').send({
      currentPassword: STRONG_PASSWORD,
      newPassword: STRONG_PASSWORD,
    });
    expect(same.status).toBe(400);
  });

  it('covers 2FA error paths and disable', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    await registerUser(agent);

    const confirmEarly = await agent.postCsrf('/api/auth/2fa/confirm').send({ code: '123456' });
    expect(confirmEarly.status).toBe(400);

    const setup = await agent.postCsrf('/api/auth/2fa/setup').send({});
    const badConfirm = await agent.postCsrf('/api/auth/2fa/confirm').send({ code: '000000' });
    expect(badConfirm.status).toBe(401);

    const confirm = await agent.postCsrf('/api/auth/2fa/confirm').send({
      code: currentCode(setup.body.secret),
    });
    expect(confirm.status).toBe(200);

    const already = await agent.postCsrf('/api/auth/2fa/setup').send({});
    expect(already.status).toBe(400);

    await agent.postCsrf('/api/auth/logout').send({});
    const challenged = await agent.postCsrf('/api/auth/login').send({
      email: 'ada@example.com',
      password: STRONG_PASSWORD,
    });
    const badTotp = await agent.postCsrf('/api/auth/2fa/login').send({
      challengeToken: challenged.body.challengeToken,
      code: '000000',
    });
    expect(badTotp.status).toBe(401);

    const verified = await agent.postCsrf('/api/auth/login').send({
      email: 'ada@example.com',
      password: STRONG_PASSWORD,
    });
    const ok = await agent.postCsrf('/api/auth/2fa/login').send({
      challengeToken: verified.body.challengeToken,
      code: currentCode(setup.body.secret),
    });
    expect(ok.status).toBe(200);

    const disable = await agent.postCsrf('/api/auth/2fa/disable').send({
      password: STRONG_PASSWORD,
      code: currentCode(setup.body.secret),
    });
    expect(disable.status).toBe(200);
    expect(disable.body.user.totpEnabled).toBe(false);

    const disableAgain = await agent.postCsrf('/api/auth/2fa/disable').send({
      password: STRONG_PASSWORD,
      code: '123456',
    });
    expect(disableAgain.status).toBe(400);
  });

  it('rejects disallowed CORS origins and can serve the built client', async () => {
    const config = loadConfig({
      nodeEnv: 'test',
      databasePath: ':memory:',
      serveClient: true,
    });
    config.isProduction = true;
    config.trustProxy = true;
    ctx = await createApp({ config });

    const cors = await request(ctx.app).get('/api/health').set('Origin', 'https://evil.example');
    expect(cors.status).toBe(500);

    if (fs.existsSync(path.resolve('client/dist/index.html'))) {
      const page = await request(ctx.app).get('/');
      expect(page.status).toBe(200);
    }
  });

  it('bootstraps an admin from config', async () => {
    const config = loadConfig({
      nodeEnv: 'test',
      databasePath: ':memory:',
      serveClient: false,
    });
    config.bootstrapAdmin = {
      email: 'Root@Example.com',
      password: STRONG_PASSWORD,
      name: 'Root',
    };
    ctx = await createApp({ config });
    expect(ctx.db.findUserByEmail('root@example.com').role).toBe('admin');
  });
});
