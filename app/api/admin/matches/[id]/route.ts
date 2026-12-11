import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth';
import { handle, readJson } from '@/lib/api';
import { getDb, logAdminAction, type MatchRow } from '@/lib/db';
import { HttpError } from '@/lib/auth';
import { recreateLichessGame, setMatchResult } from '@/lib/tournament';

type Ctx = { params: Promise<{ id: string }> };

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('result'), result: z.enum(['1-0', '0-1', 'draw', 'forfeit1', 'forfeit2', 'reset']) }),
  z.object({ action: z.literal('recreate_game') })
]);

export const POST = handle(async (request: Request, { params }: Ctx) => {
  const admin = await requireAdmin();
  const { id } = await params;
  const input = schema.parse(await readJson(request));

  if (input.action === 'recreate_game') {
    await recreateLichessGame(id);
    return NextResponse.json({ ok: true });
  }

  // les joueurs viennent de la base, jamais du client
  const match = getDb().prepare('select player1_id, player2_id from matches where id = ?').get(id) as
    | Pick<MatchRow, 'player1_id' | 'player2_id'>
    | undefined;
  if (!match?.player2_id) throw new HttpError(404, 'Match introuvable.');
  const { result } = input;
  const p1 = match.player1_id;
  const p2 = match.player2_id;
  setMatchResult(
    id,
    result === '1-0'
      ? { kind: 'win', winnerId: p1 }
      : result === '0-1'
        ? { kind: 'win', winnerId: p2 }
        : result === 'draw'
          ? { kind: 'draw' }
          : result === 'forfeit1'
            ? { kind: 'forfeit', winnerId: p1 }
            : result === 'forfeit2'
              ? { kind: 'forfeit', winnerId: p2 }
              : { kind: 'reset' },
    'manual'
  );
  logAdminAction(admin.id, 'set_result', id, { result });
  return NextResponse.json({ ok: true });
});
