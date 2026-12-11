'use client';

import { useRouter } from 'next/navigation';

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="text-sm text-steel-300 transition hover:text-accent-400"
      onClick={async () => {
        await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        router.push('/');
        router.refresh();
      }}
    >
      Déconnexion
    </button>
  );
}
