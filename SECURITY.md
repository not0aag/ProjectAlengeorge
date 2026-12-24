# Security

## Reporting

If you find a vulnerability, please open a private report with the repository owner rather than a public issue. Include reproduction steps and the affected endpoint or component.

## Defaults

- Passwords are stored only as argon2id hashes.
- Access tokens are short-lived JWTs in `HttpOnly` cookies.
- Refresh tokens rotate on every use and are stored hashed. Reuse revokes the token family.
- Login returns a generic error for unknown users, bad passwords, and lockouts.
- Cookie-authenticated mutations require a CSRF header that matches the CSRF cookie.
- Development can auto-generate secrets into `data/secrets.json`. Production must set `JWT_SECRET`, `COOKIE_SECRET`, and `CSRF_SECRET`.

Do not expose `EXPOSE_DEV_RESET_LINKS` in production.
