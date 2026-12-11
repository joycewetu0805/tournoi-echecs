import { NextResponse } from 'next/server';
import { z } from 'zod';
import { HttpError, requireUser } from '@/lib/auth';
import { handle, rateLimit, readJson } from '@/lib/api';
import { getDb } from '@/lib/db';
import { verifyUsername, type Platform } from '@/lib/chess';
import { refreshChesscomRatings } from '@/lib/ratings';

const optionalUsername = z
  .string()
  .trim()
  .max(30)
  .transform((value) => value || null)
  .nullable()
  .optional();

const schema = z.object({
  display_name: z.string().trim().min(2, 'Nom : 2 caractères minimum.').max(40),
  country: z.string().trim().max(40).optional().transform((value) => value || null),
  chesscom_username: optionalUsername,
  lichess_username: optionalUsername
});

async function check(platform: Platform, username: string | null | undefined, label: string) {
  if (!username) return null;
  let official: string | null;
  try {
    official = await verifyUsername(platform, username);
  } catch {
    throw new HttpError(502, `${label} ne répond pas, réessaie dans un instant.`);
  }
  if (!official) throw new HttpError(400, `Le pseudo "${username}" n'existe pas sur ${label}.`);
  return official;
}

export const POST = handle(async (request: Request) => {
  const user = await requireUser();
  await rateLimit('profile', 10, 60);
  const input = schema.parse(await readJson(request));

  const chesscom =
    input.chesscom_username?.toLowerCase() === user.chesscom_username?.toLowerCase()
      ? user.chesscom_username
      : await check('chesscom', input.chesscom_username, 'chess.com');
  const lichess =
    input.lichess_username?.toLowerCase() === user.lichess_username?.toLowerCase()
      ? user.lichess_username
      : await check('lichess', input.lichess_username, 'Lichess');

  // Un pseudo ne peut etre relie qu'a un seul compte du site
  const db = getDb();
  for (const [column, value] of [
    ['chesscom_username', chesscom],
    ['lichess_username', lichess]
  ] as const) {
    if (!value) continue;
    const taken = db.prepare(`select 1 from users where lower(${column}) = lower(?) and id != ?`).get(value, user.id);
    if (taken) throw new HttpError(409, `Le pseudo ${value} est déjà relié à un autre joueur.`);
  }

  db.prepare('update users set display_name = ?, country = ?, chesscom_username = ?, lichess_username = ? where id = ?').run(
    input.display_name,
    input.country,
    chesscom ?? null,
    lichess ?? null,
    user.id
  );
  if (chesscom && chesscom !== user.chesscom_username) {
    db.prepare('update users set chesscom_rapid = null, chesscom_blitz = null, chesscom_bullet = null, chesscom_updated_at = null where id = ?').run(user.id);
    await refreshChesscomRatings(user.id);
  }
  return NextResponse.json({ ok: true, chesscom_username: chesscom, lichess_username: lichess });
});
