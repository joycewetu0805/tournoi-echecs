import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Countdown } from '@/components/Countdown';
import { Table, Th, Td } from '@/components/ui/table';
import { LocalTime } from '@/components/LocalTime';
import { ApiButton } from '@/components/actions/ApiButton';
import { MatchPlay } from '@/components/MatchPlay';
import { CATEGORY_LABEL, PLATFORM_LABEL, STATUS_LABEL, ratingFor, type ChesscomRatings, formatLabel, roundsText, roundWord, capitalize } from '@/components/labels';
import { getCurrentUser } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { profileLink, timeControlCategory } from '@/lib/chess';
import { getMatches, getParticipants, getPlayoffBracket, getStandings, getTournament, platformUsername } from '@/lib/tournament';
import { legLabel, qualifierCount } from '@/lib/playoffs';
import { formatTimeControl } from '@/lib/timeControls';
import type { Metadata } from 'next';
import { OG_IMAGE } from '@/lib/site';

export const dynamic = 'force-dynamic';

/** 1.5 -> « 1½ », 0.5 -> « ½ » */
const halfPoints = (score: number) => (score % 1 ? `${Math.floor(score) || ''}½` : String(score));

// Aperçu du lien quand on partage la page d'un tournoi (WhatsApp, iMessage…).
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const tournament = getTournament(id);
  if (!tournament) return { title: 'Tournoi introuvable' };
  const players = getParticipants(id).length;
  const start = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(tournament.start_at));
  const description = [
    STATUS_LABEL[tournament.status],
    `${formatLabel(tournament)} · ${formatTimeControl(tournament.time_control)} sur chess.com`,
    `${players} joueur${players > 1 ? 's' : ''} inscrit${players > 1 ? 's' : ''}`,
    `début le ${start} UTC`
  ].join(' · ');
  return {
    title: tournament.name,
    description,
    // Une page qui définit openGraph perd l'image du site : on la remet explicitement.
    openGraph: { title: `${tournament.name} · Tournoi Chess`, description, url: `/tournament/${id}`, images: [OG_IMAGE] },
    twitter: { card: 'summary_large_image', title: `${tournament.name} · Tournoi Chess`, description, images: [OG_IMAGE] }
  };
}

