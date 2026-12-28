import { createHash, createHmac, randomBytes, randomInt, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { isIPv6 } from 'node:net';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Everyone's first password. The dashboard does nothing until it has been replaced. */
export const DEFAULT_PASSWORD = 'simrelay';

export const sha256 = (value) => createHash('sha256').update(value).digest('hex');
export const newSecret = (prefix = '') => prefix + randomBytes(32).toString('base64url');
export const serverProof = (phoneHash, nonce) => createHmac('sha256', phoneHash).update(`simrelay-server:${nonce}`).digest('hex');
export const newPassword = () => randomBytes(12).toString('base64url');
export const newPairCode = () =>
  Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

export function matchesHash(value, hash) {
  if (!value || !hash) return false;
  return timingSafeEqual(Buffer.from(sha256(value), 'hex'), Buffer.from(hash, 'hex'));
}

// OWASP's advice for scrypt with 16 MB of memory. The rounds are kept with each hash, so that they can grow later.
const ROUNDS = 5;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 32, { p: ROUNDS });
  return `${salt.toString('hex')}:${hash.toString('hex')}:${ROUNDS}`;
}

export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || !stored) return false;
  const [salt, hash, rounds = 1] = stored.split(':');
  const given = await scrypt(password, Buffer.from(salt, 'hex'), 32, { p: Number(rounds) });
  return timingSafeEqual(given, Buffer.from(hash, 'hex'));
}

/** Whether a hash was made with fewer rounds than now, and should be made again. */
export const isOldHash = (stored) => !stored.endsWith(`:${ROUNDS}`);

/** Whether little is left of a password without the parts that everyone tries first. */
export function isEasyPassword(password) {
  const rest = password.replace(/simrelay|passw[o0]rd|qwerty(uiop)?|asdfgh(jkl)?|iloveyou|welcome|admin|\d{4,}/gi, '');
  return rest.length < 6 || new Set(rest.toLowerCase()).size < 5;
}

/** One person with IPv6 has a whole /64 network of addresses, so all of those count as one. */
export function networkOf(ip) {
  if (!isIPv6(ip) || ip.includes('.')) return ip;
  const [start, end] = ip.split('::').map((half) => (half ? half.split(':') : []));
  const zeros = end ? Array(8 - start.length - end.length).fill('0') : [];
  return [...start, ...zeros, ...(end ?? [])].slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':');
}

/** Counts failures per key and blocks the key once it has too many within the window. */
export class FailureLimiter {
  #failures = new Map();
  constructor({ max = 10, windowMs = 15 * 60_000, now = Date.now } = {}) {
    Object.assign(this, { max, windowMs, now });
  }
  isBlocked(key) {
    const entry = this.#failures.get(key);
    if (entry && entry.until <= this.now()) this.#failures.delete(key);
    return (this.#failures.get(key)?.count ?? 0) >= this.max;
  }
  fail(key) {
    const entry = this.#failures.get(key) ?? { count: 0, until: this.now() + this.windowMs };
    // Full: the oldest makes room, so that a flood of new addresses does not free all the others.
    if (this.#failures.size >= 10_000 && !this.#failures.has(key)) this.#failures.delete(this.#failures.keys().next().value);
    entry.count += 1;
    this.#failures.set(key, entry);
  }
  clear(key) {
    this.#failures.delete(key);
  }
}
