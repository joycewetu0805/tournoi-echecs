import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Podium } from '@/components/Podium';
import { topRapidPlayers } from '@/components/topPlayers';
import { Table, Th, Td } from '@/components/ui/table';
import { getDb } from '@/lib/db';
import { profileLink } from '@/lib/chess';

export const dynamic = 'force-dynamic';

type Row = {
  id: string;
  display_name: string;
  country: string | null;
  chesscom_username: string | null;
  chesscom_rapid: number | null;
  chesscom_blitz: number | null;
  chesscom_bullet: number | null;
  elo: number;
  wins: number;
  draws: number;
  losses: number;
};

const MEDALS = ['medal-gold', 'medal-silver', 'medal-bronze'];

export default function LeaderboardPage() {
  const players = getDb()
    .prepare(
      `select u.id, u.display_name, u.country, u.chesscom_username, u.chesscom_rapid, u.chesscom_blitz, u.chesscom_bullet, u.elo,
         coalesce(sum(case when m.status in ('completed','forfeit') and m.winner_id = u.id then 1 else 0 end), 0) as wins,
         coalesce(sum(case when m.id is not null and (m.status = 'draw' or (m.status = 'completed' and m.winner_id is null)) then 1 else 0 end), 0) as draws,
         coalesce(sum(case when m.status in ('completed','forfeit') and m.winner_id is not null and m.winner_id != u.id then 1 else 0 end), 0) as losses
       from users u
       left join matches m on m.player2_id is not null and (m.player1_id = u.id or m.player2_id = u.id)
       group by u.id
       order by u.chesscom_rapid is null, u.chesscom_rapid desc, u.elo desc
       limit 200`
    )
    .all() as Row[];

  const rating = (value: number | null) => (value ? value : <span className="text-steel-700">—</span>);

  return (
    <main className="bg-chess">
      <Section className="grid gap-8">
        <div>
          <h1 className="text-4xl font-semibold leading-[1.05] md:text-5xl">Classement</h1>
          <p className="mt-4 max-w-2xl text-base text-steel-500">
            Elo chess.com mis à jour automatiquement toutes les 30 minutes. Bilan V / N / D sur les parties des tournois du site.
          </p>
        </div>
        <div className="py-6">
          <Podium players={topRapidPlayers(3)} />
        </div>
        <Card className="p-4 md:p-6">
          <div className="overflow-x-auto">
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
                {players.map((player, index) => (
                  <tr key={player.id} className={`table-row ${index < 3 ? 'bg-accent-400/[0.04]' : ''}`}>
                    <Td className="w-14 py-5">
                      {index < 3 ? (
                        <span className={`medal ${MEDALS[index]} !h-8 !w-8 !text-[14px] before:hidden`}>{index + 1}</span>
                      ) : (
                        <span className="inline-block w-8 text-center text-steel-500">{index + 1}</span>
                      )}
                    </Td>
                    <Td className="py-5">
                      <div className={index < 3 ? 'font-display text-lg font-semibold' : 'font-medium'}>{player.display_name}</div>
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
                    </Td>
                    <Td className="text-right font-semibold text-accent-400">{rating(player.chesscom_rapid)}</Td>
                    <Td className="text-right">{rating(player.chesscom_blitz)}</Td>
                    <Td className="text-right">{rating(player.chesscom_bullet)}</Td>
                    <Td className="whitespace-nowrap text-center">
                      <span className="text-win">{player.wins}</span>
                      <span className="text-steel-700"> / </span>
                      <span className="text-steel-300">{player.draws}</span>
                      <span className="text-steel-700"> / </span>
                      <span className="text-loss">{player.losses}</span>
                    </Td>
                    <Td className="text-right text-[13px] text-steel-500">{player.elo}</Td>
                  </tr>
                ))}
                {players.length === 0 && (
                  <tr>
                    <Td colSpan={7} className="text-steel-500">Aucun joueur pour l&apos;instant.</Td>
                  </tr>
                )}
              </tbody>
            </Table>
          </div>
        </Card>
      </Section>
    </main>
  );
}
