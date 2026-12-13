import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { getDb, logAdminAction, newId } from '@/lib/db';

const schema = z.object({
  name: z.string().trim().min(3, 'Nom : 3 caractères minimum.').max(60),
  platform: z.enum(['chesscom', 'lichess']).default('chesscom'),
  format: z.enum(['swiss', 'round_robin']),
  rounds: z.coerce.number().int().min(1).max(15).default(5),
  legs: z.coerce.number().int().min(1).max(2).default(1),
  playoffs: z.boolean().default(false),
  time_control: z.string().trim().regex(/^\d{1,3}\+\d{1,2}$/, 'Cadence au format minutes+incrément, ex. 10+5.'),
  start_at: z.string().datetime({ offset: true, message: 'Date de début invalide.' })
});

export const POST = handle(async (request: Request) => {
  const admin = await requireAdmin();
  const input = schema.parse(await readJson(request));
  const id = newId();
  getDb()
    .prepare(
      'insert into tournaments (id, name, platform, format, rounds, legs, playoffs, time_control, start_at, created_by) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .run(id, input.name, input.platform, input.format, input.rounds, input.playoffs ? 2 : input.format === 'round_robin' ? input.legs : 1, input.playoffs ? 1 : 0, input.time_control, new Date(input.start_at).toISOString(), admin.id);
  logAdminAction(admin.id, 'create_tournament', id, input);
  return NextResponse.json({ ok: true, id });
});
