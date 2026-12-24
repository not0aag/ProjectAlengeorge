import { randomToken, timingSafeEqualString } from '../crypto/timing.js';
import { forbidden } from '../http/errors.js';

export function issueCsrf(config) {
  return (req, res, next) => {
    let token = req.cookies?.[config.cookies.csrf];
    if (!token) {
      token = randomToken(24);
      res.cookie(config.cookies.csrf, token, {
        httpOnly: false,
        secure: config.cookies.secure,
        sameSite: config.cookies.sameSite,
        path: '/',
      });
      req.cookies[config.cookies.csrf] = token;
    }
    req.csrfToken = token;
    next();
  };
}

export function csrfProtection(config) {
  const safe = new Set(['GET', 'HEAD', 'OPTIONS']);
  return (req, _res, next) => {
    if (safe.has(req.method)) return next();
    const cookie = req.cookies?.[config.cookies.csrf];
    const header = req.get('x-csrf-token');
    if (!cookie || !header || !timingSafeEqualString(cookie, header)) {
      return next(forbidden('Invalid CSRF token.'));
    }
    return next();
  };
}
