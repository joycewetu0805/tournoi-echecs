import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Inter, Playfair_Display } from 'next/font/google';
import { getCurrentUser } from '@/lib/auth';
import { LogoutButton } from '@/components/actions/LogoutButton';
import { MobileMenu } from '@/components/MobileMenu';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, siteUrl } from '@/lib/site';
import './globals.css';

const sans = Inter({ subsets: ['latin'], variable: '--font-sans' });
const display = Playfair_Display({ subsets: ['latin'], variable: '--font-display', weight: ['500', '600', '700'] });

// Lu à chaque requête : l'adresse publique vient de DOMAIN / SITE_URL dans .env.
export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(siteUrl()),
    title: { default: SITE_TITLE, template: `%s · ${SITE_NAME}` },
    description: SITE_DESCRIPTION,
    applicationName: SITE_NAME,
    openGraph: {
      type: 'website',
      locale: 'fr_FR',
      siteName: SITE_NAME,
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      url: '/'
    },
    twitter: { card: 'summary_large_image', title: SITE_TITLE, description: SITE_DESCRIPTION },
    appleWebApp: { title: SITE_NAME, statusBarStyle: 'black-translucent' }
  };
}

export const viewport: Viewport = { themeColor: '#14110D' };

export const dynamic = 'force-dynamic';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const links = [
    { href: '/', label: 'Tournois' },
    { href: '/leaderboard', label: 'Classement' },
    ...(user ? [{ href: '/dashboard', label: 'Mon espace' }, { href: '/profile', label: 'Profil' }] : []),
    ...(user?.role === 'admin' ? [{ href: '/admin', label: 'Admin' }] : [])
  ];

  return (
    <html lang="fr" className={`${sans.variable} ${display.variable}`}>
      <body className="min-h-screen bg-base-900 text-steel-100 antialiased">
        <header className="sticky top-0 z-20 border-b border-gold/25 bg-base-900/90 backdrop-blur">
          <nav className="relative mx-auto flex w-full max-w-6xl items-center justify-between gap-x-6 px-5 py-3 md:px-10 md:py-4">
            <Link href="/" className="flex items-center gap-2.5">
              <span aria-hidden className="flex h-9 w-9 items-center justify-center rounded-full border border-gold/50 text-xl text-accent-400">
                ♞
              </span>
              <span className="font-display text-xl font-semibold tracking-wide text-accent-400">Tournoi Chess</span>
            </Link>
            <div className="hidden flex-wrap items-center gap-x-5 gap-y-2 text-sm md:flex">
              {links.map((link) => (
                <Link key={link.href} href={link.href} className="text-steel-300 transition hover:text-accent-400">
                  {link.label}
                </Link>
              ))}
              {user ? (
                <span className="flex items-center gap-3 border-l border-gold/25 pl-5">
                  <span className="text-steel-500">{user.display_name}</span>
                  <LogoutButton />
                </span>
              ) : (
                <Link href="/login" className="button-primary !w-auto !px-4 !py-1.5">
                  Connexion
                </Link>
              )}
            </div>
            <MobileMenu links={links} userName={user?.display_name ?? null} />
          </nav>
        </header>
        {children}
        <footer className="border-t border-gold/15">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-10 md:flex-row md:items-center md:justify-between md:px-10">
            <div>
              <p className="font-display text-lg text-steel-100">Tournoi Chess</p>
              <p className="mt-1 text-[15px] text-steel-500">Résultats et Elo synchronisés automatiquement avec chess.com.</p>
            </div>
            <nav aria-label="Pied de page" className="flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-steel-300">
              <Link href="/" className="inline-flex min-h-11 items-center hover:text-accent-400">Tournois</Link>
              <Link href="/leaderboard" className="inline-flex min-h-11 items-center hover:text-accent-400">Classement</Link>
              <Link href="/login?mode=signup" className="inline-flex min-h-11 items-center hover:text-accent-400">Créer un compte</Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
