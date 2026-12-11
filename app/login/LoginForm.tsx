'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Section } from '@/components/layout/Section';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const inputClass = 'rounded-xl border border-white/10 bg-base-800 px-4 py-3 text-sm';

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<'login' | 'signup'>(params.get('mode') === 'signup' ? 'signup' : 'login');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    const form = new FormData(event.currentTarget);
    const body =
      mode === 'login'
        ? { email: form.get('email'), password: form.get('password') }
        : {
            email: form.get('email'),
            password: form.get('password'),
            display_name: form.get('display_name'),
            invite_code: form.get('invite_code') || undefined
          };
    try {
      const response = await fetch(mode === 'login' ? '/api/auth/login' : '/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error ?? 'Erreur inconnue.');
        return;
      }
      const next = params.get('next');
      router.push(mode === 'signup' ? '/profile?welcome=1' : next && next.startsWith('/') && !next.startsWith('//') ? next : '/');
      router.refresh();
    } catch {
      setError('Connexion impossible.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-chess">
      <Section className="mx-auto max-w-lg">
        <Card className="p-6 md:p-8">
          <div className="flex gap-2">
            <button type="button" onClick={() => setMode('login')}>
              <Badge className={mode === 'login' ? 'border-accent-400 text-accent-400' : undefined}>Connexion</Badge>
            </button>
            <button type="button" onClick={() => setMode('signup')}>
              <Badge className={mode === 'signup' ? 'border-accent-400 text-accent-400' : undefined}>Creer un compte</Badge>
            </button>
          </div>
          <h1 className="mt-6 text-2xl font-semibold">{mode === 'login' ? 'Bon retour' : 'Rejoindre le tournoi'}</h1>
          <form onSubmit={onSubmit} className="mt-6 grid gap-4">
            {mode === 'signup' && (
              <input name="display_name" required minLength={2} maxLength={40} className={inputClass} placeholder="Nom affiche (ex. Alvaro)" />
            )}
            <input name="email" type="email" required autoComplete="email" className={inputClass} placeholder="Email" />
            <input
              name="password"
              type="password"
              required
              minLength={mode === 'signup' ? 8 : undefined}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className={inputClass}
              placeholder={mode === 'signup' ? 'Mot de passe (8 caracteres min.)' : 'Mot de passe'}
            />
            {mode === 'signup' && (
              <input name="invite_code" className={inputClass} placeholder="Code d'invitation (si l'organisateur en a donne un)" />
            )}
            <Button type="submit" disabled={loading}>
              {loading ? '...' : mode === 'login' ? 'Se connecter' : 'Creer mon compte'}
            </Button>
            {error && <p className="text-sm text-red-400">{error}</p>}
          </form>
        </Card>
      </Section>
    </main>
  );
}
