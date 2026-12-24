import { getRuntime } from './src/runtime.js';

/**
 * Verify an email/password pair against the persisted user store.
 * The original classroom stub returned true for every login; this now
 * hashes with argon2id, enforces lockout, and never accepts credentials blindly.
 */
export async function login(username, password) {
  if (!username || !password) return false;
  const { auth } = await getRuntime();
  try {
    const result = await auth.login(
      { email: String(username).trim().toLowerCase(), password: String(password) },
      { ip: 'local', get: () => 'auth.js' },
    );
    return Boolean(result?.user || result?.requiresTwoFactor);
  } catch {
    return false;
  }
}

export default { login };
