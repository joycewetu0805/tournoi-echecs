import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MatchPlay } from '@/components/MatchPlay';
import { PLATFORM_LABEL } from '@/components/labels';
import { getCurrentUser } from '@/lib/auth';
import { getDb, type MatchRow, type TournamentRow } from '@/lib/db';
import { platformUsername } from '@/lib/tournament';

export const dynamic = 'force-dynamic';

type PendingMatch = MatchRow & {
  t_name: string;
  t_platform: TournamentRow['platform'];
  t_time_control: string;
  opponent_name: string | null;
  opponent_chesscom: string | null;
  opponent_lichess: string | null;
};

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/dashboard');
  const db = getDb();

  const pending = db
    .prepare(
      `select m.*, t.name as t_name, t.platform as t_platform, t.time_control as t_time_control,
              o.display_name as opponent_name, o.chesscom_username as opponent_chesscom, o.lichess_username as opponent_lichess
       from matches m
       join tournaments t on t.id = m.tournament_id
       left join users o on o.id = case when m.player1_id = ? then m.player2_id else m.player1_id end
       where t.status = 'running' and m.status = 'scheduled' and m.player2_id is not null
         and (m.player1_id = ? or m.player2_id = ?)
       order by m.created_at`
    )
    .all(user.id, user.id, user.id) as PendingMatch[];

  const history = db
    .prepare('select created_at, after_elo, delta from elo_history where user_id = ? order by id desc limit 12')
    .all(user.id)
    .reverse() as { created_at: string; after_elo: number; delta: number }[];

  const record = db
    .prepare(
      `select
         sum(case when status in ('completed','forfeit') and winner_id = @id then 1 else 0 end) as wins,
         sum(case when status = 'draw' or (status = 'completed' and winner_id is null) then 1 else 0 end) as draws,
         sum(case when status in ('completed','forfeit') and winner_id is not null and winner_id != @id then 1 else 0 end) as losses
       from matches where player2_id is not null and (player1_id = @id or player2_id = @id)`
    )
    .get({ id: user.id }) as { wins: number | null; draws: number | null; losses: number | null };

  const values = history.map((h) => h.after_elo);
  const min = Math.min(...values, user.elo);
  const max = Math.max(...values, user.elo);
  const noUsername = !user.chesscom_username && !user.lichess_username;

  return (
    <main className="min-h-screen bg-chess">
      <Section className="grid gap-8">
        <div>
          <Badge>Mon espace</Badge>
          <h1 className="mt-4 text-2xl font-semibold">Salut {user.display_name}</h1>
        </div>

        {noUsername && (
          <Card className="border-accent-400/40 p-6">
            <p className="text-accent-400">Aucun compte d&apos;echecs relie.</p>
            <p className="mt-2 text-sm text-steel-300">
              Ajoute ton pseudo chess.com ou Lichess dans ton{' '}
              <Link href="/profile" className="text-accent-400 underline">
                profil
              </Link>{' '}
              pour pouvoir t&apos;inscrire.
            </p>
          </Card>
        )}

        <div className="grid gap-6 md:grid-cols-3">
          <Card className="p-6">
            <p className="text-xs uppercase tracking-widest text-steel-500">ELO</p>
            <p className="mt-4 text-3xl font-semibold text-accent-400">{user.elo}</p>
            <p className="mt-2 text-sm text-steel-400">{user.matches_played} partie(s) comptee(s)</p>
          </Card>
          <Card className="p-6">
            <p className="text-xs uppercase tracking-widest text-steel-500">Bilan</p>
            <p className="mt-4 text-xl font-semibold">
              {record.wins ?? 0} V · {record.draws ?? 0} N · {record.losses ?? 0} D
            </p>
          </Card>
          <Card className="p-6">
            <p className="text-xs uppercase tracking-widest text-steel-500">Comptes relies</p>
            <p className="mt-4 text-sm">chess.com : {user.chesscom_username ?? '—'}</p>
            <p className="mt-1 text-sm">Lichess : {user.lichess_username ?? '—'}</p>
            <Link href="/profile" className="mt-3 inline-block text-xs text-accent-400 underline">
              Modifier
            </Link>
          </Card>
        </div>

        <Card className="p-6">
          <h2 className="text-lg font-semibold">Mes parties a jouer</h2>
          {pending.length === 0 && <p className="mt-4 text-sm text-steel-400">Aucune partie en attente.</p>}
          <div className="mt-4 grid gap-4">
            {pending.map((match) => (
              <div key={match.id} className="border-b border-white/5 pb-4">
                <p className="text-sm">
                  <Link href={`/tournament/${match.tournament_id}`} className="text-accent-400 underline">
                    {match.t_name}
                  </Link>{' '}
                  · ronde {match.round_no} · {PLATFORM_LABEL[match.t_platform]} · contre{' '}
                  <span className="font-semibold">{match.opponent_name ?? 'Joueur retire'}</span>
                  {' '}({match.player1_id === user.id ? 'tu as les blancs' : 'tu as les noirs'})
                </p>
                <MatchPlay
                  match={match}
                  tournament={{ platform: match.t_platform, time_control: match.t_time_control }}
                  opponentUsername={platformUsername(
                    { chesscom_username: match.opponent_chesscom, lichess_username: match.opponent_lichess },
                    match.t_platform
                  )}
                />
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold">Progression ELO</h2>
          <div className="mt-4 flex h-24 items-end gap-2">
            {history.length === 0 && <span className="text-sm text-steel-500">Pas encore de partie comptee.</span>}
            {history.map((point, index) => {
              const height = max === min ? 40 : 16 + ((point.after_elo - min) / (max - min)) * 72;
              return (
                <div
                  key={`${point.created_at}-${index}`}
                  title={`${point.after_elo} (${point.delta >= 0 ? '+' : ''}${point.delta})`}
                  className={`w-4 rounded-full ${point.delta >= 0 ? 'bg-accent-400' : 'bg-steel-700'}`}
                  style={{ height }}
                />
              );
            })}
          </div>
        </Card>
      </Section>
    </main>
  );
}
