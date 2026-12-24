import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { loadConfig } from './config.js';
import { createDatabase } from './db/sqlite.js';
import { createPasswordService } from './crypto/password.js';
import { createTokenService } from './crypto/tokens.js';
import { createTotpService } from './crypto/totp.js';
import { createAuditService } from './services/audit.js';
import { createMailer } from './services/mailer.js';
import { createAuthService } from './services/authService.js';
import { createRateLimiters } from './middleware/rateLimit.js';
import { issueCsrf, csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { createAuthRouter } from './routes/auth.js';
import { createAdminRouter } from './routes/admin.js';
import { createHealthRouter } from './routes/health.js';

const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client/dist');

export async function createApp(options = {}) {
  const config = options.config ?? loadConfig(options);
  const db = options.db ?? createDatabase(config);
  const passwords = createPasswordService(config);
  await passwords.init();
  const tokens = createTokenService(config);
  const totp = createTotpService();
  const audit = createAuditService(db);
  const mailer = options.mailer ?? createMailer(config);
  const auth = createAuthService({ config, db, passwords, tokens, totp, audit, mailer });
  const limiters = createRateLimiters(config);

  await auth.bootstrapAdmin();

  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: config.isProduction
        ? {
            useDefaults: true,
            directives: {
              'img-src': ["'self'", 'data:'],
            },
          }
        : false,
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser(config.secrets.cookieSecret));
  app.use(issueCsrf(config));
  app.use('/api', limiters.api);
  app.use('/api', csrfProtection(config));

  const deps = { config, db, passwords, tokens, totp, audit, mailer, auth, limiters };

  app.use('/api', createHealthRouter());
  app.use('/api/auth', createAuthRouter(deps));
  app.use('/api/admin', createAdminRouter(deps));

  if (config.serveClient) {
    app.use(express.static(clientDist));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      res.sendFile(path.join(clientDist, 'index.html'), (err) => {
        if (err) next();
      });
    });
  }

  app.use('/api', notFound);
  app.use(errorHandler);

  return { app, db, config, auth, mailer, passwords, tokens, totp };
}
