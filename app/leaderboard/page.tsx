import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, Th, Td } from '@/components/ui/table';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

type Row = { id: string; display_name: string; country: string | null; elo: number; matches_played: number };

export default function LeaderboardPage() {
  const players = getDb()
    .prepare('select id, display_name, country, elo, matches_played from users order by elo desc, matches_played desc limit 100')
    .all() as Row[];

  return (
    <main className="min-h-screen bg-chess">
      <Section className="grid gap-8">
        <div>
          <Badge>Classement general</Badge>
          <h1 className="mt-4 text-2xl font-semibold">Top joueurs</h1>
          <p className="mt-2 text-sm text-steel-400">ELO interne du site, mis a jour apres chaque partie de tournoi.</p>
        </div>
        <Card className="p-6">
          <div className="overflow-x-auto">
            <Table>
              <thead>
                <tr className="table-row">
                  <Th>Rang</Th>
                  <Th>Joueur</Th>
                  <Th>Pays</Th>
                  <Th>ELO</Th>
                  <Th>Parties</Th>
                </tr>
              </thead>
              <tbody>
                {players.map((player, index) => (
                  <tr key={player.id} className="table-row">
                    <Td>#{index + 1}</Td>
                    <Td>{player.display_name}</Td>
                    <Td className="text-steel-300">{player.country ?? '—'}</Td>
                    <Td className="text-accent-400">{player.elo}</Td>
                    <Td>{player.matches_played}</Td>
                  </tr>
                ))}
                {players.length === 0 && (
                  <tr>
                    <Td className="text-steel-500">Aucun joueur pour l&apos;instant.</Td>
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
