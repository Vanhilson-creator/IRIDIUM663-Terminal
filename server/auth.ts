import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const AUTH_FILE = path.resolve(DATA_DIR, 'auth-lock.json');
const SESSIONS_FILE = path.resolve(DATA_DIR, 'sessions.json');
// 30-day sliding TTL so active sessions never silently expire mid-session;
// sessions end explicitly on Lock, screen sleep, password change, or tab close.
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SLIDE_PERSIST_THRESHOLD_MS = 60 * 60 * 1000; // rewrite disk at most hourly on sliding refresh
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes
const SCRYPT_KEYLEN = 64;

interface StoredAuth {
  salt: string;
  hashHex: string;
  updatedAt: number;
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

function hashPassword(password: string, saltHex?: string): Promise<{ salt: string; hashHex: string }> {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, SCRYPT_KEYLEN, (err, derived) => {
      if (err) reject(err);
      else resolve({ salt, hashHex: derived.toString('hex') });
    });
  });
}

async function verifyAgainstHash(password: string, stored: StoredAuth): Promise<boolean> {
  const { hashHex } = await hashPassword(password, stored.salt);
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
  private setupLocked = false;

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
    try {
      if (!fs.existsSync(AUTH_FILE)) return;
      const raw = fs.readFileSync(AUTH_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoredAuth>;
      if (
        typeof parsed.salt === 'string' &&
        typeof parsed.hashHex === 'string' &&
        parsed.hashHex.length === SCRYPT_KEYLEN * 2
      ) {
        this.localHash = {
          salt: parsed.salt,
          hashHex: parsed.hashHex,
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
        };
      }
    } catch {
      this.localHash = null;
    }
  }

  private persistLocalHash(record: StoredAuth) {
    this.localHash = record;
    try {
      this.ensureDataDir();
      const resolved = path.resolve(AUTH_FILE);
      if (!resolved.startsWith(DATA_DIR + path.sep)) return;
      fs.writeFileSync(resolved, JSON.stringify(record, null, 2), { encoding: 'utf8', mode: 0o600 });
    } catch {
      // Keep hash active in memory even if filesystem is read-only
    }
  }

  private loadSessions() {
    try {
      if (!fs.existsSync(SESSIONS_FILE)) return;
      const raw = fs.readFileSync(SESSIONS_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, { createdAt?: number; expiresAt?: number }>;
      const now = Date.now();
      for (const [tokenHash, rec] of Object.entries(parsed)) {
        if (
          /^[a-f0-9]{64}$/.test(tokenHash) &&
          typeof rec?.expiresAt === 'number' &&
          rec.expiresAt > now
        ) {
          this.sessions.set(tokenHash, {
            createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : now,
            expiresAt: rec.expiresAt,
            persistedExpiresAt: rec.expiresAt,
          });
        }
      }
    } catch {
      this.sessions.clear();
    }
  }

  private persistSessions() {
    try {
      this.ensureDataDir();
      const resolved = path.resolve(SESSIONS_FILE);
      if (!resolved.startsWith(DATA_DIR + path.sep)) return;
      const payload: Record<string, { createdAt: number; expiresAt: number }> = {};
      for (const [tokenHash, rec] of this.sessions.entries()) {
        payload[tokenHash] = { createdAt: rec.createdAt, expiresAt: rec.expiresAt };
        rec.persistedExpiresAt = rec.expiresAt;
      }
      fs.writeFileSync(resolved, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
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
    if (this.localHash) return 'LOCAL';
    return 'NONE';
  }

  public isConfigured(): boolean {
    return this.getSource() !== 'NONE';
  }

  private pruneExpiredSessions(): boolean {
    const now = Date.now();
    let changed = false;
    for (const [tokenHash, rec] of this.sessions.entries()) {
      if (rec.expiresAt <= now) {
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
    // Slide expiration window while actively used
    const now = Date.now();
    rec.expiresAt = now + SESSION_TTL_MS;
    if (pruned || rec.expiresAt - rec.persistedExpiresAt > SLIDE_PERSIST_THRESHOLD_MS) {
      this.persistSessions();
    }
    return true;
  }

  private createSession(): { token: string; expiresAt: number } {
    this.pruneExpiredSessions();
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const expiresAt = now + SESSION_TTL_MS;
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

  private recordFailure(clientKey: string) {
    const now = Date.now();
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

  public async setupFirstPassword(
    password: string
  ): Promise<{ ok: boolean; error?: string; token?: string; expiresAt?: number }> {
    if (this.setupLocked || this.isConfigured()) {
      return { ok: false, error: 'Password is already configured. Please unlock instead.' };
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      return { ok: false, error: 'Password must be between 6 and 128 characters.' };
    }
    this.setupLocked = true;
    try {
      const hashed = await hashPassword(password);
      this.persistLocalHash({ ...hashed, updatedAt: Date.now() });
      const sess = this.createSession();
      return { ok: true, token: sess.token, expiresAt: sess.expiresAt };
    } catch (err) {
      this.setupLocked = false;
      throw err;
    }
  }

  public async verifyPassword(password: string): Promise<boolean> {
    if (typeof password !== 'string' || password.length === 0 || password.length > 128) {
      return false;
    }
    const envPw = this.getEnvPassword();
    if (envPw.length > 0) {
      return timingSafeStringEqual(password, envPw);
    }
    if (!this.localHash) return false;
    return verifyAgainstHash(password, this.localHash);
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
    const valid = await this.verifyPassword(password);
    if (!valid) {
      this.recordFailure(clientKey);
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
    const valid = await this.verifyPassword(currentPassword);
    if (!valid) {
      this.recordFailure(clientKey);
      return { ok: false, status: 401, error: 'Current password is incorrect.' };
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 128) {
      return { ok: false, status: 400, error: 'New password must be between 6 and 128 characters.' };
    }
    this.clearFailures(clientKey);
    const hashed = await hashPassword(newPassword);
    this.persistLocalHash({ ...hashed, updatedAt: Date.now() });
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
