import { redirect } from 'next/navigation';
import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getCurrentUser } from '@/lib/auth';
import { ProfileForm } from './ProfileForm';

export const dynamic = 'force-dynamic';

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/profile');
  const { welcome } = await searchParams;

  return (
    <main className="min-h-screen bg-chess">
      <Section className="mx-auto grid max-w-2xl gap-6">
        {welcome && (
          <Card className="border-accent-400/40 p-6">
            <p className="text-accent-400">Compte cree !</p>
            <p className="mt-2 text-sm text-steel-300">
              Derniere etape : ajoute ton pseudo chess.com et/ou Lichess pour pouvoir t&apos;inscrire aux tournois.
            </p>
          </Card>
        )}
        <Card className="p-6 md:p-8">
          <Badge>Profil</Badge>
          <h1 className="mt-4 text-2xl font-semibold">Mes comptes d&apos;echecs</h1>
          <p className="mt-2 text-sm text-steel-400">
            Chaque pseudo est verifie aupres de la plateforme. Il sert a retrouver tes parties et a enregistrer les resultats
            automatiquement.
          </p>
          <div className="mt-6">
            <ProfileForm
              initial={{
                display_name: user.display_name,
                country: user.country ?? '',
                chesscom_username: user.chesscom_username ?? '',
                lichess_username: user.lichess_username ?? ''
              }}
            />
          </div>
        </Card>
      </Section>
    </main>
  );
}
