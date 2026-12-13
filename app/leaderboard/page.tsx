import Link from 'next/link';
import type { Metadata } from 'next';
import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Podium, type PodiumPlayer } from '@/components/Podium';
import { Table, Th, Td } from '@/components/ui/table';
import { profileLink } from '@/lib/chess';
import { playerRecords, rankByPoints, rankByRating, type PlayerRecord } from '@/lib/leaderboard';
import { listTournaments, tournamentRanking } from '@/lib/tournament';
import { STATUS_LABEL } from '@/components/labels';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Classement' };

const MEDALS = ['medal-gold', 'medal-silver', 'medal-bronze'];
const TABS = [
  { key: 'points', label: 'Général', href: '/leaderboard' },
  { key: 'tournoi', label: 'Par tournoi', href: '/leaderboard?tri=tournoi' },
  { key: 'elo', label: 'Elo chess.com', href: '/leaderboard?tri=elo' }
] as const;

function Rank({ index }: { index: number }) {
  return index < 3 ? (
    <span className={`medal ${MEDALS[index]} !h-8 !w-8 !text-[14px] before:hidden`}>{index + 1}</span>
  ) : (
    <span className="inline-block w-8 text-center text-steel-500">{index + 1}</span>
  );
}

function PlayerCell({ player, top }: { player: PlayerRecord; top: boolean }) {
  return (
    <>
      <div className={top ? 'font-display text-lg font-semibold' : 'font-medium'}>{player.display_name}</div>
      <div className="text-[13px] text-steel-500">
        {player.chesscom_username ? (
          <a href={profileLink('chesscom', player.chesscom_username)} target="_blank" rel="noreferrer" className="hover:text-accent-400">
            {player.chesscom_username}
          </a>
        ) : (
          'pseudo non renseigné'
        )}
        {player.country ? ` · ${player.country}` : ''}
      </div>
    </>
  );
}

function Record({ player }: { player: PlayerRecord }) {
  return (
    <>
      <span className="text-win">{player.wins}</span>
      <span className="text-steel-700"> / </span>
      <span className="text-steel-300">{player.draws}</span>
      <span className="text-steel-700"> / </span>
      <span className="text-loss">{player.losses}</span>
    </>
  );
}

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

