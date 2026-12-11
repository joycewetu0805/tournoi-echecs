import type { Metadata } from 'next';
import Link from 'next/link';
import { Space_Grotesk } from 'next/font/google';
import { getCurrentUser } from '@/lib/auth';
import { LogoutButton } from '@/components/actions/LogoutButton';
import './globals.css';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk'
});

export const metadata: Metadata = {
  title: "Tournoi d'echecs entre amis",
  description: 'Inscription, appariements et resultats automatiques via chess.com et Lichess.'
};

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
    <html lang="fr" className="dark">
      <body className={`${spaceGrotesk.variable} bg-base-900 text-steel-100`}>
        <header className="border-b border-white/10 bg-base-900/80 backdrop-blur">
          <nav className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 md:px-12">
            <Link href="/" className="text-sm font-semibold uppercase tracking-widest text-accent-400">
              ♞ Tournoi entre amis
            </Link>
            <div className="flex flex-wrap items-center gap-4 text-sm">
              {links.map((link) => (
                <Link key={link.href} href={link.href} className="text-steel-300 hover:text-accent-400">
                  {link.label}
                </Link>
              ))}
              {user ? (
                <>
                  <span className="text-steel-500">{user.display_name}</span>
                  <LogoutButton />
                </>
              ) : (
                <Link href="/login" className="button-primary !w-auto px-4 py-1.5">
                  Connexion
                </Link>
              )}
            </div>
          </nav>
        </header>
        {children}
      </body>
    </html>
  );
}
