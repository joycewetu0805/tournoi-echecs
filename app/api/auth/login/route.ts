import { NextResponse } from 'next/server';
import { z } from 'zod';
import { HttpError, startSession, verifyPassword } from '@/lib/auth';
import { handle, rateLimit, readJson } from '@/lib/api';
import { getDb } from '@/lib/db';

const schema = z.object({ email: z.string().trim().max(200), password: z.string().max(200) });

export const POST = handle(async (request: Request) => {
  await rateLimit('login', 10, 60);
  const input = schema.parse(await readJson(request));
  const user = getDb().prepare('select id, password_hash from users where email = ?').get(input.email.toLowerCase()) as
    | { id: string; password_hash: string }
    | undefined;
  if (!user || !verifyPassword(input.password, user.password_hash)) {
    throw new HttpError(401, 'Email ou mot de passe incorrect.');
  }
  await startSession(user.id);
  return NextResponse.json({ ok: true });
});
