import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MatchPlay } from '@/components/MatchPlay';
import { PlayerTag } from '@/components/PlayerTag';
import { CATEGORY_LABEL, PLATFORM_LABEL, ratingFor, resultLabel, timeAgo, type Category } from '@/components/labels';
import { getCurrentUser } from '@/lib/auth';
import { getDb, type MatchRow, type TournamentRow } from '@/lib/db';
import { profileLink, timeControlCategory } from '@/lib/chess';
import { platformUsername } from '@/lib/tournament';

export const dynamic = 'force-dynamic';

type MatchWithOpponent = MatchRow & {
  t_name: string;
  t_platform: TournamentRow['platform'];
  t_time_control: string;
  opponent_name: string | null;
  opponent_chesscom: string | null;
  opponent_lichess: string | null;
  opponent_rapid: number | null;
  opponent_blitz: number | null;
  opponent_bullet: number | null;
};

const MATCH_QUERY = `select m.*, t.name as t_name, t.platform as t_platform, t.time_control as t_time_control,
    o.display_name as opponent_name, o.chesscom_username as opponent_chesscom, o.lichess_username as opponent_lichess,
    o.chesscom_rapid as opponent_rapid, o.chesscom_blitz as opponent_blitz, o.chesscom_bullet as opponent_bullet
  from matches m
  join tournaments t on t.id = m.tournament_id
  left join users o on o.id = case when m.player1_id = @id then m.player2_id else m.player1_id end
  where m.player2_id is not null and (m.player1_id = @id or m.player2_id = @id)`;

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/dashboard');
  const db = getDb();

  const pending = db
    .prepare(`${MATCH_QUERY} and t.status = 'running' and m.status = 'scheduled' order by m.created_at`)
    .all({ id: user.id }) as MatchWithOpponent[];

  const recent = db
    .prepare(`${MATCH_QUERY} and m.status != 'scheduled' order by m.updated_at desc limit 8`)
    .all({ id: user.id }) as MatchWithOpponent[];

  const record = db
    .prepare(
      `select
         sum(case when status in ('completed','forfeit') and winner_id = @id then 1 else 0 end) as wins,
         sum(case when status = 'draw' or (status = 'completed' and winner_id is null) then 1 else 0 end) as draws,
         sum(case when status in ('completed','forfeit') and winner_id is not null and winner_id != @id then 1 else 0 end) as losses
       from matches where player2_id is not null and (player1_id = @id or player2_id = @id)`
    )
    .get({ id: user.id }) as { wins: number | null; draws: number | null; losses: number | null };

  const categories: Category[] = ['rapid', 'blitz', 'bullet'];

  const opponentTag = (match: MatchWithOpponent) => {
    const category = timeControlCategory(match.t_time_control);
    return (
      <PlayerTag
        name={match.opponent_name ?? 'Joueur retiré'}
        username={match.opponent_chesscom}
        rating={ratingFor(
          { chesscom_rapid: match.opponent_rapid, chesscom_blitz: match.opponent_blitz, chesscom_bullet: match.opponent_bullet },
          category
        )}
      />
    );
  };

  const myOutcome = (match: MatchWithOpponent) => {
    if (match.status === 'draw' || (match.status === 'completed' && !match.winner_id)) return { text: 'Nulle', className: 'text-steel-300' };
    if (match.winner_id === user.id) return { text: match.status === 'forfeit' ? 'Victoire (forfait)' : 'Victoire', className: 'text-win' };
    return { text: match.status === 'forfeit' ? 'Défaite (forfait)' : 'Défaite', className: 'text-loss' };
  };

  return (
    <main className="bg-chess">
      <Section className="grid gap-8">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <Badge>Mon espace</Badge>
            <h1 className="mt-4 text-3xl font-semibold md:text-4xl">Salut {user.display_name}</h1>
          </div>
          {user.chesscom_username && (
            <a href={profileLink('chesscom', user.chesscom_username)} target="_blank" rel="noreferrer" className="link text-sm">
              chess.com/{user.chesscom_username}
            </a>
          )}
        </div>

        {!user.chesscom_username && (
          <Card className="border-accent-400/60 p-6">
            <p className="font-semibold text-accent-400">Ton pseudo chess.com manque.</p>
            <p className="mt-2 text-sm text-steel-300">
              Ajoute-le dans ton{' '}
              <Link href="/profile" className="link">
                profil
              </Link>{' '}
              pour pouvoir t&apos;inscrire et afficher ton Elo.
            </p>
          </Card>
        )}

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {categories.map((category) => (
            <Card key={category} className="p-5">
              <p className="eyebrow">Elo {CATEGORY_LABEL[category]}</p>
              <p className="mt-3 text-4xl font-semibold tabular-nums text-accent-400">{ratingFor(user, category) ?? '—'}</p>
              <p className="mt-1 text-[13px] text-steel-500">chess.com</p>
            </Card>
          ))}
          <Card className="p-5">
            <p className="eyebrow">Bilan tournois</p>
            <p className="mt-3 text-3xl font-semibold tabular-nums">
              <span className="text-win">{record.wins ?? 0}</span>
              <span className="text-steel-700"> · </span>
              <span className="text-steel-300">{record.draws ?? 0}</span>
              <span className="text-steel-700"> · </span>
              <span className="text-loss">{record.losses ?? 0}</span>
            </p>
            <p className="mt-1 text-[13px] text-steel-500">victoires · nulles · défaites</p>
          </Card>
        </div>
        <p className="-mt-4 text-[13px] text-steel-500">
          Elo chess.com mis à jour {timeAgo(user.chesscom_updated_at)} (automatique toutes les 30 min).
        </p>

        <Card className="p-6">
          <h2 className="text-xl font-semibold">Mes parties à jouer</h2>
          {pending.length === 0 && <p className="mt-4 text-sm text-steel-500">Aucune partie en attente pour l&apos;instant.</p>}
          <div className="mt-4 grid gap-5">
            {pending.map((match) => (
              <div key={match.id} className="border-b border-gold/15 pb-5 last:border-0 last:pb-0">
                <p className="text-[13px] text-steel-500">
                  <Link href={`/tournament/${match.tournament_id}`} className="link">
                    {match.t_name}
                  </Link>{' '}
                  · ronde {match.round_no} · {PLATFORM_LABEL[match.t_platform]} · {match.player1_id === user.id ? 'tu as les blancs ♔' : 'tu as les noirs ♚'}
                </p>
                <p className="mt-2 text-base">
                  <span className="text-steel-500">Contre </span>
                  {opponentTag(match)}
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
          <h2 className="text-xl font-semibold">Derniers résultats</h2>
          {recent.length === 0 && <p className="mt-4 text-sm text-steel-500">Pas encore de partie terminée.</p>}
          <div className="mt-4 grid gap-1">
            {recent.map((match) => {
              const outcome = myOutcome(match);
              return (
                <div key={match.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-gold/10 py-2.5 text-sm last:border-0">
                  <span>
                    <span className="text-steel-500">vs </span>
                    {opponentTag(match)}
                    <span className="ml-2 text-[13px] text-steel-700">{match.t_name} · R{match.round_no}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className={`font-semibold ${outcome.className}`}>{outcome.text}</span>
                    <span className="text-[13px] text-steel-500">{resultLabel(match)}</span>
                    {match.game_url && (
                      <a href={match.game_url} target="_blank" rel="noreferrer" className="link text-[13px]">
                        Partie
                      </a>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      </Section>
    </main>
  );
}
