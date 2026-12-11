import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createUser, startSession } from '@/lib/auth';
import { handle, rateLimit, readJson } from '@/lib/api';
import { getDb } from '@/lib/db';
import { HttpError } from '@/lib/auth';

const schema = z.object({
  email: z.string().trim().email('Email invalide.').max(200),
  password: z.string().min(8, 'Mot de passe : 8 caracteres minimum.').max(200),
  display_name: z.string().trim().min(2, 'Nom : 2 caracteres minimum.').max(40)
});

export const POST = handle(async (request: Request) => {
  await rateLimit('signup', 5, 60);
  if (process.env.REGISTRATION_CODE) {
    // Code d'invitation optionnel pour limiter l'inscription aux amis
    const body = await request.clone().json().catch(() => ({}));
    if (body?.invite_code !== process.env.REGISTRATION_CODE) throw new HttpError(403, "Code d'invitation incorrect.");
  }
  const input = schema.parse(await readJson(request));
  const exists = getDb().prepare('select 1 from users where email = ?').get(input.email.toLowerCase());
  if (exists) throw new HttpError(409, 'Un compte existe deja avec cet email.');
  const userId = createUser({ email: input.email, password: input.password, displayName: input.display_name });
  await startSession(userId);
  return NextResponse.json({ ok: true });
});
