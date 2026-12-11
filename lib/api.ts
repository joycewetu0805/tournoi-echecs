import { NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { ZodError } from 'zod';
import { HttpError } from './auth';
import { getDb } from './db';

/**
 * Adresse IP du client derriere le reverse proxy (nginx / Apache / Caddy).
 * L'app n'ecoute que sur 127.0.0.1 : la DERNIERE entree de X-Forwarded-For est celle
 * ajoutee par notre proxy, les precedentes peuvent etre inventees par le client.
 */
export async function clientIp() {
  const h = await headers();
  const forwarded = h.get('x-forwarded-for')?.split(',').map((part) => part.trim()).filter(Boolean);
  return forwarded?.at(-1) || h.get('x-real-ip') || 'unknown';
}

/**
 * Limite le nombre de requetes par cle (action + IP) sur une fenetre glissante simple.
 * Exemple : rateLimit('login', 10, 60) => 10 essais par minute et par IP.
 */
export async function rateLimit(action: string, max: number, windowSeconds: number) {
  const key = `${action}:${await clientIp()}`;
  const db = getDb();
  const now = Math.floor(Date.now() / 1000);
  const row = db.prepare('select window_start, count from rate_limits where key = ?').get(key) as
    | { window_start: number; count: number }
    | undefined;

  if (!row || row.window_start <= now - windowSeconds) {
    db.prepare(
      'insert into rate_limits (key, window_start, count) values (?, ?, 1) on conflict(key) do update set window_start = excluded.window_start, count = 1'
    ).run(key, now);
    return;
  }
  if (row.count >= max) throw new HttpError(429, 'Trop de tentatives, réessaie dans une minute.');
  db.prepare('update rate_limits set count = count + 1 where key = ?').run(key);
}

export function handle<Args extends unknown[]>(fn: (...args: Args) => Promise<Response>) {
  return async (...args: Args) => {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof HttpError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      if (error instanceof ZodError) {
        return NextResponse.json({ error: error.issues[0]?.message ?? 'Données invalides.' }, { status: 400 });
      }
      console.error(error);
      return NextResponse.json({ error: 'Erreur interne.' }, { status: 500 });
    }
  };
}

export async function readJson(request: Request) {
  // Exiger application/json empeche les formulaires d'autres sites de poster ici (CSRF)
  if (!request.headers.get('content-type')?.includes('application/json')) {
    throw new HttpError(415, 'Content-Type application/json requis.');
  }
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, 'Corps JSON invalide.');
  }
}
