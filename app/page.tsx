import Link from 'next/link';
import { Section } from '@/components/layout/Section';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { LocalTime } from '@/components/LocalTime';
import { FORMAT_LABEL, PLATFORM_LABEL, STATUS_LABEL } from '@/components/labels';
import { listTournaments } from '@/lib/tournament';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const [tournaments, user] = [listTournaments(), await getCurrentUser()];

  return (
    <main className="min-h-screen bg-chess">
      <Section className="flex flex-col gap-10">
        <div className="card p-6 md:p-10">
          <Badge>Competition en ligne</Badge>
          <h1 className="mt-4 text-3xl font-semibold text-steel-100 md:text-4xl">Tournoi d&apos;echecs entre amis</h1>
          <p className="mt-4 max-w-2xl text-steel-300">
            Inscris-toi, relie ton compte chess.com ou Lichess, et joue tes parties en ligne depuis n&apos;importe quel pays.
            Les appariements sont generes automatiquement et les resultats sont recuperes directement depuis la plateforme.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {user ? (
              <Link href="/dashboard" className="button-primary w-full text-center sm:w-auto">Mon espace</Link>
            ) : (
              <Link href="/login?mode=signup" className="button-primary w-full text-center sm:w-auto">Creer un compte</Link>
            )}
            <Link href="/leaderboard" className="button-ghost w-full text-center sm:w-auto">Classement ELO</Link>
          </div>
        </div>

        <div>
          <h2 className="text-xl font-semibold">Tournois</h2>
          {tournaments.length === 0 && <p className="mt-4 text-sm text-steel-400">Aucun tournoi pour l&apos;instant.</p>}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {tournaments.map((t) => (
              <Link key={t.id} href={`/tournament/${t.id}`}>
                <Card className="p-6 transition hover:border-accent-400/60">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Badge className={t.status === 'running' ? 'text-accent-400' : undefined}>{STATUS_LABEL[t.status]}</Badge>
                    <span className="text-xs uppercase tracking-widest text-steel-500">{PLATFORM_LABEL[t.platform]}</span>
                  </div>
                  <h3 className="mt-4 text-lg font-semibold">{t.name}</h3>
                  <p className="mt-2 text-sm text-steel-400">
                    {FORMAT_LABEL[t.format]} · {t.rounds} rondes · cadence {t.time_control} · {t.player_count} joueur(s)
                  </p>
                  <p className="mt-2 text-sm text-steel-300">
                    Debut : <LocalTime iso={t.start_at} />
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        </div>
      </Section>
    </main>
  );
}
