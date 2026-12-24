import { Router } from 'express';
import {
  changePasswordSchema,
  disableTwoFactorSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  totpCodeSchema,
  twoFactorLoginSchema,
} from '../validation/schemas.js';
import { validate } from '../middleware/validate.js';
import { authenticate, optionalAuthenticate } from '../middleware/authenticate.js';
import {
  clearAuthCookies,
  readAccessToken,
  readRefreshToken,
  setAuthCookies,
} from '../middleware/cookies.js';
import { evaluatePassword } from '../validation/passwordPolicy.js';

export function createAuthRouter(deps) {
  const { config, auth, limiters } = deps;
  const router = Router();
  const requireAuth = authenticate(deps);
  const maybeAuth = optionalAuthenticate(deps);

  router.get('/csrf', (req, res) => {
    res.json({ csrfToken: req.csrfToken });
  });

  router.post('/password-strength', (req, res) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const result = evaluatePassword(password, {
      email: req.body?.email || '',
      name: req.body?.name || '',
      minLength: config.passwords.minLength,
      maxLength: config.passwords.maxLength,
      minScore: config.passwords.minScore,
    });
    res.json({
      score: result.score,
      ok: result.ok,
      errors: result.errors,
      feedback: result.feedback,
    });
  });

  router.post('/register', limiters.auth, validate(registerSchema), async (req, res) => {
    const session = await auth.register(req.validated, req);
    setAuthCookies(res, config, session);
    res.status(201).json({ user: session.user });
  });

  router.post('/login', limiters.auth, validate(loginSchema), async (req, res) => {
    const result = await auth.login(req.validated, req);
    if (result.requiresTwoFactor) {
      return res.json({
        requiresTwoFactor: true,
        challengeToken: result.challengeToken,
      });
    }
    setAuthCookies(res, config, result);
    return res.json({ user: result.user });
  });

  router.post('/2fa/login', limiters.auth, validate(twoFactorLoginSchema), async (req, res) => {
    const session = await auth.completeTwoFactor(req.validated, req);
    setAuthCookies(res, config, session);
    res.json({ user: session.user });
  });

  router.post('/refresh', async (req, res) => {
    const session = await auth.refresh(readRefreshToken(req, config), req);
    setAuthCookies(res, config, session);
    res.json({ user: session.user });
  });

  router.post('/logout', maybeAuth, async (req, res) => {
    await auth.logout(readRefreshToken(req, config), req.user ?? null, req);
    clearAuthCookies(res, config);
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  router.get('/session', async (req, res) => {
    try {
      const token = readAccessToken(req, config);
      if (!token) {
        return res.json({ user: null });
      }
      const payload = await deps.tokens.verifyAccessToken(token);
      return res.json({ user: deps.db.toPublicUser(deps.db.findUserById(payload.sub)) });
    } catch {
      return res.json({ user: null });
    }
  });

  router.post(
    '/forgot-password',
    limiters.auth,
    validate(forgotPasswordSchema),
    async (req, res) => {
      const result = await auth.forgotPassword(req.validated, req);
      res.json({
        ok: true,
        message: 'If an account exists for that email, a reset link has been issued.',
        ...(result.devResetUrl
          ? { devResetUrl: result.devResetUrl, devResetToken: result.devResetToken }
          : {}),
      });
    },
  );

  router.post('/reset-password', limiters.auth, validate(resetPasswordSchema), async (req, res) => {
    await auth.resetPassword(req.validated, req);
    clearAuthCookies(res, config);
    res.json({ ok: true });
  });

  router.post('/change-password', requireAuth, validate(changePasswordSchema), async (req, res) => {
    const session = await auth.changePassword(req.user.id, req.validated, req);
    setAuthCookies(res, config, session);
    res.json({ user: session.user });
  });

  router.post('/2fa/setup', requireAuth, async (req, res) => {
    const setup = await auth.beginTwoFactor(req.user.id);
    res.json(setup);
  });

  router.post('/2fa/confirm', requireAuth, validate(totpCodeSchema), async (req, res) => {
    const result = await auth.confirmTwoFactor(req.user.id, req.validated.code, req);
    res.json(result);
  });

  router.post('/2fa/disable', requireAuth, validate(disableTwoFactorSchema), async (req, res) => {
    const result = await auth.disableTwoFactor(req.user.id, req.validated, req);
    res.json(result);
  });

  return router;
}
