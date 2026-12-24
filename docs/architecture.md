# Architecture

Alengeorge is a single Node process that serves a JSON API and, in production, the built React client.

```mermaid
flowchart LR
  Browser[React UI] -->|cookies + CSRF| API[Express API]
  API --> Auth[Auth service]
  Auth --> Hash[argon2id]
  Auth --> Tokens[JWT + refresh rotation]
  Auth --> TOTP[TOTP / recovery codes]
  Auth --> DB[(SQLite)]
  Auth --> Audit[Audit log]
```

## Request path

1. Helmet, CORS allow-list, JSON parsing, and cookies run first.
2. A CSRF cookie is issued on safe requests. Mutations must echo it in `X-CSRF-Token`.
3. `/api/auth/*` applies a tighter rate limit than the rest of the API.
4. The auth service talks to a repository layer backed by SQLite. Tests use an in-memory database.

## Session model

- Access JWT: default 15 minutes, `HttpOnly`, `SameSite=Strict`.
- Refresh token: random bytes, stored as SHA-256, rotated on `/refresh`.
- Logout and password changes revoke refresh tokens.

## Roles

The first registered account is `admin`. Later accounts are `user`. Admin routes list users and recent audit events.
