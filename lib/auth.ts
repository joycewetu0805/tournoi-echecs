import { cookies } from 'next/headers';
import crypto from 'node:crypto';
import { getDb, newId, type PublicUser, type UserRow } from './db';

const SESSION_COOKIE = 'session';
const SESSION_DAYS = 30;

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string) {
  const [scheme, saltHex, hashHex] = stored.split('$');
  if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function adminEmails() {
  return (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function createUser(input: { email: string; password: string; displayName: string }) {
  const db = getDb();
  const id = newId();
  const role = adminEmails().includes(input.email.toLowerCase()) ? 'admin' : 'user';
  db.prepare('insert into users (id, email, password_hash, display_name, role) values (?, ?, ?, ?, ?)').run(
    id,
    input.email.toLowerCase(),
    hashPassword(input.password),
    input.displayName,
    role
  );
  return id;
}

export async function startSession(userId: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  const db = getDb();
  db.prepare('delete from sessions where expires_at < ?').run(new Date().toISOString());
  db.prepare('insert into sessions (token_hash, user_id, expires_at) values (?, ?, ?)').run(
    hashToken(token),
    userId,
    expires.toISOString()
  );
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && process.env.INSECURE_COOKIES !== '1',
    path: '/',
    expires
  });
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) getDb().prepare('delete from sessions where token_hash = ?').run(hashToken(token));
  store.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<PublicUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = getDb()
    .prepare(
      `select u.* from sessions s join users u on u.id = s.user_id
       where s.token_hash = ? and s.expires_at > ?`
    )
    .get(hashToken(token), new Date().toISOString()) as UserRow | undefined;
  if (!row) return null;
  const { password_hash: _ignored, ...user } = row;
  return user;
}

function isBanned(user: PublicUser) {
  return Boolean(user.banned_until && new Date(user.banned_until) > new Date());
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, 'Connecte-toi pour continuer.');
  if (isBanned(user)) throw new HttpError(403, 'Compte suspendu.');
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== 'admin') throw new HttpError(403, 'Réservé aux administrateurs.');
  return user;
}
