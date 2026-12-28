import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_PASSWORD, hashPassword, isOldHash, matchesHash, newPairCode, newSecret, serverProof, sha256,
  verifyPassword,
} from './auth.js';
import { countParts } from './sms.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const PAIR_CODE_TTL = 10 * MINUTE;
const SESSION_TTL = 30 * DAY;
const REPORT_TIMEOUT = 5 * MINUTE;
const KEEP_MESSAGES = 30 * DAY;
const MAX_QUEUED = 1000;

export const NO_REPORT = 'The phone did not report back, so this may or may not have been sent.';

// Which status a phone's report may replace. A late report also corrects a message that timed out.
const REPORTABLE_FROM = {
  sent: ['sending', 'failed'],
  delivered: ['sending', 'sent', 'failed'],
  failed: ['sending', 'sent'],
};

/** All state lives here. Emits "change" when a waiting phone should look at the queue again. */
export class Store extends EventEmitter {
  constructor(path, { now = Date.now } = {}) {
    super();
    this.setMaxListeners(0);
    this.now = now;
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA secure_delete = ON;
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS messages (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT NOT NULL UNIQUE,
        recipient TEXT NOT NULL,
        text TEXT NOT NULL,
        parts INTEGER NOT NULL,
        status TEXT NOT NULL,
        error TEXT,
        created_at INTEGER NOT NULL,
        claimed_at INTEGER
      );
      CREATE INDEX IF NOT EXISTS messages_status ON messages (status, seq);
      CREATE INDEX IF NOT EXISTS messages_claimed ON messages (claimed_at);
    `);
  }

  close() {
    this.db.close();
  }

  get(key) {
    return this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value ?? null;
  }
  set(key, value) {
    this.db
      .prepare('INSERT INTO settings VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
      .run(key, String(value));
  }
  unset(...keys) {
    for (const key of keys) this.db.prepare('DELETE FROM settings WHERE key = ?').run(key);
  }

  // Dashboard sign-in

  hasPassword() {
    return this.get('password') !== null;
  }
  /** A temporary password only lets its owner in to choose a new one. */
  async setPassword(password, { temporary = false } = {}) {
    const kind = password === DEFAULT_PASSWORD ? 'default' : 'reset';
    this.setPasswordHash(await hashPassword(password), temporary ? kind : null);
  }
  /** Signs everyone out, and ends a pairing that someone may have started. */
  setPasswordHash(hash, temporary = null) {
    this.set('password', hash);
    if (temporary) this.set('password_temporary', temporary);
    else this.unset('password_temporary');
    this.unset('pair_code', 'pair_expires');
    this.db.exec('DELETE FROM sessions');
  }
  /** For when someone else got in: takes away everything they could have left behind to keep sending. */
  lockOut() {
    this.unset('api_token', 'api_token_hint', 'pair_code', 'pair_expires');
    this.forgetPhone();
    this.cancelQueued();
  }
  mustChangePassword() {
    return this.get('password_temporary') !== null;
  }
  hasDefaultPassword() {
    return this.get('password_temporary') === 'default';
  }
  async checkPassword(password) {
    const stored = this.get('password');
    if (!(await verifyPassword(password, stored))) return false;
    const hash = isOldHash(stored) ? await hashPassword(password) : stored;
    if (this.get('password') !== stored) return false; // It was changed or reset while this one was being checked.
    if (hash !== stored) this.set('password', hash);
    return true;
  }
  createSession() {
    const secret = newSecret();
    this.db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(this.now());
    this.db.prepare('INSERT INTO sessions VALUES (?, ?)').run(sha256(secret), this.now() + SESSION_TTL);
    return { secret, maxAge: SESSION_TTL / 1000 };
  }
  hasSession(secret) {
    if (!secret) return false;
    return Boolean(
      this.db.prepare('SELECT 1 FROM sessions WHERE hash = ? AND expires_at > ?').get(sha256(secret), this.now()),
    );
  }
  deleteSession(secret) {
    if (secret) this.db.prepare('DELETE FROM sessions WHERE hash = ?').run(sha256(secret));
  }

  // API token

  createApiToken() {
    const token = newSecret('sr_');
    this.set('api_token', sha256(token));
    this.set('api_token_hint', token.slice(-4));
    return token;
  }
  isApiToken(token) {
    return matchesHash(token, this.get('api_token'));
  }

  // Phone

  createPairCode() {
    const code = newPairCode();
    this.set('pair_code', sha256(code));
    this.set('pair_expires', this.now() + PAIR_CODE_TTL);
    return { code, expiresInSeconds: PAIR_CODE_TTL / 1000 };
  }
  pairPhone(code, name) {
    if (Number(this.get('pair_expires')) < this.now() || !matchesHash(code, this.get('pair_code'))) return null;
    this.unset('pair_code', 'pair_expires', 'phone_seen');
    const token = newSecret();
    this.rememberPhone();
    this.set('phone_token', sha256(token));
    this.set('phone_name', name);
    this.set('phone_paired', this.now());
    this.emit('change');
    return token;
  }
  isPhoneToken(token) {
    return matchesHash(token, this.get('phone_token'));
  }
  /** Lets a phone that was just removed still recognise this server, and so believe that it was removed. */
  rememberPhone() {
    const hash = this.get('phone_token');
    if (hash) this.set('phone_previous', hash);
  }
  /** Shows a phone that this is the server it was paired with, before the phone says anything secret. */
  proofs(nonce) {
    return [this.get('phone_token'), this.get('phone_previous')].filter(Boolean).map((hash) => serverProof(hash, nonce));
  }
  forgetPhone() {
    this.rememberPhone();
    this.unset('phone_token', 'phone_name', 'phone_paired', 'phone_seen');
    this.emit('change');
  }

  // Limits

  limits() {
    return {
      perMinute: Number(this.get('per_minute') ?? 10),
      perDay: Number(this.get('per_day') ?? 100),
    };
  }
  setLimits({ perMinute, perDay }) {
    this.set('per_minute', perMinute);
    this.set('per_day', perDay);
    this.emit('change');
  }
  usage() {
    const since = (from) =>
      this.db.prepare('SELECT COALESCE(SUM(parts), 0) AS n FROM messages WHERE claimed_at > ?').get(from).n;
    return { minute: since(this.now() - MINUTE), day: since(this.now() - DAY) };
  }
  /** Returns "minute" or "day" when that limit is holding the message back. */
  blockedBy(parts) {
    const { perMinute, perDay } = this.limits();
    const used = this.usage();
    // A message longer than the whole limit goes out alone; otherwise it would block the queue forever.
    if (used.day > 0 && used.day + parts > perDay) return 'day';
    if (used.minute > 0 && used.minute + parts > perMinute) return 'minute';
    return null;
  }

  // Messages

  enqueue(recipient, text) {
    if (this.countQueued() >= MAX_QUEUED) return null;
    const id = randomUUID();
    this.db
      .prepare("INSERT INTO messages (id, recipient, text, parts, status, created_at) VALUES (?, ?, ?, ?, 'queued', ?)")
      .run(id, recipient, text, countParts(text), this.now());
    this.emit('change');
    return id;
  }
  countQueued() {
    return this.db.prepare("SELECT COUNT(*) AS n FROM messages WHERE status = 'queued'").get().n;
  }
  cancelQueued() {
    return Number(
      this.db.prepare("UPDATE messages SET status = 'failed', error = 'Cancelled.' WHERE status = 'queued'").run().changes,
    );
  }
  firstQueued() {
    return this.db.prepare("SELECT * FROM messages WHERE status = 'queued' ORDER BY seq LIMIT 1").get() ?? null;
  }
  /** The message the phone may send now, or null if there is none or a limit holds it back. */
  next() {
    const message = this.firstQueued();
    return message && !this.blockedBy(message.parts) ? message : null;
  }
  /**
   * The phone calls this before it sends. Only a claimed message is ever sent, so a message lost on the
   * way to the phone stays queued, and one that may already be out is never sent twice.
   */
  claim(id) {
    this.db
      .prepare("UPDATE messages SET status = 'sending', claimed_at = ? WHERE id = ? AND status = 'queued'")
      .run(this.now(), id);
    return this.message(id)?.status === 'sending';
  }
  report(id, status, error = null) {
    const from = REPORTABLE_FROM[status];
    const message = this.message(id);
    if (!message) return false;
    if (from.includes(message.status) && message.claimed_at) {
      this.db.prepare('UPDATE messages SET status = ?, error = ? WHERE id = ?').run(status, error, id);
    }
    return true;
  }
  message(id) {
    return this.db.prepare('SELECT * FROM messages WHERE id = ?').get(id) ?? null;
  }
  recent(limit) {
    return this.db.prepare('SELECT * FROM messages ORDER BY seq DESC LIMIT ?').all(limit);
  }
  /** Run regularly: gives up on silent sends and deletes old messages. */
  tidy() {
    this.db
      .prepare("UPDATE messages SET status = 'failed', error = ? WHERE status = 'sending' AND claimed_at < ?")
      .run(NO_REPORT, this.now() - REPORT_TIMEOUT);
    const old = this.db.prepare('DELETE FROM messages WHERE created_at < ?').run(this.now() - KEEP_MESSAGES);
    if (old.changes) this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); // So that no copy stays behind in the log file.
  }
}
