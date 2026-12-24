import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const schema = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), 'schema.sql'),
  'utf8',
);

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    totpEnabled: Boolean(row.totp_enabled),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createDatabase(config) {
  if (config.databasePath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(config.databasePath)), { recursive: true });
  }

  const db = new Database(config.databasePath);
  db.pragma('foreign_keys = ON');
  if (config.databasePath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.exec(schema);

  const statements = {
    countUsers: db.prepare('SELECT COUNT(*) AS count FROM users'),
    insertUser: db.prepare(`
      INSERT INTO users (
        id, email, name, password_hash, role, totp_secret, totp_pending_secret, totp_enabled,
        failed_login_count, locked_until, password_changed_at, created_at, updated_at
      ) VALUES (
        @id, @email, @name, @password_hash, @role, NULL, NULL, 0,
        0, NULL, @password_changed_at, @created_at, @updated_at
      )
    `),
    findUserByEmail: db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE'),
    findUserById: db.prepare('SELECT * FROM users WHERE id = ?'),
    listUsers: db.prepare(`
      SELECT id, email, name, role, totp_enabled, created_at, updated_at
      FROM users
      ORDER BY created_at ASC
    `),
    updateLoginFailure: db.prepare(`
      UPDATE users
      SET failed_login_count = @failed_login_count, locked_until = @locked_until, updated_at = @updated_at
      WHERE id = @id
    `),
    resetLoginFailure: db.prepare(`
      UPDATE users
      SET failed_login_count = 0, locked_until = NULL, updated_at = @updated_at
      WHERE id = @id
    `),
    updatePassword: db.prepare(`
      UPDATE users
      SET password_hash = @password_hash, password_changed_at = @password_changed_at, updated_at = @updated_at
      WHERE id = @id
    `),
    setPendingTotp: db.prepare(`
      UPDATE users SET totp_pending_secret = @secret, updated_at = @updated_at WHERE id = @id
    `),
    enableTotp: db.prepare(`
      UPDATE users
      SET totp_secret = totp_pending_secret, totp_pending_secret = NULL, totp_enabled = 1, updated_at = @updated_at
      WHERE id = @id
    `),
    disableTotp: db.prepare(`
      UPDATE users
      SET totp_secret = NULL, totp_pending_secret = NULL, totp_enabled = 0, updated_at = @updated_at
      WHERE id = @id
    `),
    insertRefresh: db.prepare(`
      INSERT INTO refresh_tokens (
        id, user_id, family_id, token_hash, expires_at, revoked_at, replaced_by, created_at, user_agent, ip
      ) VALUES (
        @id, @user_id, @family_id, @token_hash, @expires_at, NULL, NULL, @created_at, @user_agent, @ip
      )
    `),
    findRefreshByHash: db.prepare('SELECT * FROM refresh_tokens WHERE token_hash = ?'),
    revokeRefresh: db.prepare(`
      UPDATE refresh_tokens SET revoked_at = @revoked_at, replaced_by = @replaced_by WHERE id = @id
    `),
    revokeFamily: db.prepare(`
      UPDATE refresh_tokens SET revoked_at = @revoked_at WHERE family_id = @family_id AND revoked_at IS NULL
    `),
    revokeUserRefresh: db.prepare(`
      UPDATE refresh_tokens SET revoked_at = @revoked_at WHERE user_id = @user_id AND revoked_at IS NULL
    `),
    insertReset: db.prepare(`
      INSERT INTO password_resets (id, user_id, token_hash, expires_at, used_at, created_at)
      VALUES (@id, @user_id, @token_hash, @expires_at, NULL, @created_at)
    `),
    findResetByHash: db.prepare('SELECT * FROM password_resets WHERE token_hash = ?'),
    useReset: db.prepare('UPDATE password_resets SET used_at = @used_at WHERE id = @id'),
    invalidateResets: db.prepare(`
      UPDATE password_resets SET used_at = @used_at WHERE user_id = @user_id AND used_at IS NULL
    `),
    insertChallenge: db.prepare(`
      INSERT INTO two_factor_challenges (id, user_id, token_hash, expires_at, created_at)
      VALUES (@id, @user_id, @token_hash, @expires_at, @created_at)
    `),
    findChallengeByHash: db.prepare('SELECT * FROM two_factor_challenges WHERE token_hash = ?'),
    deleteChallenge: db.prepare('DELETE FROM two_factor_challenges WHERE id = ?'),
    insertRecovery: db.prepare(`
      INSERT INTO recovery_codes (id, user_id, code_hash, used_at, created_at)
      VALUES (@id, @user_id, @code_hash, NULL, @created_at)
    `),
    findRecovery: db.prepare(`
      SELECT * FROM recovery_codes WHERE user_id = ? AND code_hash = ? AND used_at IS NULL
    `),
    useRecovery: db.prepare('UPDATE recovery_codes SET used_at = @used_at WHERE id = @id'),
    deleteRecovery: db.prepare('DELETE FROM recovery_codes WHERE user_id = ?'),
    insertAudit: db.prepare(`
      INSERT INTO audit_events (id, user_id, email, event, ip, user_agent, metadata, created_at)
      VALUES (@id, @user_id, @email, @event, @ip, @user_agent, @metadata, @created_at)
    `),
    listAudit: db.prepare(`
      SELECT * FROM audit_events ORDER BY created_at DESC LIMIT ?
    `),
  };

  return {
    raw: db,
    close() {
      db.close();
    },
    countUsers() {
      return statements.countUsers.get().count;
    },
    createUser(user) {
      statements.insertUser.run(user);
      return this.findUserById(user.id);
    },
    findUserByEmail(email) {
      return statements.findUserByEmail.get(email) ?? null;
    },
    findUserById(id) {
      return statements.findUserById.get(id) ?? null;
    },
    listUsers() {
      return statements.listUsers.all().map((row) => ({
        id: row.id,
        email: row.email,
        name: row.name,
        role: row.role,
        totpEnabled: Boolean(row.totp_enabled),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    },
    recordLoginFailure(id, failedLoginCount, lockedUntil, updatedAt) {
      statements.updateLoginFailure.run({
        id,
        failed_login_count: failedLoginCount,
        locked_until: lockedUntil,
        updated_at: updatedAt,
      });
    },
    resetLoginFailure(id, updatedAt) {
      statements.resetLoginFailure.run({ id, updated_at: updatedAt });
    },
    updatePassword(id, passwordHash, changedAt) {
      statements.updatePassword.run({
        id,
        password_hash: passwordHash,
        password_changed_at: changedAt,
        updated_at: changedAt,
      });
    },
    setPendingTotp(id, secret, updatedAt) {
      statements.setPendingTotp.run({ id, secret, updated_at: updatedAt });
    },
    enableTotp(id, updatedAt) {
      statements.enableTotp.run({ id, updated_at: updatedAt });
    },
    disableTotp(id, updatedAt) {
      statements.disableTotp.run({ id, updated_at: updatedAt });
    },
    insertRefresh(token) {
      statements.insertRefresh.run(token);
    },
    findRefreshByHash(hash) {
      return statements.findRefreshByHash.get(hash) ?? null;
    },
    revokeRefresh(id, revokedAt, replacedBy = null) {
      statements.revokeRefresh.run({ id, revoked_at: revokedAt, replaced_by: replacedBy });
    },
    revokeFamily(familyId, revokedAt) {
      statements.revokeFamily.run({ family_id: familyId, revoked_at: revokedAt });
    },
    revokeUserRefresh(userId, revokedAt) {
      statements.revokeUserRefresh.run({ user_id: userId, revoked_at: revokedAt });
    },
    insertReset(row) {
      statements.insertReset.run(row);
    },
    findResetByHash(hash) {
      return statements.findResetByHash.get(hash) ?? null;
    },
    useReset(id, usedAt) {
      statements.useReset.run({ id, used_at: usedAt });
    },
    invalidateResets(userId, usedAt) {
      statements.invalidateResets.run({ user_id: userId, used_at: usedAt });
    },
    insertChallenge(row) {
      statements.insertChallenge.run(row);
    },
    findChallengeByHash(hash) {
      return statements.findChallengeByHash.get(hash) ?? null;
    },
    deleteChallenge(id) {
      statements.deleteChallenge.run(id);
    },
    insertRecovery(row) {
      statements.insertRecovery.run(row);
    },
    findRecovery(userId, codeHash) {
      return statements.findRecovery.get(userId, codeHash) ?? null;
    },
    useRecovery(id, usedAt) {
      statements.useRecovery.run({ id, used_at: usedAt });
    },
    deleteRecovery(userId) {
      statements.deleteRecovery.run(userId);
    },
    insertAudit(row) {
      statements.insertAudit.run(row);
    },
    listAudit(limit = 100) {
      return statements.listAudit.all(limit).map((row) => ({
        id: row.id,
        userId: row.user_id,
        email: row.email,
        event: row.event,
        ip: row.ip,
        userAgent: row.user_agent,
        metadata: row.metadata ? JSON.parse(row.metadata) : null,
        createdAt: row.created_at,
      }));
    },
    toPublicUser: publicUser,
  };
}
