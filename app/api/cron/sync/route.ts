import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { HttpError } from '@/lib/auth';
import { handle } from '@/lib/api';
import { syncRunningTournaments } from '@/lib/tournament';
import { refreshStaleRatings } from '@/lib/ratings';

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Appele toutes les quelques minutes par le cron du serveur (en-tete x-cron-secret). */
export const POST = handle(async (request: Request) => {
  const expected = process.env.CRON_SECRET;
  const provided = request.headers.get('x-cron-secret') ?? '';
  if (!expected || !sameSecret(provided, expected)) throw new HttpError(403, 'Interdit.');
  const results = await syncRunningTournaments();
  const ratingsRefreshed = await refreshStaleRatings(30);
  return NextResponse.json({ ok: true, ...results, ratingsRefreshed });
});
