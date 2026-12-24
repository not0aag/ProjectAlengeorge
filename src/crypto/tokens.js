import { SignJWT, jwtVerify } from 'jose';
import { randomToken, sha256 } from './timing.js';

function secretKey(secret) {
  return new TextEncoder().encode(secret);
}

export function createTokenService(config) {
  const key = secretKey(config.secrets.jwtSecret);

  return {
    async signAccessToken(user) {
      return new SignJWT({
        email: user.email,
        role: user.role,
        name: user.name,
      })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .setSubject(user.id)
        .setIssuedAt()
        .setExpirationTime(`${config.tokens.accessTtlSeconds}s`)
        .setIssuer('alengeorge')
        .setAudience('alengeorge-app')
        .sign(key);
    },
    async verifyAccessToken(token) {
      const { payload } = await jwtVerify(token, key, {
        issuer: 'alengeorge',
        audience: 'alengeorge-app',
      });
      return payload;
    },
    createRefreshToken() {
      const token = randomToken(48);
      return { token, tokenHash: sha256(token) };
    },
    hashToken(token) {
      return sha256(token);
    },
  };
}
