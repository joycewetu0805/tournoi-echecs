import Link from 'next/link';
import { ChessBoard } from '@/components/ChessBoard';
import { Countdown } from '@/components/Countdown';
import { LocalTime } from '@/components/LocalTime';
import { Podium } from '@/components/Podium';
import { StepIcon } from '@/components/StepIcon';
import { topRapidPlayers } from '@/components/topPlayers';
import { CATEGORY_LABEL, STATUS_LABEL, formatLabel, roundsText, roundWord, capitalize } from '@/components/labels';
import { timeControlCategory } from '@/lib/chess';
import { listTournaments } from '@/lib/tournament';
import { getCurrentUser } from '@/lib/auth';
import { formatTimeControl } from '@/lib/timeControls';

export const dynamic = 'force-dynamic';

const STEPS = [
  { icon: 'signup' as const, title: 'Inscris-toi avec ton pseudo chess.com', text: 'Ton nom, ton pseudo chess.com : on vérifie qu’il existe et c’est réglé.' },
  { icon: 'play' as const, title: 'Joue ta partie sur chess.com', text: 'À chaque ronde, le site te donne ton adversaire. Tu le défies directement sur chess.com.' },
  { icon: 'results' as const, title: 'Le résultat et l’Elo s’affichent tout seuls', text: 'Victoire, nulle ou défaite remontent automatiquement, avec l’Elo chess.com à jour.' }
];

