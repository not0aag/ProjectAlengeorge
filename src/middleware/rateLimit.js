import { rateLimit } from 'express-rate-limit';

export function createRateLimiters(config) {
  const common = {
    windowMs: config.rateLimit.windowMs,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({ error: 'Too many requests. Please try again later.' });
    },
  };

  return {
    api: rateLimit({
      ...common,
      max: config.rateLimit.max,
    }),
    auth: rateLimit({
      ...common,
      max: config.rateLimit.authMax,
    }),
  };
}
