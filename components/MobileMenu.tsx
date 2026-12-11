'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { LogoutButton } from '@/components/actions/LogoutButton';

type NavLink = { href: string; label: string };

export function MobileMenu({ links, userName }: { links: NavLink[]; userName: string | null }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Ferme le menu à chaque changement de page.
  useEffect(() => setOpen(false), [pathname]);

  // Ferme avec Échap ou un clic en dehors.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  return (
    <div className="md:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? 'Fermer le menu' : 'Ouvrir le menu'}
        onClick={() => setOpen((value) => !value)}
        className="flex h-11 w-11 items-center justify-center rounded-xl border border-gold/40 text-accent-400 transition hover:bg-gold/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-400"
      >
        <span aria-hidden className="relative block h-3.5 w-5">
          <span className={`absolute left-0 block h-0.5 w-5 rounded bg-current transition ${open ? 'top-1.5 rotate-45' : 'top-0'}`} />
          <span className={`absolute left-0 top-1.5 block h-0.5 w-5 rounded bg-current transition ${open ? 'opacity-0' : ''}`} />
          <span className={`absolute left-0 block h-0.5 w-5 rounded bg-current transition ${open ? 'top-1.5 -rotate-45' : 'top-3'}`} />
        </span>
      </button>

      {open && (
        <div
          id="mobile-menu"
          ref={panelRef}
          className="absolute inset-x-0 top-full border-b border-gold/25 bg-base-900 shadow-card"
        >
          <nav aria-label="Menu principal" className="mx-auto flex max-w-6xl flex-col px-5 py-3">
            {links.map((link) => {
              const active = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-12 items-center border-b border-gold/10 text-base transition hover:text-accent-400 ${
                    active ? 'font-semibold text-accent-400' : 'text-steel-300'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
            <div className="flex min-h-14 items-center justify-between pt-2">
              {userName ? (
                <>
                  <span className="truncate text-sm text-steel-500">{userName}</span>
                  <LogoutButton />
                </>
              ) : (
                <Link href="/login" onClick={() => setOpen(false)} className="button-primary w-full">
                  Connexion
                </Link>
              )}
            </div>
          </nav>
        </div>
      )}
    </div>
  );
}
