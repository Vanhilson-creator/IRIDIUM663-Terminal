import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const AUTH_FILE = path.resolve(DATA_DIR, 'auth-lock.json');
const SESSIONS_FILE = path.resolve(DATA_DIR, 'sessions.json');

// Sessions slide while in use, but expire after 24h idle and never live longer than 14 days total.
const SESSION_IDLE_TTL_MS = 24 * 60 * 60 * 1000;
const SESSION_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const SLIDE_PERSIST_THRESHOLD_MS = 60 * 60 * 1000; // rewrite disk at most hourly on sliding refresh

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes
const MAX_TRACKED_CLIENTS = 5000; // bound memory used by the attempt tracker
const MAX_CONCURRENT_VERIFICATIONS = 3; // bound parallel scrypt work

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;

const SCRYPT_KEYLEN = 64;
const LEGACY_SCRYPT_N = 16384; // Node default, used by hashes written before `n` was stored
const SCRYPT_N = 32768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_MAXMEM = 128 * 1024 * 1024;

interface StoredAuth {
  salt: string;
  hashHex: string;
  updatedAt: number;
  n?: number; // scrypt cost; absent on legacy records
}

interface SessionRecord {
  createdAt: number;
  expiresAt: number;
  persistedExpiresAt: number;
}

interface AttemptRecord {
  count: number;
  lockedUntil: number;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashPassword(
  password: string,
  saltHex?: string,
  n: number = SCRYPT_N
): Promise<{ salt: string; hashHex: string; n: number }> {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      SCRYPT_KEYLEN,
      { N: n, r: SCRYPT_R, p: SCRYPT_P, maxmem: SCRYPT_MAXMEM },
      (err, derived) => {
        if (err) reject(err);
        else resolve({ salt, hashHex: derived.toString('hex'), n });
      }
    );
  });
}

