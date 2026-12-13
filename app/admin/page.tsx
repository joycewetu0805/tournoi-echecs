import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { LocalTime } from '@/components/LocalTime';
import { ApiButton } from '@/components/actions/ApiButton';
import { PLATFORM_LABEL, STATUS_LABEL, resultLabel, formatLabel, roundsText, roundWord, capitalize } from '@/components/labels';
import { getCurrentUser } from '@/lib/auth';
import { getMatches, getParticipants, getPlayoffBracket, listTournaments } from '@/lib/tournament';
import { legLabel } from '@/lib/playoffs';
import { getDb, type TournamentRow } from '@/lib/db';
import { CreateTournamentForm } from './CreateTournamentForm';
import { ResultSelect } from './ResultSelect';
import { formatTimeControl } from '@/lib/timeControls';

export const dynamic = 'force-dynamic';

/** Libellé et confirmation du bouton « étape suivante » selon l'état du tournoi. */
function nextStep(t: TournamentRow) {
  if (t.playoffs && t.phase === 'playoffs') {
    const current = getPlayoffBracket(t.id).find((r) => r.round === t.current_round);
    const ties = current?.ties ?? [];
    if (ties.some((tie) => tie.outcome.state === 'needs_decider'))
      return { label: 'Créer les belles', confirm: 'Égalité dans une confrontation : créer la belle (3e partie) ?', title: current?.label };
    if (ties.length === 1) return { label: 'Terminer le tournoi', confirm: 'Valider la finale et sacrer le champion ?', title: current?.label };
    return { label: 'Tour suivant', confirm: `Valider les ${current?.label.toLowerCase() ?? 'playoffs'} et passer au tour suivant ?`, title: current?.label };
  }
  const title = `${capitalize(roundWord(t))} ${t.current_round}/${t.rounds}`;
  if (t.current_round >= t.rounds) {
    return t.playoffs
      ? { label: 'Lancer les playoffs', confirm: 'Clore la phase de classement et lancer les playoffs ?', title }
      : { label: 'Terminer le tournoi', confirm: 'Clôturer le tournoi ?', title };
  }
  return { label: `${capitalize(roundWord(t))} suivante`, confirm: `Générer la ${roundWord(t)} ${t.current_round + 1} ?`, title };
}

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
  // admins d'abord, puis par nom
  const members = getDb()
    .prepare(
      `select id, display_name, email, chesscom_username, country, role from users
       order by case role when 'admin' then 0 else 1 end, display_name collate nocase limit 500`
    )
    .all() as { id: string; display_name: string; email: string; chesscom_username: string | null; country: string | null; role: 'admin' | 'user' }[];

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
          const step = t.status === 'running' ? nextStep(t) : null;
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
                        label={step!.label}
                        pendingLabel="..."
                        confirm={step!.confirm}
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
                    {step!.title} · {pending} partie(s) sans résultat
                  </p>
                  <div className="mt-3 grid gap-3">
                    {matches.map((match) => (
                      <div
                        key={match.id}
                        className="flex flex-col gap-2 border-b border-gold/15 pb-3 text-sm md:flex-row md:items-center md:justify-between"
                      >
                        <span>
                          <span className="text-steel-500">
                            #{match.board}
                            {t.playoffs && match.player2_id ? ` ${legLabel(match.leg)}` : ''}{' '}
                          </span>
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

        <Card className="p-5 md:p-8">
          <h2 className="text-lg font-semibold">Membres</h2>
          <p className="mt-1 text-sm text-steel-500">
            Un admin peut créer et lancer les tournois, saisir les résultats et nommer d&apos;autres admins. Le changement est immédiat.
          </p>
          <ul className="mt-5 grid gap-3">
            {members.map((m) => (
              <li
                key={m.id}
                className="flex flex-col gap-3 border-b border-gold/15 pb-3 text-sm last:border-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-steel-100">{m.display_name}</span>
                    {m.role === 'admin' && <Badge className="text-accent-400">Admin</Badge>}
                    {m.id === user.id && <span className="text-[13px] text-steel-500">(toi)</span>}
                  </div>
                  <div className="truncate text-[13px] text-steel-500">
                    {m.email}
                    {m.chesscom_username ? ` · ${m.chesscom_username}` : ''}
                    {m.country ? ` · ${m.country}` : ''}
                  </div>
                </div>
                {m.id !== user.id &&
                  (m.role === 'admin' ? (
                    <ApiButton
                      url={`/api/admin/users/${m.id}`}
                      body={{ role: 'user' }}
                      label="Retirer admin"
                      pendingLabel="..."
                      variant="ghost"
                      confirm={`Retirer les droits d'admin à ${m.display_name} ?`}
                    />
                  ) : (
                    <ApiButton
                      url={`/api/admin/users/${m.id}`}
                      body={{ role: 'admin' }}
                      label="Nommer admin"
                      pendingLabel="..."
                      variant="ghost"
                      confirm={`Nommer ${m.display_name} admin ? Il pourra gérer les tournois et nommer d'autres admins.`}
                    />
                  ))}
              </li>
            ))}
          </ul>
        </Card>
      </Section>
    </main>
  );
}
