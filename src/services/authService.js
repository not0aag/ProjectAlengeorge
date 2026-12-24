import crypto from 'node:crypto';
import { nowMs, randomToken } from '../crypto/timing.js';
import { AppError, badRequest, conflict, unauthorized } from '../http/errors.js';
import { evaluatePassword } from '../validation/passwordPolicy.js';

const GENERIC_AUTH_ERROR = 'Invalid email or password.';

function clientMeta(req) {
  return {
    ip: req.ip || req.socket?.remoteAddress || null,
    userAgent: req.get?.('user-agent') || null,
  };
}

function lockDurationMs(config, failedCount) {
  const exponent = Math.max(0, failedCount - config.lockout.threshold);
  const seconds = Math.min(config.lockout.maxSeconds, config.lockout.baseSeconds * 2 ** exponent);
  return seconds * 1000;
}

export function createAuthService({ config, db, passwords, tokens, totp, audit, mailer }) {
  function assertPasswordPolicy(password, user) {
    const result = evaluatePassword(password, {
      email: user.email,
      name: user.name,
      minLength: config.passwords.minLength,
      maxLength: config.passwords.maxLength,
      minScore: config.passwords.minScore,
    });
    if (!result.ok) {
      throw badRequest(result.errors[0], {
        fields: { password: result.errors[0] },
        score: result.score,
      });
    }
    return result;
  }

  async function issueSession(user, req, familyId = crypto.randomUUID()) {
    const accessToken = await tokens.signAccessToken(user);
    const refresh = tokens.createRefreshToken();
    const createdAt = nowMs();
    const refreshId = crypto.randomUUID();
    db.insertRefresh({
      id: refreshId,
      user_id: user.id,
      family_id: familyId,
      token_hash: refresh.tokenHash,
      expires_at: createdAt + config.tokens.refreshTtlSeconds * 1000,
      created_at: createdAt,
      user_agent: clientMeta(req).userAgent,
      ip: clientMeta(req).ip,
    });
    return {
      accessToken,
      refreshToken: refresh.token,
      refreshId,
      familyId,
      user: db.toPublicUser(user),
    };
  }

  async function consumeSecondFactor(user, code) {
    if (totp.verify(user.totp_secret, code)) {
      return true;
    }
    const recovery = db.findRecovery(user.id, totp.hashRecoveryCode(code));
    if (recovery) {
      db.useRecovery(recovery.id, nowMs());
      return true;
    }
    return false;
  }

  return {
    clientMeta,

    async register({ email, password, name }, req) {
      const existing = db.findUserByEmail(email);
      if (existing) {
        throw conflict('An account with that email already exists.');
      }
      assertPasswordPolicy(password, { email, name });

      const timestamp = nowMs();
      const user = db.createUser({
        id: crypto.randomUUID(),
        email,
        name,
        password_hash: await passwords.hash(password),
        role: db.countUsers() === 0 ? 'admin' : 'user',
        password_changed_at: timestamp,
        created_at: timestamp,
        updated_at: timestamp,
      });

      const meta = clientMeta(req);
      audit.record({
        userId: user.id,
        email: user.email,
        event: 'register',
        ...meta,
      });

      return issueSession(user, req);
    },

    async login({ email, password }, req) {
      const meta = clientMeta(req);
      const user = db.findUserByEmail(email);
      const timestamp = nowMs();

      if (!user) {
        await passwords.verifyDummy(password);
        audit.record({
          email,
          event: 'login_failure',
          metadata: { reason: 'unknown_user' },
          ...meta,
        });
        throw unauthorized(GENERIC_AUTH_ERROR);
      }

      if (user.locked_until && user.locked_until > timestamp) {
        await passwords.verifyDummy(password);
        audit.record({
          userId: user.id,
          email: user.email,
          event: 'login_locked',
          ...meta,
        });
        throw unauthorized(GENERIC_AUTH_ERROR);
      }

      const valid = await passwords.verify(user.password_hash, password);
      if (!valid) {
        const failed = user.failed_login_count + 1;
        let lockedUntil = user.locked_until;
        if (failed >= config.lockout.threshold) {
          lockedUntil = timestamp + lockDurationMs(config, failed);
          audit.record({
            userId: user.id,
            email: user.email,
            event: 'lockout',
            metadata: { failed, lockedUntil },
            ...meta,
          });
        }
        db.recordLoginFailure(user.id, failed, lockedUntil, timestamp);
        audit.record({
          userId: user.id,
          email: user.email,
          event: 'login_failure',
          metadata: { reason: 'bad_password' },
          ...meta,
        });
        throw unauthorized(GENERIC_AUTH_ERROR);
      }

      db.resetLoginFailure(user.id, timestamp);

      if (user.totp_enabled) {
        const challengeToken = randomToken(32);
        db.insertChallenge({
          id: crypto.randomUUID(),
          user_id: user.id,
          token_hash: tokens.hashToken(challengeToken),
          expires_at: timestamp + config.tokens.challengeTtlSeconds * 1000,
          created_at: timestamp,
        });
        audit.record({
          userId: user.id,
          email: user.email,
          event: 'login_2fa_challenge',
          ...meta,
        });
        return { requiresTwoFactor: true, challengeToken };
      }

      audit.record({
        userId: user.id,
        email: user.email,
        event: 'login_success',
        ...meta,
      });
      return issueSession(user, req);
    },

    async completeTwoFactor({ challengeToken, code }, req) {
      const meta = clientMeta(req);
      const challenge = db.findChallengeByHash(tokens.hashToken(challengeToken));
      const timestamp = nowMs();
      if (!challenge || challenge.expires_at < timestamp) {
        throw unauthorized('This sign-in challenge is invalid or has expired.');
      }
      const user = db.findUserById(challenge.user_id);
      if (!user || !user.totp_enabled) {
        throw unauthorized('This sign-in challenge is invalid or has expired.');
      }
      const ok = await consumeSecondFactor(user, code);
      db.deleteChallenge(challenge.id);
      if (!ok) {
        audit.record({
          userId: user.id,
          email: user.email,
          event: 'totp_failure',
          ...meta,
        });
        throw unauthorized('Invalid authentication code.');
      }
      audit.record({
        userId: user.id,
        email: user.email,
        event: 'login_success',
        metadata: { twoFactor: true },
        ...meta,
      });
      return issueSession(user, req);
    },

    async refresh(refreshToken, req) {
      const meta = clientMeta(req);
      if (!refreshToken) {
        throw unauthorized('Refresh token missing.');
      }
      const stored = db.findRefreshByHash(tokens.hashToken(refreshToken));
      const timestamp = nowMs();
      if (!stored) {
        throw unauthorized('Refresh token is invalid.');
      }
      if (stored.revoked_at) {
        db.revokeFamily(stored.family_id, timestamp);
        audit.record({
          userId: stored.user_id,
          event: 'refresh_reuse',
          metadata: { familyId: stored.family_id },
          ...meta,
        });
        throw unauthorized('Refresh token is invalid.');
      }
      if (stored.expires_at < timestamp) {
        db.revokeRefresh(stored.id, timestamp);
        throw unauthorized('Refresh token is invalid.');
      }
      const user = db.findUserById(stored.user_id);
      if (!user) {
        throw unauthorized('Refresh token is invalid.');
      }
      const session = await issueSession(user, req, stored.family_id);
      db.revokeRefresh(stored.id, timestamp, session.refreshId);
      audit.record({
        userId: user.id,
        email: user.email,
        event: 'refresh',
        ...meta,
      });
      return session;
    },

    async logout(refreshToken, user, req) {
      const timestamp = nowMs();
      if (refreshToken) {
        const stored = db.findRefreshByHash(tokens.hashToken(refreshToken));
        if (stored && !stored.revoked_at) {
          db.revokeRefresh(stored.id, timestamp);
        }
      }
      if (user) {
        audit.record({
          userId: user.id,
          email: user.email,
          event: 'logout',
          ...clientMeta(req),
        });
      }
    },

    async forgotPassword({ email }, req) {
      const user = db.findUserByEmail(email);
      const meta = clientMeta(req);
      audit.record({
        userId: user?.id ?? null,
        email,
        event: 'password_reset_request',
        ...meta,
      });
      if (!user) {
        return { ok: true };
      }
      const token = randomToken(32);
      const timestamp = nowMs();
      db.invalidateResets(user.id, timestamp);
      db.insertReset({
        id: crypto.randomUUID(),
        user_id: user.id,
        token_hash: tokens.hashToken(token),
        expires_at: timestamp + config.tokens.resetTtlSeconds * 1000,
        created_at: timestamp,
      });
      const resetUrl = `${config.appOrigin}/reset-password?token=${encodeURIComponent(token)}`;
      await mailer.sendPasswordReset({ email: user.email, resetUrl, token });
      return {
        ok: true,
        ...(config.exposeDevResetLinks ? { devResetUrl: resetUrl, devResetToken: token } : {}),
      };
    },

    async resetPassword({ token, password }, req) {
      const stored = db.findResetByHash(tokens.hashToken(token));
      const timestamp = nowMs();
      if (!stored || stored.used_at || stored.expires_at < timestamp) {
        throw badRequest('This reset link is invalid or has expired.');
      }
      const user = db.findUserById(stored.user_id);
      if (!user) {
        throw badRequest('This reset link is invalid or has expired.');
      }
      assertPasswordPolicy(password, user);
      db.updatePassword(user.id, await passwords.hash(password), timestamp);
      db.useReset(stored.id, timestamp);
      db.revokeUserRefresh(user.id, timestamp);
      audit.record({
        userId: user.id,
        email: user.email,
        event: 'password_reset',
        ...clientMeta(req),
      });
      return { ok: true };
    },

    async changePassword(userId, { currentPassword, newPassword }, req) {
      const user = db.findUserById(userId);
      if (!user) throw unauthorized();
      const valid = await passwords.verify(user.password_hash, currentPassword);
      if (!valid) {
        throw unauthorized('Current password is incorrect.');
      }
      if (currentPassword === newPassword) {
        throw badRequest('Choose a new password that is different from the current one.');
      }
      assertPasswordPolicy(newPassword, user);
      const timestamp = nowMs();
      db.updatePassword(user.id, await passwords.hash(newPassword), timestamp);
      db.revokeUserRefresh(user.id, timestamp);
      audit.record({
        userId: user.id,
        email: user.email,
        event: 'password_change',
        ...clientMeta(req),
      });
      const fresh = db.findUserById(user.id);
      return issueSession(fresh, req);
    },

    async beginTwoFactor(userId) {
      const user = db.findUserById(userId);
      if (!user) throw unauthorized();
      if (user.totp_enabled) {
        throw badRequest('Two-factor authentication is already enabled.');
      }
      const secret = totp.generateSecret();
      db.setPendingTotp(user.id, secret, nowMs());
      const uri = totp.buildUri({ secret, email: user.email });
      return {
        secret,
        otpauthUrl: uri,
        qrCodeDataUrl: await totp.toQrDataUrl(uri),
      };
    },

    async confirmTwoFactor(userId, code, req) {
      const user = db.findUserById(userId);
      if (!user?.totp_pending_secret) {
        throw badRequest('Start two-factor setup before confirming a code.');
      }
      if (!totp.verify(user.totp_pending_secret, code)) {
        throw unauthorized('Invalid authentication code.');
      }
      const timestamp = nowMs();
      db.enableTotp(user.id, timestamp);
      db.deleteRecovery(user.id);
      const recoveryCodes = totp.generateRecoveryCodes();
      for (const recovery of recoveryCodes) {
        db.insertRecovery({
          id: crypto.randomUUID(),
          user_id: user.id,
          code_hash: totp.hashRecoveryCode(recovery),
          created_at: timestamp,
        });
      }
      audit.record({
        userId: user.id,
        email: user.email,
        event: 'totp_enabled',
        ...clientMeta(req),
      });
      return { recoveryCodes, user: db.toPublicUser(db.findUserById(user.id)) };
    },

    async disableTwoFactor(userId, { password, code }, req) {
      const user = db.findUserById(userId);
      if (!user?.totp_enabled) {
        throw badRequest('Two-factor authentication is not enabled.');
      }
      const validPassword = await passwords.verify(user.password_hash, password);
      if (!validPassword) {
        throw unauthorized('Current password is incorrect.');
      }
      const ok = await consumeSecondFactor(user, code);
      if (!ok) {
        throw unauthorized('Invalid authentication code.');
      }
      db.disableTotp(user.id, nowMs());
      db.deleteRecovery(user.id);
      audit.record({
        userId: user.id,
        email: user.email,
        event: 'totp_disabled',
        ...clientMeta(req),
      });
      return { user: db.toPublicUser(db.findUserById(user.id)) };
    },

    async bootstrapAdmin() {
      const { email, password, name } = config.bootstrapAdmin;
      if (!email || !password || db.countUsers() > 0) return null;
      const timestamp = nowMs();
      const user = db.createUser({
        id: crypto.randomUUID(),
        email: email.toLowerCase(),
        name,
        password_hash: await passwords.hash(password),
        role: 'admin',
        password_changed_at: timestamp,
        created_at: timestamp,
        updated_at: timestamp,
      });
      return db.toPublicUser(user);
    },

    getPublicUser(id) {
      return db.toPublicUser(db.findUserById(id));
    },
  };
}

export { GENERIC_AUTH_ERROR, AppError };
