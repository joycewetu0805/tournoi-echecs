import { redirect } from 'next/navigation';
import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getCurrentUser } from '@/lib/auth';
import { ProfileForm } from './ProfileForm';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/profile');

  return (
    <main className="bg-chess">
      <Section className="grid max-w-2xl gap-6">
        <Card className="p-6 md:p-8">
          <Badge>Profil</Badge>
          <h1 className="mt-4 text-3xl font-semibold">Mon profil</h1>
          <p className="mt-2 text-sm text-steel-500">
            Ton pseudo chess.com est vérifié auprès de chess.com. Il sert à retrouver tes parties, à enregistrer les résultats
            et à afficher ton Elo automatiquement.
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