async function verifyAgainstHash(password: string, stored: StoredAuth): Promise<boolean> {
  const { hashHex } = await hashPassword(password, stored.salt, stored.n ?? LEGACY_SCRYPT_N);
  const a = Buffer.from(hashHex, 'hex');
  const b = Buffer.from(stored.hashHex, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

export class TerminalAuthManager {
  // Keys are SHA-256 hashes of Bearer tokens (raw tokens are never persisted).
  private sessions = new Map<string, SessionRecord>();
  private attempts = new Map<string, AttemptRecord>();
  private localHash: StoredAuth | null = null;
  // True when data/auth-lock.json exists but could not be read/parsed. We FAIL CLOSED in that
  // case (setup stays disabled) so a corrupted/partial file can never reopen first-run setup.
  private authFileInvalid = false;
  private setupLocked = false;
  private activeVerifications = 0;

  constructor() {
    this.loadLocalHash();
    this.loadSessions();
  }

  private ensureDataDir() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
    }
  }

  private loadLocalHash() {
    if (!fs.existsSync(AUTH_FILE)) return;
    try {
      const raw = fs.readFileSync(AUTH_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoredAuth>;
      if (
        typeof parsed.salt === 'string' &&
        typeof parsed.hashHex === 'string' &&
        parsed.hashHex.length === SCRYPT_KEYLEN * 2 &&
        (parsed.n === undefined || (Number.isInteger(parsed.n) && parsed.n >= LEGACY_SCRYPT_N))
      ) {
        this.localHash = {
          salt: parsed.salt,
          hashHex: parsed.hashHex,
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
          n: parsed.n,
        };
        return;
      }
      throw new Error('unexpected structure');
    } catch {
      this.localHash = null;
      this.authFileInvalid = true;
      console.error(
        '[auth] data/auth-lock.json exists but is unreadable or invalid. Login is DISABLED (fail-closed). ' +
          'To reset your password, stop the server, delete data/auth-lock.json and data/sessions.json, then restart.'
      );
    }
  }

  /** Atomically writes the password hash. Returns false (and changes nothing) if it cannot be saved. */
  private persistLocalHash(record: StoredAuth): boolean {
    try {
      this.ensureDataDir();
      const tmp = `${AUTH_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(record, null, 2), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, AUTH_FILE);
      this.localHash = record;
      this.authFileInvalid = false;
      return true;
    } catch (err) {
      console.error('[auth] could not save password hash:', err instanceof Error ? err.message : err);
      return false;
    }
  }

  private loadSessions() {
    try {
      if (!fs.existsSync(SESSIONS_FILE)) return;
      const raw = fs.readFileSync(SESSIONS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, { createdAt?: number; expiresAt?: number }>;
      const now = Date.now();
      for (const [tokenHash, rec] of Object.entries(parsed)) {
        const createdAt = typeof rec?.createdAt === 'number' ? rec.createdAt : now;
        if (
          /^[a-f0-9]{64}$/.test(tokenHash) &&
          typeof rec?.expiresAt === 'number' &&
          rec.expiresAt > now &&
          createdAt + SESSION_MAX_AGE_MS > now
        ) {
          const expiresAt = Math.min(rec.expiresAt, now + SESSION_IDLE_TTL_MS, createdAt + SESSION_MAX_AGE_MS);
          this.sessions.set(tokenHash, { createdAt, expiresAt, persistedExpiresAt: expiresAt });
        }
      }
    } catch {
      this.sessions.clear();
    }
  }

  private persistSessions() {
    try {
      this.ensureDataDir();
      const payload: Record<string, { createdAt: number; expiresAt: number }> = {};
      for (const [tokenHash, rec] of this.sessions.entries()) {
        payload[tokenHash] = { createdAt: rec.createdAt, expiresAt: rec.expiresAt };
        rec.persistedExpiresAt = rec.expiresAt;
      }
      const tmp = `${SESSIONS_FILE}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tmp, SESSIONS_FILE);
    } catch {
      // Keep sessions active in memory even if filesystem is read-only
    }
  }

  private getEnvPassword(): string {
    const val = process.env.TERMINAL_PASSWORD;
    return typeof val === 'string' ? val.trim() : '';
  }

  public getSource(): 'ENV' | 'LOCAL' | 'NONE' {
    if (this.getEnvPassword().length > 0) return 'ENV';
    if (this.localHash || this.authFileInvalid) return 'LOCAL';
    return 'NONE';
  }

  public isConfigured(): boolean {
    return this.getSource() !== 'NONE';
  }

  private pruneExpiredSessions(): boolean {
    const now = Date.now();
    let changed = false;
    for (const [tokenHash, rec] of this.sessions.entries()) {
      if (rec.expiresAt <= now || rec.createdAt + SESSION_MAX_AGE_MS <= now) {
        this.sessions.delete(tokenHash);
        changed = true;
      }
    }
    return changed;
  }

  private extractBearer(authHeader?: string): string | null {
    if (!authHeader || typeof authHeader !== 'string') return null;
    const match = authHeader.match(/^Bearer\s+([A-Za-z0-9\-_]+)$/);
    return match ? match[1] : null;
  }

  public isAuthenticated(authHeader?: string): boolean {
    const token = this.extractBearer(authHeader);
    if (!token) return false;
    const pruned = this.pruneExpiredSessions();
    const tokenHash = hashToken(token);
    const rec = this.sessions.get(tokenHash);
    if (!rec) {
      if (pruned) this.persistSessions();
      return false;
    }
    // Slide the idle window while actively used, but never past the absolute maximum age.
    const now = Date.now();
    rec.expiresAt = Math.min(now + SESSION_IDLE_TTL_MS, rec.createdAt + SESSION_MAX_AGE_MS);
    if (pruned || rec.expiresAt - rec.persistedExpiresAt > SLIDE_PERSIST_THRESHOLD_MS) {
      this.persistSessions();
    }
    return true;
  }

  private createSession(): { token: string; expiresAt: number } {
    this.pruneExpiredSessions();
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const expiresAt = now + SESSION_IDLE_TTL_MS;
    this.sessions.set(hashToken(token), {
      createdAt: now,
      expiresAt,
      persistedExpiresAt: expiresAt,
    });
    this.persistSessions();
    return { token, expiresAt };
  }

  public revokeSession(authHeader?: string) {
    const token = this.extractBearer(authHeader);
    if (token && this.sessions.delete(hashToken(token))) {
      this.persistSessions();
    }
  }

  public checkRateLimit(clientKey: string): { allowed: boolean; retryAfterSec: number } {
    const rec = this.attempts.get(clientKey);
    if (!rec) return { allowed: true, retryAfterSec: 0 };
    const now = Date.now();
    if (rec.lockedUntil > now) {
      return { allowed: false, retryAfterSec: Math.ceil((rec.lockedUntil - now) / 1000) };
    }
    if (rec.lockedUntil > 0 && rec.lockedUntil <= now) {
      this.attempts.delete(clientKey);
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  /**
   * Counts an attempt BEFORE the (slow, async) password check runs. Doing it after the await
   * lets an attacker fire many requests in parallel that all pass the limit check first.
   * The count is cleared again on success.
   */
  private registerAttempt(clientKey: string) {
    const now = Date.now();
    if (!this.attempts.has(clientKey) && this.attempts.size >= MAX_TRACKED_CLIENTS) {
      for (const [k, v] of this.attempts.entries()) {
        if (v.lockedUntil <= now) this.attempts.delete(k);
      }
      if (this.attempts.size >= MAX_TRACKED_CLIENTS) {
        const oldest = this.attempts.keys().next().value;
        if (oldest !== undefined) this.attempts.delete(oldest);
      }
    }
    const rec = this.attempts.get(clientKey) ?? { count: 0, lockedUntil: 0 };
    rec.count += 1;
    if (rec.count >= MAX_ATTEMPTS) {
      rec.lockedUntil = now + LOCKOUT_MS;
      rec.count = 0;
    }
    this.attempts.set(clientKey, rec);
  }

  private clearFailures(clientKey: string) {
    this.attempts.delete(clientKey);
  }

  /** Runs the password check with a cap on parallel scrypt jobs. Returns null when the server is busy. */
  private async guardedVerify(password: string): Promise<boolean | null> {
    if (this.activeVerifications >= MAX_CONCURRENT_VERIFICATIONS) return null;
    this.activeVerifications += 1;
    try {
      return await this.verifyPassword(password);
    } finally {
      this.activeVerifications -= 1;
    }
  }

  public async setupFirstPassword(
    password: string
  ): Promise<{ ok: boolean; error?: string; token?: string; expiresAt?: number }> {
    if (this.setupLocked || this.isConfigured()) {
      return { ok: false, error: 'Password is already configured. Please unlock instead.' };
    }
    if (
      typeof password !== 'string' ||
      password.length < MIN_PASSWORD_LENGTH ||
      password.length > MAX_PASSWORD_LENGTH
    ) {
      return {
        ok: false,
        error: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
      };
    }
    this.setupLocked = true;
    try {
      const hashed = await hashPassword(password);
      const saved = this.persistLocalHash({ ...hashed, updatedAt: Date.now() });
      if (!saved) {
        this.setupLocked = false;
        return {
          ok: false,
          error:
            'Could not save the password to the data/ folder (not writable). Set TERMINAL_PASSWORD in your .env file instead.',
        };
      }
      const sess = this.createSession();
      return { ok: true, token: sess.token, expiresAt: sess.expiresAt };
    } catch (err) {
      this.setupLocked = false;
      throw err;
    }
  }

  public async verifyPassword(password: string): Promise<boolean> {
    if (typeof password !== 'string' || password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
      return false;
    }
    const envPw = this.getEnvPassword();
    if (envPw.length > 0) {
      return timingSafeStringEqual(password, envPw);
    }
    if (!this.localHash) return false;
    const ok = await verifyAgainstHash(password, this.localHash);
    // Opportunistically upgrade legacy (lower-cost) hashes after a successful check.
    if (ok && (this.localHash.n ?? LEGACY_SCRYPT_N) !== SCRYPT_N) {
      try {
        const upgraded = await hashPassword(password);
        this.persistLocalHash({ ...upgraded, updatedAt: Date.now() });
      } catch {
        // keep the old hash if the upgrade fails
      }
    }
    return ok;
  }

  public async login(
    password: string,
    clientKey: string
  ): Promise<{ ok: boolean; status: number; error?: string; token?: string; expiresAt?: number; retryAfterSec?: number }> {
    if (!this.isConfigured()) {
      return { ok: false, status: 400, error: 'No password configured yet. Complete first-run setup.' };
    }
    const rl = this.checkRateLimit(clientKey);
    if (!rl.allowed) {
      return {
        ok: false,
        status: 429,
        error: `Too many failed attempts. Try again in ${rl.retryAfterSec}s.`,
        retryAfterSec: rl.retryAfterSec,
      };
    }
    if (this.activeVerifications >= MAX_CONCURRENT_VERIFICATIONS) {
      return { ok: false, status: 429, error: 'Server busy. Try again in a moment.', retryAfterSec: 1 };
    }
    // Count first (synchronously), verify second.
    this.registerAttempt(clientKey);
    const valid = await this.guardedVerify(password);
    if (valid === null) {
      return { ok: false, status: 429, error: 'Server busy. Try again in a moment.', retryAfterSec: 1 };
    }
    if (!valid) {
      return { ok: false, status: 401, error: 'Incorrect password.' };
    }
    this.clearFailures(clientKey);
    const sess = this.createSession();
    return { ok: true, status: 200, token: sess.token, expiresAt: sess.expiresAt };
  }

  public async changePassword(
    currentPassword: string,
    newPassword: string,
    clientKey: string
  ): Promise<{ ok: boolean; status: number; error?: string; token?: string; expiresAt?: number }> {
    if (this.getSource() === 'ENV') {
      return {
        ok: false,
        status: 400,
        error: 'Password is managed by TERMINAL_PASSWORD in your environment/.env file.',
      };
    }
    const rl = this.checkRateLimit(clientKey);
    if (!rl.allowed) {
      return { ok: false, status: 429, error: `Too many attempts. Try again in ${rl.retryAfterSec}s.` };
    }
    if (
      typeof newPassword !== 'string' ||
      newPassword.length < MIN_PASSWORD_LENGTH ||
      newPassword.length > MAX_PASSWORD_LENGTH
    ) {
      return {
        ok: false,
        status: 400,
        error: `New password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
      };
    }
    if (this.activeVerifications >= MAX_CONCURRENT_VERIFICATIONS) {
      return { ok: false, status: 429, error: 'Server busy. Try again in a moment.' };
    }
    this.registerAttempt(clientKey);
    const valid = await this.guardedVerify(currentPassword);
    if (valid === null) {
      return { ok: false, status: 429, error: 'Server busy. Try again in a moment.' };
    }
    if (!valid) {
      return { ok: false, status: 401, error: 'Current password is incorrect.' };
    }
    this.clearFailures(clientKey);
    const hashed = await hashPassword(newPassword);
    if (!this.persistLocalHash({ ...hashed, updatedAt: Date.now() })) {
      return {
        ok: false,
        status: 500,
        error: 'Could not save the new password to the data/ folder. Your old password is still active.',
      };
    }
    // Revoke all previous sessions & issue a fresh token
    this.sessions.clear();
    const sess = this.createSession();
    return { ok: true, status: 200, token: sess.token, expiresAt: sess.expiresAt };
  }

  public requireAuth = (req: Request, res: Response, next: NextFunction) => {
    if (!this.isAuthenticated(req.headers.authorization)) {
      res.status(401).json({ error: 'Authentication required. Unlock terminal to continue.' });
      return;
    }
    next();
  };
}
