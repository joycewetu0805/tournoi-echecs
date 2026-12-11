import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, Th, Td } from '@/components/ui/table';
import { LocalTime } from '@/components/LocalTime';
import { ApiButton } from '@/components/actions/ApiButton';
import { MatchPlay } from '@/components/MatchPlay';
import { FORMAT_LABEL, PLATFORM_LABEL, STATUS_LABEL, resultLabel } from '@/components/labels';
import { getCurrentUser } from '@/lib/auth';
import { profileLink } from '@/lib/chess';
import { getMatches, getParticipants, getStandings, getTournament, platformUsername } from '@/lib/tournament';

export const dynamic = 'force-dynamic';

export default async function TournamentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tournament = getTournament(id);
  if (!tournament) notFound();

  const user = await getCurrentUser();
  const participants = getParticipants(id);
  const players = new Map(participants.map((p) => [p.id, p]));
  const matches = getMatches(id);
  const standings = getStandings(id);
  const isRegistered = Boolean(user && players.has(user.id));
  const myUsername = user ? platformUsername(user, tournament.platform) : null;
  const rounds = [...new Set(matches.map((m) => m.round_no))].sort((a, b) => b - a);
  const name = (playerId: string | null) => (playerId ? players.get(playerId)?.display_name ?? 'Joueur retire' : '—');

  return (
    <main className="min-h-screen bg-chess">
      <Section className="grid gap-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <Badge className={tournament.status === 'running' ? 'text-accent-400' : undefined}>{STATUS_LABEL[tournament.status]}</Badge>
            <h1 className="mt-4 text-2xl font-semibold md:text-3xl">{tournament.name}</h1>
            <p className="mt-2 text-sm text-steel-400">
              {PLATFORM_LABEL[tournament.platform]} · {FORMAT_LABEL[tournament.format]} · {tournament.rounds} rondes · cadence{' '}
              {tournament.time_control}
            </p>
            <p className="mt-1 text-sm text-steel-300">
              Debut : <LocalTime iso={tournament.start_at} />
              {tournament.status === 'running' && ` · ronde ${tournament.current_round}/${tournament.rounds}`}
            </p>
          </div>

          {tournament.status === 'registration' && (
            <div className="flex flex-col gap-2 md:items-end">
              {!user ? (
                <Link href={`/login?next=/tournament/${id}`} className="button-primary">
                  Se connecter pour s&apos;inscrire
                </Link>
              ) : !myUsername ? (
                <p className="text-sm text-steel-300">
                  Ajoute ton pseudo {PLATFORM_LABEL[tournament.platform]} dans ton{' '}
                  <Link href="/profile" className="text-accent-400 underline">
                    profil
                  </Link>{' '}
                  pour t&apos;inscrire.
                </p>
              ) : isRegistered ? (
                <ApiButton url={`/api/tournaments/${id}/register`} method="DELETE" label="Se desinscrire" variant="ghost" />
              ) : (
                <ApiButton url={`/api/tournaments/${id}/register`} label="S'inscrire" pendingLabel="Inscription..." />
              )}
              {isRegistered && <span className="text-xs text-accent-400">Tu es inscrit.</span>}
            </div>
          )}
        </div>

        {standings.length > 0 && tournament.status !== 'registration' && (
          <Card className="p-6">
            <h2 className="text-lg font-semibold">Classement du tournoi</h2>
            <div className="mt-4 overflow-x-auto">
              <Table>
                <thead>
                  <tr className="table-row">
                    <Th>#</Th>
                    <Th>Joueur</Th>
                    <Th>Points</Th>
                    <Th>Buchholz</Th>
                    <Th>V / N / D</Th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((s, index) => (
                    <tr key={s.player_id} className={`table-row ${s.player_id === user?.id ? 'text-accent-400' : ''}`}>
                      <Td>{index + 1}</Td>
                      <Td>{name(s.player_id)}</Td>
                      <Td className="text-accent-400">{s.points}</Td>
                      <Td>{s.buchholz}</Td>
                      <Td>
                        {s.wins} / {s.draws} / {s.losses}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          </Card>
        )}

        {rounds.map((round) => (
          <Card key={round} className="p-6">
            <h2 className="text-lg font-semibold">Ronde {round}</h2>
            <div className="mt-4 grid gap-3">
              {matches
                .filter((m) => m.round_no === round)
                .map((match) => {
                  const mine = user && (match.player1_id === user.id || match.player2_id === user.id);
                  const opponentId = mine ? (match.player1_id === user!.id ? match.player2_id : match.player1_id) : null;
                  const opponent = opponentId ? players.get(opponentId) : undefined;
                  return (
                    <div key={match.id} className={`border-b border-white/5 pb-3 text-sm ${mine ? 'rounded-xl bg-white/[0.02] p-3' : ''}`}>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="text-steel-500">Echiquier {match.board}</span>
                        <span className="flex-1">
                          <span className="text-steel-100">{name(match.player1_id)}</span>
                          <span className="text-steel-500"> (blancs) vs </span>
                          <span className="text-steel-100">{match.player2_id ? name(match.player2_id) : 'exempt'}</span>
                        </span>
                        <span className={match.status === 'scheduled' ? 'text-steel-500' : 'text-accent-400'}>{resultLabel(match)}</span>
                        {match.game_url && match.status !== 'scheduled' && (
                          <a href={match.game_url} target="_blank" rel="noreferrer" className="text-xs text-neon-400 underline">
                            Voir la partie
                          </a>
                        )}
                      </div>
                      {mine && (
                        <MatchPlay
                          match={match}
                          tournament={tournament}
                          opponentUsername={opponent ? platformUsername(opponent, tournament.platform) : null}
                        />
                      )}
                    </div>
                  );
                })}
            </div>
          </Card>
        ))}

        <Card className="p-6">
          <h2 className="text-lg font-semibold">Participants ({participants.length})</h2>
          <div className="mt-4 overflow-x-auto">
            <Table>
              <thead>
                <tr className="table-row">
                  <Th>Joueur</Th>
                  <Th>Pays</Th>
                  <Th>ELO</Th>
                  <Th>{PLATFORM_LABEL[tournament.platform]}</Th>
                </tr>
              </thead>
              <tbody>
                {participants.map((p) => {
                  const username = platformUsername(p, tournament.platform);
                  return (
                    <tr key={p.id} className="table-row">
                      <Td>{p.display_name}</Td>
                      <Td className="text-steel-300">{p.country ?? '—'}</Td>
                      <Td className="text-accent-400">{p.elo}</Td>
                      <Td>
                        {username ? (
                          <a href={profileLink(tournament.platform, username)} target="_blank" rel="noreferrer" className="text-neon-400 underline">
                            {username}
                          </a>
                        ) : (
                          '—'
                        )}
                      </Td>
                    </tr>
                  );
                })}
                {participants.length === 0 && (
                  <tr>
                    <Td className="text-steel-500">Personne n&apos;est encore inscrit.</Td>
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
