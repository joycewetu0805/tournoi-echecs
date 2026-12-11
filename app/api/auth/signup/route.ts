import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createUser, HttpError, startSession } from '@/lib/auth';
import { handle, rateLimit, readJson } from '@/lib/api';
import { getDb } from '@/lib/db';
import { USERNAME_PATTERN, verifyUsername } from '@/lib/chess';
import { refreshChesscomRatings } from '@/lib/ratings';
import { notifyWelcome } from '@/lib/mail';

const schema = z.object({
  email: z.string().trim().email('Email invalide.').max(200),
  password: z.string().min(8, 'Mot de passe : 8 caracteres minimum.').max(200),
  display_name: z.string().trim().min(2, 'Nom : 2 caracteres minimum.').max(40),
  chesscom_username: z.string().trim().regex(USERNAME_PATTERN, 'Pseudo chess.com invalide.'),
  invite_code: z.string().optional()
});

export const POST = handle(async (request: Request) => {
  await rateLimit('signup', 5, 60);
  const input = schema.parse(await readJson(request));
  if (process.env.REGISTRATION_CODE && input.invite_code !== process.env.REGISTRATION_CODE) {
    throw new HttpError(403, "Code d'invitation incorrect.");
  }

  const db = getDb();
  if (db.prepare('select 1 from users where email = ?').get(input.email.toLowerCase())) {
    throw new HttpError(409, 'Un compte existe deja avec cet email.');
  }

  let official: string | null;
  try {
    official = await verifyUsername('chesscom', input.chesscom_username);
  } catch {
    throw new HttpError(502, 'chess.com ne repond pas, reessaie dans un instant.');
  }
  if (!official) throw new HttpError(400, `Le pseudo "${input.chesscom_username}" n'existe pas sur chess.com.`);
  if (db.prepare('select 1 from users where lower(chesscom_username) = lower(?)').get(official)) {
    throw new HttpError(409, `Le pseudo ${official} est deja inscrit sur le site.`);
  }

  const userId = createUser({ email: input.email, password: input.password, displayName: input.display_name });
  db.prepare('update users set chesscom_username = ? where id = ?').run(official, userId);
  await refreshChesscomRatings(userId);
  await startSession(userId);
  notifyWelcome({ email: input.email, display_name: input.display_name, chesscom_username: official });
  return NextResponse.json({ ok: true });
});