export default async function TournamentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tournament = getTournament(id);
  if (!tournament) notFound();

  const user = await getCurrentUser();
  const participants = getParticipants(id);
  const players = new Map(participants.map((p) => [p.id, p]));
  const category = timeControlCategory(tournament.time_control);

  // Elo chess.com des inscrits
  const ratings = new Map(
    (
      getDb()
        .prepare(
          `select u.id, u.chesscom_rapid, u.chesscom_blitz, u.chesscom_bullet
           from registrations r join users u on u.id = r.user_id where r.tournament_id = ?`
        )
        .all(id) as (ChesscomRatings & { id: string })[]
    ).map((row) => [row.id, row])
  );
  const ratingOf = (playerId: string) => {
    const row = ratings.get(playerId);
    return row ? ratingFor(row, category) : null;
  };

  const matches = getMatches(id);
  const standings = getStandings(id);
  const isRegistered = Boolean(user && players.has(user.id));
  const myUsername = user ? platformUsername(user, tournament.platform) : null;
  const rounds = [...new Set(matches.map((m) => m.round_no))].sort((a, b) => b - a);
  const name = (playerId: string | null) => (playerId ? players.get(playerId)?.display_name ?? 'Joueur retiré' : '—');

  // Suisse aller-retour + playoffs
  const withPlayoffs = Boolean(tournament.playoffs);
  const bracket = withPlayoffs ? getPlayoffBracket(id) : [];
  const stageOfRound = new Map(bracket.map((r) => [r.round, r.label]));
  const qualified = withPlayoffs ? qualifierCount(standings.length) : 0;
  const finalTie = bracket.length && bracket[bracket.length - 1].ties.length === 1 ? bracket[bracket.length - 1].ties[0] : null;
  const champion = tournament.status === 'finished' && finalTie?.outcome.state === 'decided' ? finalTie.outcome.winner : null;
  const roundTitle = (round: number) => stageOfRound.get(round) ?? `${capitalize(roundWord(tournament))} ${round}`;
  const runningText =
    tournament.phase === 'playoffs'
      ? `${stageOfRound.get(tournament.current_round) ?? 'Playoffs'} en cours`
      : `${capitalize(roundWord(tournament))} ${tournament.current_round}/${tournament.rounds} en cours`;

  const chip = 'rounded-full border border-gold/30 bg-base-900/50 px-3 py-1.5 text-[15px] text-steel-300';
  const showStandings = standings.length > 0 && tournament.status !== 'registration';
  const playerSide = (playerId: string, side: 'white' | 'black') => {
    const player = players.get(playerId);
    const username = player ? platformUsername(player, tournament.platform) : null;
    const rating = tournament.platform === 'chesscom' ? ratingOf(playerId) : null;
    const me = playerId === user?.id;
    return (
      <div className={`flex min-w-0 items-center gap-3 ${side === 'black' ? 'sm:flex-row-reverse sm:text-right' : ''}`}>
        <span className={side === 'white' ? 'dot-white' : 'dot-black'} aria-label={side === 'white' ? 'Blancs' : 'Noirs'} />
        <div className="min-w-0">
          <div className={`truncate text-base ${me ? 'font-semibold text-accent-400' : 'font-medium text-steel-100'}`}>
            {player?.display_name ?? 'Joueur retiré'}
          </div>
          <div className="truncate text-[13px] text-steel-500">
            {username ? (
              <a href={profileLink(tournament.platform, username)} target="_blank" rel="noreferrer" className="hover:text-accent-400">
                {username}
              </a>
            ) : (
              'pseudo inconnu'
            )}
            {rating ? <span className="tabular-nums"> · {rating}</span> : null}
          </div>
        </div>
      </div>
    );
  };
  const bigResult = (match: (typeof matches)[number]) => {
    if (match.status === 'scheduled') return <span className="text-[15px] text-steel-500">À jouer</span>;
    if (!match.player2_id) return <span className="text-[15px] text-steel-300">{tournament.playoffs ? 'Repos' : 'Exempt'}</span>;
    const draw = match.status === 'draw' || (match.status === 'completed' && !match.winner_id);
    const text = draw ? '½-½' : match.winner_id === match.player1_id ? '1-0' : '0-1';
    return (
      <span className="text-3xl font-semibold tabular-nums tracking-tight text-steel-100">
        {text}
        {match.status === 'forfeit' && <span className="block text-center font-sans text-[13px] font-normal text-steel-500">forfait</span>}
      </span>
    );
  };

  return (
    <main className="bg-chess">
      <Section className="grid gap-10">
        <header className="card grid gap-8 p-6 md:p-10 lg:grid-cols-[1fr_auto] lg:items-end">
          <div className="min-w-0">
            <p className="text-[15px] text-accent-400">{STATUS_LABEL[tournament.status]}</p>
            <h1 className="mt-3 text-[34px] font-semibold leading-[1.05] text-steel-100 md:text-5xl">{tournament.name}</h1>
            <ul className="mt-6 flex flex-wrap gap-2">
              <li className={chip}>{PLATFORM_LABEL[tournament.platform]}</li>
              <li className={chip}>{formatLabel(tournament)}</li>
              <li className={chip}>{roundsText(tournament, participants.length)}</li>
              <li className={chip}>
                {formatTimeControl(tournament.time_control)} · {CATEGORY_LABEL[category]}
              </li>
              <li className={chip}>
                {participants.length} joueur{participants.length > 1 ? 's' : ''}
              </li>
            </ul>
            <p className="mt-4 text-[15px] text-steel-500">
              Début <LocalTime iso={tournament.start_at} />
            </p>
          </div>

          <div className="flex min-w-0 flex-col gap-4 lg:items-end">
            {tournament.status === 'registration' && <Countdown iso={tournament.start_at} size="lg" />}
            {tournament.status === 'running' && (
              <p className="font-display text-3xl font-semibold text-steel-100">
                {runningText}
              </p>
            )}
            {tournament.status === 'finished' &&
              (champion ? (
                <div className="lg:text-right">
                  <p className="text-[15px] text-steel-500">Champion</p>
                  <p className="font-display text-3xl font-semibold text-accent-400">♔ {name(champion)}</p>
                </div>
              ) : (
                <p className="font-display text-3xl font-semibold text-steel-100">Tournoi terminé</p>
              ))}

            {tournament.status === 'registration' &&
              (!user ? (
                <Link href={`/login?mode=signup&next=/tournament/${id}`} className="button-primary">
                  S&apos;inscrire
                </Link>
              ) : !myUsername ? (
                <p className="max-w-xs text-base text-steel-300">
                  Ajoute ton pseudo {PLATFORM_LABEL[tournament.platform]} dans ton{' '}
                  <Link href="/profile" className="link">
                    profil
                  </Link>{' '}
                  pour t&apos;inscrire.
                </p>
              ) : isRegistered ? (
                <div className="flex flex-wrap items-center gap-3 lg:justify-end">
                  <span className="text-base font-semibold text-accent-400">Tu es inscrit</span>
                  <ApiButton url={`/api/tournaments/${id}/register`} method="DELETE" label="Me désinscrire" variant="ghost" />
                </div>
              ) : (
                <ApiButton url={`/api/tournaments/${id}/register`} label="M'inscrire à ce tournoi" pendingLabel="Inscription…" />
              ))}
          </div>
        </header>

        <div className={`grid gap-10 ${showStandings ? 'lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start' : ''}`}>
          <div className="grid min-w-0 gap-10">
            {bracket.length > 0 && (
              <section className="min-w-0">
                <h2 className="text-2xl font-semibold md:text-3xl">Playoffs</h2>
                <p className="mt-2 text-[15px] text-steel-500">
                  Niveau par niveau : 1er contre 2e, 3e contre 4e… Aller-retour ; en cas d&apos;égalité, une belle ; belle nulle, le
                  mieux classé passe.
                </p>
                <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {bracket.map((stage) => (
                    <Card key={stage.round} className="p-4 md:p-5">
                      <h3 className="font-sans text-[15px] font-semibold text-accent-400">{stage.label}</h3>
                      <ul className="mt-3 grid gap-3">
                        {stage.ties.map((tie) => {
                          const o = tie.outcome;
                          const done = o.state === 'decided';
                          const line = (playerId: string, seed: number, score: number | null) => {
                            const won = done && o.winner === playerId;
                            const lost = done && o.winner !== playerId;
                            return (
                              <div className="flex items-center justify-between gap-3">
                                <span className={`min-w-0 truncate ${won ? 'font-semibold text-steel-100' : lost ? 'text-steel-500 line-through decoration-steel-700' : 'text-steel-300'}`}>
                                  <span className="tabular-nums text-steel-500">{seed}. </span>
                                  {name(playerId)}
                                </span>
                                <span className={`tabular-nums ${won ? 'font-semibold text-accent-400' : 'text-steel-500'}`}>{score === null ? '–' : halfPoints(score)}</span>
                              </div>
                            );
                          };
                          const scored = o.state === 'pending' ? null : o;
                          return (
                            <li key={tie.board} className="rounded-xl border border-gold/15 bg-base-900/40 p-3 text-[15px]">
                              {line(tie.a, tie.seedA, scored ? scored.scoreA : null)}
                              {line(tie.b, tie.seedB, scored ? scored.scoreB : null)}
                              <p className="mt-1 text-[12px] text-steel-500">
                                {o.state === 'pending'
                                  ? 'En cours'
                                  : o.state === 'needs_decider'
                                    ? 'Égalité : belle à jouer'
                                    : o.bySeed
                                      ? `Belle nulle : le mieux classé ${stage.ties.length === 1 ? 'est sacré' : 'passe'}`
                                      : o.byDecider
                                        ? (stage.ties.length === 1 ? 'Champion, à la belle' : 'Qualifié à la belle')
                                        : stage.ties.length === 1 ? 'Champion' : 'Qualifié'}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                    </Card>
                  ))}
                </div>
              </section>
            )}

            {rounds.map((round) => (
              <section key={round} className="min-w-0">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="text-2xl font-semibold md:text-3xl">{roundTitle(round)}</h2>
                  {round === tournament.current_round && tournament.status === 'running' && (
                    <span className="text-[15px] text-accent-400">En cours</span>
                  )}
                </div>
                <div className="mt-5 grid gap-4">
                  {matches
                    .filter((m) => m.round_no === round)
                    .map((match) => {
                      const mine = Boolean(user && (match.player1_id === user.id || match.player2_id === user.id));
                      const opponentId = mine ? (match.player1_id === user!.id ? match.player2_id : match.player1_id) : null;
                      const opponent = opponentId ? players.get(opponentId) : undefined;
                      return (
                        <article
                          key={match.id}
                          className={`rounded-2xl border p-5 md:p-6 ${
                            mine ? 'border-accent-400/50 bg-base-800' : 'border-gold/20 bg-base-850/80'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <h3 className="font-sans text-[15px] font-medium text-steel-500">
                              {match.stage === 'playoffs' ? `Match ${match.board}` : `Table ${match.board}`}
                              {withPlayoffs && match.player2_id ? ` · ${legLabel(match.leg)}` : ''}
                            </h3>
                            {mine && <span className="text-[13px] text-accent-400">Ta partie</span>}
                          </div>
                          <div className="mt-4 grid items-center gap-4 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-6">
                            {playerSide(match.player1_id, 'white')}
                            <div className="flex justify-center">{bigResult(match)}</div>
                            {match.player2_id ? (
                              playerSide(match.player2_id, 'black')
                            ) : (
                              <p className="text-base text-steel-500 sm:text-right">{withPlayoffs ? 'Ronde de repos' : 'Personne (exempt)'}</p>
                            )}
                          </div>
                          {match.game_url && match.status !== 'scheduled' && (
                            <div className="mt-5 flex justify-center">
                              <a href={match.game_url} target="_blank" rel="noreferrer" className="button-ghost">
                                Voir la partie
                              </a>
                            </div>
                          )}
                          {mine && (
                            <MatchPlay
                              match={match}
                              tournament={tournament}
                              opponentUsername={opponent ? platformUsername(opponent, tournament.platform) : null}
                            />
                          )}
                        </article>
                      );
                    })}
                </div>
              </section>
            ))}

            <section className="min-w-0">
              <h2 className="text-2xl font-semibold md:text-3xl">Participants</h2>
              <Card className="mt-5 p-4 md:p-6">
                <div className="overflow-x-auto">
                  <Table>
                    <thead>
                      <tr className="table-row">
                        <Th>Joueur</Th>
                        {tournament.platform === 'chesscom' && <Th className="text-right">Elo {CATEGORY_LABEL[category]}</Th>}
                        <Th>Pays</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {participants.map((p) => {
                        const username = platformUsername(p, tournament.platform);
                        return (
                          <tr key={p.id} className="table-row">
                            <Td>
                              <div className={p.id === user?.id ? 'font-semibold text-accent-400' : 'font-medium'}>{name(p.id)}</div>
                              {username && (
                                <a
                                  href={profileLink(tournament.platform, username)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-[13px] text-steel-500 hover:text-accent-400"
                                >
                                  {username}
                                </a>
                              )}
                            </Td>
                            {tournament.platform === 'chesscom' && (
                              <Td className="text-right font-semibold text-accent-400">{ratingOf(p.id) ?? <span className="text-steel-700">—</span>}</Td>
                            )}
                            <Td className="text-steel-500">{p.country ?? '—'}</Td>
                          </tr>
                        );
                      })}
                      {participants.length === 0 && (
                        <tr>
                          <Td colSpan={3} className="text-steel-500">
                            Personne n&apos;est encore inscrit. Sois le premier !
                          </Td>
                        </tr>
                      )}
                    </tbody>
                  </Table>
                </div>
              </Card>
            </section>
          </div>

          {showStandings && (
            <aside className="min-w-0 lg:sticky lg:top-24">
              <h2 className="text-2xl font-semibold md:text-3xl">{withPlayoffs ? 'Phase de classement' : 'Classement'}</h2>
              <Card className="mt-5 p-4 md:p-5">
                <Table>
                  <thead>
                    <tr className="table-row">
                      <Th>#</Th>
                      <Th>Joueur</Th>
                      <Th className="text-right">Pts</Th>
                      <Th className="text-right">V/N/D</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {standings.map((s, index) => (
                      <tr
                        key={s.player_id}
                        className={`table-row ${s.player_id === user?.id ? 'bg-accent-400/[0.06]' : ''} ${
                          withPlayoffs && index === qualified - 1 && index < standings.length - 1 ? 'border-b-2 !border-b-accent-400/60' : ''
                        }`}
                      >
                        <Td className={`w-8 ${(withPlayoffs ? index < qualified : index < 3) ? 'font-semibold text-accent-400' : 'text-steel-500'}`}>
                          {index + 1}
                        </Td>
                        <Td className="min-w-0">
                          <div className={s.player_id === user?.id ? 'font-semibold text-accent-400' : 'font-medium'}>{name(s.player_id)}</div>
                          <div className="text-[13px] text-steel-500">
                            {ratingOf(s.player_id) ?? '—'} · Buchholz {s.buchholz}
                          </div>
                        </Td>
                        <Td className="text-right text-lg font-semibold text-accent-400">{s.points}</Td>
                        <Td className="whitespace-nowrap text-right text-[15px]">
                          <span className="text-win">{s.wins}</span>
                          <span className="text-steel-700">/</span>
                          <span className="text-steel-300">{s.draws}</span>
                          <span className="text-steel-700">/</span>
                          <span className="text-loss">{s.losses}</span>
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <p className="mt-3 text-[13px] text-steel-500">
                  Victoire 3 pts, nulle 1 pt, défaite 0. À égalité : le plus de victoires, puis le Buchholz (force des adversaires).
                  {withPlayoffs
                    ? ` Chaque ronde se joue en aller-retour. Les ${qualified} premiers (au-dessus du trait) vont en playoffs.`
                    : tournament.format === 'round_robin'
                      ? ' Un exempt a simplement une journée de repos.'
                      : ' Un exempt marque une victoire.'}
                </p>
              </Card>
            </aside>
          )}
        </div>
      </Section>
    </main>
  );
}
