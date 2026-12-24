# Project Alengeorge

Secure full-stack authentication showcase, evolved from a Software Process Management class stub.

[![CI](https://github.com/not0aag/ProjectAlengeorge/actions/workflows/ci.yml/badge.svg)](https://github.com/not0aag/ProjectAlengeorge/actions/workflows/ci.yml)

## Features

- Register, login, logout, session refresh, password reset, and password change
- argon2id password hashing and a zxcvbn strength meter
- Short-lived JWT access tokens with rotating refresh tokens in `HttpOnly` cookies
- CSRF protection, Helmet headers, CORS allow-list, rate limiting, and account lockout
- Optional TOTP two-factor authentication with recovery codes
- `user` / `admin` roles, admin user list, and an audit log
- Zero-config SQLite database created on first start
- Responsive React UI with light/dark themes and accessible forms

## Quick start

```bash
nvm use
npm ci
npm run dev
```

- API: [http://localhost:3000](http://localhost:3000)
- UI: [http://localhost:5173](http://localhost:5173)

The first account you register becomes the administrator. SQLite lives in `./data/alengeorge.db`. Development secrets are generated into `./data/secrets.json` if you do not provide them.

Production:

```bash
cp .env.example .env
# set JWT_SECRET, COOKIE_SECRET, and CSRF_SECRET
npm run build
npm start
```

Docker:

```bash
docker compose up --build
```

## Scripts

| Script                  | Purpose                        |
| ----------------------- | ------------------------------ |
| `npm run dev`           | API + Vite UI                  |
| `npm start`             | Serve API and built client     |
| `npm test`              | Unit and API tests             |
| `npm run test:coverage` | Tests with coverage thresholds |
| `npm run lint`          | ESLint                         |
| `npm run format`        | Prettier                       |
| `npm run build`         | Build the React client         |

## Architecture

```mermaid
flowchart LR
  UI[React client] --> API[Express]
  API --> Auth[Auth service]
  Auth --> SQLite[(SQLite)]
```

See [docs/architecture.md](docs/architecture.md) for the session model and request path.

## API

All mutating requests need the `ag_csrf` cookie and a matching `X-CSRF-Token` header. Fetch a token from `GET /api/auth/csrf`.

| Method | Path                        | Auth           | Description                      |
| ------ | --------------------------- | -------------- | -------------------------------- |
| GET    | `/api/health`               | No             | Liveness                         |
| GET    | `/api/auth/csrf`            | No             | Issue CSRF token                 |
| POST   | `/api/auth/register`        | No             | Create account and session       |
| POST   | `/api/auth/login`           | No             | Sign in or start a 2FA challenge |
| POST   | `/api/auth/2fa/login`       | No             | Complete a 2FA challenge         |
| POST   | `/api/auth/refresh`         | Refresh cookie | Rotate tokens                    |
| POST   | `/api/auth/logout`          | Optional       | Revoke refresh token             |
| GET    | `/api/auth/me`              | Access cookie  | Current user                     |
| GET    | `/api/auth/session`         | Optional       | Current user or `null`           |
| POST   | `/api/auth/forgot-password` | No             | Issue a reset token              |
| POST   | `/api/auth/reset-password`  | No             | Set a new password               |
| POST   | `/api/auth/change-password` | Yes            | Change password                  |
| POST   | `/api/auth/2fa/setup`       | Yes            | Begin TOTP enrolment             |
| POST   | `/api/auth/2fa/confirm`     | Yes            | Enable TOTP                      |
| POST   | `/api/auth/2fa/disable`     | Yes            | Disable TOTP                     |
| GET    | `/api/admin/users`          | Admin          | List users                       |
| GET    | `/api/admin/audit`          | Admin          | Recent auth events               |

Wrong credentials return `401` with a generic message. Repeated failures lock the account. Auth endpoints return `429` when the rate limit is exceeded.

## Security notes

- Passwords are never stored in plain text.
- Refresh tokens are stored hashed and rotated. Reuse revokes the family.
- Cookies are `HttpOnly` and `SameSite=Strict`. Enable `COOKIE_SECURE=true` behind HTTPS.
- Set strong production secrets. Do not enable `EXPOSE_DEV_RESET_LINKS` outside local demos.

## History

This repository began as a three-file Software Process Management exercise:

- `README.md` listed “Initial setup complete” and “User authentication system”
- `app.js` printed `Hello World!`
- `auth.js` contained `login() { return true; }`

Those entry files remain. `app.js` still prints the original greeting, then starts the real server. `auth.js` still exports `login()`, which now verifies argon2id hashes instead of accepting every password.

## License

MIT
