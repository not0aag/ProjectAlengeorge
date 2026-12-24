import { unauthorized, forbidden } from '../http/errors.js';
import { readAccessToken } from './cookies.js';

export function authenticate({ config, tokens, db }) {
  return async (req, _res, next) => {
    try {
      const token = readAccessToken(req, config);
      if (!token) throw unauthorized();
      const payload = await tokens.verifyAccessToken(token);
      const user = db.findUserById(payload.sub);
      if (!user) throw unauthorized();
      req.user = db.toPublicUser(user);
      req.auth = payload;
      next();
    } catch (error) {
      next(error.status ? error : unauthorized('Session expired or invalid.'));
    }
  };
}

export function optionalAuthenticate(deps) {
  const required = authenticate(deps);
  return async (req, res, next) => {
    const token = readAccessToken(req, deps.config);
    if (!token) return next();
    return required(req, res, next);
  };
}

export function requireRole(role) {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (req.user.role !== role) return next(forbidden());
    return next();
  };
}
