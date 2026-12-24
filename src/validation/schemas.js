import { z } from 'zod';

const email = z
  .string()
  .trim()
  .min(3)
  .max(254)
  .pipe(z.email())
  .transform((value) => value.toLowerCase());

const password = z.string().min(1).max(128);
const name = z.string().trim().min(1).max(80);
const totp = z.string().trim().min(6).max(12);

export const registerSchema = z.object({
  email,
  password,
  name,
});

export const loginSchema = z.object({
  email,
  password,
});

export const forgotPasswordSchema = z.object({
  email,
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16).max(256),
  password,
});

export const changePasswordSchema = z.object({
  currentPassword: password,
  newPassword: password,
});

export const totpCodeSchema = z.object({
  code: totp,
});

export const twoFactorLoginSchema = z.object({
  challengeToken: z.string().trim().min(16).max(256),
  code: totp,
});

export const disableTwoFactorSchema = z.object({
  password,
  code: totp,
});

export function parseBody(schema, body) {
  const result = schema.safeParse(body ?? {});
  if (result.success) {
    return { ok: true, data: result.data };
  }
  const fields = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] ? String(issue.path[0]) : 'form';
    if (!fields[key]) fields[key] = issue.message;
  }
  return { ok: false, fields, error: 'Please correct the highlighted fields.' };
}