export default async function LeaderboardPage({ searchParams }: { searchParams: Promise<{ tri?: string; t?: string }> }) {
  const { tri, t: tournamentId } = await searchParams;
  const tab = tri === 'elo' ? 'elo' : tri === 'tournoi' ? 'tournoi' : 'points';
  const records = playerRecords();
  const recordOf = new Map(records.map((r) => [r.id, r]));

  // Classement par tournoi : les tournois commencés (en cours d'abord, puis les plus récents)
  const tournaments = tab === 'tournoi' ? listTournaments().filter((x) => x.status !== 'registration') : [];
  const selected = tournaments.find((x) => x.id === tournamentId) ?? tournaments[0];
  const ranking = selected ? tournamentRanking(selected.id) : [];
  const byPoints = rankByPoints(records);
  const byRating = rankByRating(records);
  const rating = (value: number | null) => (value ? value : <span className="text-steel-700">—</span>);

  const podium: PodiumPlayer[] =
    tab === 'tournoi'
      ? ranking
          .filter((r) => r.played > 0 && recordOf.has(r.player_id))
          .slice(0, 3)
          .map((r) => {
            const p = recordOf.get(r.player_id)!;
            return { id: p.id, name: p.display_name, username: p.chesscom_username, rating: null, value: r.path ?? plural(r.points, 'pt') };
          })
      : tab === 'points'
      ? byPoints
          .filter((p) => p.played > 0)
          .slice(0, 3)
          .map((p) => ({ id: p.id, name: p.display_name, username: p.chesscom_username, rating: null, value: `${plural(p.points, 'pt')} · ${plural(p.wins, 'victoire')}` }))
      : byRating
          .filter((p) => p.chesscom_rapid !== null)
          .slice(0, 3)
          .map((p) => ({ id: p.id, name: p.display_name, username: p.chesscom_username, rating: p.chesscom_rapid }));

  return (
    <main className="bg-chess">
      <Section className="grid gap-8">
        <div>
          <h1 className="text-4xl font-semibold leading-[1.05] md:text-5xl">Classement</h1>
          <p className="mt-4 max-w-2xl text-base text-steel-500">
            {tab === 'tournoi'
              ? 'Le classement de chaque tournoi. Avec des playoffs, l’ordre final suit le parcours (champion, finaliste, demi-finalistes…), puis les points de la phase de classement.'
              : tab === 'points'
              ? 'Du meilleur au dernier, sur toutes les parties des tournois du site, comme un championnat : victoire 3 points, nulle 1 point, défaite 0. À égalité de points : le plus de victoires, puis le moins de défaites.'
              : 'Elo chess.com mis à jour automatiquement toutes les 30 minutes. Bilan V / N / D sur les parties des tournois du site.'}
          </p>
        </div>

        <nav aria-label="Type de classement" className="flex w-full max-w-lg rounded-full border border-gold/30 bg-base-900/60 p-1">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={t.href}
              aria-current={tab === t.key ? 'page' : undefined}
              className={`flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-full px-2 text-center text-[13px] font-medium transition sm:px-3 sm:text-sm ${
                tab === t.key ? 'bg-accent-400 text-base-900' : 'text-steel-300 hover:text-accent-400'
              }`}
            >
              {t.label}
            </Link>
          ))}
        </nav>

        {tab === 'tournoi' && tournaments.length > 0 && (
          <nav aria-label="Tournoi" className="-mt-2 flex flex-wrap gap-2">
            {tournaments.map((x) => (
              <Link
                key={x.id}
                href={`/leaderboard?tri=tournoi&t=${x.id}`}
                aria-current={x.id === selected?.id ? 'page' : undefined}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  x.id === selected?.id ? 'border-accent-400 bg-accent-400/10 text-accent-400' : 'border-gold/30 text-steel-300 hover:text-accent-400'
                }`}
              >
                {x.name}
                <span className="text-steel-500"> · {STATUS_LABEL[x.status]}</span>
              </Link>
            ))}
          </nav>
        )}

        {tab !== 'elo' && (
          <p className="-mt-4 text-[13px] text-steel-500">Pts : points · J : parties jouées · V / N / D : victoires, nulles, défaites</p>
        )}

        {podium.length > 0 && (
          <div className="py-6">
            <Podium players={podium} />
          </div>
        )}

        <Card className="p-3 md:p-6">
          <div className="overflow-x-auto">
            {tab === 'tournoi' ? (
              <Table>
                <thead>
                  <tr className="table-row">
                    <Th>#</Th>
                    <Th>Joueur</Th>
                    <Th className="text-right">Pts</Th>
                    <Th className="hidden text-right sm:table-cell">J</Th>
                    <Th className="text-center max-sm:!pr-0">V / N / D</Th>
                    {ranking.some((r) => r.path) && <Th className="hidden text-right sm:table-cell">Parcours</Th>}
                  </tr>
                </thead>
                <tbody>
                  {ranking.map((row, index) => {
                    const player = recordOf.get(row.player_id);
                    if (!player) return null;
                    return (
                      <tr key={row.player_id} className={`table-row ${index < 3 ? 'bg-accent-400/[0.04]' : ''}`}>
                        <Td className="w-10 py-5 !pr-2 md:w-14 md:!pr-4">
                          <Rank index={index} />
                        </Td>
                        <Td className="py-5">
                          <PlayerCell player={player} top={index < 3} />
                          {row.path && (
                            <div className={`mt-1 text-[13px] sm:hidden ${row.path === 'Champion' ? 'font-semibold text-accent-400' : 'text-steel-300'}`}>
                              {row.path}
                            </div>
                          )}
                        </Td>
                        <Td className="text-right text-lg font-semibold tabular-nums text-accent-400">{row.points}</Td>
                        <Td className="hidden text-right tabular-nums sm:table-cell">{row.played}</Td>
                        <Td className="whitespace-nowrap text-center tabular-nums max-sm:!pr-0">
                          <span className="text-win">{row.wins}</span>
                          <span className="text-steel-700"> / </span>
                          <span className="text-steel-300">{row.draws}</span>
                          <span className="text-steel-700"> / </span>
                          <span className="text-loss">{row.losses}</span>
                        </Td>
                        {row.path !== null && (
                          <Td className={`hidden text-right sm:table-cell ${row.path === 'Champion' ? 'font-semibold text-accent-400' : 'text-steel-300'}`}>
                            {row.path === 'Champion' ? '♔ Champion' : row.path}
                          </Td>
                        )}
                      </tr>
                    );
                  })}
                  {ranking.length === 0 && (
                    <tr>
                      <Td colSpan={6} className="text-steel-500">
                        {selected ? 'Personne n’a encore joué.' : 'Aucun tournoi n’a encore commencé.'}
                      </Td>
                    </tr>
                  )}
                </tbody>
              </Table>
            ) : tab === 'points' ? (
              <Table>
                <thead>
                  <tr className="table-row">
                    <Th>#</Th>
                    <Th>Joueur</Th>
                    <Th className="text-right">Pts</Th>
                    <Th className="text-right">J</Th>
                    <Th className="text-center max-sm:!pr-0">V / N / D</Th>
                    <Th className="hidden text-right sm:table-cell">% victoires</Th>
                  </tr>
                </thead>
                <tbody>
                  {byPoints.map((player, index) => (
                    <tr key={player.id} className={`table-row ${index < 3 && player.played ? 'bg-accent-400/[0.04]' : ''}`}>
                      <Td className="w-10 py-5 !pr-2 md:w-14 md:!pr-4">{player.played ? <Rank index={index} /> : <span className="inline-block w-8 text-center text-steel-700">—</span>}</Td>
                      <Td className="py-5">
                        <PlayerCell player={player} top={index < 3 && player.played > 0} />
                      </Td>
                      <Td className="text-right text-lg font-semibold tabular-nums text-accent-400">{player.points}</Td>
                      <Td className="text-right tabular-nums">{player.played}</Td>
                      <Td className="whitespace-nowrap text-center tabular-nums max-sm:!pr-0">
                        <Record player={player} />
                      </Td>
                      <Td className="hidden text-right tabular-nums text-steel-500 sm:table-cell">{player.played ? `${player.winRate} %` : '—'}</Td>
                    </tr>
                  ))}
                  {byPoints.length === 0 && (
                    <tr>
                      <Td colSpan={6} className="text-steel-500">Aucun joueur pour l&apos;instant.</Td>
                    </tr>
                  )}
                </tbody>
              </Table>
            ) : (
              <Table>
                <thead>
                  <tr className="table-row">
                    <Th>#</Th>
                    <Th>Joueur</Th>
                    <Th className="text-right">Rapide</Th>
                    <Th className="text-right">Blitz</Th>
                    <Th className="text-right">Bullet</Th>
                    <Th className="text-center">V / N / D</Th>
                    <Th className="text-right">Elo site</Th>
                  </tr>
                </thead>
                <tbody>
                  {byRating.map((player, index) => (
                    <tr key={player.id} className={`table-row ${index < 3 ? 'bg-accent-400/[0.04]' : ''}`}>
                      <Td className="w-10 py-5 !pr-2 md:w-14 md:!pr-4">
                        <Rank index={index} />
                      </Td>
                      <Td className="py-5">
                        <PlayerCell player={player} top={index < 3} />
                      </Td>
                      <Td className="text-right font-semibold text-accent-400">{rating(player.chesscom_rapid)}</Td>
                      <Td className="text-right">{rating(player.chesscom_blitz)}</Td>
                      <Td className="text-right">{rating(player.chesscom_bullet)}</Td>
                      <Td className="whitespace-nowrap text-center">
                        <Record player={player} />
                      </Td>
                      <Td className="text-right text-[13px] text-steel-500">{player.elo}</Td>
                    </tr>
                  ))}
                  {byRating.length === 0 && (
                    <tr>
                      <Td colSpan={7} className="text-steel-500">Aucun joueur pour l&apos;instant.</Td>
                    </tr>
                  )}
                </tbody>
              </Table>
            )}
          </div>
        </Card>
      </Section>
    </main>
  );
}
