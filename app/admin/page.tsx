import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { LocalTime } from '@/components/LocalTime';
import { ApiButton } from '@/components/actions/ApiButton';
import { PLATFORM_LABEL, STATUS_LABEL, resultLabel, formatLabel, roundsText, roundWord, capitalize } from '@/components/labels';
import { getCurrentUser } from '@/lib/auth';
import { getMatches, getParticipants, listTournaments } from '@/lib/tournament';
import { CreateTournamentForm } from './CreateTournamentForm';
import { ResultSelect } from './ResultSelect';
import { formatTimeControl } from '@/lib/timeControls';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/admin');
  if (user.role !== 'admin') {
    return (
      <main className="bg-chess">
        <Section>
          <Card className="p-6">
            <p className="text-steel-300">Cette page est réservée aux organisateurs.</p>
          </Card>
        </Section>
      </main>
    );
  }

  const tournaments = listTournaments();

  return (
    <main className="bg-chess">
      <Section className="grid gap-8">
        <div>
          <Badge>Administration</Badge>
          <h1 className="mt-4 text-3xl font-semibold">Console organisateur</h1>
        </div>

        <Card className="p-5 md:p-8">
          <h2 className="text-lg font-semibold">Nouveau tournoi</h2>
          <div className="mt-6">
            <CreateTournamentForm />
          </div>
        </Card>

        {tournaments.map((t) => {
          const matches = t.status === 'running' ? getMatches(t.id).filter((m) => m.round_no === t.current_round) : [];
          const names = new Map(getParticipants(t.id).map((p) => [p.id, p.display_name]));
          const pending = matches.filter((m) => m.status === 'scheduled').length;
          return (
            <Card key={t.id} className="p-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <Badge className={t.status === 'running' ? 'text-accent-400' : undefined}>{STATUS_LABEL[t.status]}</Badge>
                  <h2 className="mt-3 text-lg font-semibold">
                    <Link href={`/tournament/${t.id}`} className="hover:text-accent-400">
                      {t.name}
                    </Link>
                  </h2>
                  <p className="mt-1 text-sm text-steel-500">
                    {PLATFORM_LABEL[t.platform]} · {formatLabel(t)} · {roundsText(t, t.player_count)} · {formatTimeControl(t.time_control)} · {t.player_count} joueur(s)
                  </p>
                  <p className="mt-1 text-sm text-steel-500">
                    Début : <LocalTime iso={t.start_at} />
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {t.status === 'registration' && (
                    <ApiButton
                      url={`/api/admin/tournaments/${t.id}`}
                      body={{ action: 'start' }}
                      label={`Démarrer (${roundWord(t)} 1)`}
                      pendingLabel="Appariements..."
                      confirm={`Fermer les inscriptions et générer la ${roundWord(t)} 1 ?`}
                    />
                  )}
                  {t.status === 'running' && (
                    <>
                      <ApiButton
                        url={`/api/admin/tournaments/${t.id}`}
                        body={{ action: 'sync' }}
                        label="Synchroniser les résultats"
                        pendingLabel="Synchronisation..."
                        variant="ghost"
                        successMessage="{updated} résultat(s) récupéré(s)."
                      />
                      <ApiButton
                        url={`/api/admin/tournaments/${t.id}`}
                        body={{ action: 'next' }}
                        label={t.current_round >= t.rounds ? 'Terminer le tournoi' : `${capitalize(roundWord(t))} suivante`}
                        pendingLabel="..."
                        confirm={t.current_round >= t.rounds ? 'Clôturer le tournoi ?' : `Générer la ${roundWord(t)} ${t.current_round + 1} ?`}
                      />
                    </>
                  )}
                  {t.status !== 'running' && (
                    <ApiButton
                      url={`/api/admin/tournaments/${t.id}`}
                      method="DELETE"
                      label="Supprimer"
                      variant="ghost"
                      confirm={`Supprimer définitivement « ${t.name} » ?`}
                    />
                  )}
                </div>
              </div>

              {t.status === 'running' && (
                <div className="mt-6">
                  <p className="eyebrow">
                    {capitalize(roundWord(t))} {t.current_round}/{t.rounds} · {pending} partie(s) sans résultat
                  </p>
                  <div className="mt-3 grid gap-3">
                    {matches.map((match) => (
                      <div
                        key={match.id}
                        className="flex flex-col gap-2 border-b border-gold/15 pb-3 text-sm md:flex-row md:items-center md:justify-between"
                      >
                        <span>
                          <span className="text-steel-500">#{match.board} </span>
                          {names.get(match.player1_id) ?? '?'} <span className="text-steel-700">contre</span> {match.player2_id ? names.get(match.player2_id) ?? '?' : 'exempt'}
                        </span>
                        <span className={match.status === 'scheduled' ? 'text-steel-500' : 'text-accent-400'}>
                          {resultLabel(match)}
                          {match.result_source === 'auto' && ' · auto chess.com'}
                        </span>
                        <span className="flex flex-wrap items-center gap-2">
                          {match.game_url && (
                            <a href={match.game_url} target="_blank" rel="noreferrer" className="text-[13px] link">
                              Partie
                            </a>
                          )}
                          {match.player2_id && (
                            <ResultSelect matchId={match.id} />
                          )}
                          {match.player2_id && match.status === 'scheduled' && t.platform === 'lichess' && (
                            <ApiButton
                              url={`/api/admin/matches/${match.id}`}
                              body={{ action: 'recreate_game' }}
                              label="Recréer la partie Lichess"
                              variant="ghost"
                              className="text-[13px]"
                            />
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </Section>
    </main>
  );
}