export default async function Home() {
  const [tournaments, user] = [listTournaments(), await getCurrentUser()];
  const upcoming = tournaments
    .filter((t) => t.status === 'registration')
    .sort((a, b) => a.start_at.localeCompare(b.start_at));
  const next = upcoming[0] ?? tournaments.find((t) => t.status === 'running') ?? null;
  const podium = topRapidPlayers(3);
  const joinHref = next ? `/tournament/${next.id}` : user ? '/dashboard' : '/login?mode=signup';

  return (
    <main className="bg-chess">
      {/* Héros */}
      <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 pb-10 pt-12 md:px-10 lg:grid-cols-[1fr_minmax(0,0.9fr)] lg:gap-6 lg:pb-16 lg:pt-20">
        <div className="min-w-0">
          <p className="text-[15px] text-accent-400">Tournois en ligne entre amis, sur chess.com</p>
          <h1 className="mt-5 max-w-xl text-[40px] font-semibold leading-[1.05] text-steel-100 md:text-[56px]">
            Le tournoi d&apos;échecs qui se joue partout, et se suit tout seul.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-relaxed text-steel-300 md:text-lg">
            Canada, Chine, Kinshasa : chacun joue sur chess.com. Appariements, résultats, classement et Elo arrivent ici
            automatiquement.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href={joinHref} className="button-primary">
              Rejoindre le tournoi
            </Link>
            <Link href="/leaderboard" className="button-ghost">
              Voir le classement
            </Link>
          </div>
        </div>
        <div className="min-w-0">
          <ChessBoard />
        </div>
      </section>

      {/* Prochain tournoi */}
      {next && (
        <section className="mx-auto w-full max-w-6xl px-5 md:px-10">
          <div className="card grid gap-6 p-6 md:p-8 lg:grid-cols-[1fr_auto_auto] lg:items-center lg:gap-10">
            <div className="min-w-0">
              <p className="text-[15px] text-steel-500">
                {next.status === 'running' ? 'Tournoi en cours' : 'Prochain tournoi'} · {STATUS_LABEL[next.status]}
              </p>
              <h2 className="mt-2 text-2xl font-semibold md:text-3xl">{next.name}</h2>
              <ul className="mt-4 flex flex-wrap gap-2 text-[15px] text-steel-300">
                <li className="rounded-full border border-gold/30 px-3 py-1">
                  {next.player_count} inscrit{next.player_count > 1 ? 's' : ''}
                </li>
                <li className="rounded-full border border-gold/30 px-3 py-1">
                  {formatTimeControl(next.time_control)} · {CATEGORY_LABEL[timeControlCategory(next.time_control)]}
                </li>
                <li className="rounded-full border border-gold/30 px-3 py-1">
                  {formatLabel(next)} · {roundsText(next, next.player_count)}
                </li>
              </ul>
            </div>
            <div className="min-w-0">
              {next.status === 'running' ? (
                <p className="font-display text-2xl text-steel-100">
                  {capitalize(roundWord(next))} {next.current_round}/{next.rounds} en cours
                </p>
              ) : (
                <>
                  <Countdown iso={next.start_at} size="lg" />
                  <p className="mt-2 text-[13px] text-steel-500">
                    Début <LocalTime iso={next.start_at} />
                  </p>
                </>
              )}
            </div>
            <Link href={`/tournament/${next.id}`} className="button-primary">
              {next.status === 'registration' ? 'S’inscrire' : 'Suivre le tournoi'}
            </Link>
          </div>
        </section>
      )}

      {/* Comment ça marche */}
      <section className="mx-auto w-full max-w-6xl px-5 py-20 md:px-10">
        <h2 className="text-3xl font-semibold md:text-4xl">Comment ça marche</h2>
        <ol className="relative mt-12 grid gap-12 md:grid-cols-3 md:gap-8">
          <span aria-hidden className="absolute left-7 right-7 top-7 hidden border-t border-dashed border-gold/30 md:block" />
          {STEPS.map((step, index) => (
            <li key={step.title} className="relative min-w-0">
              <span className="relative flex h-14 w-14 items-center justify-center bg-base-900">
                <StepIcon kind={step.icon} />
              </span>
              <p className="mt-6 text-[15px] text-accent-400">Étape {index + 1}</p>
              <h3 className="mt-1 text-xl font-semibold leading-snug">{step.title}</h3>
              <p className="mt-3 text-base leading-relaxed text-steel-500">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Podium */}
      {podium.length > 0 && (
        <section className="mx-auto w-full max-w-6xl px-5 pb-20 md:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-semibold md:text-4xl">Le podium</h2>
              <p className="mt-2 text-base text-steel-500">Elo chess.com en partie rapide.</p>
            </div>
            <Link href="/leaderboard" className="link text-[15px]">
              Tout le classement
            </Link>
          </div>
          <div className="mt-12">
            <Podium players={podium} />
          </div>
        </section>
      )}

      {/* Tournois */}
      <section className="mx-auto w-full max-w-6xl px-5 pb-20 md:px-10">
        <h2 className="text-3xl font-semibold md:text-4xl">Tournois</h2>
        {tournaments.length === 0 && (
          <p className="mt-6 text-base text-steel-500">Aucun tournoi pour l&apos;instant. L&apos;organisateur va bientôt en créer un.</p>
        )}
        <ul className="mt-8 divide-y divide-gold/15 border-y border-gold/15">
          {tournaments.map((t) => (
            <li key={t.id}>
              <Link
                href={`/tournament/${t.id}`}
                className="group grid gap-2 py-5 transition sm:grid-cols-[1fr_auto] sm:items-center sm:gap-6 sm:px-3 sm:hover:bg-base-800/60"
              >
                <span className="min-w-0">
                  <span className="block font-display text-xl font-semibold text-steel-100 group-hover:text-accent-400">{t.name}</span>
                  <span className="mt-1 block text-[15px] text-steel-500">
                    {formatLabel(t)} · {roundsText(t, t.player_count)} · {formatTimeControl(t.time_control)} · {t.player_count} joueur{t.player_count > 1 ? 's' : ''}
                  </span>
                </span>
                <span className="flex items-center gap-4 text-[15px]">
                  <span className="text-steel-300">
                    <LocalTime iso={t.start_at} withZone={false} />
                  </span>
                  <span
                    className={`rounded-full border px-3 py-1 text-[13px] ${
                      t.status === 'finished' ? 'border-gold/25 text-steel-500' : 'border-accent-400/50 text-accent-400'
                    }`}
                  >
                    {STATUS_LABEL[t.status]}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
