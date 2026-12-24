import { afterEach, describe, expect, it } from 'vitest';
import * as OTPAuth from 'otpauth';
import { STRONG_PASSWORD, createTestApp, csrfAgent, registerUser } from '../helpers.js';

function currentCode(secret) {
  return new OTPAuth.TOTP({
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secret),
  }).generate();
}

describe('2FA and admin', () => {
  let ctx;

  afterEach(() => {
    ctx?.db.close();
  });

  it('enrolls TOTP, challenges login, and accepts a recovery code', async () => {
    ctx = await createTestApp();
    const agent = await csrfAgent(ctx.app);
    await registerUser(agent);

    const setup = await agent.postCsrf('/api/auth/2fa/setup').send({});
    expect(setup.status).toBe(200);
    expect(setup.body.qrCodeDataUrl).toMatch(/^data:image\/png/);

    const confirm = await agent.postCsrf('/api/auth/2fa/confirm').send({
      code: currentCode(setup.body.secret),
    });
    expect(confirm.status).toBe(200);
    expect(confirm.body.recoveryCodes).toHaveLength(8);

    await agent.postCsrf('/api/auth/logout').send({});
    const challenged = await agent.postCsrf('/api/auth/login').send({
      email: 'ada@example.com',
      password: STRONG_PASSWORD,
    });
    expect(challenged.body.requiresTwoFactor).toBe(true);

    const verified = await agent.postCsrf('/api/auth/2fa/login').send({
      challengeToken: challenged.body.challengeToken,
      code: confirm.body.recoveryCodes[0],
    });
    expect(verified.status).toBe(200);
    expect(verified.body.user.totpEnabled).toBe(true);
  });

  it('lets the first user list accounts and blocks later users', async () => {
    ctx = await createTestApp();
    const admin = await csrfAgent(ctx.app);
    await registerUser(admin);

    const member = await csrfAgent(ctx.app);
    const created = await registerUser(member, {
      name: 'Grace Hopper',
      email: 'grace@example.com',
    });
    expect(created.response.body.user.role).toBe('user');

    const allowed = await admin.get('/api/admin/users');
    expect(allowed.status).toBe(200);
    expect(allowed.body.users).toHaveLength(2);

    const audit = await admin.get('/api/admin/audit');
    expect(audit.status).toBe(200);
    expect(audit.body.events.length).toBeGreaterThan(0);

    const denied = await member.get('/api/admin/users');
    expect(denied.status).toBe(403);
  });
});
