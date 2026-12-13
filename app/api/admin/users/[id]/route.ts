import { NextResponse } from 'next/server';
import { z } from 'zod';
import { HttpError, requireAdmin } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { getDb, logAdminAction } from '@/lib/db';

type Ctx = { params: Promise<{ id: string }> };

const schema = z.object({ role: z.enum(['admin', 'user']) });

/** Nommer un admin ou lui retirer ses droits. */
export const POST = handle(async (request: Request, { params }: Ctx) => {
  const admin = await requireAdmin();
  const { id } = await params;
  const { role } = schema.parse(await readJson(request));
  const db = getDb();

  const target = db.prepare('select id, display_name, role from users where id = ?').get(id) as
    | { id: string; display_name: string; role: 'admin' | 'user' }
    | undefined;
  if (!target) throw new HttpError(404, 'Compte introuvable.');
  if (target.role === role) return NextResponse.json({ ok: true });
  // on ne se retire pas ses propres droits : evite de se bloquer dehors par erreur
  if (role === 'user' && target.id === admin.id) throw new HttpError(400, 'Tu ne peux pas te retirer tes propres droits.');

  db.prepare('update users set role = ? where id = ?').run(role, id);
  logAdminAction(admin.id, role === 'admin' ? 'grant_admin' : 'revoke_admin', id, { name: target.display_name });
  return NextResponse.json({ ok: true });
});
