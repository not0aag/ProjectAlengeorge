import * as OTPAuth from 'otpauth';
import QRCode from 'qrcode';
import { randomToken, sha256 } from './timing.js';

export function createTotpService() {
  return {
    generateSecret() {
      return new OTPAuth.Secret({ size: 20 }).base32;
    },
    buildUri({ secret, email }) {
      const totp = new OTPAuth.TOTP({
        issuer: 'Alengeorge',
        label: email,
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(secret),
      });
      return totp.toString();
    },
    async toQrDataUrl(uri) {
      return QRCode.toDataURL(uri, { margin: 1, width: 220 });
    },
    verify(secret, token) {
      const totp = new OTPAuth.TOTP({
        issuer: 'Alengeorge',
        algorithm: 'SHA1',
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(secret),
      });
      const delta = totp.validate({ token: String(token).replace(/\s/g, ''), window: 1 });
      return delta !== null;
    },
    generateRecoveryCodes(count = 8) {
      return Array.from({ length: count }, () => {
        const raw = randomToken(6)
          .replace(/[^a-zA-Z0-9]/g, '')
          .slice(0, 8)
          .toUpperCase();
        return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
      });
    },
    hashRecoveryCode(code) {
      return sha256(String(code).trim().toUpperCase());
    },
  };
}
